"""Where each harness's current billing cycle began.

Kiro's credits always renew on the 1st of the month. A harness whose subscription
start date this machine can read gets its monthly anniversary; every other harness
counts from the 1st.
"""

from __future__ import annotations

import base64
import calendar
import json
import os
from datetime import date, datetime
from pathlib import Path
from typing import Any


def month_start(today: date) -> date:
    return today.replace(day=1)


def anniversary(start: date, today: date) -> date:
    """The latest monthly anniversary of *start* that is not after *today* (a 31st falls on a short month's last day)."""
    if start > today:
        return month_start(today)
    year, month = today.year, today.month
    for _ in range(2):
        day = min(start.day, calendar.monthrange(year, month)[1])
        candidate = date(year, month, day)
        if candidate <= today:
            return candidate
        year, month = (year - 1, 12) if month == 1 else (year, month - 1)
    return month_start(today)


def codex_subscription_start(home: Path | None = None) -> date | None:
    """The ChatGPT subscription's start day, from the claims of the id token Codex stores when signed in with ChatGPT."""
    base = Path(os.environ.get("CODEX_HOME") or ((home or Path(os.path.expanduser("~"))) / ".codex"))
    try:
        auth: Any = json.loads((base / "auth.json").read_text("utf-8"))
        token = ((auth or {}).get("tokens") or {}).get("id_token")
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        raw = (claims.get("https://api.openai.com/auth") or {}).get("chatgpt_subscription_active_start")
        return datetime.fromisoformat(str(raw).replace("Z", "+00:00")).astimezone().date()
    except (OSError, ValueError, IndexError, AttributeError, TypeError, KeyError):
        return None


def starts(today: date, home: Path | None = None) -> dict[str, date]:
    """Cycle start per harness id; a harness not listed counts from the 1st."""
    out: dict[str, date] = {"kiro": month_start(today)}
    sub = codex_subscription_start(home)
    if sub is not None:
        out["codex"] = anniversary(sub, today)
    return out
