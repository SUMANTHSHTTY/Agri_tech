"""Crop Price Comparison endpoint combining benchmark mandi prices with marketplace listings."""

import json
import os
from flask import Blueprint, jsonify, request

from services.firebase_service import get_firestore_products

price_bp = Blueprint("prices", __name__, url_prefix="/api")

DATA_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "reference_prices.json",
)


def _load_reference_prices():
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


@price_bp.route("/price-comparison", methods=["GET"])
def price_comparison():
    """Return benchmark mandi prices and matching Firestore listings (if connected)."""
    crop_query = request.args.get("crop", "").strip()
    benchmarks = _load_reference_prices()

    if crop_query:
        filtered_benchmarks = [
            b for b in benchmarks if crop_query.lower() in b["crop"].lower()
        ]
    else:
        filtered_benchmarks = benchmarks

    firestore_listings = get_firestore_products(crop_query or None)

    return jsonify(
        {
            "query": crop_query,
            "benchmarks": filtered_benchmarks,
            "firestoreListings": firestore_listings,
        }
    ), 200
