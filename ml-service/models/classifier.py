"""
Pure-Python Trained ML Intent Classifier for Saitronics Search & Advisor.

Combines:
1. Multinomial Naive Bayes over word unigrams, bigrams, and character n-grams (3-5)
2. L2-normalized TF-IDF Class Centroid Cosine Similarity

Trained via `train.py` and persisted to `ml-service/artifacts/search_intent_model.json`.
"""

from __future__ import annotations

import json
import math
import os
import random
import re
from collections import Counter, defaultdict
from typing import Any, Dict, List, Optional, Tuple


MODEL_STOP_WORDS = {
    "a", "an", "the", "is", "it", "to", "of", "in", "on", "at", "by", "with",
    "and", "or", "me", "my", "i", "need", "want", "looking", "suggest", "recommend",
    "find", "show", "buy", "get", "under", "below", "above", "over", "between",
    "rs", "inr", "rupees", "price", "budget",
}


def extract_features(text: str) -> List[str]:
    """Extracts word unigrams, bigrams, and boundary-padded character n-grams (3..5)."""
    if not text:
        return []
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", text.lower()).strip()
    raw_words = [w for w in cleaned.split() if len(w) >= 2]
    words = [w for w in raw_words if w not in MODEL_STOP_WORDS]
    if not words:
        words = raw_words

    feats: List[str] = []
    # Word unigrams (weighted 2x by duplication for stronger lexical signal)
    for w in words:
        feats.append(f"w:{w}")
        feats.append(f"w:{w}")

    # Word bigrams
    for i in range(len(words) - 1):
        feats.append(f"b:{words[i]}_{words[i + 1]}")

    # Character n-grams (3..5) on meaningful words for morphology & typo resilience
    for w in words:
        if len(w) < 3:
            continue
        padded = f"<{w}>"
        for n in (3, 4, 5):
            if len(padded) >= n:
                for i in range(len(padded) - n + 1):
                    feats.append(f"c:{padded[i : i + n]}")

    return feats


class TrainedIntentClassifier:
    """Trained Word+Char-NGram Naive Bayes + TF-IDF Centroid ensemble."""

    def __init__(self) -> None:
        self.classes: List[str] = []
        self.vocab: Dict[str, int] = {}
        self.idf: List[float] = []
        self.class_log_prior: Dict[str, float] = {}
        self.feature_log_prob: Dict[str, List[float]] = {}
        self.class_centroids: Dict[str, List[float]] = {}
        self.ranker_weights: List[float] = []
        self.ranker_bias: float = 0.0
        self.metadata: Dict[str, Any] = {}

    def fit(self, samples: List[Tuple[str, str]], alpha: float = 0.5) -> "TrainedIntentClassifier":
        docs_feats = [extract_features(text) for text, _ in samples]
        labels = [label for _, label in samples]
        self.classes = sorted(set(labels))

        # Build vocabulary (keep features appearing >= 1 time)
        df: Counter[str] = Counter()
        for feats in docs_feats:
            for f in set(feats):
                df[f] += 1

        vocab_terms = sorted(df.keys())
        self.vocab = {term: idx for idx, term in enumerate(vocab_terms)}
        v_size = len(self.vocab)
        n_docs = len(samples)

        self.idf = [0.0] * v_size
        for term, idx in self.vocab.items():
            self.idf[idx] = math.log((1.0 + n_docs) / (1.0 + df[term])) + 1.0

        # Multinomial Naive Bayes counts + TF-IDF centroid accumulators
        class_doc_counts: Counter[str] = Counter(labels)
        class_feat_counts: Dict[str, List[float]] = {c: [0.0] * v_size for c in self.classes}
        class_total_feats: Dict[str, float] = {c: 0.0 for c in self.classes}
        centroid_sums: Dict[str, List[float]] = {c: [0.0] * v_size for c in self.classes}

        for feats, label in zip(docs_feats, labels):
            tf_map: Counter[int] = Counter()
            for f in feats:
                idx = self.vocab.get(f)
                if idx is not None:
                    tf_map[idx] += 1
                    class_feat_counts[label][idx] += 1.0
                    class_total_feats[label] += 1.0

            # L2-normalized TF-IDF vector for sample
            sq = 0.0
            vec: Dict[int, float] = {}
            for idx, tf in tf_map.items():
                w = (1.0 + math.log(tf)) * self.idf[idx]
                vec[idx] = w
                sq += w * w
            norm = math.sqrt(sq) or 1.0
            c_sum = centroid_sums[label]
            for idx, w in vec.items():
                c_sum[idx] += w / norm

        self.class_log_prior = {}
        self.feature_log_prob = {}
        self.class_centroids = {}

        for c in self.classes:
            self.class_log_prior[c] = math.log(class_doc_counts[c] / max(1, n_docs))
            denom = class_total_feats[c] + alpha * v_size
            counts = class_feat_counts[c]
            self.feature_log_prob[c] = [
                math.log((cnt + alpha) / max(denom, 1e-9)) for cnt in counts
            ]

            c_vec = centroid_sums[c]
            c_sq = sum(v * v for v in c_vec)
            c_norm = math.sqrt(c_sq) or 1.0
            self.class_centroids[c] = [v / c_norm for v in c_vec]

        return self

    def predict(self, text: str, top_k: int = 3) -> List[Tuple[str, float]]:
        if not self.classes or not self.vocab:
            return []

        feats = extract_features(text)
        tf_map: Counter[int] = Counter()
        for f in feats:
            idx = self.vocab.get(f)
            if idx is not None:
                tf_map[idx] += 1

        if not tf_map:
            return []

        # Query TF-IDF vector
        sq = 0.0
        q_vec: Dict[int, float] = {}
        for idx, tf in tf_map.items():
            w = (1.0 + math.log(tf)) * self.idf[idx]
            q_vec[idx] = w
            sq += w * w
        q_norm = math.sqrt(sq) or 1.0

        nb_scores: Dict[str, float] = {}
        cos_scores: Dict[str, float] = {}

        for c in self.classes:
            log_p = self.class_log_prior[c]
            feat_lp = self.feature_log_prob[c]
            centroid = self.class_centroids[c]

            dot = 0.0
            for idx, tf in tf_map.items():
                log_p += tf * feat_lp[idx]
                dot += (q_vec[idx] / q_norm) * centroid[idx]

            nb_scores[c] = log_p
            cos_scores[c] = max(0.0, dot)

        # Convert NB log-posteriors to softmax probabilities
        max_nb = max(nb_scores.values())
        exp_nb = {c: math.exp(max(-30.0, s - max_nb)) for c, s in nb_scores.items()}
        sum_nb = sum(exp_nb.values()) or 1.0
        nb_probs = {c: v / sum_nb for c, v in exp_nb.items()}

        # Normalize cosine scores
        sum_cos = sum(cos_scores.values()) or 1.0
        cos_probs = {c: v / sum_cos for c, v in cos_scores.items()}

        blended = {
            c: 0.58 * nb_probs[c] + 0.42 * cos_probs[c]
            for c in self.classes
        }
        ranked = sorted(blended.items(), key=lambda kv: kv[1], reverse=True)
        return ranked[:top_k]

    def predict_intents(
        self,
        text: str,
        top_k: int = 2,
        min_prob: float = 0.28,
        min_cosine: float = 0.14,
    ) -> List[Dict[str, Any]]:
        """
        Predicts confident shopping intents with an out-of-domain cosine gate so
        unrelated/random strings (e.g. 'washing machine' or 'asdfghjkl') do not
        spuriously trigger electronics shopping intents.
        """
        if not self.classes or not self.vocab:
            return []

        feats = extract_features(text)
        tf_map: Counter[int] = Counter()
        word_hits = 0
        for f in feats:
            idx = self.vocab.get(f)
            if idx is not None:
                tf_map[idx] += 1
                if f.startswith("w:") or f.startswith("b:"):
                    word_hits += 1

        if not tf_map or (word_hits == 0 and len(tf_map) < 3):
            return []

        sq = 0.0
        q_vec: Dict[int, float] = {}
        for idx, tf in tf_map.items():
            w = (1.0 + math.log(tf)) * self.idf[idx]
            q_vec[idx] = w
            sq += w * w
        q_norm = math.sqrt(sq) or 1.0

        nb_scores: Dict[str, float] = {}
        cos_scores: Dict[str, float] = {}
        for c in self.classes:
            log_p = self.class_log_prior[c]
            feat_lp = self.feature_log_prob[c]
            centroid = self.class_centroids[c]
            dot = 0.0
            for idx, tf in tf_map.items():
                log_p += tf * feat_lp[idx]
                dot += (q_vec[idx] / q_norm) * centroid[idx]
            nb_scores[c] = log_p
            cos_scores[c] = max(0.0, dot)

        max_nb = max(nb_scores.values())
        exp_nb = {c: math.exp(max(-30.0, s - max_nb)) for c, s in nb_scores.items()}
        sum_nb = sum(exp_nb.values()) or 1.0
        nb_probs = {c: v / sum_nb for c, v in exp_nb.items()}

        sum_cos = sum(cos_scores.values()) or 1.0
        cos_probs = {c: v / sum_cos for c, v in cos_scores.items()}

        blended = {c: 0.58 * nb_probs[c] + 0.42 * cos_probs[c] for c in self.classes}
        ranked = sorted(blended.items(), key=lambda kv: kv[1], reverse=True)

        results: List[Dict[str, Any]] = []
        for intent, prob in ranked[:top_k]:
            raw_cos = cos_scores[intent]
            if prob >= min_prob and raw_cos >= min_cosine:
                results.append(
                    {
                        "intent": intent,
                        "confidence": round(prob, 4),
                        "cosine": round(raw_cos, 4),
                    }
                )
        return results

    def evaluate_cv(
        self, samples: List[Tuple[str, str]], k_folds: int = 5, seed: int = 42
    ) -> Dict[str, Any]:
        rng = random.Random(seed)
        by_class: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
        for item in samples:
            by_class[item[1]].append(item)

        folds: List[List[Tuple[str, str]]] = [[] for _ in range(k_folds)]
        for cls_items in by_class.values():
            shuffled = list(cls_items)
            rng.shuffle(shuffled)
            for i, item in enumerate(shuffled):
                folds[i % k_folds].append(item)

        total = 0
        correct_top1 = 0
        correct_top2 = 0
        tp: Counter[str] = Counter()
        fp: Counter[str] = Counter()
        fn: Counter[str] = Counter()

        for fold_idx in range(k_folds):
            val_set = folds[fold_idx]
            train_set = [
                item
                for idx, f in enumerate(folds)
                if idx != fold_idx
                for item in f
            ]
            clf = TrainedIntentClassifier().fit(train_set)
            for text, truth in val_set:
                preds = clf.predict(text, top_k=2)
                total += 1
                top1 = preds[0][0] if preds else ""
                top2 = [p[0] for p in preds]
                if top1 == truth:
                    correct_top1 += 1
                    tp[truth] += 1
                else:
                    fp[top1] += 1
                    fn[truth] += 1
                if truth in top2:
                    correct_top2 += 1

        f1_scores: Dict[str, float] = {}
        for c in sorted(by_class.keys()):
            prec = tp[c] / max(1, tp[c] + fp[c])
            rec = tp[c] / max(1, tp[c] + fn[c])
            f1_scores[c] = round((2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0, 4)

        macro_f1 = round(sum(f1_scores.values()) / max(1, len(f1_scores)), 4)
        return {
            "samples": total,
            "kFolds": k_folds,
            "cvTop1Accuracy": round(correct_top1 / max(1, total), 4),
            "cvTop2Accuracy": round(correct_top2 / max(1, total), 4),
            "macroF1": macro_f1,
            "perIntentF1": f1_scores,
        }

    def save(self, path: str) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        payload = {
            "version": "1.0.0",
            "classes": self.classes,
            "vocab": self.vocab,
            "idf": [round(x, 6) for x in self.idf],
            "class_log_prior": self.class_log_prior,
            "feature_log_prob": {
                c: [round(x, 6) for x in arr] for c, arr in self.feature_log_prob.items()
            },
            "class_centroids": {
                c: [round(x, 6) for x in arr] for c, arr in self.class_centroids.items()
            },
            "ranker_weights": [round(x, 6) for x in self.ranker_weights],
            "ranker_bias": round(self.ranker_bias, 6),
            "metadata": self.metadata,
        }
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False)

    @classmethod
    def load(cls, path: str) -> Optional["TrainedIntentClassifier"]:
        if not os.path.exists(path):
            return None
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        inst = cls()
        inst.classes = list(data.get("classes") or [])
        inst.vocab = {str(k): int(v) for k, v in (data.get("vocab") or {}).items()}
        inst.idf = [float(x) for x in (data.get("idf") or [])]
        inst.class_log_prior = {
            str(k): float(v) for k, v in (data.get("class_log_prior") or {}).items()
        }
        inst.feature_log_prob = {
            str(k): [float(x) for x in arr]
            for k, arr in (data.get("feature_log_prob") or {}).items()
        }
        inst.class_centroids = {
            str(k): [float(x) for x in arr]
            for k, arr in (data.get("class_centroids") or {}).items()
        }
        inst.ranker_weights = [float(x) for x in (data.get("ranker_weights") or [])]
        inst.ranker_bias = float(data.get("ranker_bias") or 0.0)
        inst.metadata = dict(data.get("metadata") or {})
        return inst

    def fit_ranker(
        self,
        pairs: List[Tuple[List[float], int]],
        epochs: int = 350,
        lr: float = 0.25,
        l2: float = 0.005,
    ) -> Dict[str, Any]:
        """Trains a L2-regularized Logistic Regression search relevance ranker via SGD/GD."""
        if not pairs:
            return {"rankerAccuracy": 0.0}
        n_features = len(pairs[0][0])
        weights = [0.0] * n_features
        bias = 0.0
        n = float(len(pairs))

        for epoch in range(epochs):
            step_lr = lr / (1.0 + 0.008 * epoch)
            grad_w = [0.0] * n_features
            grad_b = 0.0
            for x, y in pairs:
                z = bias + sum(wi * xi for wi, xi in zip(weights, x))
                z = max(-30.0, min(30.0, z))
                prob = 1.0 / (1.0 + math.exp(-z))
                err = prob - float(y)
                grad_b += err
                for j in range(n_features):
                    grad_w[j] += err * x[j]

            bias -= step_lr * (grad_b / n)
            for j in range(n_features):
                weights[j] -= step_lr * ((grad_w[j] / n) + l2 * weights[j])

        self.ranker_weights = weights
        self.ranker_bias = bias

        correct = 0
        for x, y in pairs:
            prob = self.score_ranker(x)
            pred = 1 if prob >= 0.5 else 0
            if pred == y:
                correct += 1
        return {
            "rankerFeatures": n_features,
            "rankerSamples": len(pairs),
            "rankerAccuracy": round(correct / max(1, len(pairs)), 4),
        }

    def score_ranker(self, features: List[float]) -> float:
        """Returns calibrated relevance probability [0, 1] from the trained logistic ranker."""
        if not self.ranker_weights or len(features) != len(self.ranker_weights):
            return 0.5
        z = self.ranker_bias + sum(w * f for w, f in zip(self.ranker_weights, features))
        z = max(-30.0, min(30.0, z))
        return 1.0 / (1.0 + math.exp(-z))
