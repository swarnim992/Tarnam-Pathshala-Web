from .conftest import auth, publish_quiz


def create(client, user, **fields):
    return client.post("/api/v1/quizzes", json={"title": "T", **fields}, headers=auth(user))


def test_teacher_can_tag_assigned_class(client, teacher, kids_class):
    response = create(client, teacher, classroom_id=str(kids_class.id))
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["classroom_id"] == str(kids_class.id) and data["classroom_name"] == kids_class.name


def test_teacher_cannot_tag_unassigned_class(client, teacher, youth_class):
    assert create(client, teacher, classroom_id=str(youth_class.id)).status_code == 403


def test_other_teacher_cannot_tag_class(client, other_teacher, kids_class):
    assert create(client, other_teacher, classroom_id=str(kids_class.id)).status_code == 403


def test_super_admin_can_tag_any_active_class(client, admin, youth_class):
    assert create(client, admin, classroom_id=str(youth_class.id)).status_code == 201


def test_archived_or_unknown_class_rejected(client, admin, db, youth_class):
    youth_class.status = "archived"
    db.commit()
    assert create(client, admin, classroom_id=str(youth_class.id)).status_code == 422
    assert create(client, admin, classroom_id="00000000-0000-0000-0000-000000000001").status_code == 422


def test_patch_class_tag_is_validated_and_clearable(client, teacher, kids_class, youth_class):
    quiz = create(client, teacher).json()["data"]
    forbidden = client.patch(
        f"/api/v1/quizzes/{quiz['id']}", json={"version": quiz["version"], "classroom_id": str(youth_class.id)}, headers=auth(teacher)
    )
    assert forbidden.status_code == 403
    ok = client.patch(
        f"/api/v1/quizzes/{quiz['id']}", json={"version": quiz["version"], "classroom_id": str(kids_class.id)}, headers=auth(teacher)
    )
    assert ok.status_code == 200 and ok.json()["data"]["classroom_name"] == kids_class.name
    cleared = client.patch(
        f"/api/v1/quizzes/{quiz['id']}", json={"version": quiz["version"] + 1, "classroom_id": None}, headers=auth(teacher)
    )
    assert cleared.json()["data"]["classroom_id"] is None


def test_public_list_classroom_filter(client, teacher, admin, db, kids_class, youth_class):
    kids = publish_quiz(client, teacher, db, classroom_id=str(kids_class.id))
    youth = publish_quiz(client, admin, db, classroom_id=str(youth_class.id))
    public = publish_quiz(client, teacher, db)

    def ids(**params):
        return {r["id"] for r in client.get("/api/v1/public/quizzes", params=params).json()["data"]}

    assert ids() == {str(kids), str(youth), str(public)}
    assert ids(classroom_id=str(kids_class.id)) == {str(kids)}
    assert ids(classroom_id=str(youth_class.id)) == {str(youth)}
    assert ids(classroom_id="public") == {str(public)}
    assert client.get("/api/v1/public/quizzes", params={"classroom_id": "nope"}).status_code == 422
    card = client.get(f"/api/v1/public/quizzes/{kids}").json()
    assert card["classroom_id"] == str(kids_class.id) and card["classroom_name"] == kids_class.name
    assert client.get(f"/api/v1/public/quizzes/{public}").json()["classroom_name"] is None


def test_public_classrooms_lists_only_active(client, kids_class, youth_class, db):
    youth_class.status = "archived"
    db.commit()
    data = client.get("/api/v1/public/classrooms").json()["data"]
    assert data == [{"id": str(kids_class.id), "name": kids_class.name}]


def test_roster_and_otp_endpoints_are_gone(client, admin, kids_class):
    assert client.post(f"/api/v1/admin/classrooms/{kids_class.id}/students", json={"full_name": "x"}, headers=auth(admin)).status_code in {404, 405}
    assert client.post("/api/v1/students/claim", json={}).status_code in {404, 405}
    assert client.post("/api/v1/students/session").status_code in {404, 405}
