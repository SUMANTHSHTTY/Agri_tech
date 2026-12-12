"""Health-check endpoint to verify the Flask server is running."""

from flask import Blueprint, jsonify

from services.firebase_service import is_firebase_configured
from services.gemini_service import is_gemini_configured

health_bp = Blueprint("health", __name__)


@health_bp.route("/api/health", methods=["GET"])
def health_check():
    """Return a JSON status response including integration readiness flags."""
    return jsonify(
        {
            "status": "ok",
            "service": "AgriConnect AI Backend",
            "message": "Flask server is running properly.",
            "firebaseConfigured": is_firebase_configured(),
            "geminiConfigured": is_gemini_configured(),
        }
    ), 200
