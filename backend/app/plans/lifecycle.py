from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import Range

from app.plans.delivery_models import PlanEvent, PlanVersion, PlanWindow


def stop_relationship_plans(db, relationship, actor_id):
    """Caller holds the stable student lock; retain immutable versions and past days."""
    today = relationship.ended_at.astimezone(ZoneInfo("Asia/Shanghai")).date()
    windows = db.scalars(
        select(PlanWindow)
        .join(PlanVersion, PlanWindow.version_id == PlanVersion.id)
        .where(PlanVersion.relationship_id == relationship.id)
    )
    for window in windows:
        previous = window.effective_days
        if previous.upper <= today:
            continue
        if previous.lower >= today:
            new = None
            db.delete(window)
        else:
            new = Range(previous.lower, today, bounds="[)")
            window.effective_days = new
        db.add(
            PlanEvent(
                version_id=window.version_id,
                actor_id=actor_id,
                action="relationship_end",
                previous_days=previous,
                new_days=new,
            )
        )
