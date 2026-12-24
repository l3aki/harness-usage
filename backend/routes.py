"""Harness Usage's in-gateway routes, under ``/api/apps/harness-usage/``.

Nothing runs in the background: the page asks for a summary when it opens or the
range changes, and for Antigravity's windows on open and on Refresh.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timedelta
from dataclasses import dataclass
from typing import Any, Callable

from aiohttp import web

from . import quota, sources, usage

logger = logging.getLogger("kirocrew.app.harness-usage")


@dataclass(frozen=True)
class Route:
    method: str
    path: str
    handler: Callable[..., Any]


def _err(code: str, message: str, status: int = 400) -> web.Response:
    return web.json_response({"ok": False, "error": code, "message": message}, status=status)


def _summary(kind: str, cycle_start: date | None) -> dict[str, Any]:
    """Crew's records plus what each installed harness kept in its own logs."""
    today = datetime.now().date()
    since = min(usage.range_start(kind, today, cycle_start), today - timedelta(days=usage.CHART_MIN_DAYS - 1))
    return usage.summarize(kind, today=today, own=sources.read_all(since), cycle_start=cycle_start)


def register_routes(ctx: Any) -> list[Route]:
    async def summary(request: web.Request) -> web.Response:
        kind = request.query.get("range", "today")
        if kind not in usage.RANGES:
            return _err("invalid_range", "range must be today, week, month or cycle")
        cycle_start = None
        if kind == "cycle" and request.query.get("since"):
            try:
                cycle_start = date.fromisoformat(request.query["since"])
            except ValueError:
                return _err("invalid_since", "since must be a date like 2026-12-01")
        data = await asyncio.to_thread(_summary, kind, cycle_start)
        return web.json_response({"ok": True, **data})

    async def codex(request: web.Request) -> web.Response:
        data = await quota.codex(force=request.query.get("force") == "1")
        return web.json_response({"ok": True, **data})

    async def antigravity(request: web.Request) -> web.Response:
        data = await quota.antigravity(force=request.query.get("force") == "1")
        return web.json_response({"ok": True, **data})

    def wrap(handler: Callable[[web.Request], Any]) -> Callable[[web.Request], Any]:
        async def inner(request: web.Request, *_host: Any) -> web.Response:
            try:
                return await handler(request)
            except Exception:  # noqa: BLE001 - never leak a traceback to the page
                logger.exception("harness-usage: %s failed", handler.__name__)
                return _err("internal", "Something went wrong in the Usage app", 500)
        return inner

    return [
        Route("GET", "/summary", wrap(summary)),
        Route("GET", "/quota/antigravity", wrap(antigravity)),
        Route("GET", "/quota/codex", wrap(codex)),
    ]
