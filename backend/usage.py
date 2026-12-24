"""Per-harness totals from Crew's own turn records.

Crew writes one JSON line per turn to ``<data home>/usage/tokens/YYYY-MM-DD.jsonl``
(the local day). Each line names the harness that ran the turn and carries its
tokens, dollar cost and Kiro credits. Only turns run by this Crew install are there.
"""

from __future__ import annotations

import calendar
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


def month_ago(today: date) -> date:
    """The same day one month back (the last day of a shorter month)."""
    year, month = (today.year - 1, 12) if today.month == 1 else (today.year, today.month - 1)
    return date(year, month, min(today.day, calendar.monthrange(year, month)[1]))


def range_start(kind: str, today: date, cycle_starts: dict[str, date] | None = None, harness: str = "") -> date:
    if kind == "cycle":
        # Current cycle: since the subscription began (see cycles.py); the 1st when that is not known.
        return (cycle_starts or {}).get(harness) or today.replace(day=1)
    if kind == "month":
        return month_ago(today)
    if kind == "week":
        return today - timedelta(days=today.weekday())
    return today


def window_start(kind: str, today: date, cycle_starts: dict[str, date] | None = None) -> date:
    """The earliest day any card needs: the longest range, or the last week for the chart."""
    starts = [range_start(kind, today, cycle_starts, h) for h in [""] + list((cycle_starts or {}).keys())]
    return min(min(starts), today - timedelta(days=CHART_MIN_DAYS - 1))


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


def _hour_of(ts: Any) -> str:
    if not isinstance(ts, str) or not ts:
        return ""
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().strftime("%H")
    except ValueError:
        return ""


def _crew_rows(paths: Iterable[Path]) -> dict[str, list[dict[str, Any]]]:
    """Crew's own turn records, grouped by harness, in the shape the aggregation reads."""
    out: dict[str, list[dict[str, Any]]] = {}
    for day, row in _rows(paths):
        hid = harness_of(row)
        if not hid:
            continue
        session = row.get("acp_session_id") or row.get("slot")
        out.setdefault(hid, []).append({
            "day": day, "hour": _hour_of(row.get("ts")), "session": session if isinstance(session, str) else "",
            "model": row.get("model") if isinstance(row.get("model"), str) and row.get("model") else "unknown",
            **{k: _num(row.get(k)) for k in (*TOKEN_KEYS, "cost", "credits")},
        })
    return out


def _aggregate(rows: list[dict[str, Any]], days: list[str], start_key: str, hourly_day: str | None = None) -> dict[str, Any]:
    """Totals from *start_key* on, per model, and per (bucket, model) for the chart.

    The chart's bucket is the hour of *hourly_day* when given (the Today range),
    otherwise the day.
    """
    total, daily, models, sessions = _bucket(), {}, {}, set()
    cells: dict[tuple[str, str], dict[str, float]] = {}
    for r in rows:
        _add(daily.setdefault(r["day"], _bucket()), r)
        if r["day"] < start_key:
            continue
        _add(total, r)
        _add(models.setdefault(r["model"], _bucket()), r)
        if r["session"]:
            sessions.add(r["session"])
        if hourly_day is not None:
            if r["day"] == hourly_day and r.get("hour"):
                _add(cells.setdefault((r["hour"], r["model"]), _bucket()), r)
        else:
            _add(cells.setdefault((r["day"], r["model"]), _bucket()), r)
    return {"total": total, "daily": daily, "models": models, "sessions": sessions, "cells": cells}


MAX_CHART_MODELS = 7


def _series(g: dict[str, Any], labels: list[str], metric: str) -> list[dict[str, Any]]:
    """One stack layer per model, largest first; models past the 7th fold into Other."""
    def value(b: dict[str, float]) -> float:
        return b["credits"] if metric == "credits" else sum(b[k] for k in TOKEN_KEYS)
    ranked = sorted(g["models"].items(), key=lambda kv: value(kv[1]), reverse=True)
    ranked = [m for m, b in ranked if value(b) > 0]
    keep = ranked[:MAX_CHART_MODELS] if len(ranked) <= MAX_CHART_MODELS else ranked[:MAX_CHART_MODELS - 1]
    rest = set(ranked) - set(keep)
    layers = []
    for name in keep + (["Other"] if rest else []):
        members = rest if name == "Other" and rest else {name}
        values = [round(sum(value(g["cells"].get((lab, m), _bucket())) for m in members), 6) for lab in labels]
        layers.append({"model": name, "values": values, "total": round(sum(values), 6), "other": name == "Other" and bool(rest)})
    return layers


def _weight(g: dict[str, Any]) -> float:
    t = g["total"]
    return sum(t[k] for k in TOKEN_KEYS)


def summarize(kind: str, *, today: date | None = None, directory: Path | None = None,
              own: dict[str, list[dict[str, Any]]] | None = None, cycle_starts: dict[str, date] | None = None) -> dict[str, Any]:
    """Totals per harness. *own* is each harness's own log rows (``sources.read_all``).

    A harness is counted from one source only, so nothing is counted twice: its own
    logs when they hold more tokens than Crew's records (it was used outside Crew),
    Crew's records otherwise (they also carry Kiro credits).
    """
    if kind not in RANGES:
        kind = "today"
    today = today or datetime.now().date()
    start = range_start(kind, today, cycle_starts)
    chart_start = window_start(kind, today, cycle_starts)
    days = [(chart_start + timedelta(days=i)).isoformat() for i in range((today - chart_start).days + 1)]
    directory = directory or tokens_dir()
    paths = [directory / f"{d}.jsonl" for d in days]
    start_key = start.isoformat()
    lo = chart_start.isoformat()

    def key(hid: str) -> str:
        return range_start(kind, today, cycle_starts, hid).isoformat()

    hourly = today.isoformat() if kind == "today" else None
    crew = {hid: _aggregate(rows, days, key(hid), hourly) for hid, rows in _crew_rows(p for p in paths if p.exists()).items()}
    mine = {hid: _aggregate([r for r in rows if lo <= r["day"] <= today.isoformat()], days, key(hid), hourly)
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
        metric = "credits" if t["credits"] > 0 and sum(t[k] for k in TOKEN_KEYS) == 0 else "tokens"
        labels = [f"{h:02d}" for h in range(24)] if hourly else [d for d in days if d >= key(hid)]
        harnesses.append({
            "id": hid,
            "start": key(hid),
            "tokens": tokens(t),
            "cost": round(t["cost"], 6),
            "credits": round(t["credits"], 6),
            "sessions": len(g["sessions"]),
            "models": mrows,
            "chart": {"bucket": "hour" if hourly else "day", "metric": metric, "labels": labels,
                      "layers": _series(g, labels, metric)},
            "daily": [
                {"day": d, **tokens(g["daily"].get(d, _bucket())), "credits": round(g["daily"].get(d, _bucket())["credits"], 6)}
                for d in days
            ],
        })
    harnesses.sort(key=lambda h: h["id"])
    return {"range": kind, "start": start_key, "today": today.isoformat(), "days": days, "harnesses": harnesses}
