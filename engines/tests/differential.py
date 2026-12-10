#!/usr/bin/env python3
"""Prueba diferencial: el motor C++ y el motor Python deben coincidir en entradas aleatorias.

Uso: python engines/tests/differential.py <ruta/bot-engine> [iteraciones]
Requiere `pip install -e engines/python` (para importar botengine).
"""

from __future__ import annotations

import json
import math
import random
import subprocess
import sys
from typing import Any

from botengine.protocol import handle

TOL = 1e-9


def close(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, int | float) and isinstance(b, int | float):
        return math.fabs(a - b) <= TOL * max(1.0, abs(a), abs(b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b, strict=True))
    return bool(a == b)


def random_request(rng: random.Random, i: int) -> dict[str, Any]:
    n = rng.choice([1, 2, 3, 5, 10, 50, 500])
    scale = rng.choice([1.0, 1e-6, 1e3, 1e9, 1e14])
    kind = rng.choice(["normal", "constant", "ints", "spiky"])
    if kind == "constant":
        values = [round(rng.uniform(-10, 10), 3)] * n
    elif kind == "ints":
        values = [rng.randint(-1000, 1000) for _ in range(n)]
    else:
        values = [rng.gauss(0, 1) * scale for _ in range(n)]
        if kind == "spiky" and n > 3:
            values[rng.randrange(n)] *= 1000
    values = [max(-1e15, min(1e15, v)) for v in values]
    op = rng.choice(["series.summary", "series.anomalies", "series.ewma", "series.bogus"])
    params: dict[str, Any] = {}
    if op == "series.anomalies" and rng.random() < 0.6:
        params["threshold"] = rng.choice([0.5, 1, 2.5, 3.5, 10, 100, 0, 101])
    if op == "series.ewma" and rng.random() < 0.6:
        params["alpha"] = rng.choice([0.01, 0.3, 0.5, 1, 0, 1.2])
    req: dict[str, Any] = {"v": 1, "id": f"d{i}", "op": op, "values": values}
    if params or rng.random() < 0.2:
        req["params"] = params
    return req


def main() -> int:
    binary = sys.argv[1]
    iterations = int(sys.argv[2]) if len(sys.argv) > 2 else 2000
    rng = random.Random(20260101)
    reqs = [json.dumps(random_request(rng, i)) for i in range(iterations)]
    proc = subprocess.run([binary], input="\n".join(reqs) + "\n", capture_output=True, text=True, check=True, timeout=120)  # noqa: S603
    cpp_lines = proc.stdout.splitlines()
    if len(cpp_lines) != len(reqs):
        print(f"FALLO: {len(reqs)} solicitudes, {len(cpp_lines)} respuestas")
        return 1
    bad = 0
    for raw, line in zip(reqs, cpp_lines, strict=True):
        a, b = json.loads(line), handle(raw)
        if not close(a, b):
            bad += 1
            if bad <= 5:
                print("DIFERENCIA\n  req:", raw[:200], "\n  cpp:", line[:200], "\n  py :", json.dumps(b)[:200])
    print(f"{iterations} solicitudes comparadas, {bad} diferencias")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
