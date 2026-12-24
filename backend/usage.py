"""Per-harness totals from Crew's own turn records.

Crew writes one JSON line per turn to ``<data home>/usage/tokens/YYYY-MM-DD.jsonl``
(the local day). Each line names the harness that ran the turn and carries its
tokens, dollar cost and Kiro credits. Only turns run by this Crew install are there.
"""

from __future__ import annotations

import json
import os
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Iterable

RANGES = ("today", "week", "month", "cycle")
CHART_MIN_DAYS = 7
TOKEN_KEYS = ("input", "output", "cache_create", "cache_read")

# Kiro Agent (kas) and Kiro CLI (kiro) bill the same Kiro account.
GROUP = {"kas": "kiro", "kiro": "kiro"}
# Rows written before the `harness` field existed name only a provider.
PROVIDER_HARNESS = {"acp": "kiro", "kas": "kiro"}


def tokens_dir() -> Path:
    try:
        from kiro_crew.config.paths import data_home  # the gateway's live data home

        return Path(data_home()) / "usage" / "tokens"
    except Exception:  # noqa: BLE001 - outside the gateway (tests, older hosts)
        home = os.environ.get("KIROCREW_HOME") or os.path.expanduser("~/.kiro/crew")
        return Path(home) / "usage" / "tokens"


def range_start(kind: str, today: date, cycle_start: date | None = None) -> date:
    if kind == "cycle":
        # The billing cycle the page names; without a usable one, the calendar month.
        if cycle_start is not None and today - timedelta(days=366) <= cycle_start <= today:
            return cycle_start
        return today.replace(day=1)
    if kind == "week":
        return today - timedelta(days=today.weekday())
    if kind == "month":
        return today.replace(day=1)
    return today


def _num(value: Any) -> float:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0.0


def harness_of(row: dict[str, Any]) -> str:
    raw = row.get("harness") or ""
    if not isinstance(raw, str) or not raw:
        provider = row.get("provider") or ""
        raw = PROVIDER_HARNESS.get(provider, provider) if isinstance(provider, str) else ""
    return GROUP.get(raw, raw)


def _bucket() -> dict[str, float]:
    return {k: 0.0 for k in (*TOKEN_KEYS, "cost", "credits")}


def _add(bucket: dict[str, float], row: dict[str, Any]) -> None:
    for key in (*TOKEN_KEYS, "cost", "credits"):
        bucket[key] += _num(row.get(key))


def _rows(paths: Iterable[Path]) -> Iterable[tuple[str, dict[str, Any]]]:
    for path in paths:
        day = path.stem
        try:
            fh = path.open("r", encoding="utf-8")
        except OSError:
            continue
        with fh:
            for line in fh:
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                if isinstance(row, dict) and row.get("_type", "tokens") == "tokens":
                    yield day, row


def _crew_rows(paths: Iterable[Path]) -> dict[str, list[dict[str, Any]]]:
    """Crew's own turn records, grouped by harness, in the shape the aggregation reads."""
    out: dict[str, list[dict[str, Any]]] = {}
    for day, row in _rows(paths):
        hid = harness_of(row)
        if not hid:
            continue
        session = row.get("acp_session_id") or row.get("slot")
        out.setdefault(hid, []).append({
            "day": day, "session": session if isinstance(session, str) else "",
            "model": row.get("model") if isinstance(row.get("model"), str) and row.get("model") else "unknown",
            **{k: _num(row.get(k)) for k in (*TOKEN_KEYS, "cost", "credits")},
        })
    return out


def _aggregate(rows: list[dict[str, Any]], days: list[str], start_key: str) -> dict[str, Any]:
    total, daily, models, sessions = _bucket(), {}, {}, set()
    for r in rows:
        _add(daily.setdefault(r["day"], _bucket()), r)
        if r["day"] < start_key:
            continue
        _add(total, r)
        _add(models.setdefault(r["model"], _bucket()), r)
        if r["session"]:
            sessions.add(r["session"])
    return {"total": total, "daily": daily, "models": models, "sessions": sessions}


def _weight(g: dict[str, Any]) -> float:
    t = g["total"]
    return sum(t[k] for k in TOKEN_KEYS)


def summarize(kind: str, *, today: date | None = None, directory: Path | None = None,
              own: dict[str, list[dict[str, Any]]] | None = None, cycle_start: date | None = None) -> dict[str, Any]:
    """Totals per harness. *own* is each harness's own log rows (``sources.read_all``).

    A harness is counted from one source only, so nothing is counted twice: its own
    logs when they hold more tokens than Crew's records (it was used outside Crew),
    Crew's records otherwise (they also carry Kiro credits).
    """
    if kind not in RANGES:
        kind = "today"
    today = today or datetime.now().date()
    start = range_start(kind, today, cycle_start)
    chart_start = min(start, today - timedelta(days=CHART_MIN_DAYS - 1))
    days = [(chart_start + timedelta(days=i)).isoformat() for i in range((today - chart_start).days + 1)]
    directory = directory or tokens_dir()
    paths = [directory / f"{d}.jsonl" for d in days]
    start_key = start.isoformat()
    lo = chart_start.isoformat()

    crew = {hid: _aggregate(rows, days, start_key) for hid, rows in _crew_rows(p for p in paths if p.exists()).items()}
    mine = {hid: _aggregate([r for r in rows if lo <= r["day"] <= today.isoformat()], days, start_key)
            for hid, rows in (own or {}).items()}
    groups: dict[str, dict[str, Any]] = dict(crew)
    for hid, g in mine.items():
        if hid not in groups or _weight(g) > _weight(groups[hid]):
            groups[hid] = g

    def tokens(b: dict[str, float]) -> dict[str, int]:
        out = {k: int(b[k]) for k in TOKEN_KEYS}
        out["total"] = sum(out.values())
        return out

    harnesses = []
    for hid, g in groups.items():
        t = g["total"]
        mrows = [
            {"model": m, "tokens": tokens(b), "cost": round(b["cost"], 6), "credits": round(b["credits"], 6)}
            for m, b in g["models"].items()
        ]
        mrows.sort(key=lambda m: (m["tokens"]["total"], m["credits"], m["cost"]), reverse=True)
        harnesses.append({
            "id": hid,
            "tokens": tokens(t),
            "cost": round(t["cost"], 6),
            "credits": round(t["credits"], 6),
            "sessions": len(g["sessions"]),
            "models": mrows,
            "daily": [
                {"day": d, **tokens(g["daily"].get(d, _bucket())), "credits": round(g["daily"].get(d, _bucket())["credits"], 6)}
                for d in days
            ],
        })
    harnesses.sort(key=lambda h: h["id"])
    return {"range": kind, "start": start_key, "today": today.isoformat(), "days": days, "harnesses": harnesses}
