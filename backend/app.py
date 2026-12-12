"""Main entry point for the AgriConnect AI Flask backend."""

from flask import Flask, jsonify
from flask_cors import CORS

from config import Config
from routes.ai_routes import ai_bp
from routes.health import health_bp
from routes.price_routes import price_bp
from routes.upload_routes import upload_bp


def create_app():
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024  # 8 MB request ceiling

    # Allow the React frontend to make API requests to Flask
    CORS(app, resources={r"/api/*": {"origins": [Config.FRONTEND_URL]}})

    # Register route blueprints
    app.register_blueprint(health_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(price_bp)
    app.register_blueprint(upload_bp)

    @app.errorhandler(413)
    def payload_too_large(_error):
        return jsonify({"error": "Uploaded file is too large (max 5 MB)."}), 413

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.DEBUG)
