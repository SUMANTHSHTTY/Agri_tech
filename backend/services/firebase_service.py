"""Firebase Admin SDK integration with safe demo fallback when keys are not configured."""

import json
import os

from config import Config

_firebase_app = None
_firestore_client = None
_initialized = False


def _init_firebase():
    """Initialize Firebase Admin SDK once if credentials exist."""
    global _firebase_app, _firestore_client, _initialized
    if _initialized:
        return

    _initialized = True
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        cred = None

        # Option 1: Raw JSON string in environment variable (recommended for Render deployment)
        if Config.FIREBASE_SERVICE_ACCOUNT_JSON:
            service_info = json.loads(Config.FIREBASE_SERVICE_ACCOUNT_JSON)
            cred = credentials.Certificate(service_info)

        # Option 2: Local serviceAccountKey.json file path
        elif Config.FIREBASE_SERVICE_ACCOUNT_PATH:
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            key_path = Config.FIREBASE_SERVICE_ACCOUNT_PATH
            if not os.path.isabs(key_path):
                key_path = os.path.join(base_dir, key_path)

            if os.path.exists(key_path):
                cred = credentials.Certificate(key_path)

        if cred is not None:
            _firebase_app = firebase_admin.initialize_app(cred)
            _firestore_client = firestore.client()
    except Exception as exc:
        print(f"[Firebase] Running in demo auth mode (Firebase Admin not initialized: {exc})")
        _firebase_app = None
        _firestore_client = None


def is_firebase_configured():
    """Return True if Firebase Admin SDK is initialized and ready."""
    _init_firebase()
    return _firebase_app is not None


def verify_id_token(token):
    """Verify a Firebase ID token, or accept a local demo token when Firebase is not configured.

    Demo tokens use the format: ``demo-token:<uid>:<role>:<name>``
    """
    _init_firebase()

    if _firebase_app is not None:
        from firebase_admin import auth

        decoded = auth.verify_id_token(token)
        return {
            "uid": decoded.get("uid"),
            "email": decoded.get("email", ""),
            "mode": "firebase",
        }

    # Demo mode fallback (active only when Firebase credentials are not configured yet)
    if token.startswith("demo-token:"):
        parts = token.split(":", 3)
        uid = parts[1] if len(parts) > 1 and parts[1] else "demo-user"
        role = parts[2] if len(parts) > 2 and parts[2] else "farmer"
        name = parts[3] if len(parts) > 3 and parts[3] else "Demo User"
        return {
            "uid": uid,
            "role": role,
            "name": name,
            "mode": "demo",
        }

    raise ValueError("Invalid authentication token.")


def get_firestore_products(crop_query=None):
    """Fetch crop listings from Firestore if configured, otherwise return an empty list."""
    _init_firebase()
    if _firestore_client is None:
        return []

    docs = _firestore_client.collection("products").stream()
    items = []
    for doc in docs:
        data = doc.to_dict() or {}
        data["id"] = doc.id
        if crop_query:
            crop_name = str(data.get("cropName", "")).lower()
            if crop_query.lower() not in crop_name:
                continue
        items.append(data)
    return items
