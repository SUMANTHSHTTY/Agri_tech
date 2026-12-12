"""Automated backend API tests for AgriConnect AI."""

import io
import os
import unittest
from PIL import Image

from app import create_app
from config import Config


class AgriConnectAPITestCase(unittest.TestCase):
    """Verify health, Gemini status, AI endpoints, price comparison, and image uploads."""

    def setUp(self):
        self.app = create_app()
        self.client = self.app.test_client()
        self.auth_headers = {
            "Authorization": "Bearer demo-token:farmer-ramesh:farmer:Ramesh"
        }
        self.created_uploads = []

    def tearDown(self):
        for fname in self.created_uploads:
            fpath = os.path.join(Config.UPLOAD_FOLDER, fname)
            if os.path.exists(fpath):
                os.remove(fpath)

    def test_health_and_gemini_status_endpoints(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertIn("firebaseConfigured", data)
        self.assertIn("geminiConfigured", data)

        status_resp = self.client.get("/api/gemini/status")
        self.assertEqual(status_resp.status_code, 200)
        status_data = status_resp.get_json()
        self.assertTrue(status_data["sdkAvailable"])
        self.assertEqual(status_data["model"], Config.GEMINI_MODEL)

    def test_ai_routes_require_auth(self):
        resp = self.client.post("/api/chat", json={"message": "Hello"})
        self.assertEqual(resp.status_code, 401)
        upload_resp = self.client.post("/api/products/upload-image")
        self.assertEqual(upload_resp.status_code, 401)

    def test_multilingual_chat_all_languages(self):
        for lang in ("en", "kn", "hi", "te"):
            resp = self.client.post(
                "/api/chat",
                headers=self.auth_headers,
                json={"message": "Tomato care tips?", "language": lang, "history": []},
            )
            self.assertEqual(resp.status_code, 200)
            data = resp.get_json()
            self.assertEqual(data["language"], lang)
            self.assertTrue(len(data["reply"]) > 10)

    def test_fertilizer_advice_and_validation(self):
        bad_resp = self.client.post(
            "/api/fertilizer-advice",
            headers=self.auth_headers,
            json={"crop": ""},
        )
        self.assertEqual(bad_resp.status_code, 400)

        resp = self.client.post(
            "/api/fertilizer-advice",
            headers=self.auth_headers,
            json={
                "crop": "Tomato",
                "soilType": "Red Loamy",
                "growthStage": "Flowering",
                "areaAcres": 2,
                "language": "en",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn("recommended_npk", data)
        self.assertIsInstance(data["schedule"], list)

    def test_disease_detection_includes_uncertainty_guidance(self):
        img_buffer = io.BytesIO()
        Image.new("RGB", (64, 64), color=(34, 139, 34)).save(img_buffer, format="JPEG")
        img_buffer.seek(0)

        resp = self.client.post(
            "/api/disease-detect",
            headers=self.auth_headers,
            data={
                "cropName": "Tomato",
                "language": "kn",
                "image": (img_buffer, "leaf.jpg", "image/jpeg"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn("disease_name", data)
        self.assertIn("uncertainty_note", data)
        self.assertIsInstance(data["organic_treatment"], list)

    def test_crop_recommendations_endpoint(self):
        bad_resp = self.client.post(
            "/api/crop-recommendations",
            headers=self.auth_headers,
            json={"soilType": "", "season": ""},
        )
        self.assertEqual(bad_resp.status_code, 400)

        resp = self.client.post(
            "/api/crop-recommendations",
            headers=self.auth_headers,
            json={
                "soilType": "Red Loamy",
                "location": "Mandya, Karnataka",
                "season": "Kharif",
                "waterAvailability": "Moderate",
                "availableLand": 2.5,
                "language": "en",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(len(data["recommendations"]) >= 1)
        self.assertIn("seasonal_tips", data)

    def test_market_assistant_grounded_response(self):
        resp = self.client.post(
            "/api/market-assistant",
            headers=self.auth_headers,
            json={
                "question": "Compare Tomato prices with mandi modal",
                "language": "en",
                "listings": [
                    {
                        "cropName": "Tomato",
                        "farmerName": "Ramesh Gowda",
                        "location": "Mandya",
                        "pricePerKg": 22,
                        "quantityKg": 450,
                    }
                ],
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn("Tomato", data["reply"])
        self.assertTrue(len(data["reply"]) > 20)

    def test_price_comparison_endpoint(self):
        resp = self.client.get("/api/price-comparison?crop=Tomato")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(len(data["benchmarks"]), 1)
        self.assertEqual(data["benchmarks"][0]["crop"], "Tomato")

    def test_product_image_upload_validation_and_serving(self):
        # Reject unsupported text file
        bad_resp = self.client.post(
            "/api/products/upload-image",
            headers=self.auth_headers,
            data={"image": (io.BytesIO(b"not an image"), "notes.txt", "text/plain")},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad_resp.status_code, 400)

        # Accept PNG, JPEG, and WebP images and serve them back
        for fmt, ext, mime in [
            ("PNG", "png", "image/png"),
            ("JPEG", "jpg", "image/jpeg"),
            ("WEBP", "webp", "image/webp"),
        ]:
            buf = io.BytesIO()
            Image.new("RGB", (80, 80), color=(46, 125, 50)).save(buf, format=fmt)
            buf.seek(0)

            upload_resp = self.client.post(
                "/api/products/upload-image",
                headers=self.auth_headers,
                data={"image": (buf, f"crop.{ext}", mime)},
                content_type="multipart/form-data",
            )
            self.assertEqual(upload_resp.status_code, 201)
            payload = upload_resp.get_json()
            self.created_uploads.append(payload["filename"])
            self.assertTrue(payload["path"].startswith("/api/uploads/products/"))

            serve_resp = self.client.get(payload["path"])
            self.assertEqual(serve_resp.status_code, 200)
            self.assertTrue(len(serve_resp.data) > 0)
            serve_resp.close()

    def test_streaming_chat_and_market_endpoints(self):
        chat_resp = self.client.post(
            "/api/chat/stream",
            headers=self.auth_headers,
            json={"message": "Tips for watering tomato?", "language": "en", "history": []},
        )
        self.assertEqual(chat_resp.status_code, 200)
        self.assertIn("text/event-stream", chat_resp.content_type)
        chat_body = chat_resp.get_data(as_text=True)
        self.assertIn('"chunk":', chat_body)
        self.assertIn('"done": true', chat_body)

        market_resp = self.client.post(
            "/api/market-assistant/stream",
            headers=self.auth_headers,
            json={
                "question": "Compare Tomato prices",
                "language": "en",
                "listings": [
                    {
                        "cropName": "Tomato",
                        "farmerName": "Ramesh Gowda",
                        "location": "Mandya",
                        "pricePerKg": 22,
                        "quantityKg": 450,
                    }
                ],
            },
        )
        self.assertEqual(market_resp.status_code, 200)
        self.assertIn("text/event-stream", market_resp.content_type)
        market_body = market_resp.get_data(as_text=True)
        self.assertIn('"chunk":', market_body)
        self.assertIn('"done": true', market_body)

    def test_gemini_client_reuse_and_history_pruning(self):
        from services.gemini_service import (
            _format_recent_history,
            _get_client,
            _wants_detailed_response,
        )

        # Singleton client reuse
        c1 = _get_client()
        c2 = _get_client()
        self.assertIs(c1, c2)

        # History pruning drops welcome and keeps at most last 4 turns
        history = [{"id": "welcome", "sender": "ai", "text": "Namaste!"}] + [
            {"id": f"m-{i}", "sender": "user" if i % 2 == 0 else "ai", "text": f"msg-{i}"}
            for i in range(10)
        ]
        pruned = _format_recent_history(history, max_turns=4)
        self.assertNotIn("Namaste!", pruned)
        self.assertNotIn("msg-0", pruned)
        self.assertIn("msg-9", pruned)
        self.assertEqual(len(pruned.splitlines()), 4)

        # Concise vs detailed detection
        self.assertFalse(_wants_detailed_response("How to water tomato?"))
        self.assertTrue(_wants_detailed_response("Give me a detailed step-by-step guide for tomato"))


if __name__ == "__main__":
    unittest.main()
