"""Evaluate independently labelled cases, calibration pairs, or power/generator logs without claiming field validation."""
import argparse
import csv
import json
import statistics


def evaluate(rows, mode):
    if not rows:
        raise ValueError("No evidence rows supplied")
    if mode == "faults":
        if any(r["actual"] not in ("0", "1") or r["detected"] not in ("0", "1") for r in rows):
            raise ValueError("actual and detected must be 0 or 1")
        if len({r["case_id"] for r in rows}) != len(rows):
            raise ValueError("Duplicate case identifiers")
        tp = sum(r["actual"] == "1" and r["detected"] == "1" for r in rows)
        fp = sum(r["actual"] == "0" and r["detected"] == "1" for r in rows)
        fn = sum(r["actual"] == "1" and r["detected"] == "0" for r in rows)
        return dict(tp=tp, fp=fp, fn=fn, precision=tp/(tp+fp) if tp+fp else None,
                    recall=tp/(tp+fn) if tp+fn else None)
    if mode == "power-outages":
        if any(r["actual"] not in ("0", "1") or r["detected"] not in ("0", "1") for r in rows):
            raise ValueError("actual and detected must be 0 or 1")
        if len({r["event_id"] for r in rows}) != len(rows):
            raise ValueError("Duplicate event identifiers")
        tp = sum(r["actual"] == "1" and r["detected"] == "1" for r in rows)
        fp = sum(r["actual"] == "0" and r["detected"] == "1" for r in rows)
        fn = sum(r["actual"] == "1" and r["detected"] == "0" for r in rows)
        start_errors = [
            abs(float(r["detected_start_epoch"]) - float(r["actual_start_epoch"]))
            for r in rows
            if r["actual"] == "1" and r["detected"] == "1"
            and r.get("actual_start_epoch") and r.get("detected_start_epoch")
        ]
        return dict(
            tp=tp, fp=fp, fn=fn,
            precision=tp/(tp+fp) if tp+fp else None,
            recall=tp/(tp+fn) if tp+fn else None,
            mean_start_error_seconds=statistics.mean(start_errors) if start_errors else None,
        )
    if mode == "runtime":
        calc = [float(r["calculated_hours"]) for r in rows]
        meter = [float(r["meter_hours"]) for r in rows]
        errors = [c - m for c, m in zip(calc, meter)]
        total_meter = sum(meter)
        total_calc = sum(calc)
        return dict(
            periods=len(rows),
            total_calculated_hours=round(total_calc, 3),
            total_meter_hours=round(total_meter, 3),
            bias_hours=statistics.mean(errors),
            mae_hours=statistics.mean(abs(e) for e in errors),
            max_abs_error_hours=max(abs(e) for e in errors),
            percent_error=(abs(total_calc - total_meter) / total_meter * 100) if total_meter > 0 else None,
        )
    if mode == "diesel":
        est = [float(r["estimated_liters"]) for r in rows]
        act = [float(r["actual_liters"]) for r in rows]
        errors = [e - a for e, a in zip(est, act)]
        total_act = sum(act)
        total_est = sum(est)
        return dict(
            periods=len(rows),
            total_estimated_liters=round(total_est, 3),
            total_actual_liters=round(total_act, 3),
            bias_liters=statistics.mean(errors),
            mae_liters=statistics.mean(abs(e) for e in errors),
            max_abs_error_liters=max(abs(e) for e in errors),
            percent_error=(abs(total_est - total_act) / total_act * 100) if total_act > 0 else None,
        )
    errors = [float(r["sensor_value"]) - float(r["reference_value"]) for r in rows]
    return dict(pairs=len(errors), bias=statistics.mean(errors),
                mae=statistics.mean(abs(e) for e in errors), max_absolute_error=max(abs(e) for e in errors),
                last_minus_first_error=errors[-1]-errors[0])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", choices=["faults", "calibration", "power-outages", "runtime", "diesel"])
    p.add_argument("csv")
    p.add_argument("--source", required=True, choices=["simulator", "physical"])
    a = p.parse_args()
    with open(a.csv, newline="", encoding="utf8") as stream:
        result = evaluate(list(csv.DictReader(stream)), a.mode)
    print(json.dumps(dict(source=a.source, result=result, research_acceptance="Requires review of source evidence")))
