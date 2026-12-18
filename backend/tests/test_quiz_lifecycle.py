"""Save-as-draft timing, re-timing a published quiz, publish now, whole-day closing and re-release."""

from datetime import datetime, timedelta, timezone

from app.models import Quiz
from app.services.quiz_timing import end_of_day_ist, quiz_closes_at, quiz_state

from .conftest import answers_for, auth, join, publish_quiz, set_timing

HOUR = timedelta(hours=1)


def now() -> datetime:
    return datetime.now(timezone.utc)


def get(client, user, quiz_id) -> dict:
    return client.get(f"/api/v1/quizzes/{quiz_id}", headers=auth(user)).json()["data"]


def retime(client, user, quiz_id, **body):
    return client.post(f"/api/v1/quizzes/{quiz_id}/timing", json=body, headers=auth(user))


def release_again(client, user, quiz_id) -> str:
    copy = client.post(f"/api/v1/quizzes/{quiz_id}/duplicate", headers=auth(user))
    assert copy.status_code == 201, copy.text
    data = copy.json()["data"]
    published = client.post(f"/api/v1/quizzes/{data['id']}/publish", json={"quiz_version": data["version"]}, headers=auth(user))
    assert published.status_code == 201, published.text
    return data["id"]


# Whole day


def test_whole_day_closes_at_end_of_india_day():
    opens = datetime(2026, 1, 1, 4, 0, tzinfo=timezone.utc)  # 09:30 IST
    q = Quiz(status="published", closes_end_of_day=True)
    assert quiz_closes_at(q, opens) == datetime(2026, 1, 1, 18, 29, tzinfo=timezone.utc)  # 23:59 IST
    assert quiz_state(q, opens, datetime(2026, 1, 1, 18, 30, tzinfo=timezone.utc)) == "past"


def test_whole_day_quiz_started_early_still_runs_to_end_of_day(client, teacher, db):
    starts = end_of_day_ist(now()) - timedelta(minutes=5)  # later today in India
    if starts <= now() + timedelta(minutes=1):
        starts = now() + timedelta(minutes=2)
    quiz_id = publish_quiz(client, teacher, db, starts_at=starts.isoformat(), closes_end_of_day=True)
    assert client.post(f"/api/v1/quizzes/{quiz_id}/start", headers=auth(teacher)).status_code == 200
    data = get(client, teacher, quiz_id)
    assert data["state"] == "active"
    assert datetime.fromisoformat(data["ends_at"]) == end_of_day_ist(datetime.fromisoformat(data["opens_at"]))
    rows = {r["id"]: r["status"] for r in client.get("/api/v1/public/quizzes").json()["data"]}
    assert rows[str(quiz_id)] == "active"


def test_whole_day_sql_state_matches_python(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, closes_end_of_day=True)
    set_timing(db, quiz_id, starts_at=now() - timedelta(days=1, hours=1))
    rows = {r["id"]: r["status"] for r in client.get("/api/v1/public/quizzes").json()["data"]}
    assert rows[str(quiz_id)] == "past"
    assert get(client, teacher, quiz_id)["state"] == "past"


# Save as draft / publish now


def test_draft_keeps_saved_timing_and_whole_day_clears_duration(client, teacher):
    created = client.post("/api/v1/quizzes", json={"title": "Q"}, headers=auth(teacher)).json()["data"]
    starts = (now() + 2 * HOUR).isoformat()
    patched = client.patch(
        f"/api/v1/quizzes/{created['id']}",
        json={"version": created["version"], "starts_at": starts, "duration_minutes": 30},
        headers=auth(teacher),
    ).json()["data"]
    assert patched["state"] == "draft" and patched["duration_minutes"] == 30
    patched = client.patch(
        f"/api/v1/quizzes/{created['id']}",
        json={"version": patched["version"], "closes_end_of_day": True},
        headers=auth(teacher),
    ).json()["data"]
    assert patched["closes_end_of_day"] is True and patched["duration_minutes"] is None


def test_publish_now_ignores_saved_start(client, teacher, db):
    created = client.post("/api/v1/quizzes", json={"title": "Q", "starts_at": (now() + 5 * HOUR).isoformat(), "duration_minutes": 20}, headers=auth(teacher))
    quiz_id = created.json()["data"]["id"]
    # reuse the helper's question setup by publishing through a copy of its steps
    from app.models import Question, QuestionOption, QuizSource

    source = QuizSource(quiz_id=quiz_id, label="Book", extracted_text="t")
    db.add(source)
    db.flush()
    db.add(Question(quiz_id=quiz_id, source_id=source.id, position=0, question_text="Q?", options=[
        QuestionOption(option_key=k, option_text=k, is_correct=k == "A", display_order=i) for i, k in enumerate("ABCD")
    ]))
    db.commit()
    version = get(client, teacher, quiz_id)["version"]
    published = client.post(f"/api/v1/quizzes/{quiz_id}/publish", json={"quiz_version": version, "start_now": True}, headers=auth(teacher))
    assert published.status_code == 201
    data = get(client, teacher, quiz_id)
    assert data["state"] == "active" and data["starts_at"] is None and data["duration_minutes"] == 20


def test_publish_with_passed_start_opens_now(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, starts_at=(now() - 2 * HOUR).isoformat(), duration_minutes=30)
    data = get(client, teacher, quiz_id)
    assert data["state"] == "active" and data["starts_at"] is None


# Change time after publishing


def test_retime_upcoming_quiz(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, starts_at=(now() + HOUR).isoformat(), duration_minutes=10)
    later = now() + 3 * HOUR
    response = retime(client, teacher, quiz_id, starts_at=later.isoformat(), duration_minutes=45)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["state"] == "upcoming"
    assert datetime.fromisoformat(data["ends_at"]) == later + timedelta(minutes=45)


def test_retime_upcoming_with_no_start_opens_now(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, starts_at=(now() + HOUR).isoformat())
    data = retime(client, teacher, quiz_id, starts_at=None, closes_end_of_day=True).json()["data"]
    assert data["state"] == "active" and data["closes_end_of_day"] is True


def test_retime_open_quiz_moves_only_the_close(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, duration_minutes=10)
    extended = retime(client, teacher, quiz_id, duration_minutes=120)
    assert extended.status_code == 200 and extended.json()["data"]["duration_minutes"] == 120
    manual = retime(client, teacher, quiz_id).json()["data"]
    assert manual["ends_at"] is None and manual["state"] == "active"
    moved = retime(client, teacher, quiz_id, starts_at=(now() + HOUR).isoformat(), duration_minutes=10)
    assert moved.status_code == 409


def test_retime_rejects_close_in_the_past_and_closed_quizzes(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db)
    set_timing(db, quiz_id, starts_at=now() - 2 * HOUR)
    assert retime(client, teacher, quiz_id, duration_minutes=30).status_code == 422
    assert get(client, teacher, quiz_id)["duration_minutes"] is None  # unchanged
    assert client.post(f"/api/v1/quizzes/{quiz_id}/end", headers=auth(teacher)).status_code == 200
    assert retime(client, teacher, quiz_id, duration_minutes=30).status_code == 409


def test_retime_requires_access(client, teacher, other_teacher, db):
    quiz_id = publish_quiz(client, teacher, db)
    assert retime(client, other_teacher, quiz_id, duration_minutes=30).status_code == 404


# Re-release


def test_release_again_links_to_first_quiz_and_numbers_versions(client, teacher, db):
    first = publish_quiz(client, teacher, db)
    second = release_again(client, teacher, first)
    third = release_again(client, teacher, second)  # re-release of a re-release still points at the first
    s, t = get(client, teacher, second), get(client, teacher, third)
    assert s["released_from_quiz_id"] == str(first) and s["release_number"] == 2 and s["released_from_title"] == "Quiz"
    assert t["released_from_quiz_id"] == str(first) and t["release_number"] == 3
    assert get(client, teacher, first)["released_from_quiz_id"] is None
    listed = {r["id"]: r["release_number"] for r in client.get("/api/v1/quizzes", headers=auth(teacher)).json()["data"]}
    assert listed == {str(first): 1, second: 2, third: 3}


def test_copy_of_a_draft_is_not_a_release(client, teacher):
    created = client.post("/api/v1/quizzes", json={"title": "Q"}, headers=auth(teacher)).json()["data"]
    copy = client.post(f"/api/v1/quizzes/{created['id']}/duplicate", headers=auth(teacher)).json()["data"]
    assert copy["released_from_quiz_id"] is None


def test_monthly_leaderboard_counts_best_score_across_versions(client, teacher, db):
    first = publish_quiz(client, teacher, db)
    second = release_again(client, teacher, first)
    asha = join(client)
    for quiz_id, pick in ((first, "A"), (second, "B")):  # wrong, then right
        payload = answers_for(client, quiz_id, asha, pick)
        assert client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=asha).status_code == 201
    set_timing(db, first, ended_at=now())
    set_timing(db, second, ended_at=now())
    rows = client.get("/api/v1/public/leaderboard/monthly").json()["data"]
    assert len(rows) == 1
    assert rows[0]["total_score"] == 1 and rows[0]["total_questions"] == 1 and rows[0]["quizzes_taken"] == 1
