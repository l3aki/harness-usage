"""Google Antigravity's plan windows, read with its own CLI.

``agy usage --output-format json`` (agy 1.5.22+) answers from the signed-in account
without starting a conversation, so it spends no quota.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import time
from datetime import datetime
from typing import Any

TIMEOUT_S = 30
CACHE_S = 300
FORCE_MIN_S = 60
WINDOW_LABEL = {"5h": "5-hour", "weekly": "7-day"}

_cache: dict[str, Any] | None = None
_cache_ts = 0.0
_lock = asyncio.Lock()


def _epoch(value: Any) -> float | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def parse(stdout: str) -> dict[str, Any]:
    """The windows in agy's JSON answer, or a state saying why there are none."""
    if "Authentication required" in stdout:
        return {"state": "signed_out", "windows": []}
    try:
        data = json.loads(stdout)
    except ValueError:
        return {"state": "error", "windows": []}
    groups = (((data or {}).get("command") or {}).get("data") or {}).get("groups") or []
    windows = []
    for group in groups:
        name = group.get("name") if isinstance(group, dict) else None
        for bucket in (group.get("buckets") or []) if isinstance(group, dict) else []:
            remaining = bucket.get("remaining_fraction")
            if not isinstance(remaining, (int, float)):
                continue
            window = WINDOW_LABEL.get(bucket.get("window"), bucket.get("window") or "")
            windows.append({
                "label": f"{name} \u00b7 {window}" if name else window,
                "used_percent": round(max(0.0, min(1.0, 1 - float(remaining))) * 100, 1),
                "resets_at": _epoch(bucket.get("reset_time")),
            })
    if not windows:
        status = data.get("status") if isinstance(data, dict) else None
        return {"state": "error" if status not in (None, "SUCCESS") else "no_windows", "windows": []}
    return {"state": "ok", "windows": windows}


async def _run() -> dict[str, Any]:
    agy = shutil.which("agy") or (os.path.expanduser("~/.local/bin/agy") if os.path.exists(os.path.expanduser("~/.local/bin/agy")) else None)
    if not agy:
        return {"state": "missing", "windows": []}
    env = {**os.environ, "AGY_CLI_DISABLE_AUTO_UPDATE": "true"}
    proc = await asyncio.create_subprocess_exec(
        agy, "usage", "--output-format", "json",
        stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env,
    )
    try:
        out, err = await asyncio.wait_for(proc.communicate(), TIMEOUT_S)
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        return {"state": "error", "windows": []}
    text = out.decode("utf-8", "replace")
    if "Authentication required" in err.decode("utf-8", "replace"):
        return {"state": "signed_out", "windows": []}
    return parse(text)


async def antigravity(force: bool = False) -> dict[str, Any]:
    global _cache, _cache_ts
    async with _lock:
        age = time.time() - _cache_ts
        if _cache is not None and (age < CACHE_S and not (force and age >= FORCE_MIN_S)):
            return _cache
        result = await _run()
        result["captured_at"] = time.time()
        _cache, _cache_ts = result, time.time()
        return result


# ------------------------------------------------------------------ Codex

CODEX_TIMEOUT_S = 20
_codex_cache: dict[str, Any] | None = None
_codex_ts = 0.0
_codex_lock = asyncio.Lock()


def _minutes_label(minutes: Any, fallback: str) -> str:
    if not isinstance(minutes, (int, float)) or minutes <= 0:
        return fallback
    minutes = int(minutes)
    if minutes % 1440 == 0:
        return f"{minutes // 1440}-day window"
    if minutes % 60 == 0:
        return f"{minutes // 60}-hour window"
    return f"{minutes}-minute window"


def parse_codex(result: Any) -> dict[str, Any]:
    """The windows in a ``account/rateLimits/read`` answer (camelCase; snake_case is tolerated)."""
    limits = (result or {}).get("rateLimits") if isinstance(result, dict) else None
    if not isinstance(limits, dict):
        return {"state": "no_windows", "windows": [], "plan": None}
    windows = []
    for key, fallback in (("primary", "5-hour window"), ("secondary", "7-day window")):
        w = limits.get(key)
        if not isinstance(w, dict):
            continue
        used = w.get("usedPercent", w.get("used_percent"))
        if not isinstance(used, (int, float)):
            continue
        resets = w.get("resetsAt", w.get("resets_at"))
        windows.append({
            "label": _minutes_label(w.get("windowDurationMins", w.get("windowMinutes", w.get("window_minutes"))), fallback),
            "used_percent": max(0.0, min(100.0, float(used))),
            "resets_at": float(resets) if isinstance(resets, (int, float)) and resets > 0 else None,
        })
    plan = limits.get("planType", limits.get("plan_type"))
    return {"state": "ok" if windows else "no_windows", "windows": windows, "plan": plan if isinstance(plan, str) and plan else None}


async def _codex_rpc() -> dict[str, Any]:
    codex = shutil.which("codex") or (os.path.expanduser("~/.local/bin/codex") if os.path.exists(os.path.expanduser("~/.local/bin/codex")) else None)
    if not codex:
        return {"state": "missing", "windows": [], "plan": None}
    proc = await asyncio.create_subprocess_exec(
        codex, "app-server",
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
    )

    async def send(msg: dict[str, Any]) -> None:
        assert proc.stdin is not None
        proc.stdin.write((json.dumps(msg) + "\n").encode())
        await proc.stdin.drain()

    async def reply(want: int) -> dict[str, Any]:
        assert proc.stdout is not None
        while True:
            line = await proc.stdout.readline()
            if not line:
                raise EOFError
            try:
                obj = json.loads(line)
            except ValueError:
                continue
            if isinstance(obj, dict) and obj.get("id") == want:
                return obj

    try:
        async with asyncio.timeout(CODEX_TIMEOUT_S):
            await send({"jsonrpc": "2.0", "id": 1, "method": "initialize",
                        "params": {"clientInfo": {"name": "harness-usage", "version": "0.1.0"}}})
            await reply(1)
            await send({"jsonrpc": "2.0", "method": "initialized", "params": {}})
            await send({"jsonrpc": "2.0", "id": 2, "method": "account/rateLimits/read", "params": {}})
            answer = await reply(2)
    except (TimeoutError, EOFError, OSError):
        return {"state": "error", "windows": [], "plan": None}
    finally:
        if proc.returncode is None:
            proc.kill()
        await proc.wait()
    error = answer.get("error")
    if isinstance(error, dict):
        text = str(error.get("message") or "").lower()
        # No ChatGPT sign-in (an API key or another model provider) has no plan limits.
        return {"state": "no_windows" if "authentication" in text else "error", "windows": [], "plan": None}
    return parse_codex(answer.get("result"))


async def codex(force: bool = False) -> dict[str, Any]:
    global _codex_cache, _codex_ts
    async with _codex_lock:
        age = time.time() - _codex_ts
        if _codex_cache is not None and (age < CACHE_S and not (force and age >= FORCE_MIN_S)):
            return _codex_cache
        result = await _codex_rpc()
        result["captured_at"] = time.time()
        _codex_cache, _codex_ts = result, time.time()
        return result
