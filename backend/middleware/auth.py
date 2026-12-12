"""Middleware decorator to protect Flask endpoints with Firebase ID token verification."""

from functools import wraps
from flask import jsonify, request

from services.firebase_service import verify_id_token


def require_auth(view_func):
    """Require a valid Bearer token in the Authorization header."""

    @wraps(view_func)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid Authorization header."}), 401

        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            return jsonify({"error": "Authentication token is empty."}), 401

        try:
            request.user = verify_id_token(token)
        except Exception as exc:
            return jsonify({"error": f"Unauthorized: {str(exc)}"}), 401

        return view_func(*args, **kwargs)

    return decorated
