#!/usr/bin/env python3
"""
SmartFarms C3 & P2 Research Evaluation Utility.

Evaluates:
- Alert generation-to-delivery latency (P50 / P95 vs teacher target < 60s)
- Connectivity recovery-to-delivery latency (P95 vs teacher target < 60s)
- Escalation success rate
- Duplicate alert reduction percentage
- Delivery failure rate
- Owner engagement with daily Urdu summaries
- Actual farm actions taken in response to alerts

Explicitly separates mock-provider software tests from real-provider and
partner-farm pilot evidence. Never fabricates physical research results.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any, Dict, List


def percentile(values: List[float], p: float) -> float | None:
    if not values:
        return None
    sorted_vals = sorted(values)
    idx = max(0, math.ceil((p / 100.0) * len(sorted_vals)) - 1)
    return round(sorted_vals[idx], 2)


def evaluate_alerts_report(records: Dict[str, Any]) -> Dict[str, Any]:
    provenance = records.get("provenance", "mock_provider")
    deliveries: List[Dict[str, Any]] = records.get("deliveries", [])
    alerts: List[Dict[str, Any]] = records.get("alerts", [])
    summaries: List[Dict[str, Any]] = records.get("urduSummaries", [])

    gen_latencies = [
        float(d["generationToDeliverySeconds"])
        for d in deliveries
        if d.get("generationToDeliverySeconds") is not None
    ]
    rec_latencies = [
        float(d["recoveryToDeliverySeconds"])
        for d in deliveries
        if d.get("recoveryToDeliverySeconds") is not None
    ]

    total_deliveries = len(deliveries)
    failed_deliveries = sum(1 for d in deliveries if d.get("status") == "failed")
    failure_rate_pct = (
        round((failed_deliveries / total_deliveries) * 100.0, 2)
        if total_deliveries > 0
        else None
    )

    total_raw_events = sum(int(a.get("occurrenceCount", 1)) for a in alerts)
    total_alerts = len(alerts)
    duplicate_reduction_pct = (
        round(((total_raw_events - total_alerts) / total_raw_events) * 100.0, 2)
        if total_raw_events > 0
        else None
    )

    escalation_eligible = [a for a in alerts if a.get("escalationRequired")]
    escalation_succeeded = [a for a in escalation_eligible if a.get("escalatedToOwner")]
    escalation_success_pct = (
        round((len(escalation_succeeded) / len(escalation_eligible)) * 100.0, 2)
        if escalation_eligible
        else None
    )

    farm_actions_logged = sum(1 for a in alerts if a.get("farmActionTaken"))

    total_summaries = len(summaries)
    read_summaries = sum(1 for s in summaries if s.get("ownerRead") or s.get("status") == "read")
    owner_engagement_pct = (
        round((read_summaries / total_summaries) * 100.0, 2)
        if total_summaries > 0
        else None
    )

    p95_gen = percentile(gen_latencies, 95)
    p95_rec = percentile(rec_latencies, 95)

    return {
        "provenance": provenance,
        "partnerFarmValidated": provenance == "partner_farm",
        "teacherTarget": {
            "metric": "P95 alert delivery latency once connectivity is available",
            "thresholdSeconds": 60.0,
        },
        "latency": {
            "sampleCount": len(gen_latencies),
            "p50GenerationToDeliverySeconds": percentile(gen_latencies, 50),
            "p95GenerationToDeliverySeconds": p95_gen,
            "p95RecoveryToDeliverySeconds": p95_rec,
            "meetsP95Under60sInSample": (
                (p95_rec if p95_rec is not None else p95_gen) < 60.0
                if (p95_rec is not None or p95_gen is not None)
                else None
            ),
        },
        "alertLifecycle": {
            "totalAlerts": total_alerts,
            "totalRawEvents": total_raw_events,
            "duplicateReductionPct": duplicate_reduction_pct,
            "escalationEligibleCount": len(escalation_eligible),
            "escalationSucceededCount": len(escalation_succeeded),
            "escalationSuccessPct": escalation_success_pct,
            "farmActionsLogged": farm_actions_logged,
        },
        "deliveryReliability": {
            "totalDeliveries": total_deliveries,
            "failedDeliveries": failed_deliveries,
            "failureRatePct": failure_rate_pct,
        },
        "dailyUrduSummary": {
            "totalSummaries": total_summaries,
            "readOrEngagedCount": read_summaries,
            "ownerEngagementPct": owner_engagement_pct,
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate SmartFarms C3/P2 alert metrics.")
    parser.add_argument("--input", required=True, help="Path to JSON input log file")
    args = parser.parse_args()
    data = json.loads(Path(args.input).read_text(encoding="utf-8"))
    report = evaluate_alerts_report(data)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
