"""AI API endpoints for Disease Detection, Fertilizer Advice, Chatbot, Crop Recommendations, and Market Assistant."""

import io
import json
import os
from flask import Blueprint, Response, jsonify, request, stream_with_context
from PIL import Image

from middleware.auth import require_auth
from services.firebase_service import get_firestore_products
from services.gemini_service import (
    SUPPORTED_LANGUAGES,
    GeminiServiceError,
    ask_market_assistant,
    chat_with_assistant,
    detect_crop_disease,
    get_fertilizer_advice,
    get_gemini_status,
    recommend_crops,
    stream_chat_with_assistant,
    stream_market_assistant,
)

ai_bp = Blueprint("ai", __name__, url_prefix="/api")

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
REFERENCE_PRICES_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "reference_prices.json",
)
_REFERENCE_PRICES_CACHE = None


def _load_reference_prices():
    global _REFERENCE_PRICES_CACHE
    if _REFERENCE_PRICES_CACHE is None:
        with open(REFERENCE_PRICES_PATH, "r", encoding="utf-8") as f:
            _REFERENCE_PRICES_CACHE = json.load(f)
    return _REFERENCE_PRICES_CACHE


def _sse_response(event_stream):
    """Wrap an iterator of event dicts into a non-buffered Server-Sent Events response."""
    def generate():
        try:
            for event in event_stream:
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except GeminiServiceError as exc:
            yield f"data: {json.dumps({'error': exc.message, 'status': exc.status_code})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': f'Streaming request failed: {str(exc)}', 'status': 500})}\n\n"

    return Response(
        stream_with_context(generate()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@ai_bp.route("/gemini/status", methods=["GET"])
def gemini_status():
    """Return safe Gemini API readiness info (never exposes API keys)."""
    return jsonify(get_gemini_status()), 200


@ai_bp.route("/disease-detect", methods=["POST"])
@require_auth
def disease_detect():
    """Analyze an uploaded crop leaf image using Gemini AI (or demo fallback)."""
    if "image" not in request.files:
        return jsonify({"error": "Please upload a crop leaf image file."}), 400

    image_file = request.files["image"]
    if not image_file or image_file.filename == "":
        return jsonify({"error": "No image file selected."}), 400

    mime_type = (image_file.mimetype or "image/jpeg").lower()
    if mime_type not in ALLOWED_IMAGE_TYPES:
        return jsonify({"error": "Unsupported image type. Use JPG, PNG, or WEBP."}), 400

    language = request.form.get("language", "en").strip().lower()
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    crop_name = request.form.get("cropName", "").strip()

    try:
        raw_bytes = image_file.read()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            # Skip re-encoding if already a compact JPEG within target dimensions
            if img.format == "JPEG" and img.width <= 768 and img.height <= 768 and len(raw_bytes) <= 250 * 1024:
                processed_bytes = raw_bytes
            else:
                img = img.convert("RGB")
                img.thumbnail((768, 768))
                buffer = io.BytesIO()
                img.save(buffer, format="JPEG", quality=80)
                processed_bytes = buffer.getvalue()

        result = detect_crop_disease(
            image_bytes=processed_bytes,
            mime_type="image/jpeg",
            crop_name=crop_name,
            language=language,
        )
        return jsonify(result), 200
    except GeminiServiceError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        return jsonify({"error": f"Failed to analyze image: {str(exc)}"}), 500


@ai_bp.route("/fertilizer-advice", methods=["POST"])
@require_auth
def fertilizer_advice():
    """Return personalized fertilizer advice based on crop, soil, stage, and acreage."""
    payload = request.get_json(silent=True) or {}
    crop = str(payload.get("crop", "")).strip()
    soil_type = str(payload.get("soilType", "Loamy")).strip()
    growth_stage = str(payload.get("growthStage", "Vegetative")).strip()
    area_acres = payload.get("areaAcres", 1)
    language = str(payload.get("language", "en")).strip().lower()

    if not crop:
        return jsonify({"error": "Crop name is required."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    try:
        result = get_fertilizer_advice(
            crop=crop,
            soil_type=soil_type,
            growth_stage=growth_stage,
            area_acres=area_acres,
            language=language,
        )
        return jsonify(result), 200
    except GeminiServiceError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        return jsonify({"error": f"Failed to generate fertilizer advice: {str(exc)}"}), 500


@ai_bp.route("/chat", methods=["POST"])
@require_auth
def chat():
    """Handle multilingual farmer chatbot messages (en, kn, hi, te)."""
    payload = request.get_json(silent=True) or {}
    message = str(payload.get("message", "")).strip()
    history = payload.get("history", [])
    language = str(payload.get("language", "en")).strip().lower()

    if not message:
        return jsonify({"error": "Message cannot be empty."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    try:
        result = chat_with_assistant(message=message, history=history, language=language)
        return jsonify(result), 200
    except GeminiServiceError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        return jsonify({"error": f"Chat request failed: {str(exc)}"}), 500


@ai_bp.route("/chat/stream", methods=["POST"])
@require_auth
def chat_stream():
    """Stream multilingual farmer chatbot responses over Server-Sent Events."""
    payload = request.get_json(silent=True) or {}
    message = str(payload.get("message", "")).strip()
    history = payload.get("history", [])
    language = str(payload.get("language", "en")).strip().lower()

    if not message:
        return jsonify({"error": "Message cannot be empty."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    return _sse_response(
        stream_chat_with_assistant(message=message, history=history, language=language)
    )


@ai_bp.route("/crop-recommendations", methods=["POST"])
@require_auth
def crop_recommendations():
    """Suggest suitable crops based on soil, location, season, and water availability."""
    payload = request.get_json(silent=True) or {}
    soil_type = str(payload.get("soilType", "")).strip()
    location = str(payload.get("location", "")).strip()
    season = str(payload.get("season", "")).strip()
    water_availability = str(payload.get("waterAvailability", "Moderate")).strip()
    available_land = payload.get("availableLand", 1)
    language = str(payload.get("language", "en")).strip().lower()

    if not soil_type or not season:
        return jsonify({"error": "Soil type and season are required."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    try:
        result = recommend_crops(
            soil_type=soil_type,
            location=location,
            season=season,
            water_availability=water_availability,
            available_land=available_land,
            language=language,
        )
        return jsonify(result), 200
    except GeminiServiceError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        return jsonify({"error": f"Failed to recommend crops: {str(exc)}"}), 500


@ai_bp.route("/market-assistant", methods=["POST"])
@require_auth
def market_assistant():
    """Answer market questions grounded strictly in marketplace listings & benchmark data."""
    payload = request.get_json(silent=True) or {}
    question = str(payload.get("question", "")).strip()
    client_listings = payload.get("listings", [])
    language = str(payload.get("language", "en")).strip().lower()

    if not question:
        return jsonify({"error": "Question cannot be empty."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    try:
        benchmarks = _load_reference_prices()
        firestore_listings = get_firestore_products()
        listings = firestore_listings if firestore_listings else client_listings
        result = ask_market_assistant(
            question=question,
            marketplace_listings=listings,
            benchmark_prices=benchmarks,
            language=language,
        )
        return jsonify(result), 200
    except GeminiServiceError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        return jsonify({"error": f"Market assistant request failed: {str(exc)}"}), 500


@ai_bp.route("/market-assistant/stream", methods=["POST"])
@require_auth
def market_assistant_stream():
    """Stream grounded market assistant responses over Server-Sent Events."""
    payload = request.get_json(silent=True) or {}
    question = str(payload.get("question", "")).strip()
    client_listings = payload.get("listings", [])
    language = str(payload.get("language", "en")).strip().lower()

    if not question:
        return jsonify({"error": "Question cannot be empty."}), 400
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    try:
        benchmarks = _load_reference_prices()
        firestore_listings = get_firestore_products()
        listings = firestore_listings if firestore_listings else client_listings
    except Exception as exc:
        return jsonify({"error": f"Market assistant request failed: {str(exc)}"}), 500

    return _sse_response(
        stream_market_assistant(
            question=question,
            marketplace_listings=listings,
            benchmark_prices=benchmarks,
            language=language,
        )
    )
