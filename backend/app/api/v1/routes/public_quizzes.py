from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.v1.routes.students import get_current_student
from app.core.database import get_db
from app.models.user import (
    Participant,
    Quiz,
    QuizAttempt,
    QuizVersion,
    QuizVersionQuestion,
    StudentAnswer,
    StudentSession,
)
from app.schemas.public import (
    LeaderboardResponse,
    LeaderboardRow,
    PublicAttemptCreate,
    PublicAttemptResult,
    PublicOption,
    PublicQuestion,
    PublicQuiz,
    PublicQuizList,
)

router = APIRouter(prefix="/public/quizzes", tags=["public quizzes"])
attempts_router = APIRouter(prefix="/public/attempts", tags=["public attempts"])


def quiz_state(quiz: Quiz, now: datetime) -> str:
    if quiz.status == "completed" or quiz.ended_at is not None:
        return "past"
    if quiz.starts_at is not None and quiz.starts_at > now:
        return "upcoming"
    return "active"


def serialize_quiz(quiz: Quiz, version: QuizVersion, now: datetime, participant_count: int) -> PublicQuiz:
    return PublicQuiz(
        id=quiz.id,
        title=version.title_snapshot,
        description=version.description_snapshot,
        language=version.language_snapshot,
        chapter=version.chapter_snapshot,
        status=quiz_state(quiz, now),
        question_count=len(version.questions),
        participant_count=participant_count,
        starts_at=quiz.starts_at,
        published_at=version.published_at,
    )


def public_quiz_query():
    return (
        select(Quiz, QuizVersion)
        .join(QuizVersion, QuizVersion.id == Quiz.current_version_id)
        .where(Quiz.is_active.is_(True), Quiz.status.in_({"published", "completed"}))
        .options(selectinload(QuizVersion.questions))
    )


@router.get("", response_model=PublicQuizList)
def list_public_quizzes(
    status_filter: str = Query(default="all", alias="status", pattern="^(all|active|upcoming|past)$"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PublicQuizList:
    now = datetime.now(timezone.utc)
    state_sql = case(
        (Quiz.status == "completed", "past"),
        (Quiz.ended_at.is_not(None), "past"),
        (Quiz.starts_at > now, "upcoming"),
        else_="active",
    )
    statement = public_quiz_query()
    if search:
        statement = statement.where(QuizVersion.title_snapshot.ilike(f"%{search.strip()}%"))
    if status_filter != "all":
        statement = statement.where(state_sql == status_filter)
    total = db.scalar(select(func.count()).select_from(statement.order_by(None).subquery())) or 0
    rows = db.execute(
        statement.order_by(
            case((state_sql == "active", 0), (state_sql == "upcoming", 1), else_=2),
            Quiz.starts_at.asc().nulls_last(),
            QuizVersion.published_at.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    data: list[PublicQuiz] = []
    for quiz, version in rows:
        count = db.scalar(select(func.count(QuizAttempt.id)).where(QuizAttempt.quiz_id == quiz.id)) or 0
        data.append(serialize_quiz(quiz, version, now, count))
    return PublicQuizList(data=data, page=page, page_size=page_size, total=total)


@router.get("/{quiz_id}", response_model=PublicQuiz)
def read_public_quiz(quiz_id: UUID, db: Session = Depends(get_db)) -> PublicQuiz:
    row = db.execute(public_quiz_query().where(Quiz.id == quiz_id)).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    quiz, version = row
    now = datetime.now(timezone.utc)
    count = db.scalar(select(func.count(QuizAttempt.id)).where(QuizAttempt.quiz_id == quiz.id)) or 0
    return serialize_quiz(quiz, version, now, count)


@router.get("/{quiz_id}/questions", response_model=list[PublicQuestion])
def read_active_quiz_questions(
    quiz_id: UUID,
    db: Session = Depends(get_db),
) -> list[PublicQuestion]:
    quiz = db.scalar(select(Quiz).where(Quiz.id == quiz_id, Quiz.is_active.is_(True)))
    now = datetime.now(timezone.utc)
    if quiz is None or quiz.current_version_id is None or quiz_state(quiz, now) not in {"active", "past"}:
        raise HTTPException(status_code=409, detail="This quiz is not currently open.")
    reveal = quiz_state(quiz, now) == "past"
    questions = db.scalars(
        select(QuizVersionQuestion)
        .where(QuizVersionQuestion.quiz_version_id == quiz.current_version_id)
        .options(selectinload(QuizVersionQuestion.options))
        .order_by(QuizVersionQuestion.position)
    ).all()
    return [
        PublicQuestion(
            id=question.id,
            position=question.position,
            question_text=question.question_text,
            options=[
                PublicOption(id=option.id, key=option.option_key, text=option.option_text, is_correct=option.is_correct if reveal else None)
                for option in question.options
            ],
        )
        for question in questions
    ]


@router.get("/{quiz_id}/leaderboard", response_model=LeaderboardResponse)
def read_leaderboard(quiz_id: UUID, db: Session = Depends(get_db)) -> LeaderboardResponse:
    quiz = db.scalar(select(Quiz).where(Quiz.id == quiz_id, Quiz.is_active.is_(True)))
    if quiz is None or quiz.current_version_id is None or quiz.status not in {"published", "completed"}:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    rows = db.execute(
        select(QuizAttempt, Participant.full_name)
        .join(Participant, Participant.id == QuizAttempt.participant_id)
        .where(QuizAttempt.quiz_id == quiz.id)
        .order_by(QuizAttempt.score.desc(), QuizAttempt.submitted_at.asc(), Participant.full_name.asc())
        .limit(100)
    ).all()
    return LeaderboardResponse(
        data=[
            LeaderboardRow(
                rank=index,
                full_name=full_name,
                score=attempt.score,
                question_count=attempt.question_count,
                submitted_at=attempt.submitted_at,
            )
            for index, (attempt, full_name) in enumerate(rows, start=1)
        ]
    )


@router.get("/{quiz_id}/my-attempt", response_model=PublicAttemptResult)
def read_my_quiz_attempt(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    session: StudentSession = Depends(get_current_student),
) -> PublicAttemptResult:
    attempt = db.scalar(
        select(QuizAttempt).where(
            QuizAttempt.quiz_id == quiz_id,
            QuizAttempt.participant_id == session.participant_id,
        )
    )
    if attempt is None:
        raise HTTPException(status_code=404, detail="No attempt found.")
    return attempt_result(db, attempt, session.participant.full_name)


def attempt_result(db: Session, attempt: QuizAttempt, full_name: str) -> PublicAttemptResult:
    questions = db.scalars(
        select(QuizVersionQuestion).where(QuizVersionQuestion.quiz_version_id == attempt.quiz_version_id)
        .options(selectinload(QuizVersionQuestion.options)).order_by(QuizVersionQuestion.position)
    ).all()
    selected = {answer.question_id: answer.selected_option_id for answer in attempt.answers}
    review = [PublicQuestion(id=q.id, position=q.position, question_text=q.question_text, is_correct=any(o.id == selected.get(q.id) and o.is_correct for o in q.options), options=[PublicOption(id=o.id, key=o.option_key, text=o.option_text, is_correct=o.is_correct, selected=o.id == selected.get(q.id)) for o in q.options]) for q in questions]
    return PublicAttemptResult(
        id=attempt.id,
        quiz_id=attempt.quiz_id,
        full_name=full_name,
        score=attempt.score,
        correct_count=attempt.correct_count,
        question_count=attempt.question_count,
        submitted_at=attempt.submitted_at,
        review=review,
    )


@router.post("/{quiz_id}/attempts", response_model=PublicAttemptResult, status_code=201)
def submit_quiz_attempt(
    quiz_id: UUID,
    payload: PublicAttemptCreate,
    db: Session = Depends(get_db),
    session: StudentSession = Depends(get_current_student),
) -> PublicAttemptResult:
    quiz = db.scalar(select(Quiz).where(Quiz.id == quiz_id, Quiz.is_active.is_(True)))
    now = datetime.now(timezone.utc)
    if quiz is None or quiz.current_version_id is None or quiz_state(quiz, now) != "active":
        raise HTTPException(status_code=409, detail="This quiz is not currently open.")
    questions = db.scalars(
        select(QuizVersionQuestion)
        .where(QuizVersionQuestion.quiz_version_id == quiz.current_version_id)
        .options(selectinload(QuizVersionQuestion.options))
        .order_by(QuizVersionQuestion.position)
    ).all()
    if not questions:
        raise HTTPException(status_code=409, detail="This quiz has no questions.")
    answer_by_question = {answer.question_id: answer.option_id for answer in payload.answers}
    if len(answer_by_question) != len(payload.answers):
        raise HTTPException(status_code=422, detail="Each question can only be answered once.")
    question_by_id = {question.id: question for question in questions}
    if any(question_id not in question_by_id for question_id in answer_by_question):
        raise HTTPException(status_code=422, detail="An answer refers to a question outside this quiz.")
    correct_count = 0
    answer_rows: list[StudentAnswer] = []
    for question in questions:
        selected_id = answer_by_question.get(question.id)
        options_by_id = {option.id: option for option in question.options}
        if selected_id is not None and selected_id not in options_by_id:
            raise HTTPException(status_code=422, detail="An answer option does not belong to its question.")
        correct = selected_id is not None and options_by_id[selected_id].is_correct
        correct_count += int(correct)
        answer_rows.append(
            StudentAnswer(question_id=question.id, selected_option_id=selected_id, is_correct=correct)
        )
    attempt = QuizAttempt(
        participant_id=session.participant_id,
        quiz_id=quiz.id,
        quiz_version_id=quiz.current_version_id,
        score=correct_count,
        correct_count=correct_count,
        question_count=len(questions),
        answers=answer_rows,
    )
    db.add(attempt)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This participant profile has already attempted this quiz.") from None
    db.refresh(attempt)
    return attempt_result(db, attempt, session.participant.full_name)


@attempts_router.get("/{attempt_id}", response_model=PublicAttemptResult)
def read_own_attempt(
    attempt_id: UUID,
    db: Session = Depends(get_db),
    session: StudentSession = Depends(get_current_student),
) -> PublicAttemptResult:
    row = db.execute(
        select(QuizAttempt, Participant.full_name)
        .join(Participant, Participant.id == QuizAttempt.participant_id)
        .where(QuizAttempt.id == attempt_id, QuizAttempt.participant_id == session.participant_id)
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    attempt, full_name = row
    return attempt_result(db, attempt, full_name)
