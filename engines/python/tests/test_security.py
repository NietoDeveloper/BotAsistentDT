from __future__ import annotations

import pytest

from botengine.security import AuthError, ReplayCache, sign, verify

from .conftest import load_spec

V = load_spec("signing-vector.json")
SECRET = V["secret"].encode()
BODY = V["body"].encode()
TS = V["timestamp"]
NOW = float(TS)


def test_matches_shared_signing_vector() -> None:
    assert sign(SECRET, TS, BODY) == V["signature"]


def test_valid_signature_passes_once_then_replay_fails() -> None:
    cache = ReplayCache()
    verify(SECRET, TS, V["signature"], BODY, cache, now=NOW)
    with pytest.raises(AuthError, match="repetida"):
        verify(SECRET, TS, V["signature"], BODY, cache, now=NOW)


@pytest.mark.parametrize(
    ("ts", "sig", "body", "now"),
    [
        (None, V["signature"], BODY, NOW),
        (TS, None, BODY, NOW),
        ("abc", V["signature"], BODY, NOW),
        ("-1", V["signature"], BODY, NOW),
        ("1" * 30, V["signature"], BODY, NOW),
        (TS, V["signature"], BODY + b" ", NOW),  # cuerpo alterado
        (TS, "0" * 64, BODY, NOW),  # firma falsa
        (TS, V["signature"], BODY, NOW + 31),  # marca vencida
        (TS, V["signature"], BODY, NOW - 31),  # marca del futuro
    ],
)
def test_rejections(ts: str | None, sig: str | None, body: bytes, now: float) -> None:
    with pytest.raises(AuthError):
        verify(SECRET, ts, sig, body, ReplayCache(), now=now)


def test_wrong_secret_fails() -> None:
    with pytest.raises(AuthError):
        verify(b"x" * 32, TS, V["signature"], BODY, ReplayCache(), now=NOW)


def test_replay_cache_is_bounded() -> None:
    cache = ReplayCache(ttl=1000, capacity=100)
    for i in range(10_000):
        assert cache.check_and_add(f"sig-{i}", now=float(i) / 1000)
    assert len(cache._seen) <= 100
