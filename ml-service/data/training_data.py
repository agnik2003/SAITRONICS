"""
Curated & augmented labeled dataset for training the Saitronics Search & Advisor
Intent Classifier, plus intent-to-attribute profiles for hardware-aware ranking.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple


INTENT_PROFILES: Dict[str, Dict[str, Any]] = {
    "brand_catalog": {
        "label": "Brand Catalog Match",
        "keywords": [],
        "preferred_categories": [],
        "attr_weights": {},
        "avoid_keywords": [],
        "is_lexical_lookup": True,
    },
    "specific_model": {
        "label": "Specific Model Lookup",
        "keywords": [],
        "preferred_categories": [],
        "attr_weights": {},
        "avoid_keywords": [],
        "is_lexical_lookup": True,
    },
    "senior_friendly": {
        "label": "Senior-Friendly • Easy, Clear Display & Long Battery",
        "keywords": [
            "battery", "mah", "amoled", "oled", "display", "reliable",
            "stereo", "5g", "charging", "fast", "all-day", "smooth", "120hz",
        ],
        "preferred_categories": ["smartphones"],
        "attr_weights": {
            "battery": 0.34,
            "rating": 0.24,
            "display_big": 0.20,
            "smooth_hz": 0.12,
            "value": 0.10,
        },
        "avoid_keywords": ["rog", "gaming", "esports", "rgb", "foldable"],
    },
    "camera_photography": {
        "label": "Pro Camera & Optical Zoom",
        "keywords": [
            "camera", "mp", "ois", "telephoto", "periscope", "leica",
            "hasselblad", "zeiss", "xmage", "ultrawide", "zoom", "4k", "8k", "portrait",
        ],
        "preferred_categories": ["smartphones"],
        "attr_weights": {
            "camera": 0.55,
            "rating": 0.20,
            "battery": 0.15,
            "smooth_hz": 0.10,
        },
        "avoid_keywords": [],
    },
    "gaming_performance": {
        "label": "High-FPS Gaming & Cooling",
        "keywords": [
            "gaming", "snapdragon", "dimensity", "gpu", "120hz", "144hz",
            "165hz", "cooling", "vapor", "fps", "rog", "ram", "amoled",
        ],
        "preferred_categories": ["smartphones", "laptops"],
        "attr_weights": {
            "gaming": 0.55,
            "battery": 0.20,
            "smooth_hz": 0.15,
            "rating": 0.10,
        },
        "avoid_keywords": [],
    },
    "battery_endurance": {
        "label": "Long Battery Backup & Fast Charge",
        "keywords": [
            "battery", "mah", "charging", "watt", "supervooc", "turbopower",
            "hypercharge", "supercharge", "endurance", "backup", "240w", "gan",
        ],
        "preferred_categories": ["smartphones", "accessories", "laptops"],
        "attr_weights": {
            "battery": 0.65,
            "rating": 0.20,
            "value": 0.15,
        },
        "avoid_keywords": [],
    },
    "everyday_allrounder": {
        "label": "Balanced Everyday Smooth All-Rounder",
        "keywords": [
            "5g", "amoled", "oled", "120hz", "battery", "camera", "50mp",
            "snapdragon", "fast", "charging", "reliable", "calls", "smooth",
        ],
        "preferred_categories": ["smartphones"],
        "attr_weights": {
            "battery": 0.28,
            "camera": 0.24,
            "gaming": 0.20,
            "rating": 0.18,
            "value": 0.10,
        },
        "avoid_keywords": [],
    },
    "student_study": {
        "label": "Student, Coding & Study",
        "keywords": [
            "laptop", "macbook", "xps", "ultrabook", "ipad", "tablet",
            "ram", "ssd", "battery", "keyboard", "stylus", "m2", "m3", "m4", "core",
        ],
        "preferred_categories": ["laptops", "tablets"],
        "attr_weights": {
            "gaming": 0.35,
            "battery": 0.30,
            "rating": 0.20,
            "value": 0.15,
        },
        "avoid_keywords": [],
    },
    "business_productivity": {
        "label": "Business, Office & Multitasking",
        "keywords": [
            "macbook", "xps", "ipad", "fold", "stylus", "s pen", "ai",
            "pro", "titanium", "ssd", "ram", "battery", "security", "multitasking",
        ],
        "preferred_categories": ["laptops", "tablets", "smartphones"],
        "attr_weights": {
            "gaming": 0.35,
            "battery": 0.30,
            "rating": 0.25,
            "camera": 0.10,
        },
        "avoid_keywords": [],
    },
    "audio_anc": {
        "label": "Hi-Res Audio, ANC & Speakers",
        "keywords": [
            "audio", "anc", "noise", "cancellation", "headphone", "headphones",
            "earbuds", "speaker", "bluetooth", "ldac", "spatial", "dolby", "sony", "marshall",
        ],
        "preferred_categories": ["audio", "earbuds", "speakers"],
        "attr_weights": {
            "battery": 0.35,
            "rating": 0.45,
            "value": 0.20,
        },
        "avoid_keywords": [],
    },
    "compact_lightweight": {
        "label": "Compact, Slim & Portable",
        "keywords": [
            "compact", "lightweight", "slim", "portable", "air", "13-inch",
            "14-inch", "6.3", "6.7", "oled", "watch", "wearable",
        ],
        "preferred_categories": ["smartphones", "laptops", "tablets", "smartwatches"],
        "attr_weights": {
            "rating": 0.35,
            "battery": 0.30,
            "gaming": 0.20,
            "value": 0.15,
        },
        "avoid_keywords": [],
    },
    "gift_flagship": {
        "label": "Flagship Luxury & Gift Pick",
        "keywords": [
            "flagship", "luxury", "titanium", "ceramic", "ultimate", "pro",
            "ultra", "bestseller", "premium", "watch", "iphone", "huawei", "samsung",
        ],
        "preferred_categories": ["smartphones", "smartwatches", "audio"],
        "attr_weights": {
            "camera": 0.30,
            "gaming": 0.25,
            "battery": 0.20,
            "rating": 0.25,
        },
        "avoid_keywords": [],
    },
}


# Base labeled training phrases per intent
_BASE_TRAINING_SAMPLES: Dict[str, List[str]] = {
    "senior_friendly": [
        "phone for grandmom",
        "smartphone for grandmom",
        "phone for grandma",
        "phone for grandmother",
        "phone for grandpa",
        "phone for grandfather",
        "phone for grandparents",
        "easy phone for elderly",
        "simple smartphone for senior citizen",
        "best phone for seniors",
        "reliable phone for mom",
        "phone for mother",
        "phone for father",
        "phone for dad",
        "phone for parents",
        "easy to use phone for old age",
        "big screen loud sound phone for grandma",
        "clear calling and good battery phone for nani",
        "simple android phone for dadi",
        "good battery reliable phone for papa",
        "bright screen phone for elderly user",
        "phone for senior with loud speaker and battery",
        "durable phone for grandmother with big display",
        "user friendly smartphone for mom and dad",
        "easy phone for calls whatsapp and youtube",
        "phone for aunty and uncle easy screen",
        "best phone for elderly parents",
        "grandmom phone simple reliable",
        "phone for grandmom with good battery",
        "smartphone for grandmom easy to read",
    ],
    "camera_photography": [
        "best camera phone",
        "phone for photography",
        "vlogging phone with stabilization",
        "camera phone for reels and youtube",
        "night photography smartphone",
        "optical zoom periscope camera phone",
        "portrait photography mobile",
        "leica camera phone",
        "zeiss camera smartphone",
        "hasselblad camera phone",
        "4k 8k video recording phone",
        "200mp camera smartphone",
        "dslr quality camera phone",
        "wildlife zoom telephoto phone",
        "travel photography camera phone",
        "best selfie and portrait camera phone",
        "content creator camera smartphone",
        "low light video and photo phone",
        "pro optics mobile for filmmaking",
        "sharp zoom lens smartphone",
    ],
    "gaming_performance": [
        "gaming phone",
        "best phone for gaming",
        "bgmi 120fps smartphone",
        "pubg cod mobile gaming phone",
        "genshin impact high fps phone",
        "esports smartphone with cooling",
        "144hz 165hz display gaming phone",
        "snapdragon 8 gen 3 gaming beast",
        "phone with vapor chamber cooling",
        "no lag heavy gaming smartphone",
        "rog gaming mobile",
        "high refresh rate fast processor phone",
        "hardcore gamer device",
        "heavy 3d gaming phone",
        "gaming laptop high fps performance",
        "fast gaming processor with triggers",
        "smooth 120fps competitive gaming",
        "phone for streaming and gaming",
    ],
    "battery_endurance": [
        "long battery backup phone",
        "phone with biggest battery",
        "5500mah battery smartphone",
        "100w fast charging phone",
        "125w turbo charging phone",
        "2 day battery life phone",
        "best battery endurance smartphone",
        "travel phone long battery backup",
        "quick charge wireless charging phone",
        "supervooc hypercharge mobile",
        "phone that charges in 20 minutes",
        "all day heavy battery backup",
        "240w gan charger fast power station",
        "battery beast smartphone for travel",
        "never dies battery phone",
        "long standby time device",
    ],
    "everyday_allrounder": [
        "good camera calls good battery and smooth",
        "smooth daily driver smartphone",
        "best all rounder phone",
        "good phone for daily use",
        "reliable everyday smartphone",
        "smooth 120hz display and good battery",
        "clear voice calls and whatsapp phone",
        "balanced phone for daily routine",
        "clean ui smooth multitasking phone",
        "fast and reliable everyday phone",
        "good battery and decent camera for daily life",
        "overall best daily usage smartphone",
        "value for money all rounder phone",
        "lag free social media and calling phone",
        "good calls battery display smartphone",
        "phone for daily commute calls and browsing",
    ],
    "student_study": [
        "laptop for college student",
        "laptop for coding and programming",
        "engineering student laptop",
        "tablet for notes and pdf reading",
        "student tablet with stylus",
        "online classes and study device",
        "computer science student macbook",
        "lightweight laptop for university",
        "research and writing laptop",
        "good battery laptop for campus",
        "budget study tablet for lectures",
        "python web development coding laptop",
        "data science and college project laptop",
        "exam preparation tablet for study",
        "best laptop for students",
        "affordable coding notebook",
    ],
    "business_productivity": [
        "laptop for office work",
        "business smartphone for work",
        "executive flagship phone",
        "multitasking phone with s pen stylus",
        "foldable phone for productivity",
        "video editing and creator workstation",
        "work from home laptop",
        "corporate laptop with high ram",
        "macbook pro for software developer",
        "dell xps for business analytics",
        "ipad pro for designers and architects",
        "meetings zoom calls office device",
        "presentation and spreadsheet laptop",
        "ai productivity phone for work",
        "enterprise security laptop and phone",
        "heavy multitasking office setup",
    ],
    "audio_anc": [
        "noise cancelling headphones",
        "best anc headphones for flights",
        "wireless earbuds for music",
        "bluetooth headphones with deep bass",
        "earbuds for gym and running",
        "sony anc over ear headphones",
        "airpods for iphone calls and music",
        "bluetooth speaker for room party",
        "marshall vintage speaker",
        "clear mic earbuds for office calls",
        "hi res ldac spatial audio headphones",
        "loud portable bluetooth speaker",
        "podcast and music listening headset",
        "active noise cancellation tws earbuds",
        "audiophile wireless headphones",
        "commute noise isolation earphones",
    ],
    "compact_lightweight": [
        "compact one handed phone",
        "small lightweight smartphone",
        "slim thin portable laptop",
        "lightweight travel tablet",
        "easy to carry pocket friendly phone",
        "lightweight smartwatch for fitness",
        "slim ultrabook for frequent flyers",
        "compact tablet for reading in bed",
        "comfortable light phone for small hands",
        "titanium lightweight smartwatch",
        "thin bezel compact flagship",
        "portable sleek everyday device",
    ],
    "gift_flagship": [
        "luxury gift smartphone",
        "premium flagship phone",
        "best overall flagship smartphone",
        "gift for wife or husband",
        "anniversary gift luxury watch or phone",
        "birthday gift premium electronics",
        "ceramic titanium luxury phone",
        "ultra premium flagship mobile",
        "top end apple iphone flagship",
        "huawei ultimate luxury phone",
        "status symbol luxury smartphone",
        "bestseller flagship gift item",
    ],
    "brand_catalog": [
        "samsung phones",
        "samsung smartphones",
        "samsung mobile",
        "apple phones",
        "apple laptops",
        "oneplus phones",
        "oneplus smartphones",
        "google pixel phones",
        "xiaomi phones",
        "vivo phones",
        "oppo phones",
        "realme phones",
        "motorola phones",
        "huawei smartphones",
        "sony headphones",
        "sony earbuds",
        "marshall speakers",
        "dell laptops",
        "asus gaming phones",
        "anker chargers",
        "samsung watches",
        "apple watches",
    ],
    "specific_model": [
        "samsung s24 ultra",
        "samsung s26",
        "samsung galaxy s24",
        "samsung galaxy z fold 6",
        "iphone 15 pro max",
        "iphone 16 pro",
        "oneplus 12",
        "google pixel 8 pro",
        "xiaomi 14 ultra",
        "vivo x100 pro",
        "oppo find x7 ultra",
        "realme gt 5 pro",
        "motorola edge 50 ultra",
        "macbook pro 14 m3",
        "dell xps 15",
        "ipad pro 13 m4",
        "sony wh1000xm5",
        "airpods pro 2",
        "asus rog phone 8 pro",
        "anker prime 240w",
    ],
}


KNOWN_BRANDS = {
    "apple", "huawei", "samsung", "oneplus", "google", "xiaomi", "vivo",
    "oppo", "realme", "motorola", "sony", "dell", "marshall", "anker", "asus",
}

BRAND_PRODUCT_LINES: Dict[str, str] = {
    "iphone": "apple",
    "iphones": "apple",
    "ipad": "apple",
    "ipads": "apple",
    "macbook": "apple",
    "airpods": "apple",
    "galaxy": "samsung",
    "pixel": "google",
    "oneplus": "oneplus",
    "xperia": "sony",
    "bravia": "sony",
    "rog": "asus",
    "zenbook": "asus",
    "xps": "dell",
    "stanmore": "marshall",
    "emberton": "marshall",
    "find": "oppo",
    "edge": "motorola",
    "mate": "huawei",
}


def build_ranker_training_pairs() -> List[Tuple[List[float], int]]:
    """
    Generates labeled feature vectors for training the Logistic Search Ranker:
    Features (10):
      [exact_name, brand_match, brand_mismatch, model_code_match, model_code_mismatch,
       name_coverage, bm25_norm, cosine_sim, intent_align, popularity]
    Includes hard negatives:
      - cross-brand spec mentions (e.g. ASUS with "Samsung AMOLED" for "samsung phones")
      - wrong-brand category hits (e.g. iPhone for "samsung phones")
      - nonexistent model codes (e.g. "samsung s26" vs "Samsung Galaxy S24 Ultra")
    """
    positives: List[List[float]] = [
        # Exact / strong model matches
        [1.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.9, 0.85, 0.0, 0.8],
        [0.8, 1.0, 0.0, 1.0, 0.0, 1.0, 0.8, 0.75, 0.0, 0.7],
        [0.6, 1.0, 0.0, 1.0, 0.0, 0.8, 0.7, 0.65, 0.0, 0.6],
        # Brand + category match (e.g. "samsung phones" -> Samsung Galaxy S24 Ultra / Z Fold 6)
        [0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.65, 0.55, 0.0, 0.8],
        [0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.50, 0.45, 0.0, 0.6],
        [0.0, 1.0, 0.0, 0.0, 0.0, 0.5, 0.40, 0.35, 0.0, 0.7],
        # Intent match (e.g. "phone for grandmom" -> OnePlus 12 / Pixel 8 Pro)
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.35, 0.30, 0.90, 0.8],
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.25, 0.22, 0.82, 0.7],
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.2, 0.45, 0.40, 0.75, 0.6],
        # Attribute / spec match (e.g. "200mp camera phone")
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.3, 0.80, 0.70, 0.85, 0.8],
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.2, 0.65, 0.55, 0.70, 0.7],
    ]

    negatives: List[List[float]] = [
        # Hard negative: ASUS ROG Phone has "Samsung AMOLED" in specs, brand != Samsung
        [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.45, 0.35, 0.0, 0.7],
        # Hard negative: Apple iPhone for "samsung phones" (brand mismatch)
        [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.50, 0.40, 0.0, 0.9],
        # Hard negative: brand match + category mismatch when wrong brand
        [0.0, 0.0, 1.0, 1.0, 0.0, 0.4, 0.55, 0.45, 0.0, 0.8],
        # Hard negative: "samsung s26" -> Samsung Galaxy S24 Ultra (brand matches, model code mismatches!)
        [0.0, 1.0, 0.0, 0.0, 1.0, 0.5, 0.45, 0.35, 0.0, 0.8],
        [0.0, 1.0, 0.0, 0.0, 1.0, 0.4, 0.35, 0.25, 0.0, 0.7],
        # Hard negative: "iphone 17" -> iPhone 15 Pro Max (brand/name partial match, model code mismatches!)
        [0.3, 1.0, 0.0, 0.0, 1.0, 0.5, 0.55, 0.45, 0.0, 0.9],
        # Out-of-domain / zero relevance
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.9],
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.05, 0.04, 0.1, 0.8],
        # Weak incidental spec match without intent or name match
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.12, 0.08, 0.05, 0.7],
    ]

    dataset: List[Tuple[List[float], int]] = []
    for _ in range(12):
        for vec in positives:
            dataset.append((vec, 1))
        for vec in negatives:
            dataset.append((vec, 0))
    return dataset


def build_training_corpus() -> List[Tuple[str, str]]:
    """
    Expands base samples with realistic shopper prefixes/suffixes so the model
    learns robust intent boundaries across 450+ labeled training examples.
    """
    corpus: List[Tuple[str, str]] = []
    prefixes = ["", "best ", "looking for ", "suggest ", "need a ", "recommend "]
    for intent, phrases in _BASE_TRAINING_SAMPLES.items():
        for phrase in phrases:
            corpus.append((phrase, intent))
            # Add natural shopper phrasing variations for first 12 core phrases per intent
            if phrase in phrases[:12]:
                for pfx in prefixes[1:4]:
                    corpus.append((f"{pfx}{phrase}", intent))
    return corpus
