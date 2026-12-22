"""Bound interrupted requests without automatically repeating a paid call."""

from datetime import UTC, datetime, timedelta

from app.plans.validation import conflict


def expired(created_at):
    return created_at + timedelta(minutes=10) <= datetime.now(UTC)


def pending_problem(state, created_at):
    if state == "pending" and expired(created_at):
        return conflict(
            "AI_PREVIEW_EXPIRED",
            "上次生成未完成且预览已过期，原内容未变，请重新预览后明确重试。",
        )
    return None
