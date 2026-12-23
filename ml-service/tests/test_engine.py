import os
import time
import unittest

from data.training_data import build_training_corpus
from models.classifier import TrainedIntentClassifier
from models.engine import (
    MODEL_ARTIFACT_PATH,
    analyze_comparison,
    get_trained_classifier,
    rank_search_products,
    recommend_products,
)


def make_synthetic_catalog(n: int = 520):
    items = []
    for i in range(n):
        is_cam = i % 5 == 0
        is_gam = i % 4 == 0
        items.append(
            {
                "id": f"prod_{i}",
                "slug": f"saitronics-model-{i}",
                "name": f"Nova Pro {i}" if is_cam else f"Turbo Gamer {i}" if is_gam else f"Smart Device {i}",
                "brand": ["Samsung", "Apple", "OnePlus", "Xiaomi", "Realme"][i % 5],
                "category": "laptops" if i % 7 == 0 else "smartphones",
                "price": 25000 + (i % 15) * 8000,
                "rating": 4.1 + (i % 9) * 0.1,
                "reviewCount": (i % 40) + 1,
                "salesCount": (i % 25),
                "inStock": True,
                "stockCount": 5 + (i % 20),
                "highlights": [
                    "200MP Periscope OIS Leica Camera" if is_cam else "Snapdragon 8 Gen 3 144Hz Gaming" if is_gam else "All-day 5400mAh 100W fast charging"
                ],
                "specifications": {
                    "Display": "6.8-inch AMOLED 144Hz" if is_gam else "6.7-inch LTPO OLED 120Hz",
                    "Camera": "200MP Quad OIS 5x Optical Zoom" if is_cam else "50MP Dual Camera",
                    "Battery": "5500mAh 100W SuperVOOC" if not is_cam else "5000mAh 80W",
                    "Processor": "Snapdragon 8 Gen 3" if is_gam else "Dimensity 9300",
                },
            }
        )
    return items


def make_realistic_catalog():
    return [
        {
            "id": "s24u",
            "slug": "samsung-galaxy-s24-ultra",
            "name": "Samsung Galaxy S24 Ultra",
            "brand": "Samsung",
            "category": "smartphones",
            "price": 129999,
            "rating": 4.8,
            "reviewCount": 2950,
            "salesCount": 11,
            "isBestSeller": True,
            "inStock": True,
            "stockCount": 9,
            "highlights": ["200MP Quad Tele System", "Snapdragon 8 Gen 3"],
            "specifications": {
                "Display": "6.8-inch Dynamic AMOLED 2X, 120Hz",
                "Processor": "Snapdragon 8 Gen 3 for Galaxy",
                "Camera": "200MP Main + 50MP 5x Periscope",
                "Battery": "5000 mAh, 45W Fast Charging",
            },
        },
        {
            "id": "zf6",
            "slug": "samsung-galaxy-z-fold-6",
            "name": "Samsung Galaxy Z Fold 6",
            "brand": "Samsung",
            "category": "smartphones",
            "price": 164999,
            "rating": 4.8,
            "reviewCount": 38,
            "salesCount": 2,
            "inStock": True,
            "stockCount": 5,
            "highlights": ["7.6\" Main Dynamic AMOLED 2X", "Galaxy AI"],
            "specifications": {
                "Main Display": "7.6-inch Dynamic AMOLED 2X 120Hz",
                "Processor": "Qualcomm Snapdragon 8 Gen 3 for Galaxy",
                "Battery": "4400 mAh Dual Cell",
            },
        },
        {
            "id": "ip15pm",
            "slug": "iphone-15-pro-max",
            "name": "Apple iPhone 15 Pro Max",
            "brand": "Apple",
            "category": "smartphones",
            "price": 134900,
            "rating": 4.9,
            "reviewCount": 3840,
            "salesCount": 14,
            "inStock": True,
            "stockCount": 10,
            "highlights": ["A17 Pro chip", "5x telephoto optical zoom"],
            "specifications": {
                "Display": "6.7-inch Super Retina XDR OLED, 120Hz ProMotion",
                "Processor": "Apple A17 Pro",
                "Camera": "48MP Main + 12MP 5x Telephoto",
                "Battery": "4422 mAh, Fast Charging",
            },
        },
        {
            "id": "op12",
            "slug": "oneplus-12",
            "name": "OnePlus 12",
            "brand": "OnePlus",
            "category": "smartphones",
            "price": 64999,
            "rating": 4.7,
            "reviewCount": 1620,
            "salesCount": 12,
            "isBestSeller": True,
            "inStock": True,
            "stockCount": 22,
            "highlights": ["Snapdragon 8 Gen 3", "100W SUPERVOOC"],
            "specifications": {
                "Display": "6.82-inch 2K ProXDR AMOLED, 1-120Hz LTPO",
                "Processor": "Qualcomm Snapdragon 8 Gen 3",
                "Camera": "50MP Main + 64MP 3x Periscope + 48MP Ultrawide",
                "Battery": "5400 mAh with 100W Flash Charging",
            },
        },
        {
            "id": "vx100p",
            "slug": "vivo-x100-pro",
            "name": "Vivo X100 Pro",
            "brand": "Vivo",
            "category": "smartphones",
            "price": 89999,
            "rating": 4.7,
            "reviewCount": 780,
            "salesCount": 7,
            "inStock": True,
            "stockCount": 12,
            "highlights": ["ZEISS APO Telephoto", "100W FlashCharge"],
            "specifications": {
                "Display": "6.78-inch LTPO AMOLED, 120Hz",
                "Processor": "MediaTek Dimensity 9300",
                "Camera": "50MP 1-inch Main + 50MP ZEISS APO Telephoto",
                "Battery": "5400 mAh with 100W Fast Charging",
            },
        },
        {
            "id": "px8p",
            "slug": "google-pixel-8-pro",
            "name": "Google Pixel 8 Pro",
            "brand": "Google",
            "category": "smartphones",
            "price": 89999,
            "rating": 4.7,
            "reviewCount": 1840,
            "salesCount": 6,
            "inStock": True,
            "stockCount": 15,
            "highlights": ["Google Tensor G3", "7 years OS updates"],
            "specifications": {
                "Display": "6.7-inch Super Actua LTPO OLED, 1-120Hz",
                "Processor": "Google Tensor G3",
                "Camera": "50MP + 48MP 5x Telephoto",
                "Battery": "5050 mAh, 30W Wired",
            },
        },
        {
            "id": "me50u",
            "slug": "motorola-edge-50-ultra",
            "name": "Motorola Edge 50 Ultra",
            "brand": "Motorola",
            "category": "smartphones",
            "price": 59999,
            "rating": 4.6,
            "reviewCount": 540,
            "salesCount": 4,
            "inStock": True,
            "stockCount": 18,
            "highlights": ["125W TurboPower", "Pantone Validated"],
            "specifications": {
                "Display": "6.7-inch pOLED, 144Hz",
                "Processor": "Qualcomm Snapdragon 8s Gen 3",
                "Camera": "50MP Main + 64MP 3x Periscope",
                "Battery": "4500 mAh, 125W TurboPower",
            },
        },
        {
            "id": "rog8p",
            "slug": "asus-rog-phone-8-pro",
            "name": "ASUS ROG Phone 8 Pro Edition",
            "brand": "Asus",
            "category": "smartphones",
            "subCategory": "Gaming",
            "price": 94999,
            "rating": 4.9,
            "reviewCount": 31,
            "salesCount": 1,
            "inStock": True,
            "stockCount": 3,
            "highlights": ["6.78\" Samsung flexible AMOLED 165Hz", "AirTrigger gaming controls"],
            "specifications": {
                "Display": "6.78-inch FHD+ 165Hz LTPO AMOLED",
                "Processor": "Qualcomm Snapdragon 8 Gen 3",
                "Camera": "50MP IMX890",
                "Battery": "5500 mAh",
            },
            "tags": ["asus", "gaming", "rog"],
        },
        {
            "id": "mbp14",
            "slug": "macbook-pro-14-m3-pro",
            "name": 'MacBook Pro 14" M3 Pro',
            "brand": "Apple",
            "category": "laptops",
            "price": 199900,
            "rating": 4.9,
            "reviewCount": 1456,
            "salesCount": 9,
            "inStock": True,
            "stockCount": 8,
            "highlights": ["Apple M3 Pro", "22h Battery"],
            "specifications": {
                "Display": "14.2-inch Liquid Retina XDR 120Hz",
                "Processor": "Apple M3 Pro",
                "Battery": "22 hours",
            },
        },
    ]


class MlEngineTests(unittest.TestCase):
    def test_trained_intent_model_artifact_and_cv_quality(self):
        self.assertTrue(os.path.exists(MODEL_ARTIFACT_PATH))
        clf = get_trained_classifier()
        self.assertGreaterEqual(len(clf.classes), 10)
        cv = clf.evaluate_cv(build_training_corpus(), k_folds=5, seed=42)
        self.assertGreaterEqual(cv["cvTop1Accuracy"], 0.92)
        self.assertGreaterEqual(cv["macroF1"], 0.92)

        # Out-of-domain queries must be rejected by cosine gate
        self.assertEqual(clf.predict_intents("washing machine"), [])
        self.assertEqual(clf.predict_intents("asdfghjkl qwertyuiop"), [])

    def test_natural_language_search_phone_for_grandmom(self):
        catalog = make_realistic_catalog()
        res = rank_search_products(
            {
                "query": "phone for grandmom",
                "candidates": catalog,
                "limit": 10,
            }
        )
        self.assertGreater(len(res["results"]), 0)
        self.assertTrue(any("Senior-Friendly" in c for c in res["matchedConcepts"]))
        top_id = res["results"][0]["id"]
        top_prod = next(c for c in catalog if c["id"] == top_id)
        self.assertEqual(top_prod["category"], "smartphones")
        self.assertNotEqual(top_id, "rog8p")

    def test_brand_and_missing_model_search_strictness(self):
        catalog = make_realistic_catalog()

        # "samsung phones" must strictly exclude ASUS ("Samsung flexible AMOLED") and Apple iPhone
        res_brand = rank_search_products(
            {
                "query": "samsung phones",
                "candidates": catalog,
                "limit": 10,
            }
        )
        returned_ids = [r["id"] for r in res_brand["results"]]
        self.assertIn("s24u", returned_ids)
        self.assertIn("zf6", returned_ids)
        self.assertNotIn("rog8p", returned_ids)
        self.assertNotIn("ip15pm", returned_ids)
        for rid in returned_ids:
            prod = next(c for c in catalog if c["id"] == rid)
            self.assertEqual(prod["brand"], "Samsung")

        # "samsung s26" does not exist in catalog -> must return 0 results (not S24 Ultra, ASUS, or Apple)
        res_s26 = rank_search_products(
            {
                "query": "samsung s26",
                "candidates": catalog,
                "limit": 10,
            }
        )
        self.assertEqual(res_s26["results"], [])

        # "samsung s24" must return Samsung Galaxy S24 Ultra
        res_s24 = rank_search_products(
            {
                "query": "samsung s24",
                "candidates": catalog,
                "limit": 10,
            }
        )
        self.assertEqual([r["id"] for r in res_s24["results"]], ["s24u"])

    def test_literal_model_search_precision(self):
        catalog = make_realistic_catalog()
        res = rank_search_products(
            {
                "query": "iphone 15 pro max",
                "candidates": catalog,
                "limit": 5,
            }
        )
        self.assertGreater(len(res["results"]), 0)
        self.assertEqual(res["results"][0]["id"], "ip15pm")

        ood = rank_search_products(
            {
                "query": "washing machine",
                "candidates": catalog,
                "limit": 5,
            }
        )
        self.assertEqual(ood["results"], [])

    def test_500_plus_search_latency_and_semantic_relevance(self):
        catalog = make_synthetic_catalog(550)
        t0 = time.perf_counter()
        res = rank_search_products(
            {
                "query": "vlogging phone night photos optical zoom",
                "candidates": catalog,
                "limit": 10,
            }
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000
        self.assertLess(elapsed_ms, 800)
        self.assertGreater(len(res["results"]), 0)
        top_id = res["results"][0]["id"]
        top_item = next(c for c in catalog if c["id"] == top_id)
        self.assertIn("200MP", top_item["specifications"]["Camera"])

    def test_advisor_everyday_good_camera_battery_smooth(self):
        catalog = [
            p for p in make_realistic_catalog()
            if p["category"] == "smartphones" and 50000 <= p["price"] <= 90000
        ]
        res = recommend_products(
            {
                "preferences": {
                    "useCase": "everyday",
                    "camera": "balanced",
                    "gaming": "moderate",
                    "battery": "endurance",
                    "customNotes": "Good camera, Calls, Good battery and smooth",
                },
                "budgetRange": {"min": 50000, "max": 90000},
                "weights": {"budgetFit": 30, "useCaseFit": 25, "camera": 18, "gaming": 12, "battery": 10, "ratingBonus": 5},
                "candidates": catalog,
            }
        )
        self.assertEqual(len(res["recommendations"]), 4)
        top = res["recommendations"][0]
        self.assertEqual(top["slug"], "oneplus-12")
        self.assertTrue(any("mAh" in r for r in top["reasons"]))

    def test_500_plus_recommendations(self):
        catalog = make_synthetic_catalog(520)
        under_50k = [p for p in catalog if p["price"] <= 50000 and p["category"] == "smartphones"]
        res = recommend_products(
            {
                "preferences": {
                    "useCase": "photography",
                    "camera": "pro",
                    "gaming": "moderate",
                    "battery": "all-day",
                    "customNotes": "optical zoom leica",
                },
                "budgetRange": {"min": 0, "max": 50000},
                "weights": {"budgetFit": 30, "useCaseFit": 25, "camera": 18, "gaming": 12, "battery": 10, "ratingBonus": 5},
                "candidates": under_50k,
            }
        )
        self.assertGreater(len(res["recommendations"]), 0)
        self.assertGreaterEqual(res["recommendations"][0]["score"], res["recommendations"][-1]["score"])

    def test_comparison_verdict_and_alternatives(self):
        catalog = make_synthetic_catalog(520)
        res = analyze_comparison(
            {
                "comparedProducts": [catalog[0], catalog[4]],
                "candidatePool": catalog[5:200],
            }
        )
        self.assertIn("overall", res["winners"])
        self.assertIn("camera", res["winners"])
        self.assertEqual(len(res["verdicts"]), 2)
        self.assertEqual(len(res["similarAlternatives"]), 4)


if __name__ == "__main__":
    unittest.main()
