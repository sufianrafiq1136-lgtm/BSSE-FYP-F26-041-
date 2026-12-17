import json
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

from evaluate_forecast import evaluate_forecast, evaluate_risk, evaluate_warnings
from service import load_artifact, make_handler, predict_from_artifact
from train import train_and_evaluate


class AiForecastTests(unittest.TestCase):
    def test_chronological_training_and_inference_service(self):
        dataset = Path(__file__).resolve().parents[2] / "AI & datasets" / "S1_Dataset.csv"
        self.assertTrue(dataset.exists(), "Expected S1_Dataset.csv in AI & datasets/")
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "model.json"
            artifact = train_and_evaluate(str(dataset), str(out), "test-v1")
            self.assertEqual(artifact["horizons"], [1, 2, 3])
            self.assertFalse(artifact["partnerFarmValidated"])
            self.assertGreater(artifact["splits"]["trainExamples"], 0)
            self.assertGreater(artifact["splits"]["testExamples"], 0)

            loaded = load_artifact(str(out))
            pred = predict_from_artifact(
                loaded,
                {
                    "tempNow": 28.5,
                    "tempLag1h": 28.0,
                    "tempLag2h": 27.5,
                    "tempLag3h": 27.0,
                    "humidityNow": 65.0,
                    "ammoniaNow": 8.0,
                    "outsideTempC": 33.0,
                    "hourUtc": 10,
                },
            )
            self.assertEqual(pred["modelVersion"], "test-v1")
            self.assertEqual(pred["modelType"], "trained_ai")
            self.assertEqual([p["horizonHours"] for p in pred["predictions"]], [1, 2, 3])

            server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(loaded))
            port = server.server_address[1]
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5) as resp:
                    health = json.load(resp)
                    self.assertEqual(health["status"], "ok")
                req = urllib.request.Request(
                    f"http://127.0.0.1:{port}/predict",
                    json.dumps(
                        {
                            "tempNow": 28.5,
                            "tempLag1h": 28.0,
                            "tempLag2h": 27.5,
                            "tempLag3h": 27.0,
                        }
                    ).encode("utf-8"),
                    {"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=5) as resp:
                    body = json.load(resp)
                    self.assertEqual(len(body["predictions"]), 3)
            finally:
                server.shutdown()
                server.server_close()

    def test_evaluation_cli_metrics(self):
        fc = evaluate_forecast(
            [
                {"horizon_hours": "1", "actual_temp_c": "30.0", "predicted_temp_c": "29.5", "baseline_temp_c": "29.0"},
                {"horizon_hours": "1", "actual_temp_c": "31.0", "predicted_temp_c": "30.5", "baseline_temp_c": "30.0"},
            ]
        )
        self.assertAlmostEqual(fc["1h"]["model_mae_c"], 0.5)
        self.assertAlmostEqual(fc["1h"]["persistence_mae_c"], 1.0)
        self.assertAlmostEqual(fc["1h"]["improvement_over_persistence_pct"], 50.0)

        warn = evaluate_warnings(
            [
                {"day": "2026-12-17", "actual_breach": "1", "warned": "1", "lead_minutes": "45"},
                {"day": "2026-12-17", "actual_breach": "0", "warned": "1", "lead_minutes": ""},
            ]
        )
        self.assertEqual(warn["mean_lead_minutes"], 45.0)
        self.assertEqual(warn["false_alarms_per_day"], 1.0)

        risk = evaluate_risk(
            [
                {"actual_risk": "High", "predicted_risk": "High"},
                {"actual_risk": "Low", "predicted_risk": "Low"},
                {"actual_risk": "Medium", "predicted_risk": "High"},
            ]
        )
        self.assertAlmostEqual(risk["high_risk_recall"], 1.0)
        self.assertAlmostEqual(risk["high_risk_precision"], 0.5)


if __name__ == "__main__":
    unittest.main()
