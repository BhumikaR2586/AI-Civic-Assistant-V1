"""Geospatial distance and SLA helpers for complaints."""

from datetime import datetime, timezone
from math import atan2, cos, radians, sin, sqrt

SLA_HOURS: dict[str, int] = {
    "high": 24,
    "medium": 72,
    "low": 120,
}

OPEN_STATUSES = {"submitted", "assigned", "in_progress"}


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in meters between two WGS84 coordinates."""
    r = 6_371_000.0
    p1, p2 = radians(lat1), radians(lat2)
    dp = radians(lat2 - lat1)
    dl = radians(lng2 - lng1)
    a = sin(dp / 2) ** 2 + cos(p1) * cos(p2) * sin(dl / 2) ** 2
    return 2 * r * atan2(sqrt(a), sqrt(1 - a))


def complaint_age_hours(created_at: datetime) -> float:
    now = datetime.now(timezone.utc)
    ts = created_at if created_at.tzinfo else created_at.replace(tzinfo=timezone.utc)
    return round(max(0.0, (now - ts).total_seconds() / 3600.0), 1)


def is_sla_overdue(status: str, priority: str, created_at: datetime) -> bool:
    if status not in OPEN_STATUSES:
        return False
    limit = SLA_HOURS.get(priority, 72)
    return complaint_age_hours(created_at) > limit
