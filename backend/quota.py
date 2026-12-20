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
