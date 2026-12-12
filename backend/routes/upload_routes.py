"""Secure product image upload and serving endpoints."""

import io
import os
import uuid
from flask import Blueprint, jsonify, request, send_from_directory
from PIL import Image
from werkzeug.utils import secure_filename

from config import Config
from middleware.auth import require_auth

upload_bp = Blueprint("uploads", __name__, url_prefix="/api")

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


def _get_extension(filename):
    if "." not in filename:
        return ""
    return filename.rsplit(".", 1)[1].lower()


@upload_bp.route("/products/upload-image", methods=["POST"])
@require_auth
def upload_product_image():
    """Validate, sanitize, and securely store an uploaded crop product photograph."""
    if "image" not in request.files:
        return jsonify({"error": "No image file provided."}), 400

    image_file = request.files["image"]
    if not image_file or image_file.filename == "":
        return jsonify({"error": "No image file selected."}), 400

    original_name = secure_filename(image_file.filename)
    ext = _get_extension(original_name)
    mime_type = (image_file.mimetype or "").lower()

    if ext not in ALLOWED_EXTENSIONS or mime_type not in ALLOWED_MIME_TYPES:
        return jsonify(
            {"error": "Unsupported file type. Allowed formats: JPG, JPEG, PNG, and WebP."}
        ), 400

    raw_bytes = image_file.read()
    if len(raw_bytes) == 0:
        return jsonify({"error": "Uploaded image file is empty."}), 400

    if len(raw_bytes) > Config.MAX_IMAGE_SIZE_BYTES:
        return jsonify({"error": "Image size exceeds the 5 MB limit."}), 400

    try:
        # Verify image integrity and strip any hidden metadata by re-encoding
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()

        with Image.open(io.BytesIO(raw_bytes)) as img:
            if ext in ("jpg", "jpeg") and img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            elif ext in ("png", "webp") and img.mode == "P":
                img = img.convert("RGBA")

            img.thumbnail((1200, 1200))
            os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
            unique_name = f"{uuid.uuid4().hex}.{ext}"
            save_path = os.path.join(Config.UPLOAD_FOLDER, unique_name)

            save_format = "JPEG" if ext in ("jpg", "jpeg") else ext.upper()
            img.save(save_path, format=save_format, quality=88)

        relative_path = f"/api/uploads/products/{unique_name}"
        base_url = request.host_url.rstrip("/")
        return jsonify(
            {
                "filename": unique_name,
                "path": relative_path,
                "imageUrl": f"{base_url}{relative_path}",
            }
        ), 201
    except Exception:
        return jsonify({"error": "Invalid or corrupted image file."}), 400


@upload_bp.route("/uploads/products/<path:filename>", methods=["GET"])
def serve_product_image(filename):
    """Serve stored product images safely from the upload directory."""
    safe_name = secure_filename(filename)
    return send_from_directory(Config.UPLOAD_FOLDER, safe_name)
