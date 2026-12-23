"""
Training entrypoint for Saitronics ML Intent & Semantic Search Model.

Usage:
    python train.py
    npm --prefix ml-service run train
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict

from data.training_data import build_ranker_training_pairs, build_training_corpus
from models.classifier import TrainedIntentClassifier


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ARTIFACT_PATH = os.path.join(BASE_DIR, "artifacts", "search_intent_model.json")


def train_and_save(artifact_path: str = DEFAULT_ARTIFACT_PATH) -> Dict[str, Any]:
    t0 = time.perf_counter()
    corpus = build_training_corpus()
    ranker_pairs = build_ranker_training_pairs()

    clf = TrainedIntentClassifier()
    cv_metrics = clf.evaluate_cv(corpus, k_folds=5, seed=42)
    clf.fit(corpus)
    ranker_metrics = clf.fit_ranker(ranker_pairs)

    # Measure full-corpus training accuracy
    train_correct = sum(
        1 for text, label in corpus if (clf.predict(text, top_k=1) or [("", 0.0)])[0][0] == label
    )
    train_acc = round(train_correct / max(1, len(corpus)), 4)

    clf.metadata = {
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "trainingSamples": len(corpus),
        "vocabSize": len(clf.vocab),
        "intentCount": len(clf.classes),
        "trainAccuracy": train_acc,
        **cv_metrics,
        **ranker_metrics,
    }
    clf.save(artifact_path)

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "artifactPath": artifact_path,
        "elapsedMs": elapsed_ms,
        **clf.metadata,
    }


if __name__ == "__main__":
    report = train_and_save()
    print(json.dumps(report, indent=2))
