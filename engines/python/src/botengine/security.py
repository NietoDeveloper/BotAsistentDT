"""Firma HMAC-SHA256, ventana temporal y caché anti-replay (acotada)."""

from __future__ import annotations

import hashlib
import hmac
import threading
import time
from collections import OrderedDict

MAX_SKEW_SECONDS = 30
_REPLAY_CAPACITY = 10_000


class AuthError(Exception):
    """Credenciales ausentes, inválidas o repetidas. El mensaje es genérico a propósito."""


def sign(secret: bytes, timestamp: str, body: bytes) -> str:
    return hmac.new(secret, timestamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()


class ReplayCache:
    """Recuerda firmas vistas dentro de la ventana. Capacidad fija: no crece sin límite."""

    def __init__(self, ttl: float = 2 * MAX_SKEW_SECONDS + 5, capacity: int = _REPLAY_CAPACITY) -> None:
        self._ttl = ttl
        self._capacity = capacity
        self._seen: OrderedDict[str, float] = OrderedDict()
        self._lock = threading.Lock()

    def check_and_add(self, signature: str, now: float) -> bool:
        """Devuelve True si es nueva; False si ya se había visto (replay)."""
        with self._lock:
            while self._seen:
                oldest = next(iter(self._seen))
                if now - self._seen[oldest] > self._ttl or len(self._seen) >= self._capacity:
                    del self._seen[oldest]
                else:
                    break
            if signature in self._seen:
                return False
            self._seen[signature] = now
            return True


def verify(
    secret: bytes,
    timestamp: str | None,
    signature: str | None,
    body: bytes,
    replay: ReplayCache,
    now: float | None = None,
    max_skew: int = MAX_SKEW_SECONDS,
) -> None:
    current = time.time() if now is None else now
    if not timestamp or not signature:
        raise AuthError("cabeceras de firma ausentes")
    if not (timestamp.isascii() and timestamp.isdigit() and len(timestamp) <= 12):
        raise AuthError("marca de tiempo invalida")
    if abs(current - int(timestamp)) > max_skew:
        raise AuthError("marca de tiempo fuera de ventana")
    expected = sign(secret, timestamp, body)
    if not hmac.compare_digest(expected, signature.lower()):
        raise AuthError("firma invalida")
    if not replay.check_and_add(expected, current):
        raise AuthError("solicitud repetida")
