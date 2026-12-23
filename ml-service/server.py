"""
Standalone Saitronics ML Microservice (HTTP JSON)
Endpoints:
- GET  /health
- POST /recommend  -> Help Me Choose hybrid ML ranker
- POST /search     -> 500+ SKU BM25 + TF-IDF semantic search reranker
- POST /compare    -> Side-by-side smart verdict + similar alternatives
"""

from __future__ import annotations

import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict

from models.engine import (
    analyze_comparison,
    get_model_status,
    rank_search_products,
    recommend_products,
    reload_trained_classifier,
)
from train import train_and_save


PORT = int(os.environ.get("ML_SERVICE_PORT", "8001"))
HOST = os.environ.get("ML_SERVICE_HOST", "127.0.0.1")
API_KEY = os.environ.get("ML_SERVICE_API_KEY", "").strip()


class MlRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Keep console output concise cleanly
        return

    def _send_json(self, status_code: int, body: Dict[str, Any]) -> None:
        encoded = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def _authorized(self) -> bool:
        if not API_KEY:
            return True
        header_key = self.headers.get("X-API-Key", "").strip()
        auth_header = self.headers.get("Authorization", "").strip()
        bearer = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
        return header_key == API_KEY or bearer == API_KEY

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path in ("/", "/health"):
            model_status = get_model_status()
            self._send_json(
                200,
                {
                    "status": "ok",
                    "service": "saitronics-ml-service",
                    "version": "3.0.0",
                    "capabilities": ["recommend", "search", "compare", "train"],
                    **model_status,
                },
            )
            return
        self._send_json(404, {"error": "Not Found"})

    def do_POST(self) -> None:
        if not self._authorized():
            self._send_json(401, {"error": "Unauthorized ML API key"})
            return

        path = self.path.split("?", 1)[0].rstrip("/")
        try:
            payload = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON payload: {exc}"})
            return

        started = time.perf_counter()
        try:
            if path in ("/recommend", "/api/recommend"):
                result = recommend_products(payload)
            elif path in ("/search", "/api/search"):
                result = rank_search_products(payload)
            elif path in ("/compare", "/api/compare"):
                result = analyze_comparison(payload)
            elif path in ("/train", "/api/train"):
                report = train_and_save()
                reload_trained_classifier()
                result = {"status": "trained", **report}
            else:
                self._send_json(404, {"error": f"Unknown ML endpoint: {path}"})
                return

            result["latencyMs"] = round((time.perf_counter() - started) * 1000, 2)
            self._send_json(200, result)
        except Exception as exc:
            self._send_json(500, {"error": f"ML inference error: {exc}"})


def run_server() -> None:
    status = get_model_status()
    meta = status.get("trainingMetadata") or {}
    server = ThreadingHTTPServer((HOST, PORT), MlRequestHandler)
    print(
        f"[ML-SERVICE] Listening on http://{HOST}:{PORT} "
        f"(modelTrained={status.get('modelTrained')}, "
        f"intents={meta.get('intentCount', '?')}, "
        f"cvAcc={meta.get('cvTop1Accuracy', '?')})"
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server()
