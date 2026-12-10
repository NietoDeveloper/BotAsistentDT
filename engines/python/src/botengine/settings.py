"""Configuración desde variables de entorno, validada al arrancar (falla rápido)."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass

from .protocol import MAX_BODY_BYTES


class SettingsError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Settings:
    secret: bytes
    host: str = "127.0.0.1"
    port: int = 8100
    max_body_bytes: int = MAX_BODY_BYTES
    timeout_seconds: float = 5.0
    max_concurrency: int = 4


def _int(env: Mapping[str, str], key: str, default: int, lo: int, hi: int) -> int:
    raw = env.get(key)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise SettingsError(f"{key} debe ser entero") from exc
    if not lo <= value <= hi:
        raise SettingsError(f"{key} fuera de rango [{lo}, {hi}]")
    return value


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    e = os.environ if env is None else env
    secret = e.get("ENGINE_SECRET", "")
    if len(secret) < 32:
        raise SettingsError("ENGINE_SECRET es obligatorio y debe tener al menos 32 caracteres")
    return Settings(
        secret=secret.encode("utf-8"),
        host=e.get("ENGINE_HOST", "127.0.0.1") or "127.0.0.1",
        port=_int(e, "ENGINE_PORT", 8100, 1, 65535),
        max_body_bytes=_int(e, "ENGINE_MAX_BODY_BYTES", MAX_BODY_BYTES, 1024, MAX_BODY_BYTES),
        timeout_seconds=float(_int(e, "ENGINE_TIMEOUT_SECONDS", 5, 1, 60)),
        max_concurrency=_int(e, "ENGINE_MAX_CONCURRENCY", 4, 1, 64),
    )
