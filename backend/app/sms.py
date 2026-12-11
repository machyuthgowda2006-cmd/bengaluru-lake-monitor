"""SMS Alert Centre, DEMO MODE ONLY (add-on B2).

Nothing here sends a message. There is no SMS provider, no network call and no real phone number:
- contacts accept only the fake numbers +91 00000 00000 to +91 00000 00009 (an Indian mobile number never
  starts with 0, so none of them can reach a person);
- "sending" stores the message in state.db, and its delivery status is simulated from its age;
- `SmsProvider` is the shape a real provider would have to fit. None is configured, and adding one needs the
  owner's explicit approval (it costs money and reaches real people).
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Protocol

DEMO_PREFIX = "DEMO - NOT SENT."
MAX_CONTACTS = 10
FAKE_NUMBER = re.compile(r"^\+91000000000(\d)$")
# Simulated delivery: queued, then sent after 2 s, then delivered after 5 s. Numbers ending in 0 fail,
# so the failure path can be shown too.
SENT_AFTER_S, DELIVERED_AFTER_S = 2, 5
FAILS_ON_DIGIT = "0"

# GSM 03.38 basic character set: messages using only these fit 160 characters in one SMS (153 per part when
# split); anything else forces UCS-2 (70, or 67 per part).
_GSM = set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§"
           "¿abcdefghijklmnopqrstuvwxyzäöñüà")


ALERT_KIND = {  # same wording as the web app (frontend/src/lib/labels.ts)
    "OPEN_WATER_DROP": "Open water dropped",
    "DRY_BED": "Dry lake bed",
    "DRY_OR_BUILT_INSIDE": "Dry or built-up ground inside the outline",
    "WEED_COVER": "Weed cover",
}


class SmsProvider(Protocol):
    """What a real SMS gateway would implement. Deliberately has no implementation in this project."""

    def send(self, to: str, text: str) -> str:  # returns the provider's message id
        ...


class NotAFakeNumber(ValueError):
    pass


def demo_number(raw: str) -> str:
    """'+91 00000 00003' (spaces or dashes allowed) → '+91 00000 00003'. Anything else is refused."""
    compact = re.sub(r"[\s-]", "", raw or "")
    m = FAKE_NUMBER.match(compact)
    if not m:
        raise NotAFakeNumber("Only demo numbers +91 00000 00000 to +91 00000 00009 are accepted. "
                             "Real phone numbers are never stored.")
    return f"+91 00000 0000{m.group(1)}"


def segments(text: str) -> dict:
    """How many SMS parts the text would take (an estimate; operators may differ)."""
    gsm = all(c in _GSM for c in text)
    single, part = (160, 153) if gsm else (70, 67)
    n = len(text)
    count = 1 if n <= single else -(-n // part)
    return {"chars": n, "encoding": "GSM-7" if gsm else "UCS-2", "segments": count}


def alert_text(lake: str, year: int, kind_label: str, message: str, prefix: str = DEMO_PREFIX + " ") -> str:
    return (f"{prefix}Bengaluru Lakes lead to check: {lake} {year}, {kind_label}. {message}. "
            "Satellite lead, not proof of encroachment.")


def rain_text(lake: str, day: str, category: str, rain_mm: float, chance_pct: int | None, updated: str,
              prefix: str = DEMO_PREFIX + " ") -> str:
    chance = f", chance {chance_pct}%" if chance_pct is not None else ""
    return (f"{prefix}Bengaluru Lakes rain forecast: {category} rain ({rain_mm:.1f} mm) near {lake} on {day}"
            f"{chance}. Open-Meteo forecast, updated {updated}. Not an official warning: check IMD/KSNDMC.")


def delivery(created_at: str, number: str, now: datetime | None = None) -> str:
    """Simulated status: queued → sent → delivered, or failed for numbers ending in 0."""
    age = ((now or datetime.now(timezone.utc)) - datetime.fromisoformat(created_at)).total_seconds()
    if age < SENT_AFTER_S:
        return "queued"
    if age < DELIVERED_AFTER_S:
        return "sent"
    return "failed" if number.endswith(FAILS_ON_DIGIT) else "delivered"
