"""Validación estricta y despacho de ``compute.v1``. Espejo exacto de ``engines/cpp/src/protocol.cpp``."""

from __future__ import annotations

import json
import math
import re
from typing import Any, NoReturn

from . import ops

MAX_VALUES = 100_000
MAX_DEPTH = 8
MAX_MAGNITUDE = 1e15
MAX_BODY_BYTES = 4 * 1024 * 1024

_ID_RE = re.compile(r"[A-Za-z0-9_.-]{1,64}")
_TOP_KEYS = frozenset({"v", "id", "op", "values", "params"})

_STATUS = {
    "bad_request": 400,
    "unsupported_op": 400,
    "unauthorized": 401,
    "too_large": 413,
    "busy": 503,
    "timeout": 504,
    "internal": 500,
}


class ProtocolError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def status_for(response: dict[str, Any]) -> int:
    if response.get("ok") is True:
        return 200
    error = response.get("error")
    code = error.get("code") if isinstance(error, dict) else None
    return _STATUS.get(code, 500) if isinstance(code, str) else 500


def error_response(request_id: str | None, code: str, message: str) -> dict[str, Any]:
    return {"v": 1, "id": request_id, "ok": False, "error": {"code": code, "message": message}}


def _depth_ok(text: str) -> bool:
    depth = 0
    in_str = False
    esc = False
    for c in text:
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
            continue
        if c == '"':
            in_str = True
        elif c in "[{":
            depth += 1
            if depth > MAX_DEPTH:
                return False
        elif c in "]}" and depth > 0:
            depth -= 1
    return True


def _reject_constant(name: str) -> NoReturn:
    raise ValueError(f"constante no permitida: {name}")


def _number(x: Any, name: str) -> float:
    # bool es subclase de int en Python: se rechaza explícitamente (JSON true/false no son números).
    if isinstance(x, bool) or not isinstance(x, int | float):
        raise ProtocolError("bad_request", f"'{name}' debe ser un numero")
    if isinstance(x, int) and abs(x) > 10**16:
        raise ProtocolError("bad_request", "valor fuera de rango")
    d = float(x)
    if not math.isfinite(d):
        raise ProtocolError("bad_request", f"'{name}' no es finito")
    return d


def _check_keys(obj: dict[str, Any], allowed: set[str], where: str) -> None:
    if any(k not in allowed for k in obj):
        raise ProtocolError("bad_request", f"campo desconocido en {where}")


def _execute(op: str, values: list[float], params: dict[str, Any]) -> dict[str, Any]:
    if op == "series.summary":
        _check_keys(params, set(), "params")
        return ops.summarize(values)
    if op == "series.anomalies":
        _check_keys(params, {"threshold"}, "params")
        threshold = _number(params["threshold"], "threshold") if "threshold" in params else 3.5
        if not 0.0 < threshold <= 100.0:
            raise ProtocolError("bad_request", "threshold fuera de rango (0,100]")
        return ops.detect_anomalies(values, threshold)
    if op == "series.ewma":
        _check_keys(params, {"alpha"}, "params")
        alpha = _number(params["alpha"], "alpha") if "alpha" in params else 0.3
        if not 0.0 < alpha <= 1.0:
            raise ProtocolError("bad_request", "alpha fuera de rango (0,1]")
        return ops.ewma(values, alpha)
    raise ProtocolError("unsupported_op", "operacion no soportada")


def _assert_finite(node: Any) -> None:
    if isinstance(node, float) and not math.isfinite(node):
        raise ProtocolError("internal", "resultado no finito")
    if isinstance(node, dict):
        for v in node.values():
            _assert_finite(v)
    elif isinstance(node, list):
        for v in node:
            _assert_finite(v)


def handle(raw: bytes | str) -> dict[str, Any]:
    """Procesa UNA solicitud y devuelve UNA respuesta. Nunca lanza."""
    request_id: str | None = None
    try:
        if isinstance(raw, bytes):
            if len(raw) > MAX_BODY_BYTES:
                raise ProtocolError("too_large", "solicitud demasiado grande")
            try:
                text = raw.decode("utf-8")
            except UnicodeDecodeError as exc:
                raise ProtocolError("bad_request", "JSON invalido") from exc
        else:
            text = raw
        if len(text) > MAX_BODY_BYTES:
            raise ProtocolError("too_large", "solicitud demasiado grande")
        if not _depth_ok(text):
            raise ProtocolError("bad_request", "anidacion JSON excesiva")
        try:
            req = json.loads(text, parse_constant=_reject_constant)
        except (ValueError, RecursionError) as exc:
            raise ProtocolError("bad_request", "JSON invalido") from exc
        if not isinstance(req, dict):
            raise ProtocolError("bad_request", "JSON invalido")

        raw_id = req.get("id")
        if isinstance(raw_id, str) and _ID_RE.fullmatch(raw_id):
            request_id = raw_id

        _check_keys(req, set(_TOP_KEYS), "solicitud")
        version = req.get("v")
        if isinstance(version, bool) or not isinstance(version, int) or version != 1:
            raise ProtocolError("bad_request", "version no soportada")
        if request_id is None:
            raise ProtocolError("bad_request", "id invalido")
        op = req.get("op")
        if not isinstance(op, str):
            raise ProtocolError("bad_request", "op requerido")
        raw_values = req.get("values")
        if not isinstance(raw_values, list):
            raise ProtocolError("bad_request", "values requerido")
        if len(raw_values) > MAX_VALUES:
            raise ProtocolError("too_large", "demasiados valores")
        if not raw_values:
            raise ProtocolError("bad_request", "values vacio")
        values = [_number(x, "values[]") for x in raw_values]
        if any(abs(x) > MAX_MAGNITUDE for x in values):
            raise ProtocolError("bad_request", "valor fuera de rango")

        params: dict[str, Any] = {}
        if "params" in req:
            if not isinstance(req["params"], dict):
                raise ProtocolError("bad_request", "params debe ser objeto")
            params = req["params"]

        result = _execute(op, values, params)
        _assert_finite(result)
        return {"v": 1, "id": request_id, "ok": True, "result": result}
    except ProtocolError as exc:
        return error_response(request_id, exc.code, exc.message)
    except Exception:
        return error_response(request_id, "internal", "error interno")
