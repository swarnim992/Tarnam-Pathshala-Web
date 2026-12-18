"""Quiz timing rules. Status is computed on read; no background job is involved.

- ``starts_at`` set: the quiz opens at that time (upcoming before it).
- otherwise it opens at publish time.
- ``closes_end_of_day``: it closes at 23:59 India time on the day it opens ("whole day").
- else ``duration_minutes`` set: it closes at open time + duration.
- neither: it stays open until a teacher ends it.
- a teacher/admin can always close it early (``ended_at`` / status ``completed``).
"""

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import case, func, literal_column

from app.models.user import Quiz, QuizVersion

IST = ZoneInfo("Asia/Kolkata")
END_OF_DAY = time(23, 59)


def end_of_day_ist(moment: datetime) -> datetime:
    """23:59 India time on the (India) day of ``moment``."""
    return datetime.combine(moment.astimezone(IST).date(), END_OF_DAY, tzinfo=IST)


def quiz_opens_at(quiz: Quiz, published_at: datetime | None) -> datetime | None:
    return quiz.starts_at or published_at


def quiz_closes_at(quiz: Quiz, published_at: datetime | None) -> datetime | None:
    """Scheduled automatic close time, or None when a teacher must end the quiz manually."""
    opens_at = quiz_opens_at(quiz, published_at)
    if opens_at is None:
        return None
    if quiz.closes_end_of_day:
        return end_of_day_ist(opens_at)
    if quiz.duration_minutes is None:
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
    opens_at = func.coalesce(Quiz.starts_at, QuizVersion.published_at)
    by_duration = opens_at + Quiz.duration_minutes * literal_column("interval '1 minute'")
    local_day = func.date_trunc("day", func.timezone("Asia/Kolkata", opens_at))
    by_end_of_day = func.timezone("Asia/Kolkata", local_day + literal_column("interval '23 hours 59 minutes'"))
    return case(
        (Quiz.status == "completed", "past"),
        (Quiz.ended_at.is_not(None), "past"),
        (Quiz.starts_at > now, "upcoming"),
        (Quiz.closes_end_of_day & (by_end_of_day <= now), "past"),
        (Quiz.closes_end_of_day.is_(False) & Quiz.duration_minutes.is_not(None) & (by_duration <= now), "past"),
        else_="active",
    )
