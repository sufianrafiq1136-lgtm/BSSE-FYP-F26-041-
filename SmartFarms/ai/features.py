"""Shared feature engineering and preprocessing for SmartFarms 1h-3h temperature forecasting.

Used identically during offline chronological training/evaluation and live inference.
Does not modify any source dataset files.
"""
import csv
import math
from datetime import datetime, timedelta, timezone

HORIZONS = (1, 2, 3)

FEATURE_NAMES = (
    "temp_now",
    "temp_lag_1h",
    "temp_lag_2h",
    "temp_lag_3h",
    "delta_1h",
    "delta_2h",
    "roll_mean_3h",
    "roll_std_3h",
    "roll_min_3h",
    "roll_max_3h",
    "humidity_now",
    "ammonia_now",
    "outside_temp_c",
    "sin_hour",
    "cos_hour",
)


def _parse_eu_float(raw):
    if raw is None:
        return None
    text = str(raw).strip().replace(",", ".")
    if not text:
        return None
    try:
        val = float(text)
        return val if math.isfinite(val) else None
    except ValueError:
        return None


def load_s1_dataset(csv_path):
    """Load AI & datasets/S1_Dataset.csv (semicolon-delimited, comma decimals) grouped by zone."""
    zones = {}
    with open(csv_path, newline="", encoding="utf-8") as stream:
        reader = csv.DictReader(stream, delimiter=";")
        for row in reader:
            zone = (row.get("zone") or "").strip()
            date_str = (row.get("date") or "").strip()
            hour_str = (row.get("hour") or "").strip()
            temp = _parse_eu_float(row.get("temperature"))
            hum = _parse_eu_float(row.get("humidity"))
            nh3 = _parse_eu_float(row.get("ammonia"))
            if not zone or not date_str or not hour_str or temp is None:
                continue
            try:
                ts = datetime.strptime(
                    f"{date_str} {hour_str}", "%d/%m/%Y %H:%M:%S"
                ).replace(tzinfo=timezone.utc)
            except ValueError:
                continue
            zones.setdefault(zone, []).append(
                {
                    "timestamp": ts,
                    "temperature": temp,
                    "humidity": hum if hum is not None else 60.0,
                    "ammonia": nh3 if nh3 is not None else 0.0,
                    "outside_temp_c": temp,
                }
            )
    for z in zones:
        zones[z].sort(key=lambda r: r["timestamp"])
    return zones


def resample_hourly(records):
    """Aggregate irregular readings into exact UTC hourly buckets (mean per hour)."""
    buckets = {}
    for r in records:
        ts = r["timestamp"]
        hour_ts = ts.replace(minute=0, second=0, microsecond=0)
        b = buckets.setdefault(
            hour_ts, {"temp": [], "hum": [], "nh3": [], "out": []}
        )
        b["temp"].append(float(r["temperature"]))
        b["hum"].append(float(r.get("humidity", 60.0)))
        b["nh3"].append(float(r.get("ammonia", 0.0)))
        b["out"].append(float(r.get("outside_temp_c", r["temperature"])))
    series = []
    for hour_ts in sorted(buckets):
        b = buckets[hour_ts]
        series.append(
            {
                "timestamp": hour_ts,
                "temperature": sum(b["temp"]) / len(b["temp"]),
                "humidity": sum(b["hum"]) / len(b["hum"]),
                "ammonia": sum(b["nh3"]) / len(b["nh3"]),
                "outside_temp_c": sum(b["out"]) / len(b["out"]),
            }
        )
    return series


def build_feature_vector(
    temp_now,
    temp_lag_1h,
    temp_lag_2h,
    temp_lag_3h,
    humidity_now,
    ammonia_now,
    outside_temp_c,
    hour_utc,
):
    """Construct the exact ordered 15-feature vector for one timestamp."""
    lags = [temp_now, temp_lag_1h, temp_lag_2h, temp_lag_3h]
    mean_3h = sum(lags) / len(lags)
    var_3h = sum((v - mean_3h) ** 2 for v in lags) / len(lags)
    std_3h = math.sqrt(var_3h)
    angle = 2.0 * math.pi * (float(hour_utc) % 24.0) / 24.0
    return [
        float(temp_now),
        float(temp_lag_1h),
        float(temp_lag_2h),
        float(temp_lag_3h),
        float(temp_now) - float(temp_lag_1h),
        float(temp_now) - float(temp_lag_2h),
        mean_3h,
        std_3h,
        min(lags),
        max(lags),
        float(humidity_now),
        float(ammonia_now),
        float(outside_temp_c),
        math.sin(angle),
        math.cos(angle),
    ]


def build_supervised_examples(hourly_series):
    """Build supervised examples with strict hourly alignment (no interpolation across large gaps)."""
    by_ts = {row["timestamp"]: row for row in hourly_series}
    examples = []
    for row in hourly_series:
        t0 = row["timestamp"]
        lag1 = by_ts.get(t0 - timedelta(hours=1))
        lag2 = by_ts.get(t0 - timedelta(hours=2))
        lag3 = by_ts.get(t0 - timedelta(hours=3))
        if not (lag1 and lag2 and lag3):
            continue
        targets = {}
        for h in HORIZONS:
            future = by_ts.get(t0 + timedelta(hours=h))
            if future:
                targets[h] = future["temperature"]
        if len(targets) != len(HORIZONS):
            continue
        feats = build_feature_vector(
            row["temperature"],
            lag1["temperature"],
            lag2["temperature"],
            lag3["temperature"],
            row["humidity"],
            row["ammonia"],
            row["outside_temp_c"],
            t0.hour,
        )
        examples.append(
            {
                "timestamp": t0,
                "features": feats,
                "temp_now": row["temperature"],
                "targets": targets,
            }
        )
    examples.sort(key=lambda e: e["timestamp"])
    return examples
