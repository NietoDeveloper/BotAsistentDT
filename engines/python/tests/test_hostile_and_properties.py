"""Propiedades y entrada hostil: `handle` nunca lanza y siempre responde con la forma correcta."""

from __future__ import annotations

import json
from typing import Any

from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from botengine.protocol import MAX_VALUES, handle

finite = st.floats(min_value=-1e15, max_value=1e15, allow_nan=False, allow_infinity=False)
json_values = st.recursive(
    st.none() | st.booleans() | st.integers() | st.floats(allow_nan=False, allow_infinity=False) | st.text(max_size=20),
    lambda children: st.lists(children, max_size=5) | st.dictionaries(st.text(max_size=8), children, max_size=5),
    max_leaves=25,
)


def request(op: str, values: list[float], params: dict[str, Any] | None = None) -> str:
    body: dict[str, Any] = {"v": 1, "id": "p1", "op": op, "values": values}
    if params is not None:
        body["params"] = params
    return json.dumps(body)


@given(st.lists(finite, min_size=1, max_size=200))
def test_summary_invariants(values: list[float]) -> None:
    r = handle(request("series.summary", values))
    assert r["ok"] is True
    s = r["result"]
    tol = 1e-6 * max(1.0, abs(s["min"]), abs(s["max"]))
    assert s["min"] - tol <= s["mean"] <= s["max"] + tol
    assert s["min"] <= s["median"] <= s["max"]
    assert s["stddev"] >= 0.0
    assert s["count"] == len(values)


@given(st.lists(finite, min_size=1, max_size=200), st.floats(min_value=0.001, max_value=1.0))
def test_ewma_is_bounded_and_same_length(values: list[float], alpha: float) -> None:
    r = handle(request("series.ewma", values, {"alpha": alpha}))
    assert r["ok"] is True
    out = r["result"]["smoothed"]
    assert len(out) == len(values)
    tol = 1e-6 * max(1.0, max(abs(v) for v in values))
    assert all(min(values) - tol <= y <= max(values) + tol for y in out)


@given(st.lists(finite, min_size=1, max_size=100), st.floats(min_value=0.1, max_value=50.0))
def test_anomalies_respect_threshold(values: list[float], threshold: float) -> None:
    r = handle(request("series.anomalies", values, {"threshold": threshold}))
    assert r["ok"] is True
    for a in r["result"]["anomalies"]:
        assert 0 <= a["index"] < len(values)
        assert abs(a["score"]) > threshold


@settings(max_examples=300, suppress_health_check=[HealthCheck.too_slow])
@given(json_values)
def test_arbitrary_json_never_raises(doc: Any) -> None:
    r = handle(json.dumps(doc, allow_nan=False))
    assert isinstance(r, dict) and r["v"] == 1 and isinstance(r["ok"], bool)


@given(st.binary(max_size=300))
def test_arbitrary_bytes_never_raise(raw: bytes) -> None:
    r = handle(raw)
    assert r["ok"] is False or isinstance(r.get("result"), dict)


def test_hostile_literals() -> None:
    for raw in [
        "",
        "{",
        "null",
        "[]",
        "NaN",
        '{"v":1,"id":"a","op":"series.summary","values":[NaN]}',
        '{"v":1,"id":"a","op":"series.summary","values":[Infinity]}',
        '{"v":1,"id":"a","op":"series.summary","values":[1e999]}',
        '{"v":true,"id":"a","op":"series.summary","values":[1]}',
        '{"v":1.0,"id":"a","op":"series.summary","values":[1]}',
        '{"v":1,"id":"a","op":"series.summary","values":[true]}',
        '{"v":1,"id":"a","op":"series.summary","values":[' + "9" * 5000 + "]}",
    ]:
        assert handle(raw)["ok"] is False, raw


def test_deep_nesting_is_rejected_without_recursion_error() -> None:
    assert handle("[" * 200_000 + "]" * 200_000)["error"]["code"] == "bad_request"


def test_limits() -> None:
    too_many = request("series.summary", [1.0] * (MAX_VALUES + 1))
    assert handle(too_many)["error"]["code"] == "too_large"
    assert handle(request("series.summary", [1.0] * MAX_VALUES))["ok"] is True
    assert handle(b"x" * (4 * 1024 * 1024 + 1))["error"]["code"] == "too_large"


def test_id_is_echoed_on_error_and_null_when_invalid() -> None:
    assert handle('{"v":1,"id":"keep-me","op":"nope","values":[1]}')["id"] == "keep-me"
    assert handle('{"v":1,"id":"a b","op":"series.summary","values":[1]}')["id"] is None
