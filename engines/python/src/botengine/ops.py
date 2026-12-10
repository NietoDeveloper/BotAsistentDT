"""Operaciones numéricas puras.

El orden de las operaciones en coma flotante es idéntico al del motor C++ (``engines/cpp``),
de modo que ambos producen los mismos resultados para ``spec/vectors.json``.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Any


def median_of(values: Sequence[float]) -> float:
    ordered = sorted(values)
    n = len(ordered)
    mid = n // 2
    if n % 2 == 1:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid]) / 2.0


def summarize(values: Sequence[float]) -> dict[str, Any]:
    mean = 0.0
    m2 = 0.0
    lo = hi = values[0]
    for k, x in enumerate(values, start=1):
        lo = min(lo, x)
        hi = max(hi, x)
        delta = x - mean
        mean += delta / k
        m2 += delta * (x - mean)
    stddev = math.sqrt(m2 / (len(values) - 1)) if len(values) > 1 else 0.0
    return {
        "count": len(values),
        "min": lo,
        "max": hi,
        "mean": mean,
        "stddev": stddev,
        "median": median_of(values),
    }


def detect_anomalies(values: Sequence[float], threshold: float) -> dict[str, Any]:
    med = median_of(values)
    dev = [abs(x - med) for x in values]
    mad = median_of(dev)
    total = 0.0
    for d in dev:
        total += d
    mean_ad = total / len(values)

    use_mad = mad > 0.0
    items: list[dict[str, Any]] = []
    for i, x in enumerate(values):
        if use_mad:
            score = 0.6745 * (x - med) / mad
        elif mean_ad > 0.0:
            score = (x - med) / (1.253314 * mean_ad)
        else:
            score = 0.0
        if abs(score) > threshold:
            items.append({"index": i, "value": x, "score": score})
    return {
        "method": "mad" if use_mad else "meanad",
        "median": med,
        "spread": mad if use_mad else mean_ad,
        "anomalies": items,
    }


def ewma(values: Sequence[float], alpha: float) -> dict[str, Any]:
    s = values[0]
    out = [s]
    for x in values[1:]:
        s = alpha * x + (1.0 - alpha) * s
        out.append(s)
    return {"smoothed": out}
