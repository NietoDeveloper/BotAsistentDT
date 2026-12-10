from __future__ import annotations

import json
import time
from typing import Any

import pytest
from starlette.testclient import TestClient

from botengine.app import create_app
from botengine.security import sign
from botengine.settings import Settings, SettingsError, load_settings

SECRET = "s" * 40
BODY = json.dumps({"v": 1, "id": "t1", "op": "series.summary", "values": [1, 2, 3, 4, 5]}).encode()


def client(**overrides: Any) -> TestClient:
    base = {"secret": SECRET.encode(), "max_concurrency": 2, "timeout_seconds": 5.0, "max_body_bytes": 64 * 1024}
    return TestClient(create_app(Settings(**{**base, **overrides})))


def headers(body: bytes = BODY, ts: int | None = None, secret: str = SECRET) -> dict[str, str]:
    stamp = str(int(time.time()) if ts is None else ts)
    return {"x-engine-timestamp": stamp, "x-engine-signature": sign(secret.encode(), stamp, body)}


def test_health() -> None:
    r = client().get("/health")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"


def test_signed_request_succeeds() -> None:
    r = client().post("/v1/compute", content=BODY, headers=headers())
    assert r.status_code == 200
    assert r.json()["result"]["median"] == 3


def test_unsigned_and_bad_signatures_are_401() -> None:
    c = client()
    assert c.post("/v1/compute", content=BODY).status_code == 401
    assert c.post("/v1/compute", content=BODY, headers=headers(secret="z" * 40)).status_code == 401
    assert c.post("/v1/compute", content=BODY, headers=headers(ts=int(time.time()) - 120)).status_code == 401
    assert c.post("/v1/compute", content=BODY + b" ", headers=headers()).status_code == 401


def test_replay_is_rejected() -> None:
    c = client()
    h = headers()
    assert c.post("/v1/compute", content=BODY, headers=h).status_code == 200
    assert c.post("/v1/compute", content=BODY, headers=h).status_code == 401


def test_oversize_body_is_413_before_auth_or_parse() -> None:
    big = b"x" * (70 * 1024)
    r = client().post("/v1/compute", content=big, headers=headers(big))
    assert r.status_code == 413 and r.json()["error"]["code"] == "too_large"


def test_bad_request_maps_to_400_and_keeps_id() -> None:
    body = json.dumps({"v": 1, "id": "e1", "op": "series.ewma", "values": [1], "params": {"alpha": 0}}).encode()
    r = client().post("/v1/compute", content=body, headers=headers(body))
    assert r.status_code == 400 and r.json()["id"] == "e1"


def test_wrong_method_and_unknown_route() -> None:
    c = client()
    assert c.get("/v1/compute").status_code == 405
    assert c.get("/docs").status_code == 404 and c.get("/openapi.json").status_code == 404


def test_timeout_returns_504(monkeypatch: pytest.MonkeyPatch) -> None:
    import botengine.app as app_module

    def slow(_: bytes) -> dict[str, Any]:
        time.sleep(0.6)
        return {"v": 1, "id": "x", "ok": True, "result": {}}

    monkeypatch.setattr(app_module, "handle", slow)
    r = client(timeout_seconds=0.1).post("/v1/compute", content=BODY, headers=headers())
    assert r.status_code == 504 and r.json()["error"]["code"] == "timeout"


def test_busy_returns_503_when_saturated(monkeypatch: pytest.MonkeyPatch) -> None:
    import botengine.app as app_module

    def slow(_: bytes) -> dict[str, Any]:
        time.sleep(0.5)
        return {"v": 1, "id": "x", "ok": True, "result": {}}

    monkeypatch.setattr(app_module, "handle", slow)
    c = client(max_concurrency=1, timeout_seconds=0.1)
    assert c.post("/v1/compute", content=BODY, headers=headers()).status_code == 504  # el hilo sigue ocupado
    body2 = BODY + b"\n"
    r = c.post("/v1/compute", content=body2, headers=headers(body2))
    assert r.status_code == 503 and r.headers["retry-after"] == "1"


def test_settings_validation() -> None:
    with pytest.raises(SettingsError):
        load_settings({})
    with pytest.raises(SettingsError):
        load_settings({"ENGINE_SECRET": "corta"})
    with pytest.raises(SettingsError):
        load_settings({"ENGINE_SECRET": SECRET, "ENGINE_PORT": "99999"})
    assert load_settings({"ENGINE_SECRET": SECRET}).port == 8100
