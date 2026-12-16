from datetime import datetime, timedelta, timezone

from app.models import Participant, Quiz

from .conftest import answers_for, join, publish_quiz, set_timing



def finish(client, db, quiz_id, headers, pick="B"):
    payload = answers_for(client, quiz_id, headers, pick)
    response = client.post(f"/api/v1/public/quizzes/{quiz_id}/attempts", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def end(db, quiz_id):
    set_timing(db, quiz_id, ended_at=datetime.now(timezone.utc))


def test_monthly_sums_past_quizzes_by_participant_without_mobile(client, teacher, db):
    q1 = publish_quiz(client, teacher, db)
    q2 = publish_quiz(client, teacher, db)
    asha = join(client)
    finish(client, db, q1, asha, "B")
    finish(client, db, q2, asha, "B")
    other = join(client)
    finish(client, db, q1, other, "A")
    # still active: nothing counted
    assert client.get("/api/v1/public/leaderboard/monthly").json()["data"] == []
    end(db, q1)
    end(db, q2)
    body = client.get("/api/v1/public/leaderboard/monthly").json()
    rows = body["data"]
    assert [r["total_score"] for r in rows] == [2, 0]
    assert rows[0]["quizzes_taken"] == 2 and rows[0]["rank"] == 1 and rows[0]["total_questions"] == 2
    assert all(set(r) == {"rank", "full_name", "total_score", "total_questions", "quizzes_taken"} for r in rows)
    assert "9876543210" not in str(body)


def test_monthly_filters_by_class_and_month(client, teacher, kids_class, db):
    tagged = publish_quiz(client, teacher, db, classroom_id=str(kids_class.id))
    plain = publish_quiz(client, teacher, db)
    headers = join(client)
    finish(client, db, tagged, headers)
    finish(client, db, plain, headers)
    end(db, tagged)
    end(db, plain)
    url = "/api/v1/public/leaderboard/monthly"
    assert client.get(url, params={"classroom_id": str(kids_class.id)}).json()["data"][0]["total_score"] == 1
    assert client.get(url, params={"classroom_id": "public"}).json()["data"][0]["total_score"] == 1
    assert client.get(url).json()["data"][0]["total_score"] == 2
    assert client.get(url, params={"month": "2001-01"}).json()["data"] == []
    assert client.get(url, params={"month": "bad"}).status_code == 422
    assert client.get(url, params={"classroom_id": "nope"}).status_code == 422


def test_attempt_response_includes_rank(client, teacher, db):
    quiz_id = publish_quiz(client, teacher, db)
    first = finish(client, db, quiz_id, join(client), "B")
    second = finish(client, db, quiz_id, join(client), "A")
    assert first["rank"] == 1 and second["rank"] == 2
