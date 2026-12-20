import re
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.v1.routes.students import get_current_student
from app.core.database import get_db
from app.models.user import (
    Classroom,
    Participant,
    Quiz,
    QuizAttempt,
    QuizVersion,
    QuizVersionQuestion,
    StudentAnswer,
    StudentSession,
)
from app.services.quiz_timing import quiz_closes_at, quiz_state, quiz_state_sql
from app.schemas.public import (
    LeaderboardResponse,
    LeaderboardRow,
    MonthlyLeaderboardResponse,
    MonthlyLeaderboardRow,
    PublicAttemptCreate,
    PublicAttemptResult,
    PublicClassroom,
    PublicClassroomList,
    PublicOption,
    PublicQuestion,
    PublicQuiz,
    PublicQuizList,
)

router = APIRouter(prefix="/public/quizzes", tags=["public quizzes"])
attempts_router = APIRouter(prefix="/public/attempts", tags=["public attempts"])
classrooms_router = APIRouter(prefix="/public/classrooms", tags=["public classrooms"])
leaderboard_router = APIRouter(prefix="/public/leaderboard", tags=["public leaderboard"])
IST = ZoneInfo("Asia/Kolkata")


def serialize_quiz(quiz: Quiz, version: QuizVersion, now: datetime, participant_count: int) -> PublicQuiz:
    return PublicQuiz(
        id=quiz.id,
        title=version.title_snapshot,
        description=version.description_snapshot,
        language=version.language_snapshot,
        chapter=version.chapter_snapshot,
        status=quiz_state(quiz, version.published_at, now),
        classroom_id=quiz.classroom_id,
        classroom_name=quiz.classroom.name if quiz.classroom is not None else None,
        question_count=len(version.questions),
        participant_count=participant_count,
        starts_at=quiz.starts_at,
        duration_minutes=quiz.duration_minutes,
        ends_at=quiz_closes_at(quiz, version.published_at),
        published_at=version.published_at,
    )


@classrooms_router.get("", response_model=PublicClassroomList)
def list_public_classrooms(db: Session = Depends(get_db)) -> PublicClassroomList:
    """Active classes, for filter chips."""
    classrooms = db.scalars(
        select(Classroom).where(Classroom.status == "active").order_by(Classroom.display_order, Classroom.name)
    ).all()
    return PublicClassroomList(data=[PublicClassroom(id=item.id, name=item.name) for item in classrooms])


def public_quiz_query():
    return (
        select(Quiz, QuizVersion)
        .join(QuizVersion, QuizVersion.id == Quiz.current_version_id)
        .where(Quiz.is_active.is_(True), Quiz.status.in_({"published", "completed"}))
        .options(selectinload(QuizVersion.questions), selectinload(Quiz.classroom))
    )


@router.get("", response_model=PublicQuizList)
def list_public_quizzes(
    status_filter: str = Query(default="all", alias="status", pattern="^(all|active|upcoming|past)$"),
    search: str | None = Query(default=None, max_length=120),
    classroom_id: str | None = Query(default=None, description="A class id, or 'public' for quizzes with no class."),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PublicQuizList:
    now = datetime.now(timezone.utc)
    state_sql = quiz_state_sql(now)
    statement = public_quiz_query()
    if search:
        statement = statement.where(QuizVersion.title_snapshot.ilike(f"%{search.strip()}%"))
    if classroom_id == "public":
        statement = statement.where(Quiz.classroom_id.is_(None))
    elif classroom_id:
        try:
            statement = statement.where(Quiz.classroom_id == UUID(classroom_id))
        except ValueError:
            raise HTTPException(status_code=422, detail="classroom_id must be a class id or 'public'.") from None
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
    state = quiz_state(quiz, quiz.current_version.published_at, now) if quiz is not None and quiz.current_version is not None else None
    if state not in {"active", "past"}:
        raise HTTPException(status_code=409, detail="This quiz is not currently open.")
    reveal = state == "past"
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
            explanation=question.explanation if reveal else None,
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


def attempt_rank(db: Session, attempt: QuizAttempt) -> int:
    """Position on the quiz leaderboard (same ordering: score desc, earlier submission first)."""
    ahead = db.scalar(
        select(func.count(QuizAttempt.id)).where(
            QuizAttempt.quiz_id == attempt.quiz_id,
            (QuizAttempt.score > attempt.score)
            | ((QuizAttempt.score == attempt.score) & (QuizAttempt.submitted_at < attempt.submitted_at)),
        )
    )
    return (ahead or 0) + 1


@leaderboard_router.get("/monthly", response_model=MonthlyLeaderboardResponse)
def monthly_leaderboard(
    classroom_id: str | None = Query(default=None, description="A class id or 'public'; omit for all classes."),
    month: str | None = Query(default=None, description="YYYY-MM (Asia/Kolkata); defaults to the current month."),
    db: Session = Depends(get_db),
) -> MonthlyLeaderboardResponse:
    """Total scores per participant over quizzes that closed and opened in the month. Names and scores only."""
    now = datetime.now(timezone.utc)
    if month is None:
        month = now.astimezone(IST).strftime("%Y-%m")
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        raise HTTPException(status_code=422, detail="month must be YYYY-MM.")
    year, mon = int(month[:4]), int(month[5:])
    start = datetime(year, mon, 1, tzinfo=IST)
    end = datetime(year + (mon == 12), mon % 12 + 1, 1, tzinfo=IST)
    opens_at = func.coalesce(Quiz.starts_at, QuizVersion.published_at)
    # A re-released quiz and its earlier versions count once per student: their best score.
    family = func.coalesce(Quiz.released_from_quiz_id, Quiz.id)
    best = (
        select(
            QuizAttempt.participant_id.label("participant_id"),
            func.max(QuizAttempt.score).label("score"),
            func.max(QuizAttempt.question_count).label("question_count"),
        )
        .join(Quiz, Quiz.id == QuizAttempt.quiz_id)
        .join(QuizVersion, QuizVersion.id == Quiz.current_version_id)
        .where(
            Quiz.is_active.is_(True),
            Quiz.status.in_({"published", "completed"}),
            quiz_state_sql(now) == "past",
            opens_at >= start,
            opens_at < end,
        )
    )
    if classroom_id == "public":
        best = best.where(Quiz.classroom_id.is_(None))
    elif classroom_id:
        try:
            best = best.where(Quiz.classroom_id == UUID(classroom_id))
        except ValueError:
            raise HTTPException(status_code=422, detail="classroom_id must be a class id or 'public'.") from None
    best = best.group_by(QuizAttempt.participant_id, family).subquery()
    total = func.sum(best.c.score)
    statement = (
        select(
            Participant.id,
            Participant.full_name,
            total.label("total_score"),
            func.sum(best.c.question_count).label("total_questions"),
            func.count().label("quizzes_taken"),
        )
        .join(best, best.c.participant_id == Participant.id)
    )
    rows = db.execute(
        statement.group_by(Participant.id, Participant.full_name)
        .order_by(total.desc(), func.count().desc(), Participant.full_name.asc())
        .limit(50)
    ).all()
    return MonthlyLeaderboardResponse(
        month=month,
        classroom_id=classroom_id,
        data=[
            MonthlyLeaderboardRow(
                rank=index,
                full_name=row.full_name,
                total_score=int(row.total_score),
                total_questions=int(row.total_questions),
                quizzes_taken=row.quizzes_taken,
            )
            for index, row in enumerate(rows, start=1)
        ],
    )


def attempt_result(db: Session, attempt: QuizAttempt, full_name: str) -> PublicAttemptResult:
    """Answer correctness and explanations are released only once the quiz is past."""
    quiz = db.get(Quiz, attempt.quiz_id)
    version = db.get(QuizVersion, quiz.current_version_id) if quiz is not None and quiz.current_version_id else None
    state = quiz_state(quiz, version.published_at if version else None, datetime.now(timezone.utc)) if quiz is not None else "active"
    released = state == "past"
    questions = db.scalars(
        select(QuizVersionQuestion).where(QuizVersionQuestion.quiz_version_id == attempt.quiz_version_id)
        .options(selectinload(QuizVersionQuestion.options)).order_by(QuizVersionQuestion.position)
    ).all()
    selected = {answer.question_id: answer.selected_option_id for answer in attempt.answers}
    review = [
        PublicQuestion(
            id=q.id,
            position=q.position,
            question_text=q.question_text,
            explanation=q.explanation if released else None,
            is_correct=any(o.id == selected.get(q.id) and o.is_correct for o in q.options) if released else None,
            options=[
                PublicOption(
                    id=o.id,
                    key=o.option_key,
                    text=o.option_text,
                    is_correct=o.is_correct if released else None,
                    selected=o.id == selected.get(q.id),
                )
                for o in q.options
            ],
        )
        for q in questions
    ]
    return PublicAttemptResult(
        id=attempt.id,
        quiz_id=attempt.quiz_id,
        full_name=full_name,
        score=attempt.score,
        correct_count=attempt.correct_count,
        question_count=attempt.question_count,
        submitted_at=attempt.submitted_at,
        quiz_status=state,
        answers_released=released,
        rank=attempt_rank(db, attempt),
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
    if quiz is None or quiz.current_version is None or quiz_state(quiz, quiz.current_version.published_at, now) != "active":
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
