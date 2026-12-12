"""Application configuration loaded from environment variables."""

import os
from dotenv import load_dotenv

# Load variables from backend/.env into os.environ
load_dotenv()


class Config:
    """Central configuration class for the Flask backend."""

    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads", "products")
    MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB max image upload

    PORT = int(os.getenv("PORT", 5000))
    DEBUG = os.getenv("FLASK_DEBUG", "False").lower() == "true"
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite").strip()
    GEMINI_TIMEOUT_MS = int(os.getenv("GEMINI_TIMEOUT_MS", 15000))
    GEMINI_VISION_TIMEOUT_MS = int(os.getenv("GEMINI_VISION_TIMEOUT_MS", 25000))
    FIREBASE_SERVICE_ACCOUNT_PATH = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()
    FIREBASE_SERVICE_ACCOUNT_JSON = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
