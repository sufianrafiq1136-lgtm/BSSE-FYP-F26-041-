import unittest
from evaluate_alerts import evaluate_alerts_report


class TestEvaluateAlerts(unittest.TestCase):
    def test_evaluates_p95_latency_escalation_and_dedup_with_mock_provenance(self):
        sample = {
            "provenance": "mock_provider",
            "deliveries": [
                {"generationToDeliverySeconds": 4.2, "recoveryToDeliverySeconds": 3.5, "status": "delivered"},
                {"generationToDeliverySeconds": 11.8, "recoveryToDeliverySeconds": 9.1, "status": "delivered"},
                {"generationToDeliverySeconds": 22.0, "recoveryToDeliverySeconds": 18.4, "status": "read"},
                {"generationToDeliverySeconds": None, "recoveryToDeliverySeconds": None, "status": "failed"},
            ],
            "alerts": [
                {"occurrenceCount": 4, "escalationRequired": True, "escalatedToOwner": True, "farmActionTaken": True},
                {"occurrenceCount": 2, "escalationRequired": False, "escalatedToOwner": False, "farmActionTaken": False},
            ],
            "urduSummaries": [
                {"status": "read", "ownerRead": True},
                {"status": "delivered", "ownerRead": False},
            ],
        }

        report = evaluate_alerts_report(sample)
        self.assertEqual(report["provenance"], "mock_provider")
        self.assertFalse(report["partnerFarmValidated"])
        self.assertEqual(report["latency"]["p95GenerationToDeliverySeconds"], 22.0)
        self.assertEqual(report["latency"]["p95RecoveryToDeliverySeconds"], 18.4)
        self.assertTrue(report["latency"]["meetsP95Under60sInSample"])
        self.assertEqual(report["alertLifecycle"]["duplicateReductionPct"], 66.67)
        self.assertEqual(report["alertLifecycle"]["escalationSuccessPct"], 100.0)
        self.assertEqual(report["deliveryReliability"]["failureRatePct"], 25.0)
        self.assertEqual(report["dailyUrduSummary"]["ownerEngagementPct"], 50.0)


if __name__ == "__main__":
    unittest.main()
