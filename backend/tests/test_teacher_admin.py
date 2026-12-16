from app.models import Question, Quiz, QuizSource

from .conftest import answers_for, auth, join, make_user, publish_quiz


def test_duplicate_copies_content_as_new_draft(client, teacher, other_teacher, kids_class, db):
    qid = publish_quiz(client, teacher, db, classroom_id=str(kids_class.id), duration_minutes=30)
    response = client.post(f"/api/v1/quizzes/{qid}/duplicate", headers=auth(teacher))
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["id"] != str(qid)
    assert data["state"] == "draft" and data["status"] == "draft"
    assert data["classroom_id"] == str(kids_class.id)
    assert data["duration_minutes"] is None and data["starts_at"] is None
    questions = client.get(f"/api/v1/quizzes/{data['id']}/questions", headers=auth(teacher)).json()["data"]
    assert len(questions) == 1 and sum(o["is_correct"] for o in questions[0]["options"]) == 1
    sources = client.get(f"/api/v1/quizzes/{data['id']}/sources", headers=auth(teacher)).json()["data"]
    assert len(sources) == 1 and questions[0]["source_id"] == sources[0]["id"]
    # the copy is publishable on its own
    published = client.post(f"/api/v1/quizzes/{data['id']}/publish", json={"quiz_version": data["version"]}, headers=auth(teacher))
    assert published.status_code == 201
    # other teachers cannot copy it
    assert client.post(f"/api/v1/quizzes/{qid}/duplicate", headers=auth(other_teacher)).status_code == 404


def test_duplicate_by_super_admin_drops_class_tag_not_usable(client, teacher, admin, db, kids_class):
    qid = publish_quiz(client, teacher, db, classroom_id=str(kids_class.id))
    data = client.post(f"/api/v1/quizzes/{qid}/duplicate", headers=auth(admin)).json()["data"]
    assert data["owner_id"] == str(admin.id) and data["classroom_id"] == str(kids_class.id)


def test_list_scope_and_participant_counts(client, teacher, other_teacher, admin, db):
    mine = publish_quiz(client, teacher, db)
    theirs = publish_quiz(client, other_teacher, db)
    headers = join(client)
    assert client.post(f"/api/v1/public/quizzes/{mine}/attempts", json=answers_for(client, mine, headers), headers=headers).status_code == 201

    rows = client.get("/api/v1/quizzes", headers=auth(teacher)).json()["data"]
    assert [r["id"] for r in rows] == [str(mine)] and rows[0]["participant_count"] == 1

    assert {r["id"] for r in client.get("/api/v1/quizzes", headers=auth(admin)).json()["data"]} == set()
    everything = client.get("/api/v1/quizzes", params={"scope": "all"}, headers=auth(admin)).json()["data"]
    assert {r["id"] for r in everything} == {str(mine), str(theirs)}
    assert {r["owner_name"] for r in everything} == {"Teacher One", "Teacher Two"}
    assert client.get("/api/v1/quizzes", params={"scope": "all"}, headers=auth(teacher)).status_code == 403


def test_admin_can_end_and_delete_any_quiz(client, teacher, admin, db):
    qid = publish_quiz(client, teacher, db)
    assert client.post(f"/api/v1/quizzes/{qid}/end", headers=auth(admin)).status_code == 200
    assert client.delete(f"/api/v1/quizzes/{qid}", headers=auth(admin)).status_code == 204
    assert client.get("/api/v1/quizzes", params={"scope": "all"}, headers=auth(admin)).json()["data"] == []


def test_suggest_title_falls_back_without_ai(client, teacher, db):
    created = client.post("/api/v1/quizzes", json={"title": "x"}, headers=auth(teacher)).json()["data"]
    assert client.post(f"/api/v1/quizzes/{created['id']}/suggest-title", headers=auth(teacher)).status_code == 409
    db.add(QuizSource(quiz_id=created["id"], label="s", extracted_text="जीव दया का महत्व और अहिंसा के नियम समझाए गए हैं"))
    db.commit()
    response = client.post(f"/api/v1/quizzes/{created['id']}/suggest-title", headers=auth(teacher))
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "fallback" and body["title"].startswith("जीव दया")


def test_suggest_title_uses_ai_when_available(client, teacher, db, monkeypatch):
    from app.api.v1.routes import quizzes

    monkeypatch.setattr(quizzes, "suggest_title", lambda text, language: "अहिंसा का पाठ")
    created = client.post("/api/v1/quizzes", json={"title": "x"}, headers=auth(teacher)).json()["data"]
    db.add(QuizSource(quiz_id=created["id"], label="s", extracted_text="text"))
    db.commit()
    body = client.post(f"/api/v1/quizzes/{created['id']}/suggest-title", headers=auth(teacher)).json()
    assert body == {"title": "अहिंसा का पाठ", "source": "ai"}


def test_admin_lists_teachers_and_toggles_status(client, admin, teacher):
    assert client.get("/api/v1/admin/teachers", headers=auth(teacher)).status_code == 403
    rows = client.get("/api/v1/admin/teachers", headers=auth(admin)).json()["data"]
    assert {r["id"] for r in rows} == {str(admin.id), str(teacher.id)}
    off = client.patch(f"/api/v1/admin/users/{teacher.id}", json={"status": "inactive"}, headers=auth(admin))
    assert off.status_code == 200 and off.json()["status"] == "inactive"
    on = client.patch(f"/api/v1/admin/users/{teacher.id}", json={"status": "active"}, headers=auth(admin))
    assert on.json()["status"] == "active"
    assert client.patch(f"/api/v1/admin/users/{teacher.id}", json={"status": "bogus"}, headers=auth(admin)).status_code == 422
    assert client.patch(f"/api/v1/admin/users/{teacher.id}", json={"status": "inactive"}, headers=auth(teacher)).status_code == 403


def test_last_active_super_admin_cannot_be_deactivated(client, admin, db):
    response = client.patch(f"/api/v1/admin/users/{admin.id}", json={"status": "inactive"}, headers=auth(admin))
    assert response.status_code == 409
    second = make_user(db, "super_admin", "Admin Two")
    ok = client.patch(f"/api/v1/admin/users/{second.id}", json={"status": "inactive"}, headers=auth(admin))
    assert ok.status_code == 200
    # admin is again the only active one
    assert client.patch(f"/api/v1/admin/users/{admin.id}", json={"status": "inactive"}, headers=auth(admin)).status_code == 409
