"""One statistical definition for the progress page and stage-review input."""

from datetime import timedelta

from app.business_time import today
from app.progress.nutrition import nutrition_progress
from app.progress.schemas import ProgressView
from app.progress.service import training_progress


def progress_view(db, student_id, days, relation):
    current = today()
    start = current - timedelta(days=days - 1)
    return ProgressView.model_validate(
        {
            "period": {
                "days": days,
                "start": start,
                "end": current,
                "endedThrough": current - timedelta(days=1),
            },
            "training": training_progress(db, student_id, start, current, relation),
            "nutrition": nutrition_progress(db, student_id, start, current, relation),
        }
    ).model_dump(mode="json")
