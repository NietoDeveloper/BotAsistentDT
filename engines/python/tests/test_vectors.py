"""Vectores dorados compartidos con el motor C++ y el cliente TypeScript."""

from __future__ import annotations

import json
import math
from typing import Any

import pytest

from botengine.protocol import handle

from .conftest import load_spec

DOC = load_spec("vectors.json")
TOL = DOC["tolerance"]


def close(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, int | float) and isinstance(b, int | float):
        return bool(math.fabs(a - b) <= TOL * max(1.0, abs(a), abs(b)))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b, strict=True))
    return bool(a == b)


@pytest.mark.parametrize("case", DOC["cases"], ids=[c["name"] for c in DOC["cases"]])
def test_vector(case: dict[str, Any]) -> None:
    resp = handle(json.dumps(case["request"]))
    exp = case["expect"]
    assert resp["ok"] is exp["ok"], resp
    assert resp["v"] == 1
    if exp["ok"]:
        assert close(resp["result"], exp["result"]), resp
    else:
        assert resp["error"]["code"] == exp["code"], resp
