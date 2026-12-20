import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend import quota, usage  # noqa: E402


def _shard(tmp: Path, day: str, rows: list[dict]) -> None:
    tmp.mkdir(parents=True, exist_ok=True)
    (tmp / f"{day}.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))


def test_groups_kiro_harnesses_and_counts_sessions(tmp_path: Path) -> None:
    _shard(tmp_path, "2026-12-20", [
        {"harness": "kas", "model": "claude-sonnet-5.5", "credits": 1.5, "acp_session_id": "a"},
        {"harness": "kiro", "model": "auto", "credits": 0.5, "acp_session_id": "b"},
        {"provider": "acp", "model": "auto", "credits": 1.0, "acp_session_id": "b"},
        {"harness": "antigravity", "model": "gemini-4-neon", "input": 100, "output": 20, "cache_read": 300, "acp_session_id": "c"},
        "not a row",
    ])
    out = usage.summarize("today", today=date(2026, 12, 20), directory=tmp_path)
    by = {h["id"]: h for h in out["harnesses"]}
    assert set(by) == {"kiro", "antigravity"}
    assert by["kiro"]["credits"] == 3.0
    assert by["kiro"]["sessions"] == 2
    assert by["antigravity"]["tokens"] == {"input": 100, "output": 20, "cache_create": 0, "cache_read": 300, "total": 420}
    assert len(out["days"]) == 7 and out["days"][-1] == "2026-12-20"


def test_range_totals_exclude_earlier_chart_days(tmp_path: Path) -> None:
    _shard(tmp_path, "2026-12-14", [{"harness": "codex", "input": 50, "cost": 1.0}])
    _shard(tmp_path, "2026-12-20", [{"harness": "codex", "input": 10, "cost": 0.25}])
    today = date(2026, 12, 20)  # a Sunday: the week starts on the 14th
    day = {h["id"]: h for h in usage.summarize("today", today=today, directory=tmp_path)["harnesses"]}["codex"]
    week = {h["id"]: h for h in usage.summarize("week", today=today, directory=tmp_path)["harnesses"]}["codex"]
    assert day["tokens"]["input"] == 10 and day["cost"] == 0.25
    assert week["tokens"]["input"] == 60 and week["cost"] == 1.25
    assert day["daily"][0] == {"day": "2026-12-14", "input": 50, "output": 0, "cache_create": 0, "cache_read": 0, "total": 50, "credits": 0.0}


def test_month_range_starts_on_the_first(tmp_path: Path) -> None:
    out = usage.summarize("month", today=date(2026, 12, 20), directory=tmp_path)
    assert out["start"] == "2026-12-01" and len(out["days"]) == 20


AGY = {
    "status": "SUCCESS",
    "command": {"name": "usage", "data": {"groups": [
        {"name": "Gemini Models", "buckets": [
            {"window": "weekly", "remaining_fraction": 0.44, "reset_time": "2026-12-20T17:32:49Z"},
            {"window": "5h", "remaining_fraction": 1, "reset_time": "2026-12-20T21:59:55Z"},
        ]},
        {"name": "Claude and GPT models", "buckets": [{"window": "weekly", "remaining_fraction": 1}]},
    ]}},
}


def test_parse_agy_usage() -> None:
    out = quota.parse(json.dumps(AGY))
    assert out["state"] == "ok"
    assert out["windows"][0] == {"label": "Gemini Models \u00b7 7-day", "used_percent": 56.0, "resets_at": 1797787969.0}
    assert out["windows"][1]["label"] == "Gemini Models \u00b7 5-hour" and out["windows"][1]["used_percent"] == 0.0
    assert out["windows"][2]["resets_at"] is None


def test_parse_agy_failures() -> None:
    assert quota.parse("Authentication required. Please visit the URL https://x")["state"] == "signed_out"
    assert quota.parse("not json")["state"] == "error"
    assert quota.parse(json.dumps({"status": "SUCCESS", "command": {"data": {"groups": []}}}))["state"] == "no_windows"
