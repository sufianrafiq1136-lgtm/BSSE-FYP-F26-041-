"""Chronological Ridge Regression trainer and evaluator for 1h-3h temperature forecasting.

Uses strictly chronological per-zone train (70%) / validation (15%) / test (15%) splits
to prevent data leakage. Evaluates against the persistence baseline and saves a versioned
JSON model artifact with honest historical-dataset evaluation metrics.
"""
import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path

from features import (
    FEATURE_NAMES,
    HORIZONS,
    build_supervised_examples,
    load_s1_dataset,
    resample_hourly,
)


def solve_linear_system(a, b):
    """Gaussian elimination with partial pivoting for small dense systems."""
    n = len(b)
    mat = [list(row) + [b[i]] for i, row in enumerate(a)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(mat[r][col]))
        if abs(mat[pivot][col]) < 1e-12:
            raise ValueError("Singular matrix during ridge regression solve")
        mat[col], mat[pivot] = mat[pivot], mat[col]
        diag = mat[col][col]
        for j in range(col, n + 1):
            mat[col][j] /= diag
        for r in range(n):
            if r == col:
                continue
            factor = mat[r][col]
            if factor == 0.0:
                continue
            for j in range(col, n + 1):
                mat[r][j] -= factor * mat[col][j]
    return [mat[i][n] for i in range(n)]


def standardize_fit(xs):
    d = len(xs[0])
    n = len(xs)
    means = [sum(row[j] for row in xs) / n for j in range(d)]
    stds = []
    for j in range(d):
        var = sum((row[j] - means[j]) ** 2 for row in xs) / n
        stds.append(math.sqrt(var) if var > 1e-12 else 1.0)
    return means, stds


def standardize_apply(xs, means, stds):
    return [
        [(row[j] - means[j]) / stds[j] for j in range(len(means))]
        for row in xs
    ]


def fit_ridge(xs_std, ys, alpha):
    """Fit linear model y = bias + w . x_std with L2 penalty on w (not bias)."""
    n = len(xs_std)
    d = len(xs_std[0])
    # Augment with constant 1.0 for bias at index d
    dim = d + 1
    xtx = [[0.0] * dim for _ in range(dim)]
    xty = [0.0] * dim
    for row, y in zip(xs_std, ys):
        aug = row + [1.0]
        for i in range(dim):
            ai = aug[i]
            xty[i] += ai * y
            for j in range(i, dim):
                xtx[i][j] += ai * aug[j]
    for i in range(dim):
        for j in range(i):
            xtx[i][j] = xtx[j][i]
    for i in range(d):
        xtx[i][i] += alpha
    sol = solve_linear_system(xtx, xty)
    return sol[:d], sol[d]


def predict_linear(xs_std, weights, bias):
    return [
        bias + sum(w * x for w, x in zip(weights, row))
        for row in xs_std
    ]


def mae(y_true, y_pred):
    return sum(abs(a - b) for a, b in zip(y_true, y_pred)) / len(y_true)


def train_and_evaluate(dataset_path, output_path, model_version="temp-ridge-v1"):
    zones = load_s1_dataset(dataset_path)
    train_ex, val_ex, test_ex = [], [], []
    zone_count = 0

    for zone_id, records in sorted(zones.items()):
        hourly = resample_hourly(records)
        ex = build_supervised_examples(hourly)
        if len(ex) < 10:
            continue
        zone_count += 1
        n = len(ex)
        t_end = int(n * 0.70)
        v_end = int(n * 0.85)
        train_ex.extend(ex[:t_end])
        val_ex.extend(ex[t_end:v_end])
        test_ex.extend(ex[v_end:])

    if not train_ex or not val_ex or not test_ex:
        raise ValueError("Insufficient chronological examples for train/val/test split")

    x_train_raw = [e["features"] for e in train_ex]
    x_val_raw = [e["features"] for e in val_ex]
    x_test_raw = [e["features"] for e in test_ex]

    means, stds = standardize_fit(x_train_raw)
    x_train = standardize_apply(x_train_raw, means, stds)
    x_val = standardize_apply(x_val_raw, means, stds)
    x_test = standardize_apply(x_test_raw, means, stds)

    alphas = (0.1, 1.0, 5.0, 10.0, 25.0, 50.0, 100.0)
    horizon_models = {}
    metrics = {}

    for h in HORIZONS:
        y_train = [e["targets"][h] for e in train_ex]
        y_val = [e["targets"][h] for e in val_ex]
        y_test = [e["targets"][h] for e in test_ex]
        baseline_test = [e["temp_now"] for e in test_ex]

        best = None
        for alpha in alphas:
            w, b = fit_ridge(x_train, y_train, alpha)
            val_mae = mae(y_val, predict_linear(x_val, w, b))
            if best is None or val_mae < best[0]:
                best = (val_mae, alpha, w, b)

        val_mae, best_alpha, w, b = best
        test_pred = predict_linear(x_test, w, b)
        model_mae = mae(y_test, test_pred)
        base_mae = mae(y_test, baseline_test)
        improvement_pct = (
            ((base_mae - model_mae) / base_mae) * 100.0 if base_mae > 0 else None
        )

        horizon_models[str(h)] = {
            "alpha": best_alpha,
            "weights": [round(val, 8) for val in w],
            "bias": round(b, 8),
        }
        metrics[f"{h}h"] = {
            "val_mae_c": round(val_mae, 4),
            "test_mae_c": round(model_mae, 4),
            "persistence_baseline_mae_c": round(base_mae, 4),
            "improvement_over_persistence_pct": (
                round(improvement_pct, 2) if improvement_pct is not None else None
            ),
        }

    artifact = {
        "modelVersion": model_version,
        "modelType": "ridge_regression",
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetProvenance": "historical_external_dataset",
        "datasetFile": Path(dataset_path).name,
        "partnerFarmValidated": False,
        "limitations": [
            "Trained on historical S1_Dataset.csv (2014 external poultry dataset); lacks CO2, outside weather, and Pakistani hot-weather broiler cycles.",
            "Historical dataset metrics verify offline software pipeline only and do not establish partner-farm field acceptance.",
        ],
        "horizons": list(HORIZONS),
        "featureNames": list(FEATURE_NAMES),
        "standardization": {
            "means": [round(m, 8) for m in means],
            "stds": [round(s, 8) for s in stds],
        },
        "splits": {
            "zonesIncluded": zone_count,
            "trainExamples": len(train_ex),
            "valExamples": len(val_ex),
            "testExamples": len(test_ex),
            "splitMethod": "chronological_70_15_15_per_zone",
        },
        "models": horizon_models,
        "historicalTestMetrics": metrics,
    }

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(artifact, indent=2), encoding="utf-8")
    return artifact


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--dataset",
        default=str(Path(__file__).resolve().parents[2] / "AI & datasets" / "S1_Dataset.csv"),
    )
    p.add_argument(
        "--output",
        default=str(Path(__file__).resolve().parent / "models" / "temp_forecast_v1.json"),
    )
    p.add_argument("--version", default="temp-ridge-v1")
    args = p.parse_args()
    art = train_and_evaluate(args.dataset, args.output, args.version)
    print(json.dumps(art["historicalTestMetrics"], indent=2))
