from sqlalchemy.dialects.postgresql import Range

from app.plans.delivery_models import PlanEvent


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
