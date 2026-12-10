"""Aplicación ASGI (Starlette). Un solo endpoint de cómputo, firmado y con límites duros."""

from __future__ import annotations

import asyncio
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import __version__
from .protocol import error_response, handle, status_for
from .security import AuthError, ReplayCache, verify
from .settings import Settings

_HEADERS = {"cache-control": "no-store", "x-content-type-options": "nosniff"}


def log_event(**fields: Any) -> None:
    """Log JSON a stderr. Nunca incluye los valores numéricos de la solicitud."""
    print(json.dumps({"ts": round(time.time(), 3), "service": "bot-engine-python", **fields}), file=sys.stderr, flush=True)


class _BodyTooLarge(Exception):
    pass


class BodyLimitMiddleware:
    """Corta cuerpos demasiado grandes por Content-Length y también si se envían en streaming."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        too_large = JSONResponse(error_response(None, "too_large", "solicitud demasiado grande"), 413, _HEADERS)
        declared = dict(scope["headers"]).get(b"content-length")
        if declared is not None:
            try:
                if int(declared) > self.max_bytes:
                    await too_large(scope, receive, send)
                    return
            except ValueError:
                bad = JSONResponse(error_response(None, "bad_request", "Content-Length invalido"), 400, _HEADERS)
                await bad(scope, receive, send)
                return

        received = 0
        started = False

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _BodyTooLarge
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            if not started:
                await too_large(scope, receive, send)


def create_app(settings: Settings) -> Starlette:
    replay = ReplayCache()
    executor = ThreadPoolExecutor(max_workers=settings.max_concurrency, thread_name_prefix="compute")
    state = {"inflight": 0}

    async def health(_: Request) -> Response:
        return JSONResponse({"status": "ok", "version": __version__}, headers=_HEADERS)

    async def compute(request: Request) -> Response:
        started = time.perf_counter()
        body = await request.body()
        try:
            verify(
                settings.secret,
                request.headers.get("x-engine-timestamp"),
                request.headers.get("x-engine-signature"),
                body,
                replay,
            )
        except AuthError as exc:
            log_event(event="auth_failed", reason=str(exc))
            return JSONResponse(error_response(None, "unauthorized", "no autorizado"), 401, _HEADERS)

        if state["inflight"] >= settings.max_concurrency:
            return JSONResponse(error_response(None, "busy", "motor ocupado"), 503, {**_HEADERS, "retry-after": "1"})

        loop = asyncio.get_running_loop()
        future = loop.run_in_executor(executor, handle, body)
        state["inflight"] += 1
        future.add_done_callback(lambda _f: state.__setitem__("inflight", state["inflight"] - 1))
        try:
            result = await asyncio.wait_for(asyncio.shield(future), timeout=settings.timeout_seconds)
        except TimeoutError:
            log_event(event="timeout", ms=round((time.perf_counter() - started) * 1000, 1))
            return JSONResponse(error_response(None, "timeout", "tiempo agotado"), 504, _HEADERS)

        status = status_for(result)
        log_event(
            event="compute",
            id=result.get("id"),
            ok=result.get("ok"),
            status=status,
            ms=round((time.perf_counter() - started) * 1000, 1),
            bytes=len(body),
        )
        return JSONResponse(result, status, _HEADERS)

    return Starlette(
        routes=[Route("/health", health, methods=["GET"]), Route("/v1/compute", compute, methods=["POST"])],
        middleware=[Middleware(BodyLimitMiddleware, max_bytes=settings.max_body_bytes)],
    )
