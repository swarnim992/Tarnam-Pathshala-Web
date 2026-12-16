"""Test setup: runs against a real PostgreSQL database (see backend/README.md).

Set TEST_DATABASE_URL to an empty, disposable database. The schema is built with
``alembic upgrade head`` so migrations are exercised too. Auth is replaced by an
``X-Test-User`` header carrying a seeded user's id.
"""

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://tarnam:tarnam@localhost/tarnam_test")
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ.setdefault("SUPABASE_URL", "http://supabase.test")

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.auth import get_current_user  # noqa: E402
from app.core.database import SessionLocal, engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    Classroom,
    ClassroomTeacher,
    Question,
    QuestionOption,
    Quiz,
    QuizSource,
    User,
)


@pytest.fixture(scope="session", autouse=True)
def schema():
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    command.upgrade(Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini")), "head")
    yield


@pytest.fixture(autouse=True)
def clean_db(schema):
    yield
    with engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE student_answers, quiz_attempts, participant_sessions, participants, quiz_version_options, "
                "quiz_version_questions, question_options, questions, quiz_sources, quizzes, quiz_versions, "
                "classroom_teachers, classrooms, audit_logs, users CASCADE"
            )
        )


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client(db: Session):
    from fastapi import Header

    def current_user(x_test_user: str | None = Header(default=None)) -> User:
        from fastapi import HTTPException

        if not x_test_user:
            raise HTTPException(status_code=401, detail="auth required")
        with SessionLocal() as s:
            user = s.get(User, uuid.UUID(x_test_user))
            s.expunge(user)
            return user

    app.dependency_overrides[get_current_user] = current_user
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def make_user(db: Session, role: str = "teacher", name: str = "Teacher") -> User:
    user = User(id=uuid.uuid4(), full_name=name, email=f"{uuid.uuid4().hex[:6]}@x.test", role=role, status="active")
    db.add(user)
    db.commit()
    return user


def auth(user: User) -> dict[str, str]:
    return {"X-Test-User": str(user.id)}


@pytest.fixture
def admin(db):
    return make_user(db, "super_admin", "Admin")


@pytest.fixture
def teacher(db):
    return make_user(db, "teacher", "Teacher One")


@pytest.fixture
def other_teacher(db):
    return make_user(db, "teacher", "Teacher Two")


@pytest.fixture
def kids_class(db, admin, teacher):
    classroom = Classroom(name="बाल वर्ग", created_by=admin.id)
    db.add(classroom)
    db.flush()
    db.add(ClassroomTeacher(classroom_id=classroom.id, teacher_id=teacher.id, assigned_by=admin.id))
    db.commit()
    return classroom


@pytest.fixture
def youth_class(db, admin):
    classroom = Classroom(name="युवा वर्ग", created_by=admin.id)
    db.add(classroom)
    db.commit()
    return classroom


def publish_quiz(client, owner: User, db: Session, **fields) -> uuid.UUID:
    """Create a draft with one question + source through the API, publish it, return the quiz id."""
    created = client.post("/api/v1/quizzes", json={"title": "Quiz", **fields}, headers=auth(owner))
    assert created.status_code == 201, created.text
    quiz_id = uuid.UUID(created.json()["data"]["id"])
    source = QuizSource(quiz_id=quiz_id, label="Book p.1", extracted_text="text")
    db.add(source)
    db.flush()
    db.add(
        Question(
            quiz_id=quiz_id,
            source_id=source.id,
            position=0,
            question_text="Q1?",
            explanation="Because B is right.",
            options=[
                QuestionOption(option_key=k, option_text=f"opt {k}", is_correct=k == "B", display_order=i)
                for i, k in enumerate("ABCD")
            ],
        )
    )
    db.commit()
    version = client.get(f"/api/v1/quizzes/{quiz_id}", headers=auth(owner)).json()["data"]["version"]
    published = client.post(f"/api/v1/quizzes/{quiz_id}/publish", json={"quiz_version": version}, headers=auth(owner))
    assert published.status_code == 201, published.text
    return quiz_id


def set_timing(db: Session, quiz_id: uuid.UUID, **fields) -> None:
    quiz = db.get(Quiz, quiz_id)
    for key, value in fields.items():
        setattr(quiz, key, value)
    db.commit()


def shift_published_at(db: Session, quiz_id: uuid.UUID, delta: timedelta) -> None:
    from app.models import QuizVersion

    version = db.query(QuizVersion).filter(QuizVersion.quiz_id == quiz_id).one()
    version.published_at = datetime.now(timezone.utc) + delta
    db.commit()


def join(client) -> dict[str, str]:
    response = client.post("/api/v1/students/guest-session", json={"full_name": "Asha", "mobile_number": "9876543210"})
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['session_token']}"}


def answers_for(client, quiz_id, headers, pick: str = "B") -> dict:
    questions = client.get(f"/api/v1/public/quizzes/{quiz_id}/questions", headers=headers).json()
    return {
        "answers": [
            {"question_id": q["id"], "option_id": next(o["id"] for o in q["options"] if o["key"] == pick)} for q in questions
        ]
    }
