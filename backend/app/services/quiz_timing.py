"""Quiz timing rules. Status is computed on read; no background job is involved.

- ``starts_at`` set: the quiz opens at that time (upcoming before it).
- otherwise it opens at publish time.
- ``duration_minutes`` set: it closes at open time + duration.
- a teacher/admin can always close it early (``ended_at`` / status ``completed``).
"""

from datetime import datetime, timedelta

from sqlalchemy import case, func, literal_column

from app.models.user import Quiz, QuizVersion


def quiz_opens_at(quiz: Quiz, published_at: datetime | None) -> datetime | None:
    return quiz.starts_at or published_at


def quiz_closes_at(quiz: Quiz, published_at: datetime | None) -> datetime | None:
    """Scheduled automatic close time, or None when a teacher must end the quiz manually."""
    opens_at = quiz_opens_at(quiz, published_at)
    if quiz.duration_minutes is None or opens_at is None:
        return None
    return opens_at + timedelta(minutes=quiz.duration_minutes)


def quiz_state(quiz: Quiz, published_at: datetime | None, now: datetime) -> str:
    """Return ``upcoming``, ``active`` or ``past`` for a published quiz."""
    if quiz.status == "completed" or quiz.ended_at is not None:
        return "past"
    if quiz.starts_at is not None and quiz.starts_at > now:
        return "upcoming"
    closes_at = quiz_closes_at(quiz, published_at)
    if closes_at is not None and closes_at <= now:
        return "past"
    return "active"


def quiz_state_sql(now: datetime):
    """SQL equivalent of :func:`quiz_state`; requires Quiz joined with its current QuizVersion."""
    closes_at = func.coalesce(Quiz.starts_at, QuizVersion.published_at) + Quiz.duration_minutes * literal_column("interval '1 minute'")
    return case(
        (Quiz.status == "completed", "past"),
        (Quiz.ended_at.is_not(None), "past"),
        (Quiz.starts_at > now, "upcoming"),
        (Quiz.duration_minutes.is_not(None) & (closes_at <= now), "past"),
        else_="active",
    )

