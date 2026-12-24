"""Each harness's own usage records, read from the files it keeps on this machine.

Crew's turn records (``usage.py``) only hold the turns Crew ran. A harness that is
installed but was used elsewhere (Codex Desktop, a terminal, an IDE) still writes its
own logs; reading them shows its usage whether or not it is the harness Crew has
selected. Every reader yields rows shaped like a Crew record, so one aggregation
serves both:

    {"day": "YYYY-MM-DD", "session": str, "model": str,
     "input": int, "output": int, "cache_create": int, "cache_read": int, "cost": float}

Readers only read files. They never write to a harness's directory.
"""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterable, Iterator

Row = dict[str, Any]


def _home() -> Path:
    return Path(os.path.expanduser("~"))


def _local_day(ts: str | None) -> str | None:
    """The local calendar day of an ISO timestamp (``...Z`` or with an offset)."""
    if not isinstance(ts, str) or not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().date().isoformat()
    except ValueError:
        return None


def _local_hour(ts: str | None) -> str:
    """The local hour (``"00"``-``"23"``) of an ISO timestamp, or ``""``."""
    if not isinstance(ts, str) or not ts:
        return ""
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().strftime("%H")
    except ValueError:
        return ""


def _num(value: Any) -> int:
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def _recent_files(root: Path, pattern: str, since: date) -> Iterator[Path]:
    """Files under *root* last written on or after *since* (a log only grows, so older ones cannot hold newer rows)."""
    cutoff = datetime.combine(since, datetime.min.time()).timestamp()
    if not root.is_dir():
        return
    for path in root.rglob(pattern):
        try:
            if path.stat().st_mtime >= cutoff:
                yield path
        except OSError:
            continue


def _lines(path: Path, needles: tuple[str, ...]) -> Iterator[dict[str, Any]]:
    try:
        fh = path.open("r", encoding="utf-8", errors="replace")
    except OSError:
        return
    with fh:
        for line in fh:
            if not any(n in line for n in needles):
                continue
            try:
                obj = json.loads(line)
            except ValueError:
                continue
            if isinstance(obj, dict):
                yield obj


# ------------------------------------------------------------------ Codex

def codex(since: date, home: Path | None = None) -> list[Row]:
    """``~/.codex/sessions/**/rollout-*.jsonl``: ``token_count`` events carry the session's running totals."""
    root = Path(os.environ.get("CODEX_HOME") or ((home or _home()) / ".codex")) / "sessions"
    rows: list[Row] = []
    for path in _recent_files(root, "rollout-*.jsonl", since):
        model = "unknown"
        prev = {"input": 0, "output": 0, "cached": 0}
        session = path.stem
        for obj in _lines(path, ("token_count", "turn_context", "session_meta")):
            payload = obj.get("payload") if isinstance(obj.get("payload"), dict) else {}
            kind = obj.get("type")
            if kind == "session_meta" and isinstance(payload.get("id"), str):
                session = payload["id"]
            elif kind == "turn_context" and isinstance(payload.get("model"), str):
                model = payload["model"]
            elif kind == "event_msg" and payload.get("type") == "token_count":
                info = payload.get("info") if isinstance(payload.get("info"), dict) else None
                total = info.get("total_token_usage") if info else None
                if not isinstance(total, dict):
                    continue
                cur = {"input": _num(total.get("input_tokens")), "output": _num(total.get("output_tokens")),
                       "cached": _num(total.get("cached_input_tokens"))}
                delta = {k: cur[k] - prev[k] for k in cur}
                prev = cur
                day = _local_day(obj.get("timestamp"))
                if day is None or any(v < 0 for v in delta.values()):
                    continue  # a counter that went backwards starts a new baseline
                # Codex counts cached tokens inside input_tokens.
                rows.append({"day": day, "hour": _local_hour(obj.get("timestamp")), "session": session, "model": model,
                             "input": max(0, delta["input"] - delta["cached"]), "output": delta["output"],
                             "cache_create": 0, "cache_read": delta["cached"], "cost": 0.0})
    return rows


# ------------------------------------------------------------------ Claude Code

def claude(since: date, home: Path | None = None) -> list[Row]:
    """``~/.claude/projects/**/*.jsonl``: each assistant message carries its own ``usage``."""
    base = Path(os.environ.get("CLAUDE_CONFIG_DIR") or ((home or _home()) / ".claude"))
    rows: list[Row] = []
    seen: set[str] = set()
    for path in _recent_files(base / "projects", "*.jsonl", since):
        for obj in _lines(path, ('"usage"',)):
            msg = obj.get("message") if isinstance(obj.get("message"), dict) else None
            usage = msg.get("usage") if msg else None
            if obj.get("type") != "assistant" or not isinstance(usage, dict):
                continue
            # One response is written once per content block; count it once.
            key = f"{msg.get('id')}:{obj.get('requestId')}"
            if msg.get("id") and key in seen:
                continue
            seen.add(key)
            day = _local_day(obj.get("timestamp"))
            if day is None:
                continue
            rows.append({"day": day, "hour": _local_hour(obj.get("timestamp")), "session": str(obj.get("sessionId") or path.stem),
                         "model": str(msg.get("model") or "unknown"),
                         "input": _num(usage.get("input_tokens")), "output": _num(usage.get("output_tokens")),
                         "cache_create": _num(usage.get("cache_creation_input_tokens")),
                         "cache_read": _num(usage.get("cache_read_input_tokens")), "cost": 0.0})
    return rows


# ------------------------------------------------------------------ OpenCode

def opencode(since: date, home: Path | None = None) -> list[Row]:
    """``~/.local/share/opencode/opencode.db`` (read only): one row per session, filed under its last update."""
    base = Path(os.environ.get("XDG_DATA_HOME") or ((home or _home()) / ".local" / "share")) / "opencode" / "opencode.db"
    if not base.exists():
        return []
    rows: list[Row] = []
    try:
        con = sqlite3.connect(f"file:{base}?mode=ro", uri=True, timeout=2)
    except sqlite3.Error:
        return []
    try:
        for table in ("session_v2", "session"):
            try:
                cur = con.execute(
                    f"select id, model, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, "
                    f"tokens_cache_write, time_updated from {table}")
            except sqlite3.Error:
                continue
            for sid, model, cost, t_in, t_out, t_reason, t_cr, t_cw, updated in cur.fetchall():
                if not isinstance(updated, (int, float)):
                    continue
                when = datetime.fromtimestamp(updated / 1000)
                day = when.date().isoformat()
                name = "unknown"
                if isinstance(model, str) and model:
                    try:
                        name = str(json.loads(model).get("id") or "unknown")
                    except (ValueError, AttributeError):
                        name = model
                rows.append({"day": day, "hour": when.strftime("%H"), "session": str(sid), "model": name,
                             "input": _num(t_in), "output": _num(t_out) + _num(t_reason),
                             "cache_create": _num(t_cw), "cache_read": _num(t_cr),
                             "cost": float(cost) if isinstance(cost, (int, float)) else 0.0})
    finally:
        con.close()
    return rows


# ------------------------------------------------------------------ Google Antigravity

def antigravity(since: date, home: Path | None = None) -> list[Row]:
    """``~/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript_full.jsonl``: model responses carry token counts."""
    root = (home or _home()) / ".gemini" / "antigravity-cli" / "brain"
    rows: list[Row] = []
    for path in _recent_files(root, "transcript_full.jsonl", since):
        session = path.parents[2].name
        for obj in _lines(path, ("PLANNER_RESPONSE",)):
            if obj.get("type") != "PLANNER_RESPONSE":
                continue
            day = _local_day(obj.get("created_at"))
            if day is None:
                continue
            rows.append({"day": day, "hour": _local_hour(obj.get("created_at")), "session": session, "model": str(obj.get("model") or "unknown"),
                         "input": _num(obj.get("input_tokens")), "output": _num(obj.get("output_tokens")),
                         "cache_create": 0, "cache_read": _num(obj.get("cache_read_tokens")), "cost": 0.0})
    return rows


READERS = {"codex": codex, "claude": claude, "opencode": opencode, "antigravity": antigravity}


def read_all(since: date, home: Path | None = None) -> dict[str, list[Row]]:
    out: dict[str, list[Row]] = {}
    for hid, reader in READERS.items():
        try:
            rows = reader(since, home)
        except Exception:  # noqa: BLE001 - one unreadable harness must not hide the others
            rows = []
        if rows:
            out[hid] = rows
    return out
