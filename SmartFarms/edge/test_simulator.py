import tempfile
import unittest
from pathlib import Path
from evaluate import evaluate
from simulator import Queue, collect_power_scenario


class QueueTests(unittest.TestCase):
    def test_outage_restart_and_acknowledgement(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / "queue.sqlite")
            q = Queue(path)
            ids = [q.collect("node", n) for n in range(720)]
            def offline(payload):
                raise ConnectionError("Controlled outage")
            with self.assertRaises(ConnectionError):
                q.synchronize(offline)
            q.close()
            q = Queue(path)
            self.assertGreater(q.state("next_retry", 0), 0)
            received = set()
            def online(payload):
                received.update(r["id"] for r in payload["readings"])
                return {"acknowledged": payload["readings"]}
            self.assertEqual(q.synchronize(online, force=True), 500)
            q.close()
            q = Queue(path)
            self.assertEqual(q.synchronize(online, force=True), 220)
            self.assertEqual(received, set(ids))
            self.assertEqual(q.pending(), [])
            q.collect("node", 5)
            self.assertEqual(q.pending()[0]["sequence"], 720)
            q.close()

    def test_lost_ack_resends_identical_payload(self):
        with tempfile.TemporaryDirectory() as folder:
            q = Queue(str(Path(folder) / "queue.sqlite"))
            q.collect("node", 5)
            original = q.pending()
            def lost(payload):
                raise TimeoutError("Server committed, response lost")
            with self.assertRaises(TimeoutError):
                q.synchronize(lost)
            self.assertEqual(q.pending(), original)
            q.synchronize(lambda p: {"acknowledged": p["readings"]}, force=True)
            self.assertEqual(q.pending(), [])
            q.close()

    def test_unknown_ack_cannot_remove_queue(self):
        with tempfile.TemporaryDirectory() as folder:
            q = Queue(str(Path(folder) / "queue.sqlite"))
            q.collect("node", 5)
            with self.assertRaises(ValueError):
                q.synchronize(lambda p: {"acknowledged": [{"nodeId":"node","id":"other"}]})
            self.assertEqual(len(q.pending()), 1)
            q.close()


class EvaluationTests(unittest.TestCase):
    def test_calibration_metrics(self):
        rows = [
            {"sensor_value": "25.4", "reference_value": "25.0"},
            {"sensor_value": "25.8", "reference_value": "26.0"},
            {"sensor_value": "27.6", "reference_value": "27.0"},
        ]
        result = evaluate(rows, "calibration")
        self.assertEqual(result["pairs"], 3)
        self.assertAlmostEqual(result["bias"], (0.4 - 0.2 + 0.6) / 3)
        self.assertAlmostEqual(result["mae"], (0.4 + 0.2 + 0.6) / 3)
        self.assertAlmostEqual(result["max_absolute_error"], 0.6)
        self.assertAlmostEqual(result["last_minus_first_error"], 0.6 - 0.4)

    def test_fault_precision_recall_and_validation(self):
        rows = [
            {"case_id": "c1", "actual": "1", "detected": "1"},
            {"case_id": "c2", "actual": "1", "detected": "1"},
            {"case_id": "c3", "actual": "1", "detected": "0"},
            {"case_id": "c4", "actual": "0", "detected": "1"},
            {"case_id": "c5", "actual": "0", "detected": "0"},
        ]
        result = evaluate(rows, "faults")
        self.assertEqual(result["tp"], 2)
        self.assertEqual(result["fp"], 1)
        self.assertEqual(result["fn"], 1)
        self.assertAlmostEqual(result["precision"], 2 / 3)
        self.assertAlmostEqual(result["recall"], 2 / 3)

        zero = evaluate([{"case_id": "c0", "actual": "0", "detected": "0"}], "faults")
        self.assertIsNone(zero["precision"])
        self.assertIsNone(zero["recall"])

        with self.assertRaises(ValueError):
            evaluate(
                [
                    {"case_id": "dup", "actual": "1", "detected": "1"},
                    {"case_id": "dup", "actual": "0", "detected": "0"},
                ],
                "faults",
            )

        with self.assertRaises(ValueError):
            evaluate([{"case_id": "bad", "actual": "2", "detected": "1"}], "faults")

        with self.assertRaises(ValueError):
            evaluate([], "faults")

    def test_power_scenario_offline_buffering_and_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / "power.sqlite")
            q = Queue(path)
            ids = collect_power_scenario(q, "main-1", "gen-1", outage_minutes=5, step_seconds=60)
            # (3 + 5 + 3) * 2 = 22 readings
            self.assertEqual(len(ids), 22)
            with self.assertRaises(ConnectionError):
                q.synchronize(lambda _: (_ for _ in ()).throw(ConnectionError("offline")))
            q.close()
            q = Queue(path)
            sent = []
            def deliver(payload):
                sent.extend(payload["readings"])
                return {"acknowledged": payload["readings"]}
            self.assertEqual(q.synchronize(deliver, force=True), 22)
            self.assertEqual(len(sent), 22)
            main_vals = [r["value"] for r in sent if r["nodeId"] == "main-1"]
            gen_vals = [r["value"] for r in sent if r["nodeId"] == "gen-1"]
            self.assertEqual(main_vals.count(0.0), 5)
            self.assertEqual(gen_vals.count(14.5), 5)
            q.close()

    def test_power_evaluation_modes(self):
        outages = evaluate(
            [
                {"event_id": "e1", "actual": "1", "detected": "1", "actual_start_epoch": "1000", "detected_start_epoch": "1015"},
                {"event_id": "e2", "actual": "1", "detected": "0"},
                {"event_id": "e3", "actual": "0", "detected": "1"},
            ],
            "power-outages",
        )
        self.assertEqual(outages["tp"], 1)
        self.assertEqual(outages["fp"], 1)
        self.assertEqual(outages["fn"], 1)
        self.assertAlmostEqual(outages["mean_start_error_seconds"], 15.0)

        runtime = evaluate(
            [
                {"period_id": "p1", "calculated_hours": "4.2", "meter_hours": "4.0"},
                {"period_id": "p2", "calculated_hours": "5.8", "meter_hours": "6.0"},
            ],
            "runtime",
        )
        self.assertAlmostEqual(runtime["total_calculated_hours"], 10.0)
        self.assertAlmostEqual(runtime["total_meter_hours"], 10.0)
        self.assertAlmostEqual(runtime["mae_hours"], 0.2)

        diesel = evaluate(
            [
                {"period_id": "d1", "estimated_liters": "18.0", "actual_liters": "20.0"},
            ],
            "diesel",
        )
        self.assertAlmostEqual(diesel["bias_liters"], -2.0)
        self.assertAlmostEqual(diesel["percent_error"], 10.0)


if __name__ == "__main__":
    unittest.main()
