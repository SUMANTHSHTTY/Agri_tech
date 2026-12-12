"""Google Gemini AI integration with multilingual demo fallback when GEMINI_API_KEY is unset."""

import json
import re
import threading
from config import Config

try:
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types as genai_types
    _GENAI_AVAILABLE = True
except ImportError:
    genai = None
    genai_errors = None
    genai_types = None
    _GENAI_AVAILABLE = False

SUPPORTED_LANGUAGES = {
    "en": "English",
    "kn": "Kannada (ಕನ್ನಡ)",
    "hi": "Hindi (हिन्दी)",
    "te": "Telugu (తెలుగు)",
}

_DETAIL_PATTERNS = re.compile(
    r"\b(detail|detailed|details|in-depth|in depth|step[\s-]by[\s-]step|thorough|elaborate|"
    r"complete guide|full guide|full plan|comprehensive|explain fully|everything about)\b|"
    r"(ವಿವರವಾಗಿ|विस्तार से|వివరంగా)",
    re.IGNORECASE,
)

_client_lock = threading.Lock()
_cached_client = None
_cached_api_key = None


class GeminiServiceError(Exception):
    """Structured error raised when Gemini API requests fail or time out."""

    def __init__(self, message, status_code=502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def is_gemini_configured():
    """Return True if a Gemini API key is configured in backend/.env."""
    return bool(Config.GEMINI_API_KEY)


def get_gemini_status():
    """Return safe diagnostics about Gemini SDK readiness without exposing the key."""
    return {
        "configured": is_gemini_configured(),
        "sdkAvailable": _GENAI_AVAILABLE,
        "model": Config.GEMINI_MODEL,
        "fallbackModel": Config.GEMINI_FALLBACK_MODEL,
    }


def _get_language_name(code):
    return SUPPORTED_LANGUAGES.get(code, "English")


def _wants_detailed_response(text):
    """Return True only when the user explicitly requests a detailed/step-by-step response."""
    return bool(text and _DETAIL_PATTERNS.search(text))


def _format_recent_history(history, max_turns=4, max_chars=300):
    """Keep only the most recent non-welcome turns, truncated to control prompt size."""
    filtered = []
    for item in history or []:
        if not isinstance(item, dict):
            continue
        if item.get("id") == "welcome":
            continue
        text = str(item.get("text", "")).strip()
        if not text:
            continue
        role_label = "Farmer" if item.get("sender") == "user" else "Advisor"
        if len(text) > max_chars:
            text = text[:max_chars].rstrip() + "..."
        filtered.append(f"{role_label}: {text}")
    return "\n".join(filtered[-max_turns:])


def _extract_json(text):
    """Parse JSON from Gemini output, handling code fences or single-item arrays."""
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    parsed = json.loads(cleaned)
    if isinstance(parsed, list):
        for item in parsed:
            if isinstance(item, dict):
                return item
        raise ValueError("Expected JSON object from AI response.")
    if not isinstance(parsed, dict):
        raise ValueError("Expected JSON object from AI response.")
    return parsed


def reset_gemini_client():
    """Reset the cached Gemini client (e.g., if API key configuration changes)."""
    global _cached_client, _cached_api_key
    with _client_lock:
        _cached_client = None
        _cached_api_key = None


def _get_client():
    """Return a thread-safe cached Gemini client reusing underlying HTTP connections."""
    global _cached_client, _cached_api_key
    if not _GENAI_AVAILABLE:
        raise GeminiServiceError("Google GenAI SDK is not installed on the server.", 500)

    api_key = Config.GEMINI_API_KEY
    if _cached_client is not None and _cached_api_key == api_key:
        return _cached_client

    with _client_lock:
        if _cached_client is None or _cached_api_key != api_key:
            http_options = genai_types.HttpOptions(
                timeout=Config.GEMINI_TIMEOUT_MS,
                retry_options=genai_types.HttpRetryOptions(
                    attempts=2,
                    initial_delay=0.35,
                    max_delay=1.5,
                    http_status_codes=[408, 500, 502, 503, 504],
                ),
            )
            _cached_client = genai.Client(api_key=api_key, http_options=http_options)
            _cached_api_key = api_key
        return _cached_client


def _candidate_models():
    """Return primary model followed by distinct fallback model if configured."""
    models = [Config.GEMINI_MODEL]
    fallback = getattr(Config, "GEMINI_FALLBACK_MODEL", "")
    if fallback and fallback not in models:
        models.append(fallback)
    return models


def _is_retryable_with_fallback(exc):
    """Return True if switching to the fallback Flash model can recover from the error."""
    if genai_errors and isinstance(exc, genai_errors.APIError):
        return exc.code in (404, 429, 500, 502, 503, 504)
    msg = str(exc).lower()
    return "timeout" in msg or "timed out" in msg or "429" in msg or "503" in msg


def _map_gemini_exception(exc):
    """Convert raw SDK/network exceptions into clean HTTP status codes and user messages."""
    if isinstance(exc, GeminiServiceError):
        return exc
    if genai_errors and isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", 502) or 502
        if code == 429:
            return GeminiServiceError(
                "AI service rate limit reached. Please wait a moment and try again.",
                429,
            )
        if code in (408, 504):
            return GeminiServiceError("AI request timed out. Please try again.", 504)
        if code == 503:
            return GeminiServiceError(
                "AI service is temporarily busy. Please try again shortly.",
                503,
            )
        return GeminiServiceError(
            f"AI service returned an error (HTTP {code}). Please try again.",
            502,
        )

    msg = str(exc).lower()
    if "timeout" in msg or "timed out" in msg:
        return GeminiServiceError("AI request timed out. Please try again.", 504)
    return GeminiServiceError(f"AI request failed: {str(exc)}", 502)


def _generate_content_with_fallback(contents, config):
    """Invoke generate_content using the cached client with fast fallback on transient errors."""
    client = _get_client()
    models = _candidate_models()
    last_exc = None

    for idx, model_name in enumerate(models):
        try:
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            if idx + 1 < len(models) and _is_retryable_with_fallback(exc):
                continue
            raise _map_gemini_exception(exc) from exc

    raise _map_gemini_exception(last_exc)


def _generate_stream_with_fallback(contents, config):
    """Stream chunks from Gemini, falling back to the backup Flash model if failure occurs before first token."""
    client = _get_client()
    models = _candidate_models()
    last_exc = None

    for idx, model_name in enumerate(models):
        emitted_any = False
        try:
            for chunk in client.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=config,
            ):
                text = getattr(chunk, "text", None)
                if text:
                    emitted_any = True
                    yield text
            return
        except Exception as exc:
            last_exc = exc
            if not emitted_any and idx + 1 < len(models) and _is_retryable_with_fallback(exc):
                continue
            raise _map_gemini_exception(exc) from exc

    if last_exc is not None:
        raise _map_gemini_exception(last_exc)


def detect_crop_disease(image_bytes, mime_type, crop_name="", language="en"):
    """Analyze a crop leaf image and return structured disease diagnosis and expert warning."""
    lang_name = _get_language_name(language)

    if not is_gemini_configured():
        return _demo_disease_response(crop_name, language)

    crop_hint = f"Farmer's stated crop: {crop_name}. " if crop_name else ""
    prompt = (
        f"You are an agricultural plant pathologist helping small-scale farmers. "
        f"{crop_hint}Analyze the uploaded crop photo concisely. Keep each list item to 1 short sentence "
        f"(2 to 3 items per list). Set uncertain=true if blurry, non-plant, or ambiguous, and include a brief "
        f"uncertainty_note advising verification by a local agriculture officer or KVK. "
        f"Write all descriptive values strictly in {lang_name} using simple farmer-friendly wording."
    )

    disease_schema = genai_types.Schema(
        type=genai_types.Type.OBJECT,
        properties={
            "is_plant_leaf": genai_types.Schema(type=genai_types.Type.BOOLEAN),
            "disease_name": genai_types.Schema(type=genai_types.Type.STRING),
            "severity": genai_types.Schema(type=genai_types.Type.STRING),
            "confidence": genai_types.Schema(type=genai_types.Type.STRING),
            "uncertain": genai_types.Schema(type=genai_types.Type.BOOLEAN),
            "uncertainty_note": genai_types.Schema(type=genai_types.Type.STRING),
            "symptoms": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
            "organic_treatment": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
            "chemical_treatment": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
            "prevention": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
        },
        required=[
            "is_plant_leaf",
            "disease_name",
            "severity",
            "confidence",
            "uncertain",
            "uncertainty_note",
            "symptoms",
            "organic_treatment",
            "chemical_treatment",
            "prevention",
        ],
    )

    response = _generate_content_with_fallback(
        contents=[
            genai_types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            prompt,
        ],
        config=genai_types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=disease_schema,
            temperature=0.2,
            max_output_tokens=800,
            http_options=genai_types.HttpOptions(timeout=Config.GEMINI_VISION_TIMEOUT_MS),
        ),
    )
    result = _extract_json(response.text)
    result.setdefault("uncertain", False)
    result.setdefault(
        "uncertainty_note",
        "AI analysis is assistive only. Please confirm with a local agriculture officer before applying strong chemical sprays.",
    )
    result["mode"] = "gemini"
    result["language"] = language
    return result


def get_fertilizer_advice(crop, soil_type, growth_stage, area_acres, language="en"):
    """Generate a tailored fertilizer recommendation and application schedule."""
    lang_name = _get_language_name(language)

    if not is_gemini_configured():
        return _demo_fertilizer_response(crop, soil_type, growth_stage, area_acres, language)

    prompt = (
        f"You are an Indian agronomist advising a small-scale farmer.\n"
        f"Crop: {crop} | Soil: {soil_type} | Stage: {growth_stage} | Area: {area_acres} acres.\n"
        f"Keep each point concise and practical (1 short sentence per item, 2 to 3 items per list). "
        f"Write all values strictly in {lang_name}."
    )

    fertilizer_schema = genai_types.Schema(
        type=genai_types.Type.OBJECT,
        properties={
            "recommended_npk": genai_types.Schema(type=genai_types.Type.STRING),
            "dosage_summary": genai_types.Schema(type=genai_types.Type.STRING),
            "schedule": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
            "organic_alternatives": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
            "precautions": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
        },
        required=["recommended_npk", "dosage_summary", "schedule", "organic_alternatives", "precautions"],
    )

    response = _generate_content_with_fallback(
        contents=prompt,
        config=genai_types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=fertilizer_schema,
            temperature=0.2,
            max_output_tokens=700,
        ),
    )
    result = _extract_json(response.text)
    result["mode"] = "gemini"
    result["language"] = language
    return result


def _build_chat_request(message, history, language):
    """Build concise system instruction, prompt, and token budget for chat."""
    lang_name = _get_language_name(language)
    detailed = _wants_detailed_response(message)
    history_block = _format_recent_history(history, max_turns=4, max_chars=300)

    length_guidance = (
        "Provide a clear, structured, detailed step-by-step guide since the farmer asked for details."
        if detailed
        else "Keep your answer concise and practical: 3 to 5 short bullet points or 3 to 4 brief sentences (under 120 words). Offer to share more details if needed."
    )

    system_instruction = (
        f"You are AgriConnect AI, a practical agricultural advisor for small-scale farmers in India. "
        f"Help with crops, fertilizer, irrigation, pests, and organic farming. "
        f"{length_guidance} "
        f"Always reply strictly in {lang_name} using simple farmer-friendly wording."
    )
    full_prompt = f"Recent conversation:\n{history_block}\nFarmer: {message}\nAdvisor:" if history_block else message

    config = genai_types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=0.4,
        max_output_tokens=1100 if detailed else 420,
    )
    return full_prompt, config


def chat_with_assistant(message, history=None, language="en"):
    """Answer agricultural questions covering crops, fertilizer, irrigation, and seasonal guidance."""
    if not is_gemini_configured():
        return {
            "reply": _demo_chat_reply(message, language),
            "language": language,
            "mode": "demo",
        }

    full_prompt, config = _build_chat_request(message, history, language)
    response = _generate_content_with_fallback(contents=full_prompt, config=config)
    return {
        "reply": (response.text or "").strip(),
        "language": language,
        "mode": "gemini",
    }


def stream_chat_with_assistant(message, history=None, language="en"):
    """Yield incremental chat response chunks for Server-Sent Events streaming."""
    if not is_gemini_configured():
        yield {"chunk": _demo_chat_reply(message, language)}
        yield {"done": True, "language": language, "mode": "demo"}
        return

    full_prompt, config = _build_chat_request(message, history, language)
    for text_chunk in _generate_stream_with_fallback(contents=full_prompt, config=config):
        yield {"chunk": text_chunk}
    yield {"done": True, "language": language, "mode": "gemini"}


def recommend_crops(
    soil_type,
    location,
    season,
    water_availability="Moderate",
    available_land=1,
    language="en",
):
    """Suggest suitable crops based on soil type, location, available land, season, and water."""
    lang_name = _get_language_name(language)

    if not is_gemini_configured():
        return _demo_crop_recommendations(
            soil_type, location, season, water_availability, available_land, language
        )

    prompt = (
        f"You are an Indian agronomist recommending crops for a small-scale farmer.\n"
        f"Location: {location} | Soil: {soil_type} | Land: {available_land} acres | "
        f"Season: {season} | Water: {water_availability}.\n"
        f"Suggest 3 suitable crops with concise, practical 1-sentence tips per field and 2 to 3 short seasonal_tips. "
        f"Write all descriptive text strictly in {lang_name}."
    )

    rec_item_schema = genai_types.Schema(
        type=genai_types.Type.OBJECT,
        properties={
            "crop_name": genai_types.Schema(type=genai_types.Type.STRING),
            "suitability_reason": genai_types.Schema(type=genai_types.Type.STRING),
            "growing_duration": genai_types.Schema(type=genai_types.Type.STRING),
            "water_need": genai_types.Schema(type=genai_types.Type.STRING),
            "fertilizer_tip": genai_types.Schema(type=genai_types.Type.STRING),
            "land_allocation_tip": genai_types.Schema(type=genai_types.Type.STRING),
        },
        required=[
            "crop_name",
            "suitability_reason",
            "growing_duration",
            "water_need",
            "fertilizer_tip",
            "land_allocation_tip",
        ],
    )

    crop_schema = genai_types.Schema(
        type=genai_types.Type.OBJECT,
        properties={
            "summary": genai_types.Schema(type=genai_types.Type.STRING),
            "recommendations": genai_types.Schema(type=genai_types.Type.ARRAY, items=rec_item_schema),
            "seasonal_tips": genai_types.Schema(type=genai_types.Type.ARRAY, items=genai_types.Schema(type=genai_types.Type.STRING)),
        },
        required=["summary", "recommendations", "seasonal_tips"],
    )

    response = _generate_content_with_fallback(
        contents=prompt,
        config=genai_types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=crop_schema,
            temperature=0.3,
            max_output_tokens=950,
        ),
    )
    result = _extract_json(response.text)
    result["mode"] = "gemini"
    result["language"] = language
    return result


def _build_market_request(question, marketplace_listings, benchmark_prices, language):
    """Build compact grounded market context and token budget."""
    lang_name = _get_language_name(language)
    detailed = _wants_detailed_response(question)

    q_lower = (question or "").lower()
    all_listings = [
        {
            "cropName": item.get("cropName"),
            "pricePerKg": item.get("pricePerKg"),
            "quantityKg": item.get("quantityKg"),
            "location": item.get("location"),
            "farmerName": item.get("farmerName"),
        }
        for item in (marketplace_listings or [])
        if isinstance(item, dict)
    ]
    matched_listings = [
        item for item in all_listings
        if item.get("cropName") and str(item["cropName"]).lower() in q_lower
    ]
    compact_listings = (matched_listings or all_listings)[:15]

    matched_benchmarks = [
        b for b in (benchmark_prices or [])
        if b.get("crop") and str(b["crop"]).lower() in q_lower
    ]
    compact_benchmarks = matched_benchmarks if matched_benchmarks else (benchmark_prices or [])

    grounded_context = {
        "listings": compact_listings,
        "benchmarks": compact_benchmarks,
    }

    length_guidance = (
        "Provide a clear, detailed comparison using the provided platform data."
        if detailed
        else "Keep your answer concise (3 to 4 brief bullet points or under 110 words)."
    )

    system_instruction = (
        f"You are AgriConnect Market Assistant helping farmers understand crop pricing and selling tips "
        f"based ONLY on the provided platform JSON data. "
        f"CRITICAL RULE: NEVER invent or fabricate live market prices or external mandi quotes. "
        f"Only cite prices present in the JSON data. If external rates are requested and missing, say so clearly. "
        f"{length_guidance} Respond strictly in {lang_name}."
    )

    prompt = (
        f"Platform Data (JSON): {json.dumps(grounded_context, ensure_ascii=False, separators=(',', ':'))}\n"
        f"Question: {question}"
    )
    config = genai_types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=0.3,
        max_output_tokens=900 if detailed else 420,
    )
    return prompt, config


def ask_market_assistant(question, marketplace_listings, benchmark_prices, language="en"):
    """Provide market insights strictly grounded in provided listings and benchmark data."""
    if not is_gemini_configured():
        return _demo_market_assistant(question, marketplace_listings, benchmark_prices, language)

    prompt, config = _build_market_request(question, marketplace_listings, benchmark_prices, language)
    response = _generate_content_with_fallback(contents=prompt, config=config)
    return {
        "reply": (response.text or "").strip(),
        "language": language,
        "mode": "gemini",
    }


def stream_market_assistant(question, marketplace_listings, benchmark_prices, language="en"):
    """Stream grounded market assistant responses as incremental chunks."""
    if not is_gemini_configured():
        demo = _demo_market_assistant(question, marketplace_listings, benchmark_prices, language)
        yield {"chunk": demo["reply"]}
        yield {"done": True, "language": language, "mode": "demo"}
        return

    prompt, config = _build_market_request(question, marketplace_listings, benchmark_prices, language)
    for text_chunk in _generate_stream_with_fallback(contents=prompt, config=config):
        yield {"chunk": text_chunk}
    yield {"done": True, "language": language, "mode": "gemini"}


def _demo_disease_response(crop_name, language):
    crop_label = crop_name.strip() or "Crop"
    responses = {
        "kn": {
            "is_plant_leaf": True,
            "disease_name": f"{crop_label} ಎಲೆ ಚುಕ್ಕೆ ರೋಗ (Early Leaf Spot - Demo)",
            "severity": "Medium",
            "confidence": "78% (Demo)",
            "uncertain": True,
            "uncertainty_note": "ಇದು AI ಆಧಾರಿತ ಪ್ರಾಥಮಿಕ ಸೂಚನೆ ಮಾತ್ರ. ನಿಖರ ದೃಢೀಕರಣಕ್ಕಾಗಿ ದಯವಿಟ್ಟು ಸಮೀಪದ ಕೃಷಿ ಅಧಿಕಾರಿ ಅಥವಾ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ತಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
            "symptoms": [
                "ಎಲೆಗಳ ಮೇಲೆ ಕಂದು ಅಥವಾ ಕಪ್ಪು ಬಣ್ಣದ ವೃತ್ತಾಕಾರದ ಚುಕ್ಕೆಗಳು.",
                "ಚುಕ್ಕೆಗಳ ಸುತ್ತ ಹಳದಿ ಬಣ್ಣದ ವಲಯ ಕಾಣಿಸಬಹುದು.",
            ],
            "organic_treatment": [
                "ಪ್ರತಿ ಲೀಟರ್ ನೀರಿಗೆ 5 ಮಿ.ಲೀ. ಬೇವಿನ ಎಣ್ಣೆ (Neem Oil) ಬೆರೆಸಿ ಸಿಂಪಡಿಸಿ.",
                "ರೋಗಪೀಡಿತ ಎಲೆಗಳನ್ನು ಕಿತ್ತು ನಾಶಪಡಿಸಿ.",
            ],
            "chemical_treatment": [
                "ತಜ್ಞರ ಸಲಹೆಯಂತೆ ಮ್ಯಾಂಕೋಜೆಬ್ (Mancozeb 75% WP) ಪ್ರತಿ ಲೀಟರ್ ನೀರಿಗೆ 2 ಗ್ರಾಂ ಬೆರೆಸಿ ಸಿಂಪಡಿಸಿ.",
            ],
            "prevention": [
                "ಬೆಳೆಗಳ ನಡುವೆ ಗಾಳಿಯಾಡುವಂತೆ ಸರಿಯಾದ ಅಂತರ ಕಾಯ್ದುಕೊಳ್ಳಿ.",
                "ಬೆಳಗಿನ ಸಮಯದಲ್ಲಿ ನೀರು ಕೊಡಿ, ಎಲೆಗಳು ಒದ್ದೆಯಾಗಿರದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.",
            ],
        },
        "hi": {
            "is_plant_leaf": True,
            "disease_name": f"{crop_label} पत्ती धब्बा रोग (Early Leaf Spot - Demo)",
            "severity": "Medium",
            "confidence": "78% (Demo)",
            "uncertain": True,
            "uncertainty_note": "यह केवल AI आधारित प्रारंभिक अनुमान है। यदि लक्षण स्पष्ट नहीं हैं, तो किसी भी रसायन का छिड़काव करने से पहले स्थानीय कृषि विशेषज्ञ या KVK से जांच अवश्य कराएं।",
            "symptoms": [
                "पत्तियों पर भूरे या काले गोल धब्बे दिखाई देना।",
                "धब्बों के चारों ओर हल्का पीला घेरा बनना।",
            ],
            "organic_treatment": [
                "5 मिलीलीटर नीम का तेल प्रति लीटर पानी में मिलाकर छिड़काव करें।",
                "संक्रमित पत्तियों को तोड़कर खेत से दूर नष्ट करें।",
            ],
            "chemical_treatment": [
                "कृषि विशेषज्ञ की सलाह से मैंकोज़ेब (Mancozeb 75% WP) 2 ग्राम प्रति लीटर पानी में घोलकर छिड़कें।",
            ],
            "prevention": [
                "पौधों के बीच उचित दूरी रखें ताकि हवा का प्रवाह बना रहे।",
                "सुबह के समय सिंचाई करें ताकि पत्तियां रात भर गीली न रहें।",
            ],
        },
        "te": {
            "is_plant_leaf": True,
            "disease_name": f"{crop_label} ఆకు మచ్చ తెగులు (Early Leaf Spot - Demo)",
            "severity": "Medium",
            "confidence": "78% (Demo)",
            "uncertain": True,
            "uncertainty_note": "ఇది AI ఆధారిత ప్రాథమిక సూచన మాత్రమే. నిర్ధారణ కోసం దయచేసి సమీపంలోని వ్యవసాయ అధికారి లేదా KVK నిపుణులను సంప్రదించండి.",
            "symptoms": [
                "ఆకులపై గోధుమ లేదా నలుపు రంగు వృత్తాకార మచ్చలు.",
                "మచ్చల చుట్టూ పసుపు రంగు అంచు కనిపించవచ్చు.",
            ],
            "organic_treatment": [
                "లీటరు నీటికి 5 మి.లీ. వేప నూనె (Neem Oil) కలిపి పిచికారీ చేయండి.",
                "తెగులు సోకిన ఆకులను తీసి నాశనం చేయండి.",
            ],
            "chemical_treatment": [
                "నిపుణుల సూచనతో మాంకోజెబ్ (Mancozeb 75% WP) లీటరు నీటికి 2 గ్రాములు కలిపి పిచికారీ చేయండి.",
            ],
            "prevention": [
                "మొక్కల మధ్య గాలి ఆడేలా సరైన దూరం పాటించండి.",
                "ఉదయం పూట నీరు పెట్టడం ద్వారా ఆకులు రాత్రి తడిగా ఉండకుండా చూడండి.",
            ],
        },
    }
    default_en = {
        "is_plant_leaf": True,
        "disease_name": f"{crop_label} Early Leaf Spot (Demo Preview)",
        "severity": "Medium",
        "confidence": "78% (Demo)",
        "uncertain": True,
        "uncertainty_note": (
            "Visual leaf symptoms can overlap across fungal and nutrient issues. "
            "Please verify this preliminary result with a local agricultural officer or KVK expert before heavy treatment."
        ),
        "symptoms": [
            "Circular brown or dark spots appearing on older leaves.",
            "Slight yellow halo forming around the affected spots.",
        ],
        "organic_treatment": [
            "Spray cold-pressed Neem Oil (5 ml per liter of water) every 7 days.",
            "Prune and safely discard heavily infected lower leaves.",
        ],
        "chemical_treatment": [
            "If infection spreads, consult your agri-expert regarding Mancozeb 75% WP at 2 g per liter of water.",
        ],
        "prevention": [
            "Maintain good spacing between plants for airflow.",
            "Water at the root zone in the morning rather than overhead.",
        ],
    }
    data = responses.get(language, default_en)
    data["mode"] = "demo"
    data["language"] = language
    return data


def _demo_fertilizer_response(crop, soil_type, growth_stage, area_acres, language):
    responses = {
        "kn": {
            "recommended_npk": "NPK 19:19:19 ಮತ್ತು ಕಾಂಪೋಸ್ಟ್ ಗೊಬ್ಬರ (Demo)",
            "dosage_summary": f"{area_acres} ಎಕರೆ {crop} ಬೆಳೆಗೆ ({soil_type} ಮಣ್ಣು, {growth_stage} ಹಂತ): ಸುಮಾರು 25-30 ಕೆ.ಜಿ. ಸಮತೋಲಿತ NPK ಮತ್ತು ಸಾವಯವ ಗೊಬ್ಬರ ಬಳಸಿ.",
            "schedule": [
                "ಮೊದಲ ಹಂತ (ಬೇರು ಹಂತ): ನಾಟಿ ಸಮಯದಲ್ಲಿ ಎಕರೆಗೆ 2 ಟನ್ ಕೊಳೆತ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ನೀಡಿ.",
                "ಎರಡನೇ ಹಂತ (ಬೆಳವಣಿಗೆ ಹಂತ): 25-30 ದಿನಗಳ ನಂತರ ಮೇಲುಗೊಬ್ಬರವಾಗಿ NPK ನೀಡಿ.",
                "ಮೂರನೇ ಹಂತ (ಹೂವು/ಕಾಯಿ ಹಂತ): ಪೊಟ್ಯಾಶ್ ಮತ್ತು ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶಗಳನ್ನು ನೀಡಿ.",
            ],
            "organic_alternatives": [
                "ಎರೆಹುಳು ಗೊಬ್ಬರ (Vermicompost) ಮತ್ತು ಜೀವಾಮೃತ ಬಳಸಿ.",
                "ಬೇವಿನ ಹಿಂಡಿ (Neem cake) ಮಣ್ಣಿಗೆ ಸೇರಿಸಿ.",
            ],
            "precautions": [
                "ಗೊಬ್ಬರ ಹಾಕುವ ಮೊದಲು ಮಣ್ಣಿನಲ್ಲಿ ತೇವಾಂಶ ಇರುವಂತೆ ನೋಡಿಕೊಳ್ಳಿ.",
                "ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲಿನಲ್ಲಿ ಎಲೆಗಳಿಗೆ ಗೊಬ್ಬರ ಸಿಂಪಡಿಸಬೇಡಿ.",
            ],
        },
        "hi": {
            "recommended_npk": "NPK 19:19:19 और जैविक खाद (Demo)",
            "dosage_summary": f"{area_acres} एकड़ {crop} ({soil_type} मिट्टी, {growth_stage} अवस्था) के लिए लगभग 25-30 किग्रा संतुलित NPK और जैविक खाद की सिफारिश की जाती है।",
            "schedule": [
                "बेसल खुराक: बुवाई/रोपाई के समय अच्छी सड़ी गोबर की खाद डालें।",
                "वानस्पतिक अवस्था (25-30 दिन): संतुलित नाइट्रोजन और NPK का प्रयोग करें।",
                "फूल और फल की अवस्था: पोटाश और सूक्ष्म पोषक तत्वों का छिड़काव करें।",
            ],
            "organic_alternatives": [
                "वर्मीकम्पोस्ट और जीवामृत का उपयोग करें।",
                "नीम की खली मिट्टी में मिलाने से कीट नियंत्रण में मदद मिलती है।",
            ],
            "precautions": [
                "खाद डालने के समय मिट्टी में हल्की नमी होनी चाहिए।",
                "तेज धूप में पत्तियों पर छिड़काव न करें।",
            ],
        },
        "te": {
            "recommended_npk": "NPK 19:19:19 మరియు సేంద్రీయ ఎరువు (Demo)",
            "dosage_summary": f"{area_acres} ఎకరాల {crop} ({soil_type} నేల, {growth_stage} దశ) కోసం సుమారు 25-30 కిలోల సమతుల్య NPK మరియు సేంద్రీయ ఎరువులు సిఫార్సు చేయబడ్డాయి.",
            "schedule": [
                "మొదటి దశ: నాటే సమయంలో పశువుల ఎరువు వేయండి.",
                "రెండవ దశ (25-30 రోజులు): మొక్కల పెరుగుదలకు సమతుల్య NPK అందించండి.",
                "పూత మరియు కాయ దశ: పొటాష్ మరియు సూక్ష్మ పోషకాలను అందించండి.",
            ],
            "organic_alternatives": [
                "వర్మీ కంపోస్ట్ మరియు జీవామృతం ఉపయోగించండి.",
                "నేలలో వేప పిండి కలపండి.",
            ],
            "precautions": [
                "ఎరువు వేసే ముందు నేలలో తేమ ఉండేలా చూసుకోండి.",
                "మధ్యాహ్నం ఎండలో ఆకులపై పిచికారీ చేయవద్దు.",
            ],
        },
    }
    default_en = {
        "recommended_npk": "Balanced NPK 19:19:19 + Organic Compost (Demo)",
        "dosage_summary": (
            f"For {area_acres} acre(s) of {crop} in {soil_type} soil during the {growth_stage} stage, "
            f"apply ~25-30 kg balanced NPK split across watering cycles."
        ),
        "schedule": [
            "Basal Stage: Mix well-decomposed farmyard manure or vermicompost into the soil before planting.",
            "Vegetative Stage (25-30 days): Apply nitrogen-balanced NPK near the root zone.",
            "Flowering / Fruiting Stage: Supplement with Potassium (K) and micronutrients like Boron/Zinc.",
        ],
        "organic_alternatives": [
            "Vermicompost (1-2 tonnes per acre) to boost soil microbes.",
            "Jeevamrutham liquid bio-fertilizer every 15 days through drip or furrow irrigation.",
        ],
        "precautions": [
            "Ensure light soil moisture before applying granular fertilizers.",
            "Avoid foliar spraying during peak afternoon heat; spray early morning or late evening.",
        ],
    }
    data = responses.get(language, default_en)
    data["mode"] = "demo"
    data["language"] = language
    return data


def _demo_chat_reply(message, language):
    if language == "kn":
        return (
            f"ನಮಸ್ಕಾರ ರೈತ ಮಿತ್ರರೇ! ನಿಮ್ಮ ಪ್ರಶ್ನೆ (\"{message}\") ಸ್ವೀಕರಿಸಲಾಗಿದೆ. "
            "ಪ್ರಸ್ತುತ ಇದು ಡೆಮೊ ಉತ್ತರವಾಗಿದೆ (GEMINI_API_KEY ಸೇರಿಸಿದ ನಂತರ ನೇರ AI ಉತ್ತರ ಬರುತ್ತದೆ). "
            "ಸಾಮಾನ್ಯ ಸಲಹೆ: ಬೆಳೆಗಳಿಗೆ ಬೆಳಗಿನ ಸಮಯದಲ್ಲಿ ನೀರು ಕೊಡಿ, ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರೀಕ್ಷಿಸಿ ಮತ್ತು ಬೇವಿನ ಎಣ್ಣೆಯಿಂದ ಕೀಟ ನಿಯಂತ್ರಣ ಮಾಡಿ."
        )
    if language == "hi":
        return (
            f"नमस्ते किसान भाई! आपका प्रश्न (\"{message}\") प्राप्त हुआ। "
            "अभी यह डेमो मोड उत्तर है (GEMINI_API_KEY जोड़ने के बाद लाइव Gemini AI उत्तर देगा)। "
            "सुझाव: सिंचाई सुबह के समय करें, मिट्टी परीक्षण के अनुसार खाद डालें और जैविक कीट नियंत्रण के लिए नीम के तेल का उपयोग करें।"
        )
    if language == "te":
        return (
            f"నమస్కారం రైతు మిత్రమా! మీ ప్రశ్న (\"{message}\") అందింది. "
            "ప్రస్తుతం ఇది డెమో సమాధానం (GEMINI_API_KEY జోడించిన తర్వాత లైవ్ Gemini AI సమాధానం ఇస్తుంది). "
            "సూచన: ఉదయం వేళల్లో నీరు పెట్టండి, నేల పరీక్ష ఆధారంగా ఎరువులు వాడండి మరియు సేంద్రీయ నివారణకు వేప నూనెను ఉపయోగించండి."
        )
    return (
        f"Hello! I received your question: \"{message}\". "
        "This is a demo preview response (add GEMINI_API_KEY in backend/.env for live Gemini AI answers). "
        "Practical guidance: Water crops early in the morning to reduce evaporation, apply organic compost before sowing, "
        "and inspect leaf undersides weekly for early pest signs."
    )


def _demo_crop_recommendations(
    soil_type, location, season, water_availability, available_land, language
):
    loc = location.strip() or "your region"
    if language == "kn":
        return {
            "summary": f"{loc} ಪ್ರದೇಶದ {available_land} ಎಕರೆ {soil_type} ಮಣ್ಣು ಮತ್ತು {season} ಹಂಗಾಮಿಗೆ ({water_availability} ನೀರು) ಸೂಕ್ತವಾದ ಬೆಳೆಗಳು (Demo):",
            "recommendations": [
                {
                    "crop_name": "ಟೊಮೆಟೊ (Tomato)",
                    "suitability_reason": f"{soil_type} ಮಣ್ಣಿನಲ್ಲಿ ಉತ್ತಮವಾಗಿ ಬೆಳೆಯುತ್ತದೆ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಬೇಡಿಕೆ ಹೆಚ್ಚು.",
                    "growing_duration": "65-80 ದಿನಗಳು",
                    "water_need": "ಮಧ್ಯಮ (ಹನಿ ನೀರಾವರಿ ಉತ್ತಮ)",
                    "fertilizer_tip": "ನಾಟಿ ಸಮಯದಲ್ಲಿ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಮತ್ತು 30 ದಿನಗಳ ನಂತರ NPK ನೀಡಿ.",
                    "land_allocation_tip": f"ನಿಮ್ಮ {available_land} ಎಕರೆಯ ಅರ್ಧದಷ್ಟು ಭಾಗದಲ್ಲಿ ಹಂತ ಹಂತವಾಗಿ ನಾಟಿ ಮಾಡಿ.",
                },
                {
                    "crop_name": "ಶೇಂಗಾ (Groundnut)",
                    "suitability_reason": "ಕಡಿಮೆ ಮತ್ತು ಮಧ್ಯಮ ನೀರಿನಲ್ಲಿಯೂ ಸ್ಥಿರ ಇಳುವರಿ ನೀಡುತ್ತದೆ.",
                    "growing_duration": "100-115 ದಿನಗಳು",
                    "water_need": "ಕಡಿಮೆ-ಮಧ್ಯಮ",
                    "fertilizer_tip": "ಜಿಪ್ಸಮ್ ಮತ್ತು ರಂಜಕಯುಕ್ತ ಗೊಬ್ಬರ ಹೂವು ಬಿಡುವ ಸಮಯದಲ್ಲಿ ನೀಡಿ.",
                    "land_allocation_tip": "ಬೆಳೆ ಆವರ್ತನಕ್ಕಾಗಿ ಉಳಿದ ಜಮೀನಿನಲ್ಲಿ ಬೆಳೆಯಬಹುದು.",
                },
                {
                    "crop_name": "ಹಸಿರು ಮೆಣಸಿನಕಾಯಿ (Green Chilli)",
                    "suitability_reason": f"{season} ಹಂಗಾಮಿನಲ್ಲಿ ಸ್ಥಳೀಯ ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಉತ್ತಮ ಬೆಲೆ ಸಿಗುತ್ತದೆ.",
                    "growing_duration": "75-90 ದಿನಗಳು",
                    "water_need": "ಮಧ್ಯಮ",
                    "fertilizer_tip": "ಸಾವಯವ ಕಾಂಪೋಸ್ಟ್ ಮತ್ತು ಬೇವಿನ ಹಿಂಡಿ ಬಳಸಿ.",
                    "land_allocation_tip": "ಸಣ್ಣ ಪ್ಲಾಟ್‌ಗಳಲ್ಲಿಯೂ ಉತ್ತಮ ಆದಾಯ ನೀಡುತ್ತದೆ.",
                },
            ],
            "seasonal_tips": [
                "ಬಿತ್ತನೆಗೆ ಮೊದಲು ಮಣ್ಣು ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ.",
                "ಬೆಳೆ ಆವರ್ತನ (Crop Rotation) ಪಾಲಿಸುವುದರಿಂದ ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ಹೆಚ್ಚುತ್ತದೆ.",
            ],
            "mode": "demo",
            "language": language,
        }

    return {
        "summary": (
            f"Recommended crops for {available_land} acre(s) of {soil_type} soil in {loc} "
            f"during {season} season with {water_availability} water availability (Demo Preview):"
        ),
        "recommendations": [
            {
                "crop_name": "Tomato",
                "suitability_reason": f"Adapts well to {soil_type} soil with strong direct buyer demand.",
                "growing_duration": "65-80 days to first harvest",
                "water_need": "Moderate (Drip irrigation recommended)",
                "fertilizer_tip": "Apply farmyard manure at planting and balanced NPK at flowering.",
                "land_allocation_tip": f"Stagger planting across sections of your {available_land} acre(s) for steady weekly harvest.",
            },
            {
                "crop_name": "Groundnut",
                "suitability_reason": "Resilient legume that enriches soil nitrogen and tolerates moderate water.",
                "growing_duration": "100-115 days",
                "water_need": "Low to Moderate",
                "fertilizer_tip": "Supplement with Gypsum during pegging stage for fuller pods.",
                "land_allocation_tip": "Ideal as a main or intercrop block to improve soil fertility.",
            },
            {
                "crop_name": "Green Chilli",
                "suitability_reason": f"High value per kg in {season} local markets with steady turnover.",
                "growing_duration": "75-90 days",
                "water_need": "Moderate",
                "fertilizer_tip": "Combine vermicompost with neem cake to protect roots.",
                "land_allocation_tip": "Performs well even on compact 0.5–1 acre plots with raised beds.",
            },
        ],
        "seasonal_tips": [
            "Test soil pH and organic carbon before sowing.",
            "Practice crop rotation with pulses to maintain soil fertility naturally.",
        ],
        "mode": "demo",
        "language": language,
    }


def _demo_market_assistant(question, marketplace_listings, benchmark_prices, language):
    q_lower = question.lower()
    matched_benchmarks = [
        b for b in (benchmark_prices or [])
        if b.get("crop", "").lower() in q_lower
    ]
    matched_listings = [
        l for l in (marketplace_listings or [])
        if str(l.get("cropName", "")).lower() in q_lower
    ]

    if matched_benchmarks or matched_listings:
        lines = []
        for b in matched_benchmarks:
            lines.append(
                f"• Reference ({b['crop']} at {b['market']}): ₹{b['mandiMin']}–₹{b['mandiMax']}/kg "
                f"(Modal: ₹{b['mandiModal']}/kg, trend: {b['trend']})."
            )
        for l in matched_listings[:4]:
            lines.append(
                f"• Marketplace listing: {l.get('cropName')} by {l.get('farmerName')} in "
                f"{l.get('location')} at ₹{l.get('pricePerKg')}/kg ({l.get('quantityKg')} kg available)."
            )
        summary_en = (
            "Based strictly on current AgriConnect marketplace listings and reference benchmarks:\n"
            + "\n".join(lines)
            + "\n\nTip: Pricing slightly below or near the mandi modal rate attracts direct bulk buyers faster."
        )
    else:
        available_crops = sorted({b.get("crop") for b in (benchmark_prices or []) if b.get("crop")})
        summary_en = (
            "I do not invent live market prices outside the platform data. "
            f"Currently available reference crops on AgriConnect are: {', '.join(available_crops)}. "
            "Ask about one of those crops (e.g., 'Compare Tomato prices' or 'How is Onion priced?') to see exact data."
        )

    if language == "kn":
        reply = (
            f"ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ (ಲಭ್ಯವಿರುವ ದತ್ತಾಂಶದ ಆಧಾರದ ಮೇಲೆ):\n{summary_en}"
        )
    elif language == "hi":
        reply = f"उपलब्ध मार्केट डेटा के आधार पर जानकारी:\n{summary_en}"
    elif language == "te":
        reply = f"అందుబాటులో ఉన్న మార్కెట్ డేటా ఆధారంగా సమాచారం:\n{summary_en}"
    else:
        reply = summary_en

    return {
        "reply": reply,
        "language": language,
        "mode": "demo",
    }
