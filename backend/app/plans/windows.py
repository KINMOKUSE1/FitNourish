from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import Range

from app.plans.delivery_models import PlanEvent, PlanVersion, PlanWindow


def stop_relationship_plans(db, relationship, actor_id):
    """Caller holds the stable student lock; retain immutable versions and past days."""
    stop_day = relationship.ended_at.astimezone(ZoneInfo("Asia/Shanghai")).date()
    windows = db.scalars(
        select(PlanWindow)
        .join(PlanVersion, PlanWindow.version_id == PlanVersion.id)
        .where(PlanVersion.relationship_id == relationship.id)
    )
    for window in windows:
        previous = window.effective_days
        if previous.upper <= stop_day:
            continue
        truncate_window(db, window, stop_day, actor_id, "relationship_end")


def truncate_window(db, window, cutoff, actor_id, action):
    """Caller holds the student lock and has authorized this lifecycle operation."""
    previous = window.effective_days
    assert previous.lower is not None and previous.upper is not None
    assert cutoff < previous.upper
    remaining = (
        Range(previous.lower, cutoff, bounds="[)") if previous.lower < cutoff else None
    )
    if remaining is None:
        db.delete(window)
    else:
        window.effective_days = remaining
    db.add(
        PlanEvent(
            version_id=window.version_id,
            actor_id=actor_id,
            action=action,
            previous_days=previous,
            new_days=remaining,
        )
    )
