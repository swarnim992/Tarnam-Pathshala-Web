from datetime import datetime, timedelta, timezone

from app.models import Quiz
from app.services.quiz_timing import quiz_closes_at, quiz_state

from .conftest import answers_for, auth, join, publish_quiz, shift_published_at

NOW = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
HOUR = timedelta(hours=1)


def quiz(**fields) -> Quiz:
    return Quiz(status=fields.pop("status", "published"), **fields)


def test_status_active_when_no_timing():
    assert quiz_state(quiz(), NOW - HOUR, NOW) == "active"


def test_status_upcoming_before_starts_at():
    assert quiz_state(quiz(starts_at=NOW + HOUR), NOW - HOUR, NOW) == "upcoming"


def test_status_active_after_starts_at():
    assert quiz_state(quiz(starts_at=NOW - HOUR), NOW - 2 * HOUR, NOW) == "active"


def test_duration_counts_from_starts_at():
    q = quiz(starts_at=NOW - 30 * HOUR / 60, duration_minutes=60)
    assert quiz_state(q, NOW - 5 * HOUR, NOW) == "active"
    assert quiz_closes_at(q, NOW - 5 * HOUR) == NOW + 30 * HOUR / 60
    q = quiz(starts_at=NOW - 2 * HOUR, duration_minutes=60)
    assert quiz_state(q, NOW - 5 * HOUR, NOW) == "past"


def test_duration_counts_from_publish_when_no_starts_at():
    assert quiz_state(quiz(duration_minutes=30), NOW - 10 * HOUR / 60, NOW) == "active"
    assert quiz_state(quiz(duration_minutes=30), NOW - HOUR, NOW) == "past"


def test_manual_end_wins():
    assert quiz_state(quiz(ended_at=NOW - HOUR), NOW - 5 * HOUR, NOW) == "past"
    assert quiz_state(quiz(status="completed"), NOW - 5 * HOUR, NOW) == "past"
    assert quiz_closes_at(quiz(), NOW) is None


def test_public_list_computes_status_in_sql(client, teacher, db):
    expired = publish_quiz(client, teacher, db, duration_minutes=10)
    shift_published_at(db, expired, -HOUR)
    open_ = publish_quiz(client, teacher, db, duration_minutes=600)
    upcoming = publish_quiz(client, teacher, db, starts_at=(datetime.now(timezone.utc) + HOUR).isoformat())
    rows = {r["id"]: r["status"] for r in client.get("/api/v1/public/quizzes").json()["data"]}
    assert rows == {str(expired): "past", str(open_): "active", str(upcoming): "upcoming"}
    only_past = client.get("/api/v1/public/quizzes", params={"status": "past"}).json()["data"]
    assert [r["id"] for r in only_past] == [str(expired)]


def test_attempt_rejected_after_close(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, duration_minutes=10)
    headers = join(client)
    payload = answers_for(client, quiz_id, headers)
    shift_published_at(db, quiz_id, -HOUR)  # duration elapsed
    response = client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=headers)
    assert response.status_code == 409


def test_attempt_rejected_after_manual_end_and_accepted_before(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db)
    headers = join(client)
    payload = answers_for(client, quiz_id, headers)
    other = join(client)
    ok = client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=headers)
    assert ok.status_code == 201
    assert client.post(f"/api/v1/quizzes/{quiz_id}/end", headers=auth(teacher)).status_code == 200
    late = client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=other)
    assert late.status_code == 409


def test_start_now_opens_scheduled_quiz(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, starts_at=(datetime.now(timezone.utc) + HOUR).isoformat())
    assert client.get(f"/api/v1/public/quizzes/{quiz_id}").json()["status"] == "upcoming"
    assert client.post(f"/api/v1/quizzes/{quiz_id}/start", headers=auth(teacher)).status_code == 200
    assert client.get(f"/api/v1/public/quizzes/{quiz_id}").json()["status"] == "active"
    # no longer upcoming, so cannot be started again
    assert client.post(f"/api/v1/quizzes/{quiz_id}/start", headers=auth(teacher)).status_code == 409


def test_answers_hidden_until_close_then_shown_with_explanation(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db)
    headers = join(client)
    payload = answers_for(client, quiz_id, headers, pick="B")
    # questions endpoint hides the key while active
    for q in client.get(f"/api/v1/public/quizzes/{quiz_id}/questions", headers=headers).json():
        assert q["explanation"] is None
        assert all(o["is_correct"] is None for o in q["options"])
    submitted = client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=headers).json()
    assert submitted["score"] == 1  # score is known, answer key is not
    assert submitted["answers_released"] is False
    for attempt in (submitted, client.get(f"/api/v1/public/attempts/{submitted['id']}", headers=headers).json()):
        for q in attempt["review"]:
            assert q["is_correct"] is None and q["explanation"] is None
            assert all(o["is_correct"] is None for o in q["options"])

    client.post(f"/api/v1/quizzes/{quiz_id}/end", headers=auth(teacher))
    after = client.get(f"/api/v1/public/attempts/{submitted['id']}", headers=headers).json()
    assert after["answers_released"] is True
    q = after["review"][0]
    assert q["is_correct"] is True and q["explanation"] == "Because B is right."
    assert [o["key"] for o in q["options"] if o["is_correct"]] == ["B"]
    past_questions = client.get(f"/api/v1/public/quizzes/{quiz_id}/questions", headers=headers).json()
    assert past_questions[0]["explanation"] == "Because B is right."
    assert any(o["is_correct"] for o in past_questions[0]["options"])


def test_answers_released_when_duration_elapses(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, duration_minutes=10)
    headers = join(client)
    submitted = client.post(
        f"/api/v1/public/quizzes/{quiz_id}/attempts", json=answers_for(client, quiz_id, headers), headers=headers
    ).json()
    assert submitted["answers_released"] is False
    shift_published_at(db, quiz_id, -HOUR)
    again = client.get(f"/api/v1/public/attempts/{submitted['id']}", headers=headers).json()
    assert again["answers_released"] is True and again["review"][0]["explanation"]


def test_teacher_quiz_response_includes_state_and_end(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db, duration_minutes=60)
    data = client.get(f"/api/v1/quizzes/{quiz_id}", headers=auth(teacher)).json()["data"]
    assert data["state"] == "active" and data["duration_minutes"] == 60 and data["ends_at"]
