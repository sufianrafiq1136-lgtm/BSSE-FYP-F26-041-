"""Evaluate independently labelled cases or paired calibration CSVs without claiming field validation."""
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
    errors = [float(r["sensor_value"]) - float(r["reference_value"]) for r in rows]
    return dict(pairs=len(errors), bias=statistics.mean(errors),
                mae=statistics.mean(abs(e) for e in errors), max_absolute_error=max(abs(e) for e in errors),
                last_minus_first_error=errors[-1]-errors[0])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", choices=["faults", "calibration"])
    p.add_argument("csv")
    p.add_argument("--source", required=True, choices=["simulator", "physical"])
    a = p.parse_args()
    with open(a.csv, newline="", encoding="utf8") as stream:
        result = evaluate(list(csv.DictReader(stream)), a.mode)
    print(json.dumps(dict(source=a.source, result=result, research_acceptance="Requires review of source evidence")))
