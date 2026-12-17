"""Versioned HTTP inference service for SmartFarms 1h-3h temperature forecasting.

Uses Python standard library only. Loads a versioned JSON artifact produced by train.py
and serves GET /health, GET /model/metadata, and POST /predict.
"""
import argparse
import json
import math
import os
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from features import FEATURE_NAMES, HORIZONS, build_feature_vector


def load_artifact(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    for key in ("modelVersion", "featureNames", "standardization", "models"):
        if key not in data:
            raise ValueError(f"Invalid model artifact: missing {key}")
    if tuple(data["featureNames"]) != FEATURE_NAMES:
        raise ValueError("Model artifact featureNames mismatch")
    return data


def predict_from_artifact(artifact, payload):
    """Validate payload, build standardized features, and predict 1h/2h/3h temperatures."""
    required_nums = ("tempNow", "tempLag1h", "tempLag2h", "tempLag3h")
    for k in required_nums:
        if k not in payload or payload[k] is None:
            raise ValueError(f"Missing required field: {k}")
        val = float(payload[k])
        if not math.isfinite(val) or not (-40.0 <= val <= 85.0):
            raise ValueError(f"Field {k} out of plausible range (-40 to 85 C)")

    temp_now = float(payload["tempNow"])
    temp_lag_1h = float(payload["tempLag1h"])
    temp_lag_2h = float(payload["tempLag2h"])
    temp_lag_3h = float(payload["tempLag3h"])
    humidity_now = float(payload.get("humidityNow", 60.0))
    ammonia_now = float(payload.get("ammoniaNow", 0.0))
    outside_temp_c = float(
        payload["outsideTempC"]
        if payload.get("outsideTempC") is not None
        else temp_now
    )
    hour_utc = float(payload.get("hourUtc", datetime.now(timezone.utc).hour))

    raw_vec = build_feature_vector(
        temp_now,
        temp_lag_1h,
        temp_lag_2h,
        temp_lag_3h,
        humidity_now,
        ammonia_now,
        outside_temp_c,
        hour_utc,
    )
    means = artifact["standardization"]["means"]
    stds = artifact["standardization"]["stds"]
    std_vec = [(raw_vec[i] - means[i]) / stds[i] for i in range(len(raw_vec))]

    predictions = []
    for h in HORIZONS:
        m = artifact["models"][str(h)]
        pred = m["bias"] + sum(w * x for w, x in zip(m["weights"], std_vec))
        # Clamp within physical sanity bounds
        pred = max(-40.0, min(85.0, pred))
        predictions.append(
            {
                "horizonHours": h,
                "predictedTempC": round(pred, 2),
                "baselineTempC": round(temp_now, 2),
            }
        )

    return {
        "modelVersion": artifact["modelVersion"],
        "modelType": "trained_ai",
        "datasetProvenance": artifact.get("datasetProvenance", "unknown"),
        "partnerFarmValidated": bool(artifact.get("partnerFarmValidated", False)),
        "predictedAt": datetime.now(timezone.utc).isoformat(),
        "predictions": predictions,
    }


def make_handler(artifact):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, code, body):
            encoded = json.dumps(body).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def log_message(self, format, *args):
            return

        def do_GET(self):
            if self.path == "/health":
                self._send(
                    200,
                    {
                        "status": "ok",
                        "modelVersion": artifact["modelVersion"],
                        "modelType": "trained_ai",
                        "horizons": artifact["horizons"],
                        "partnerFarmValidated": artifact.get("partnerFarmValidated", False),
                    },
                )
            elif self.path == "/model/metadata":
                self._send(
                    200,
                    {
                        "modelVersion": artifact["modelVersion"],
                        "modelType": artifact["modelType"],
                        "trainedAt": artifact["trainedAt"],
                        "datasetProvenance": artifact["datasetProvenance"],
                        "datasetFile": artifact["datasetFile"],
                        "partnerFarmValidated": artifact["partnerFarmValidated"],
                        "horizons": artifact["horizons"],
                        "featureNames": artifact["featureNames"],
                        "splits": artifact["splits"],
                        "historicalTestMetrics": artifact["historicalTestMetrics"],
                        "limitations": artifact["limitations"],
                    },
                )
            else:
                self._send(404, {"error": "Not found"})

        def do_POST(self):
            if self.path != "/predict":
                self._send(404, {"error": "Not found"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 65536:
                    self._send(400, {"error": "Invalid request body size"})
                    return
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                result = predict_from_artifact(artifact, payload)
                self._send(200, result)
            except (ValueError, KeyError, json.JSONDecodeError) as exc:
                self._send(400, {"error": str(exc)})

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--model",
        default=str(Path(__file__).resolve().parent / "models" / "temp_forecast_v1.json"),
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.environ.get("AI_SERVICE_PORT", "8001")))
    args = parser.parse_args()
    artifact = load_artifact(args.model)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(artifact))
    print(f"SmartFarms AI service listening on http://{args.host}:{args.port} ({artifact['modelVersion']})", flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
