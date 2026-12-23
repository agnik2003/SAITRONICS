"""
Saitronics ML Engine for 500+ Product Catalogs:
- TF-IDF + BM25 + Electronics Domain Semantic Expansion Search Reranker (/search)
- Multi-Factor Spec + Sales Popularity + Semantic Recommender (/recommend)
- Hardware Spec Intelligence + Cosine Similarity Alternatives (/compare)

Uses only Python 3 standard library for fast startup and zero external binary issues.
"""

from __future__ import annotations

import math
import os
import re
from collections import Counter
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Tuple

from data.training_data import (
    BRAND_PRODUCT_LINES,
    INTENT_PROFILES,
    KNOWN_BRANDS,
    build_ranker_training_pairs,
    build_training_corpus,
)
from models.classifier import TrainedIntentClassifier


_BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_ARTIFACT_PATH = os.path.join(_BASE_DIR, "artifacts", "search_intent_model.json")
_TRAINED_CLASSIFIER: Optional[TrainedIntentClassifier] = None


def get_trained_classifier() -> TrainedIntentClassifier:
    """Loads the persisted ML intent + ranker model, auto-training if missing or outdated."""
    global _TRAINED_CLASSIFIER
    if _TRAINED_CLASSIFIER is not None:
        return _TRAINED_CLASSIFIER
    loaded = TrainedIntentClassifier.load(MODEL_ARTIFACT_PATH)
    if loaded is None or not loaded.ranker_weights:
        loaded = TrainedIntentClassifier().fit(build_training_corpus())
        loaded.fit_ranker(build_ranker_training_pairs())
    _TRAINED_CLASSIFIER = loaded
    return _TRAINED_CLASSIFIER


def reload_trained_classifier(artifact_path: str = MODEL_ARTIFACT_PATH) -> TrainedIntentClassifier:
    """Forces reload of the trained intent + ranker model after retraining."""
    global _TRAINED_CLASSIFIER
    loaded = TrainedIntentClassifier.load(artifact_path)
    if loaded is None or not loaded.ranker_weights:
        loaded = TrainedIntentClassifier().fit(build_training_corpus())
        loaded.fit_ranker(build_ranker_training_pairs())
    _TRAINED_CLASSIFIER = loaded
    return _TRAINED_CLASSIFIER


def get_model_status() -> Dict[str, Any]:
    clf = get_trained_classifier()
    return {
        "modelTrained": bool(clf.classes and clf.vocab),
        "artifactExists": os.path.exists(MODEL_ARTIFACT_PATH),
        "trainingMetadata": clf.metadata,
    }


DOMAIN_SYNONYMS: Dict[str, List[str]] = {
    "phone": ["smartphone", "mobile", "5g"],
    "phones": ["smartphone", "mobile", "5g"],
    "smartphone": ["phone", "mobile", "5g"],
    "smartphones": ["phone", "mobile", "5g"],
    "laptop": ["notebook", "ultrabook", "pc", "workstation"],
    "laptops": ["notebook", "ultrabook", "pc", "workstation"],
    "gaming": ["snapdragon", "gpu", "120hz", "144hz", "cooling", "vapor", "fps", "rtx", "dimensity"],
    "gamer": ["gaming", "snapdragon", "gpu", "120hz", "144hz", "cooling", "fps"],
    "camera": ["mp", "ois", "telephoto", "periscope", "leica", "hasselblad", "zeiss", "xmage", "ultrawide", "zoom"],
    "photography": ["camera", "ois", "periscope", "leica", "hasselblad", "zeiss", "xmage", "optical", "portrait"],
    "vlog": ["camera", "4k", "8k", "ois", "stabilization", "ultrawide", "mic"],
    "vlogging": ["camera", "4k", "8k", "ois", "stabilization", "ultrawide", "mic"],
    "reels": ["camera", "4k", "ois", "portrait", "amoled", "oled"],
    "battery": ["mah", "charging", "watt", "supervooc", "turbopower", "endurance", "backup"],
    "fast": ["charging", "watt", "snapdragon", "ssd", "ram", "120hz"],
    "charging": ["watt", "supervooc", "turbopower", "wireless", "gan", "mah"],
    "music": ["audio", "anc", "ldac", "dolby", "spatial", "headphone", "earbuds", "speaker", "bass"],
    "audio": ["anc", "ldac", "dolby", "headphone", "earbuds", "speaker", "sony", "bose", "jbl"],
    "anc": ["noise", "cancellation", "headphone", "earbuds", "audio"],
    "coding": ["laptop", "ram", "ssd", "processor", "keyboard", "battery", "macbook", "ultrabook"],
    "student": ["laptop", "tablet", "battery", "lightweight", "ram", "ssd", "value"],
    "office": ["business", "laptop", "productivity", "lightweight", "battery", "security"],
    "business": ["office", "executive", "security", "battery", "stylus", "amoled"],
    "display": ["amoled", "oled", "ltpo", "120hz", "144hz", "xdr", "retina", "screen"],
    "screen": ["display", "amoled", "oled", "ltpo", "120hz", "xdr"],
    "big": ["6.7", "6.8", "6.9", "16-inch", "15-inch", "inch", "oled"],
    "compact": ["6.1", "6.2", "6.3", "lightweight", "slim"],
    "gift": ["flagship", "premium", "bestseller", "pro"],
    "father": ["battery", "loud", "display", "reliable", "all-day"],
    "mom": ["camera", "battery", "display", "reliable"],
    "parent": ["battery", "display", "reliable", "stereo"],
    "parents": ["battery", "display", "reliable", "stereo", "5g"],
    "grandmom": ["battery", "display", "amoled", "reliable", "5g", "charging"],
    "grandma": ["battery", "display", "amoled", "reliable", "5g", "charging"],
    "grandmother": ["battery", "display", "amoled", "reliable", "5g", "charging"],
    "grandpa": ["battery", "display", "amoled", "reliable", "5g", "charging"],
    "grandfather": ["battery", "display", "amoled", "reliable", "5g", "charging"],
    "elderly": ["battery", "display", "amoled", "reliable", "5g"],
    "senior": ["battery", "display", "amoled", "reliable", "5g"],
    "seniors": ["battery", "display", "amoled", "reliable", "5g"],
    "calls": ["5g", "battery", "stereo", "mic", "reliable"],
    "smooth": ["120hz", "144hz", "ltpo", "amoled", "oled", "snapdragon"],
}

STOP_WORDS = {
    "a", "an", "the", "and", "or", "for", "with", "in", "on", "of", "to", "at",
    "by", "is", "it", "under", "below", "above", "over", "between", "from",
    "buy", "show", "me", "find", "best", "good", "nice", "device", "devices",
    "model", "models", "rs", "inr", "rupees", "price", "budget",
}


def tokenize(text: str) -> List[str]:
    if not text:
        return []
    cleaned = re.sub(r"[^a-z0-9.+]+", " ", text.lower())
    tokens = [t.strip(".") for t in cleaned.split() if len(t.strip(".")) >= 2]
    return [t for t in tokens if t not in STOP_WORDS]


def expand_query_tokens(raw_query: str) -> List[str]:
    base = tokenize(raw_query)
    expanded: List[str] = list(base)
    seen = set(base)
    for tok in base:
        for syn in DOMAIN_SYNONYMS.get(tok, []):
            if syn not in seen:
                seen.add(syn)
                expanded.append(syn)
    return expanded


def product_to_text(prod: Dict[str, Any]) -> str:
    specs = prod.get("specifications") or {}
    spec_parts: List[str] = []
    if isinstance(specs, dict):
        for k, v in specs.items():
            spec_parts.append(f"{k} {v}")
    parts = [
        str(prod.get("name", "")),
        str(prod.get("brand", "")),
        str(prod.get("category", "")),
        str(prod.get("subCategory", "")),
        str(prod.get("shortDescription", "")),
        str(prod.get("description", "")),
        " ".join(prod.get("highlights") or []),
        " ".join(prod.get("features") or []),
        " ".join(prod.get("tags") or []),
        " ".join(spec_parts),
    ]
    return " ".join(p for p in parts if p)


class TfidfBm25Index:
    """Lightweight BM25 + TF-IDF Cosine index built dynamically per candidate batch."""

    def __init__(self, docs_tokens: List[List[str]]) -> None:
        self.n_docs = len(docs_tokens)
        self.doc_freqs: Counter[str] = Counter()
        self.doc_counters: List[Counter[str]] = []
        self.doc_lengths: List[int] = []
        for tokens in docs_tokens:
            c = Counter(tokens)
            self.doc_counters.append(c)
            self.doc_lengths.append(len(tokens))
            for term in c.keys():
                self.doc_freqs[term] += 1
        self.avg_dl = (sum(self.doc_lengths) / self.n_docs) if self.n_docs > 0 else 1.0
        self.idf: Dict[str, float] = {
            term: math.log(1.0 + (self.n_docs - df + 0.5) / (df + 0.5))
            for term, df in self.doc_freqs.items()
        }

        # Precompute TF-IDF L2 norms per document for cosine similarity
        self.doc_norms: List[float] = []
        for c in self.doc_counters:
            sq = 0.0
            for term, tf in c.items():
                w = (1.0 + math.log(tf)) * self.idf.get(term, 0.0)
                sq += w * w
            self.doc_norms.append(math.sqrt(sq) or 1.0)

    def score_bm25_and_cosine(
        self, query_tokens: List[str], doc_idx: int, k1: float = 1.4, b: float = 0.65
    ) -> Tuple[float, float, List[str]]:
        if not query_tokens or doc_idx >= self.n_docs:
            return 0.0, 0.0, []

        c = self.doc_counters[doc_idx]
        dl = self.doc_lengths[doc_idx] or 1
        bm25 = 0.0
        dot = 0.0
        q_counts = Counter(query_tokens)
        q_sq = 0.0
        matched_terms: List[str] = []

        for term, q_tf in q_counts.items():
            idf = self.idf.get(term, 0.0)
            q_w = (1.0 + math.log(q_tf)) * (idf if idf > 0 else 0.5)
            q_sq += q_w * q_w

            tf = c.get(term, 0)
            if tf > 0:
                matched_terms.append(term)
                denom = tf + k1 * (1.0 - b + b * (dl / max(self.avg_dl, 1.0)))
                bm25 += idf * ((tf * (k1 + 1.0)) / max(denom, 1e-6))
                d_w = (1.0 + math.log(tf)) * idf
                dot += q_w * d_w

        q_norm = math.sqrt(q_sq) or 1.0
        cosine = dot / (q_norm * self.doc_norms[doc_idx])
        return bm25, min(1.0, max(0.0, cosine)), matched_terms


def parse_hardware_signals(prod: Dict[str, Any]) -> Dict[str, float]:
    """Extracts structured quantitative hardware metrics from specifications/highlights."""
    text = product_to_text(prod).lower()

    mp_matches = [int(m) for m in re.findall(r"\b(\d{2,3})\s*mp\b", text)]
    max_mp = float(max(mp_matches)) if mp_matches else 12.0

    mah_matches = [int(m) for m in re.findall(r"\b(\d{4,5})\s*mah\b", text)]
    max_mah = float(max(mah_matches)) if mah_matches else 4500.0

    watt_matches = [int(m) for m in re.findall(r"\b(\d{2,3})\s*w\b", text)]
    max_watt = float(max(watt_matches)) if watt_matches else 25.0

    hz_matches = [int(m) for m in re.findall(r"\b(\d{2,3})\s*hz\b", text)]
    max_hz = float(max(hz_matches)) if hz_matches else 60.0

    zoom_matches = [
        float(m)
        for m in re.findall(r"\b(\d+(?:\.\d+)?)\s*x\s*(?:optical|telephoto|periscope|zoom)\b", text)
    ]
    max_zoom = max(zoom_matches) if zoom_matches else 0.0

    inch_matches = [float(m) for m in re.findall(r"\b(\d+(?:\.\d+)?)\s*-?\s*inch\b", text)]
    display_inches = max(inch_matches) if inch_matches else 6.5
    display_big = min(1.0, max(0.2, (display_inches - 5.8) / 1.2))
    smooth_score = min(1.0, max(0.3, max_hz / 120.0))
    rating_val = float(prod.get("rating") or 4.3)
    rating_score = min(1.0, max(0.0, (rating_val - 3.5) / 1.5))
    price_val = float(prod.get("price") or 60000)
    value_comfort = max(0.15, min(1.0, 1.0 - max(0.0, price_val - 40000.0) / 130000.0))

    ram_matches = [int(m) for m in re.findall(r"\b(\d{1,2})\s*gb\s*(?:ram|memory|unified)\b", text)]
    max_ram = float(max(ram_matches)) if ram_matches else 8.0

    chip_tier = 0.5
    if re.search(r"snapdragon\s*8\s*gen\s*[34]|a17\s*pro|a18|m3\s*(?:pro|max)|m4|dimensity\s*9[34]00|kirin\s*9\d{3}", text):
        chip_tier = 1.0
    elif re.search(r"snapdragon\s*8|a16|m2|m3|tensor\s*g[34]|dimensity\s*8", text):
        chip_tier = 0.82
    elif re.search(r"ryzen|intel\s*core\s*(?:i7|i9|ultra)|snapdragon\s*7", text):
        chip_tier = 0.72

    camera_score = min(
        1.0,
        0.30
        + (min(max_mp, 200.0) / 200.0) * 0.35
        + (min(max_zoom, 5.0) / 5.0) * 0.20
        + (0.15 if re.search(r"leica|hasselblad|zeiss|xmage|1-inch|variable aperture", text) else 0.0),
    )
    gaming_score = min(
        1.0,
        0.25
        + chip_tier * 0.45
        + (min(max_hz, 144.0) / 144.0) * 0.18
        + (min(max_ram, 24.0) / 24.0) * 0.12,
    )
    battery_score = min(
        1.0,
        0.25
        + (min(max(max_mah - 3000.0, 0.0), 3000.0) / 3000.0) * 0.50
        + (min(max_watt, 125.0) / 125.0) * 0.25,
    )

    return {
        "max_mp": max_mp,
        "max_mah": max_mah,
        "max_watt": max_watt,
        "max_hz": max_hz,
        "max_zoom": max_zoom,
        "max_ram": max_ram,
        "chip_tier": chip_tier,
        "camera_score": camera_score,
        "gaming_score": gaming_score,
        "battery_score": battery_score,
        "display_big": display_big,
        "smooth_hz": smooth_score,
        "rating": rating_score,
        "value": value_comfort,
    }


def _bayesian_popularity_prior(prod: Dict[str, Any]) -> float:
    rating = float(prod.get("rating") or 4.2)
    review_count = max(0, int(prod.get("reviewCount") or 0))
    sales_count = max(0, int(prod.get("salesCount") or 0))

    # Bayesian smoothed rating (prior = 4.3, weight m = 5)
    smoothed_rating = ((rating * review_count) + (4.3 * 5.0)) / (review_count + 5.0)
    rating_norm = min(1.0, max(0.0, (smoothed_rating - 3.0) / 2.0))
    sales_norm = min(1.0, math.log1p(sales_count) / math.log1p(40.0))
    merch_boost = 0.08 if prod.get("isFeatured") or prod.get("isBestSeller") else 0.0
    return min(1.0, rating_norm * 0.65 + sales_norm * 0.27 + merch_boost)


def recommend_products(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Hybrid ML Recommendation Engine (/recommend):
    Combines TF-IDF semantic matching (customNotes + useCase), quantitative spec parsing,
    budget fit scoring, and real showroom sales popularity priors across 500+ products.
    """
    prefs = payload.get("preferences") or {}
    budget_range = payload.get("budgetRange") or {}
    weights = payload.get("weights") or {}
    candidates: List[Dict[str, Any]] = payload.get("candidates") or []

    if not candidates:
        return {"model": "saitronics-hybrid-ml-v2", "recommendations": []}

    min_budget = float(budget_range.get("min") or 0)
    max_budget_raw = budget_range.get("max")
    max_budget = float(max_budget_raw) if max_budget_raw is not None else None

    use_case = str(prefs.get("useCase") or "everyday").lower()
    camera_pref = str(prefs.get("camera") or "balanced").lower()
    gaming_pref = str(prefs.get("gaming") or "moderate").lower()
    battery_pref = str(prefs.get("battery") or "all-day").lower()
    brand_pref = str(prefs.get("brand") or "").strip().lower()
    custom_notes = str(prefs.get("customNotes") or "").strip()

    clf = get_trained_classifier()
    note_intents = clf.predict_intents(custom_notes, top_k=2) if custom_notes else []

    query_text = " ".join(p for p in [use_case, camera_pref, gaming_pref, battery_pref, custom_notes] if p)
    q_tokens = expand_query_tokens(query_text)
    for ni in note_intents:
        for kw in INTENT_PROFILES.get(ni["intent"], {}).get("keywords", []):
            if kw not in q_tokens:
                q_tokens.append(kw)

    docs_tokens = [tokenize(product_to_text(c)) for c in candidates]
    tfidf = TfidfBm25Index(docs_tokens)

    w_budget = float(weights.get("budgetFit", 30))
    w_use = float(weights.get("useCaseFit", 25))
    w_cam = float(weights.get("camera", 18))
    w_gam = float(weights.get("gaming", 12))
    w_bat = float(weights.get("battery", 10))
    w_rat = float(weights.get("ratingBonus", 5))
    w_sum = max(1.0, w_budget + w_use + w_cam + w_gam + w_bat + w_rat)

    ranked: List[Dict[str, Any]] = []

    for idx, prod in enumerate(candidates):
        price = float(prod.get("price") or 0)
        stock = max(0, int(prod.get("stockCount") or 0))
        if stock <= 0:
            continue

        # Budget alignment
        if max_budget is None and min_budget == 0:
            budget_fit = 0.88
            budget_reason = f"Competitive price at ₹{int(price):,}"
        elif max_budget is not None:
            if min_budget <= price <= max_budget:
                budget_fit = 1.0
                budget_reason = f"Fits cleanly inside ₹{int(min_budget):,}–₹{int(max_budget):,} at ₹{int(price):,}"
            elif price < min_budget:
                under = (min_budget - price) / max(min_budget, 1.0)
                budget_fit = max(0.5, 0.92 - under * 0.4)
                budget_reason = f"Value pick under target bracket at ₹{int(price):,}"
            else:
                over = (price - max_budget) / max(max_budget, 1.0)
                if over > 0.2:
                    continue
                budget_fit = max(0.15, 0.78 - over * 2.5)
                budget_reason = f"Stretch match ({int(round(over * 100))}% over ceiling) at ₹{int(price):,}"
        else:
            budget_fit = 1.0 if price >= min_budget else max(0.45, 0.9 - (min_budget - price) / max(min_budget, 1.0) * 0.5)
            budget_reason = f"Matches flagship tier at ₹{int(price):,}"

        hw = parse_hardware_signals(prod)
        bm25, cosine, matched_terms = tfidf.score_bm25_and_cosine(q_tokens, idx)

        # Target-level calibration
        cam_target = 0.92 if camera_pref == "pro" else (0.68 if camera_pref == "balanced" else 0.42)
        gam_target = 0.92 if gaming_pref == "heavy" else (0.65 if gaming_pref == "moderate" else 0.40)
        bat_target = 0.90 if battery_pref == "endurance" else (0.68 if battery_pref == "all-day" else 0.45)

        cam_align = max(0.0, min(1.0, 1.0 - max(0.0, cam_target - hw["camera_score"]) * 1.45))
        gam_align = max(0.0, min(1.0, 1.0 - max(0.0, gam_target - hw["gaming_score"]) * 1.45))
        bat_align = max(0.0, min(1.0, 1.0 - max(0.0, bat_target - hw["battery_score"]) * 1.45))

        # Use-case alignment + Semantic vector match + Sales popularity prior
        use_base = {
            "photography": hw["camera_score"],
            "gaming": hw["gaming_score"],
            "business": (hw["chip_tier"] * 0.55 + hw["battery_score"] * 0.45),
            "audio": 0.95 if "audio" in str(prod.get("category", "")).lower() else 0.55,
            "everyday": (hw["chip_tier"] * 0.4 + hw["battery_score"] * 0.35 + hw["camera_score"] * 0.25),
        }.get(use_case, 0.7)

        semantic_boost = min(0.30, cosine * 0.45 + min(bm25, 4.0) * 0.04)
        intent_bonus = 0.0
        if note_intents:
            for ni in note_intents:
                prof = INTENT_PROFILES.get(ni["intent"], {})
                attr_w = prof.get("attr_weights") or {}
                if attr_w:
                    attr_val = sum(
                        hw.get(k if k in hw else f"{k}_score", 0.5) * float(w)
                        for k, w in attr_w.items()
                    )
                    intent_bonus += attr_val * ni["confidence"] * 0.22
                prod_blob = f"{prod.get('name', '')} {prod.get('subCategory', '')}".lower()
                if any(ak in prod_blob for ak in (prof.get("avoid_keywords") or [])):
                    intent_bonus -= 0.10

        use_fit = min(1.0, max(0.0, use_base * 0.78 + semantic_boost + intent_bonus))

        brand_bonus = 0.06 if (brand_pref and str(prod.get("brand", "")).lower() == brand_pref) else 0.0
        popularity = _bayesian_popularity_prior(prod)

        weighted_01 = (
            budget_fit * w_budget
            + use_fit * w_use
            + cam_align * w_cam
            + gam_align * w_gam
            + bat_align * w_bat
            + popularity * w_rat
        ) / w_sum

        score_pct = min(99, max(45, int(round((weighted_01 + brand_bonus) * 100))))

        reasons = [budget_reason]
        if battery_pref == "endurance" and (hw["max_mah"] >= 4800 or hw["max_watt"] >= 65):
            reasons.append(f"{int(hw['max_mah'])}mAh battery with {int(hw['max_watt'])}W fast charging")
        if use_case == "photography" or (camera_pref == "pro" and hw["camera_score"] >= 0.75):
            reasons.append(
                f"Pro optics ({int(hw['max_mp'])}MP"
                + (f", {hw['max_zoom']}x zoom)" if hw["max_zoom"] >= 2 else " camera system)")
            )
        elif camera_pref == "balanced" and hw["camera_score"] >= 0.65:
            reasons.append(
                f"Sharp optics ({int(hw['max_mp'])}MP"
                + (f", {hw['max_zoom']}x zoom)" if hw["max_zoom"] >= 2 else " camera system)")
            )
        if hw["max_mah"] >= 5000 or hw["max_watt"] >= 65:
            reasons.append(f"{int(hw['max_mah'])}mAh battery with {int(hw['max_watt'])}W fast charging")
        if hw["max_hz"] >= 120:
            reasons.append(f"Smooth {int(hw['max_hz'])}Hz display & responsive performance")
        if hw["chip_tier"] >= 0.8:
            reasons.append("Flagship-class processor architecture for sustained speed")
        if int(prod.get("salesCount") or 0) >= 2:
            reasons.append(f"Proven showroom seller ({int(prod['salesCount'])} verified orders)")
        if custom_notes and matched_terms:
            reasons.append(f"Matches your note keywords: {', '.join(matched_terms[:3])}")
        reasons.append(f"Ready to ship or pick up ({stock} units in stock)")

        ranked.append(
            {
                "productId": str(prod.get("id") or prod.get("_id") or ""),
                "slug": str(prod.get("slug") or ""),
                "score": score_pct,
                "reasons": list(dict.fromkeys(reasons))[:4],
                "_tie": (popularity, stock),
            }
        )

    ranked.sort(key=lambda r: (r["score"], r["_tie"][0], r["_tie"][1]), reverse=True)
    for item in ranked:
        item.pop("_tie", None)

    return {
        "model": "saitronics-hybrid-ml-v2",
        "evaluated": len(candidates),
        "recommendations": ranked,
    }


_SPEC_UNIT_RE = re.compile(r"^\d+(?:\.\d+)?(?:g|k|w|hz|mp|mah|gb|tb|mm|nm|fps|h|hrs|hr|x|inch)$", re.I)
_MODEL_CODE_RE = re.compile(r"^(?:[a-z]{1,4}\d{1,4}[a-z]{0,2}|\d{1,3})$", re.I)


def _extract_query_constraints(
    raw_query: str, base_tokens: List[str], candidates: List[Dict[str, Any]]
) -> Tuple[set[str], List[str]]:
    """Extracts explicit brand constraints and alphanumeric model-code tokens from the query."""
    catalog_brands = {
        str(c.get("brand") or "").strip().lower()
        for c in candidates
        if c.get("brand")
    }
    known_brands = KNOWN_BRANDS | catalog_brands

    normalized = raw_query.lower()
    normalized = re.sub(r"\bsam\s+sung\b", "samsung", normalized)
    normalized = re.sub(r"\bone\s+plus\b", "oneplus", normalized)
    normalized = re.sub(r"\bi\s+phone\b", "iphone", normalized)
    normalized = re.sub(r"\bmac\s+book\b", "macbook", normalized)
    normalized = re.sub(r"\bair\s+pods\b", "airpods", normalized)
    norm_tokens = tokenize(normalized)

    query_brands: set[str] = set()
    for tok in norm_tokens:
        if tok in known_brands:
            query_brands.add(tok)
        elif tok in BRAND_PRODUCT_LINES:
            query_brands.add(BRAND_PRODUCT_LINES[tok])

    model_tokens: List[str] = []
    for tok in base_tokens:
        if _SPEC_UNIT_RE.match(tok):
            continue
        if any(ch.isdigit() for ch in tok) and _MODEL_CODE_RE.match(tok):
            # Exclude 4+ digit price-like numbers
            if tok.isdigit() and int(tok) >= 500:
                continue
            model_tokens.append(tok)

    return query_brands, model_tokens


def rank_search_products(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Trained Hybrid Search Reranker for 500+ Products (/search):
    1. Brand & model-code extraction (prevents cross-brand spec leakage like ASUS
       'Samsung AMOLED' matching 'samsung phones', and blocks missing models like 'samsung s26').
    2. Trained ML Intent Classifier (12 classes) + Trained Logistic Relevance Ranker (10 features).
    3. BM25 + TF-IDF Cosine semantic relevance + hardware attribute affinity + Bayesian popularity.
    """
    raw_query = str(payload.get("query") or "").strip()
    candidates: List[Dict[str, Any]] = payload.get("candidates") or []
    limit = max(1, min(100, int(payload.get("limit") or 40)))

    if not raw_query or not candidates:
        return {
            "model": "saitronics-trained-search-v3",
            "results": [],
            "matchedConcepts": [],
            "predictedIntents": [],
        }

    q_lower = raw_query.lower()
    q_collapsed = re.sub(r"[^a-z0-9]", "", q_lower)
    base_tokens = tokenize(raw_query)
    query_brands, model_tokens = _extract_query_constraints(raw_query, base_tokens, candidates)

    # Pre-check literal lexical matches across candidates
    lexical_cache: List[Tuple[float, float, float, float, float]] = []
    max_literal = 0.0
    for prod in candidates:
        name = str(prod.get("name") or "").lower()
        brand = str(prod.get("brand") or "").lower()
        slug = str(prod.get("slug") or "").lower()
        name_collapsed = re.sub(r"[^a-z0-9]", "", name)
        name_words = tokenize(f"{brand} {name} {slug}")

        exact_score = 0.0
        if name == q_lower or name_collapsed == q_collapsed:
            exact_score = 120.0
        elif q_collapsed and q_collapsed in name_collapsed:
            exact_score = 88.0 if name_collapsed.startswith(q_collapsed) else 68.0
        elif q_lower in f"{brand} {name}":
            exact_score = 62.0

        fuzzy_score = 0.0
        matched_non_cat = 0
        non_cat_tokens = [t for t in base_tokens if t not in {"phone", "phones", "smartphone", "smartphones", "mobile", "laptop", "laptops", "tablet", "tablets", "watch", "watches", "headphone", "headphones", "earbuds", "speaker", "speakers"}]
        for qt in base_tokens:
            qt_has_digit = any(c.isdigit() for c in qt)
            best_tok = 0.0
            for nw in name_words:
                if qt == nw:
                    best_tok = 1.0
                    break
                if nw.startswith(qt) or qt in nw:
                    # Guard numeric model tokens from substring mismatch (e.g. '6' in '16')
                    if qt_has_digit and nw.isdigit() and qt != nw:
                        continue
                    best_tok = max(best_tok, 0.85)
                elif not qt_has_digit and len(qt) >= 3 and len(nw) >= 3 and not any(c.isdigit() for c in nw):
                    ratio = SequenceMatcher(None, qt, nw).ratio()
                    if ratio >= 0.72:
                        best_tok = max(best_tok, ratio * 0.82)
            fuzzy_score += best_tok * 26.0
            if qt in non_cat_tokens and best_tok >= 0.70:
                matched_non_cat += 1

        name_coverage = (matched_non_cat / len(non_cat_tokens)) if non_cat_tokens else 1.0

        # Model-code exact check (e.g. 's26' must exist in product name/slug/collapsed name)
        if model_tokens:
            hits = sum(
                1
                for mt in model_tokens
                if mt in name_words or (len(mt) >= 2 and not mt.isdigit() and mt in name_collapsed)
            )
            model_code_match = hits / len(model_tokens)
            model_code_mismatch = 1.0 if hits < len(model_tokens) else 0.0
        else:
            model_code_match = 0.0
            model_code_mismatch = 0.0

        lexical_cache.append((exact_score, fuzzy_score, name_coverage, model_code_match, model_code_mismatch))
        max_literal = max(max_literal, exact_score + fuzzy_score)

    clf = get_trained_classifier()
    predicted_intents = clf.predict_intents(raw_query, top_k=2)
    top_intent_is_lookup = bool(
        predicted_intents and INTENT_PROFILES.get(predicted_intents[0]["intent"], {}).get("is_lexical_lookup")
    )

    # Activate intent semantic expansion ONLY for persona/use-case queries without explicit brand/model lookups
    use_intent_mode = (
        bool(predicted_intents)
        and not top_intent_is_lookup
        and not query_brands
        and not model_tokens
        and max_literal < 45.0
    )

    expanded_tokens = expand_query_tokens(raw_query)
    if use_intent_mode:
        seen_exp = set(expanded_tokens)
        for pred in predicted_intents:
            prof = INTENT_PROFILES.get(pred["intent"], {})
            for kw in prof.get("keywords", []):
                if kw not in seen_exp:
                    seen_exp.add(kw)
                    expanded_tokens.append(kw)

    docs_tokens = [tokenize(product_to_text(c)) for c in candidates]
    tfidf = TfidfBm25Index(docs_tokens)

    scored: List[Dict[str, Any]] = []
    detected_concepts: Counter[str] = Counter()

    for idx, prod in enumerate(candidates):
        prod_brand = str(prod.get("brand") or "").strip().lower()
        brand_match = 1.0 if (query_brands and prod_brand in query_brands) else 0.0
        brand_mismatch = 1.0 if (query_brands and prod_brand not in query_brands) else 0.0
        if brand_mismatch > 0:
            continue

        exact_score, fuzzy_score, name_coverage, model_code_match, model_code_mismatch = lexical_cache[idx]
        if model_code_mismatch > 0:
            continue

        slug = str(prod.get("slug") or "").lower()

        bm25, cosine, matched_terms = tfidf.score_bm25_and_cosine(expanded_tokens, idx)
        semantic_score = bm25 * 11.5 + cosine * 38.0

        if base_tokens:
            direct_hits = sum(1 for t in base_tokens if t in matched_terms)
            semantic_score += direct_hits * 10.0

        intent_score = 0.0
        intent_align_01 = 0.0
        if use_intent_mode:
            hw = parse_hardware_signals(prod)
            prod_cat = str(prod.get("category") or "").lower()
            prod_blob = f"{prod.get('name', '')} {prod.get('subCategory', '')} {' '.join(prod.get('tags') or [])}".lower()

            for pred in predicted_intents:
                prof = INTENT_PROFILES.get(pred["intent"], {})
                if prof.get("is_lexical_lookup"):
                    continue
                conf = float(pred["confidence"])
                attr_w = prof.get("attr_weights") or {}
                attr_sum = sum(
                    hw.get(k if k in hw else f"{k}_score", 0.5) * float(w)
                    for k, w in attr_w.items()
                )
                pref_cats = prof.get("preferred_categories") or []
                cat_adj = 18.0 if (not pref_cats or prod_cat in pref_cats) else -14.0
                avoid_pen = (
                    -16.0
                    if any(ak in prod_blob for ak in (prof.get("avoid_keywords") or []))
                    else 0.0
                )
                intent_score += conf * (attr_sum * 38.0 + cat_adj + avoid_pen)
                intent_align_01 = max(intent_align_01, min(1.0, max(0.0, attr_sum)))

        pop_01 = _bayesian_popularity_prior(prod)
        popularity = pop_01 * 10.0
        in_stock_bonus = 4.0 if (prod.get("inStock") and int(prod.get("stockCount") or 0) > 0) else 0.0

        # Trained Logistic Search Ranker probability [0, 1]
        ranker_features = [
            min(1.0, exact_score / 120.0),
            brand_match,
            brand_mismatch,
            model_code_match,
            model_code_mismatch,
            name_coverage,
            min(1.0, bm25 / 5.0),
            cosine,
            intent_align_01,
            pop_01,
        ]
        ranker_prob = clf.score_ranker(ranker_features)

        total_score = (
            exact_score
            + fuzzy_score
            + semantic_score
            + intent_score
            + ranker_prob * 25.0
            + popularity
            + in_stock_bonus
        )

        # Require genuine relevance from either lexical match, semantic+ranker, or intent
        has_brand_match_only = bool(query_brands and brand_match > 0)
        if not has_brand_match_only and exact_score == 0 and fuzzy_score < 12.0 and semantic_score < 8.0 and intent_score < 14.0:
            continue
        if ranker_prob < 0.35 and exact_score == 0 and fuzzy_score < 18.0 and intent_score < 14.0:
            continue

        for m in matched_terms:
            if m not in base_tokens:
                detected_concepts[m] += 1

        scored.append(
            {
                "id": str(prod.get("id") or prod.get("_id") or ""),
                "slug": slug,
                "score": round(total_score, 3),
                "matchedTerms": matched_terms[:5],
            }
        )

    scored.sort(key=lambda r: r["score"], reverse=True)
    top_concepts: List[str] = []
    if use_intent_mode:
        for pred in predicted_intents[:1]:
            label = INTENT_PROFILES.get(pred["intent"], {}).get("label")
            if label:
                top_concepts.append(label)
    for term, _ in detected_concepts.most_common(5):
        if term not in top_concepts and len(top_concepts) < 5:
            top_concepts.append(term)

    return {
        "model": "saitronics-trained-search-v3",
        "results": scored[:limit],
        "matchedConcepts": top_concepts,
        "predictedIntents": predicted_intents if use_intent_mode else [],
    }


def analyze_comparison(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Comparison Intelligence & Similar Device Finder (/compare):
    - Generates data-backed winner badges & "Who Should Buy Which" verdicts (never modifies factual specs).
    - Finds top 4 comparable in-stock alternatives across a 500+ product pool using TF-IDF cosine + price proximity.
    """
    compared: List[Dict[str, Any]] = payload.get("comparedProducts") or []
    candidate_pool: List[Dict[str, Any]] = payload.get("candidatePool") or []

    if not compared:
        return {
            "model": "saitronics-compare-ml-v2",
            "winners": {},
            "verdicts": [],
            "summary": "",
            "similarAlternatives": [],
        }

    analyzed = []
    for p in compared:
        hw = parse_hardware_signals(p)
        pop = _bayesian_popularity_prior(p)
        price = max(1.0, float(p.get("price") or 1))
        # Overall utility + Value score (performance+camera+battery per ₹10,000)
        utility = hw["camera_score"] * 0.34 + hw["gaming_score"] * 0.34 + hw["battery_score"] * 0.24 + pop * 0.08
        value_index = (utility * 100000.0) / price
        analyzed.append({"prod": p, "hw": hw, "pop": pop, "utility": utility, "value": value_index, "price": price})

    winners: Dict[str, Dict[str, str]] = {}
    verdicts: List[Dict[str, str]] = []
    summary = ""

    if len(analyzed) >= 2:
        best_overall = max(analyzed, key=lambda x: x["utility"])
        best_value = max(analyzed, key=lambda x: x["value"])
        best_camera = max(analyzed, key=lambda x: x["hw"]["camera_score"])
        best_battery = max(analyzed, key=lambda x: x["hw"]["battery_score"])
        best_perf = max(analyzed, key=lambda x: x["hw"]["gaming_score"])

        def pick_info(entry: Dict[str, Any], detail: str) -> Dict[str, str]:
            p = entry["prod"]
            return {
                "slug": str(p.get("slug") or ""),
                "name": str(p.get("name") or ""),
                "detail": detail,
            }

        winners = {
            "overall": pick_info(best_overall, f"{int(round(best_overall['utility'] * 100))}/100 balanced hardware index"),
            "value": pick_info(best_value, f"Highest spec-to-price ratio at ₹{int(best_value['price']):,}"),
            "camera": pick_info(
                best_camera,
                f"{int(best_camera['hw']['max_mp'])}MP optics"
                + (f" ({best_camera['hw']['max_zoom']}x zoom)" if best_camera["hw"]["max_zoom"] >= 2 else ""),
            ),
            "battery": pick_info(
                best_battery,
                f"{int(best_battery['hw']['max_mah'])}mAh • {int(best_battery['hw']['max_watt'])}W charge",
            ),
            "performance": pick_info(best_perf, f"{int(best_perf['hw']['max_hz'])}Hz • Top-tier chipset score"),
        }

        for entry in analyzed:
            p = entry["prod"]
            s = str(p.get("slug") or "")
            tags: List[str] = []
            if best_overall["prod"].get("slug") == s:
                tags.append("Best Overall Hardware")
            if best_value["prod"].get("slug") == s:
                tags.append("Best Value for Money")
            if best_camera["prod"].get("slug") == s:
                tags.append("Best Camera")
            if best_battery["prod"].get("slug") == s:
                tags.append("Longest Battery / Charging")
            if best_perf["prod"].get("slug") == s and "Best Overall Hardware" not in tags:
                tags.append("Top Gaming & Speed")
            if not tags:
                tags.append("Balanced Alternative")

            verdicts.append(
                {
                    "slug": s,
                    "name": str(p.get("name") or ""),
                    "badge": tags[0],
                    "reason": ", ".join(tags),
                }
            )

        if best_overall["prod"].get("slug") == best_value["prod"].get("slug"):
            summary = f"{best_overall['prod'].get('name')} leads both overall hardware scoring and value per rupee" + (
                f", while {best_camera['prod'].get('name')} wins on camera optics."
                if best_camera["prod"].get("slug") != best_overall["prod"].get("slug")
                else "."
            )
        else:
            summary = (
                f"{best_overall['prod'].get('name')} leads overall hardware scoring, while "
                f"{best_value['prod'].get('name')} delivers the highest value per rupee"
                + (
                    f" and {best_camera['prod'].get('name')} wins on camera optics."
                    if best_camera["prod"].get("slug") != best_overall["prod"].get("slug")
                    else "."
                )
            )

    # Cosine similarity across remaining candidatePool for 500+ alternatives
    compared_slugs = {str(p.get("slug") or "").lower() for p in compared}
    compared_cats = {str(p.get("category") or "").lower() for p in compared if p.get("category")}
    avg_price = sum(float(p.get("price") or 0) for p in compared) / max(1, len(compared))

    alternatives_pool = [
        p
        for p in candidate_pool
        if str(p.get("slug") or "").lower() not in compared_slugs
        and p.get("inStock") is not False
        and int(p.get("stockCount") or 0) > 0
    ]

    similar_alternatives: List[Dict[str, Any]] = []
    if alternatives_pool:
        anchor_tokens = expand_query_tokens(" ".join(product_to_text(p) for p in compared))
        docs_tokens = [tokenize(product_to_text(c)) for c in alternatives_pool]
        tfidf = TfidfBm25Index(docs_tokens)

        scored_alts: List[Tuple[float, Dict[str, Any]]] = []
        for idx, alt in enumerate(alternatives_pool):
            _, cosine, _ = tfidf.score_bm25_and_cosine(anchor_tokens, idx)
            cat_match = 0.28 if str(alt.get("category") or "").lower() in compared_cats else 0.0
            alt_price = float(alt.get("price") or avg_price)
            price_diff_ratio = abs(alt_price - avg_price) / max(avg_price, 1.0)
            price_sim = max(0.0, 1.0 - price_diff_ratio) * 0.28
            pop = _bayesian_popularity_prior(alt) * 0.14
            sim_score = cosine * 0.45 + cat_match + price_sim + pop
            scored_alts.append((sim_score, alt))

        scored_alts.sort(key=lambda pair: pair[0], reverse=True)
        for sim_score, alt in scored_alts[:4]:
            similar_alternatives.append(
                {
                    "id": str(alt.get("id") or alt.get("_id") or ""),
                    "slug": str(alt.get("slug") or ""),
                    "name": str(alt.get("name") or ""),
                    "brand": str(alt.get("brand") or ""),
                    "price": alt.get("price"),
                    "similarityScore": min(99, max(50, int(round(sim_score * 100)))),
                }
            )

    return {
        "model": "saitronics-compare-ml-v2",
        "winners": winners,
        "verdicts": verdicts,
        "summary": summary,
        "similarAlternatives": similar_alternatives,
    }
