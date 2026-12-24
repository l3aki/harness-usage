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


def test_month_range_covers_the_last_month(tmp_path: Path) -> None:
    out = usage.summarize("month", today=date(2026, 12, 20), directory=tmp_path)
    assert out["start"] == "2026-11-20" and len(out["days"]) == 31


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


def test_codex_log_counts_token_deltas(tmp_path: Path) -> None:
    from backend import sources

    day = tmp_path / ".codex" / "sessions" / "2026" / "12" / "20"
    day.mkdir(parents=True)
    ev = lambda ts, i, c, o: {"timestamp": ts, "type": "event_msg", "payload": {"type": "token_count", "info": {
        "total_token_usage": {"input_tokens": i, "cached_input_tokens": c, "output_tokens": o}}}}
    lines = [
        {"type": "session_meta", "payload": {"id": "s1"}},
        {"type": "turn_context", "payload": {"model": "gpt-6.2"}},
        ev("2026-12-20T10:00:00Z", 100, 40, 10),
        ev("2026-12-20T10:01:00Z", 100, 40, 10),  # a repeated total adds nothing
        ev("2026-12-20T10:02:00Z", 250, 100, 30),
    ]
    (day / "rollout-a.jsonl").write_text("".join(json.dumps(x) + "\n" for x in lines))
    rows = sources.codex(date(2026, 12, 1), home=tmp_path)
    assert sum(r["input"] for r in rows) == 150 and sum(r["cache_read"] for r in rows) == 100
    assert sum(r["output"] for r in rows) == 30 and {r["session"] for r in rows} == {"s1"} and rows[0]["model"] == "gpt-6.2"


def test_own_logs_win_only_when_they_hold_more(tmp_path: Path) -> None:
    _shard(tmp_path, "2026-12-20", [{"harness": "codex", "input": 5, "acp_session_id": "crew"}])
    own = {"codex": [{"day": "2026-12-20", "session": "own", "model": "m", "input": 50, "output": 0,
                      "cache_create": 0, "cache_read": 0, "cost": 0.0}]}
    out = {h["id"]: h for h in usage.summarize("today", today=date(2026, 12, 20), directory=tmp_path, own=own)["harnesses"]}
    assert out["codex"]["tokens"]["total"] == 50 and out["codex"]["sessions"] == 1
    small = {"codex": [{**own["codex"][0], "input": 1}]}
    out = {h["id"]: h for h in usage.summarize("today", today=date(2026, 12, 20), directory=tmp_path, own=small)["harnesses"]}
    assert out["codex"]["tokens"]["total"] == 5


def test_parse_codex_rate_limits() -> None:
    out = quota.parse_codex({"rateLimits": {"primary": {"usedPercent": 42, "windowDurationMins": 300, "resetsAt": 1797787969},
                                            "secondary": {"usedPercent": 10, "windowDurationMins": 10080}, "planType": "plus"}})
    assert out["state"] == "ok" and out["plan"] == "plus"
    assert [w["label"] for w in out["windows"]] == ["5-hour window", "7-day window"]
    assert quota.parse_codex({"rateLimits": None})["state"] == "no_windows"


def test_month_is_the_last_month_and_cycle_is_per_harness(tmp_path: Path) -> None:
    today = date(2026, 12, 20)
    assert usage.summarize("month", today=today, directory=tmp_path)["start"] == "2026-11-20"
    assert usage.month_ago(date(2026, 3, 31)) == date(2026, 2, 28)
    _shard(tmp_path, "2026-12-03", [{"harness": "codex", "input": 7}])
    _shard(tmp_path, "2026-12-10", [{"harness": "codex", "input": 1}, {"harness": "opencode", "input": 2}])
    out = {h["id"]: h for h in usage.summarize("cycle", today=today, directory=tmp_path, cycle_starts={"codex": date(2026, 12, 5)})["harnesses"]}
    assert out["codex"]["start"] == "2026-12-05" and out["codex"]["tokens"]["input"] == 1
    assert out["opencode"]["start"] == "2026-12-01" and out["opencode"]["tokens"]["input"] == 2


def test_cycle_anniversary_and_codex_claim(tmp_path: Path) -> None:
    import base64
    from backend import cycles

    assert cycles.anniversary(date(2026, 1, 31), date(2026, 3, 15)) == date(2026, 2, 28)
    assert cycles.anniversary(date(2026, 9, 5), date(2026, 12, 20)) == date(2026, 12, 5)
    assert cycles.anniversary(date(2026, 9, 25), date(2026, 12, 20)) == date(2026, 11, 25)
    claims = {"https://api.openai.com/auth": {"chatgpt_subscription_active_start": "2026-09-05T12:00:00+00:00"}}
    seg = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    (tmp_path / ".codex").mkdir()
    (tmp_path / ".codex" / "auth.json").write_text(json.dumps({"tokens": {"id_token": f"h.{seg}.s"}}))
    assert cycles.codex_subscription_start(tmp_path) == date(2026, 9, 5)
    assert cycles.starts(date(2026, 12, 20), tmp_path) == {"kiro": date(2026, 12, 1), "codex": date(2026, 12, 5)}
    assert cycles.codex_subscription_start(tmp_path / "nowhere") is None


def test_chart_layers_hourly_today_and_daily_otherwise(tmp_path: Path) -> None:
    _shard(tmp_path, "2026-12-20", [
        {"harness": "codex", "model": "a", "input": 10, "ts": "2026-12-20T09:15:00+03:00"},
        {"harness": "codex", "model": "b", "input": 5, "ts": "2026-12-20T09:40:00+03:00"},
        {"harness": "codex", "model": "a", "input": 3, "ts": "2026-12-20T14:00:00+03:00"},
    ])
    _shard(tmp_path, "2026-12-19", [{"harness": "codex", "model": "a", "input": 7, "ts": "2026-12-19T10:00:00+03:00"}])
    h = {x["id"]: x for x in usage.summarize("today", today=date(2026, 12, 20), directory=tmp_path)["harnesses"]}["codex"]
    chart = h["chart"]
    assert chart["bucket"] == "hour" and len(chart["labels"]) == 24 and chart["metric"] == "tokens"
    layers = {layer["model"]: layer for layer in chart["layers"]}
    hour = lambda ts: __import__("datetime").datetime.fromisoformat(ts).astimezone().strftime("%H")
    assert layers["a"]["total"] == 13 and layers["a"]["values"][int(hour("2026-12-20T09:15:00+03:00"))] == 10
    w = {x["id"]: x for x in usage.summarize("month", today=date(2026, 12, 20), directory=tmp_path)["harnesses"]}["codex"]["chart"]
    assert w["bucket"] == "day" and w["labels"][0] == "2026-11-20" and w["labels"][-1] == "2026-12-20"
    assert {layer["model"]: layer["total"] for layer in w["layers"]} == {"a": 20, "b": 5}


def test_credit_harness_charts_credits_and_folds_extra_models(tmp_path: Path) -> None:
    rows = [{"harness": "kas", "model": f"m{i}", "credits": float(10 - i), "ts": "2026-12-20T10:00:00+03:00"} for i in range(9)]
    _shard(tmp_path, "2026-12-20", rows)
    chart = usage.summarize("week", today=date(2026, 12, 20), directory=tmp_path)["harnesses"][0]["chart"]
    assert chart["metric"] == "credits" and len(chart["layers"]) == 7
    assert chart["layers"][-1]["model"] == "Other" and chart["layers"][-1]["total"] == 4 + 3 + 2
