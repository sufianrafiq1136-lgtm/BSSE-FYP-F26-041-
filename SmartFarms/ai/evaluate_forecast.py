"""Forecast, early-warning, and risk-classification evaluation CLI for C2 research targets.

Distinguishes historical dataset evaluation from physical partner-farm validation.
"""
import argparse
import csv
import json
import statistics


def evaluate_forecast(rows):
    if not rows:
        raise ValueError("No forecast rows supplied")
    by_horizon = {}
    for r in rows:
        h = str(r["horizon_hours"]).strip()
        by_horizon.setdefault(h, []).append(
            (float(r["actual_temp_c"]), float(r["predicted_temp_c"]), float(r["baseline_temp_c"]))
        )
    out = {}
    for h, triples in sorted(by_horizon.items(), key=lambda kv: int(kv[0])):
        model_mae = statistics.mean(abs(a - p) for a, p, _ in triples)
        base_mae = statistics.mean(abs(a - b) for a, _, b in triples)
        imp = ((base_mae - model_mae) / base_mae * 100.0) if base_mae > 0 else None
        out[f"{h}h"] = {
            "samples": len(triples),
            "model_mae_c": round(model_mae, 4),
            "persistence_mae_c": round(base_mae, 4),
            "improvement_over_persistence_pct": round(imp, 2) if imp is not None else None,
        }
    return out


def evaluate_warnings(rows):
    """Evaluate early warning lead time (minutes) and false alarms per day."""
    if not rows:
        raise ValueError("No warning rows supplied")
    leads = []
    false_alarms = 0
    days = set()
    matched_breaches = 0
    missed_breaches = 0
    for r in rows:
        days.add(str(r["day"]).strip())
        actual_breach = r["actual_breach"] == "1"
        warned = r["warned"] == "1"
        if actual_breach and warned:
            matched_breaches += 1
            if r.get("lead_minutes"):
                leads.append(float(r["lead_minutes"]))
        elif actual_breach and not warned:
            missed_breaches += 1
        elif not actual_breach and warned:
            false_alarms += 1
    num_days = max(1, len(days))
    return {
        "days_observed": len(days),
        "matched_breaches": matched_breaches,
        "missed_breaches": missed_breaches,
        "false_alarms_total": false_alarms,
        "false_alarms_per_day": round(false_alarms / num_days, 3),
        "mean_lead_minutes": round(statistics.mean(leads), 2) if leads else None,
        "min_lead_minutes": round(min(leads), 2) if leads else None,
    }


def evaluate_risk(rows):
    """Evaluate Low / Medium / High risk classification accuracy and High-risk precision/recall."""
    if not rows:
        raise ValueError("No risk rows supplied")
    valid = {"Low", "Medium", "High"}
    correct = 0
    high_tp = high_fp = high_fn = 0
    for r in rows:
        a = r["actual_risk"].strip()
        p = r["predicted_risk"].strip()
        if a not in valid or p not in valid:
            raise ValueError("Risk labels must be Low, Medium, or High")
        if a == p:
            correct += 1
        if a == "High" and p == "High":
            high_tp += 1
        elif a != "High" and p == "High":
            high_fp += 1
        elif a == "High" and p != "High":
            high_fn += 1
    return {
        "samples": len(rows),
        "accuracy": round(correct / len(rows), 4),
        "high_risk_tp": high_tp,
        "high_risk_fp": high_fp,
        "high_risk_fn": high_fn,
        "high_risk_precision": round(high_tp / (high_tp + high_fp), 4) if (high_tp + high_fp) else None,
        "high_risk_recall": round(high_tp / (high_tp + high_fn), 4) if (high_tp + high_fn) else None,
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", choices=["forecast", "warnings", "risk"])
    p.add_argument("csv")
    p.add_argument("--provenance", required=True, choices=["historical_dataset", "partner_farm"])
    args = p.parse_args()
    with open(args.csv, newline="", encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    fn = {"forecast": evaluate_forecast, "warnings": evaluate_warnings, "risk": evaluate_risk}[args.mode]
    print(
        json.dumps(
            {
                "provenance": args.provenance,
                "partner_farm_validated": args.provenance == "partner_farm",
                "result": fn(rows),
            },
            indent=2,
        )
    )
