from uuid import UUID

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.user import (
    Classroom,
    ClassroomTeacher,
    Question,
    QuestionOption,
    Quiz,
    QuizAttempt,
    QuizSource,
    QuizVersion,
    QuizVersionOption,
    QuizVersionQuestion,
    User,
)
from app.schemas.quiz import (
    GenerateQuestionsRequest,
    OptionRead,
    PaginationMeta,
    QuestionCreate,
    QuestionEnvelope,
    QuestionListEnvelope,
    QuestionRead,
    QuizCreate,
    QuizEnvelope,
    SuggestTitleResponse,
    QuizListEnvelope,
    QuizPatch,
    QuizRead,
    QuizPublishRequest,
    QuizTimingUpdate,
    QuizSourceEnvelope,
    QuizSourceListEnvelope,
    QuizSourceRead,
    QuizVersionEnvelope,
    QuizVersionListEnvelope,
    QuizVersionRead,
    SourceTextCreate,
)
from app.services.quiz_timing import quiz_closes_at, quiz_opens_at, quiz_state
from app.services.quiz_generation import QuizBusyError, QuizGenerationError, QuizQuotaError, fallback_title, generate_questions, suggest_title
from app.services.text_extraction import TextExtractionError, extract_text_from_image

router = APIRouter(prefix="/quizzes", tags=["quizzes"])
questions_router = APIRouter(prefix="/questions", tags=["questions"])
sources_router = APIRouter(prefix="/sources", tags=["quiz sources"])


class ExtractTextRequest(BaseModel):
    image_data_url: str = Field(min_length=1, max_length=12_000_000)


class ExtractTextResponse(BaseModel):
    text: str


@router.post("/extract-text", response_model=ExtractTextResponse)
def extract_text(payload: ExtractTextRequest, user: User = Depends(get_current_user)) -> ExtractTextResponse:
    del user
    try:
        return ExtractTextResponse(text=extract_text_from_image(payload.image_data_url))
    except TextExtractionError as exc:
        status_code = 503 if "not configured" in str(exc) else 502
        raise HTTPException(status_code=status_code, detail=str(exc)) from exc


def visible_quiz_statement(user: User):
    statement = select(Quiz).where(Quiz.is_active.is_(True))
    if user.role != "super_admin":
        statement = statement.where(Quiz.owner_teacher_id == user.id)
    return statement


def bump_quiz_version(db: Session, quiz_id: UUID, expected_version: int) -> None:
    result = db.execute(
        update(Quiz).where(Quiz.id == quiz_id, Quiz.version == expected_version).values(version=Quiz.version + 1)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="This draft changed in another tab. Reload and try again.")

def get_visible_quiz(db: Session, user: User, quiz_id: UUID) -> Quiz:
    quiz = db.scalar(visible_quiz_statement(user).where(Quiz.id == quiz_id))
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return quiz


def serialize_quiz(quiz: Quiz) -> QuizRead:
    read = QuizRead.model_validate(quiz)
    published_at = quiz.current_version.published_at if quiz.current_version is not None else None
    read.classroom_name = quiz.classroom.name if quiz.classroom is not None else None
    read.owner_id = quiz.owner_teacher_id
    read.owner_name = quiz.owner.full_name if quiz.owner is not None else None
    if quiz.status == "draft":
        read.state = "draft"
    else:
        read.state = quiz_state(quiz, published_at, datetime.now(timezone.utc))
        read.opens_at = quiz_opens_at(quiz, published_at)
        read.ends_at = quiz.ended_at or quiz_closes_at(quiz, published_at)
    return read


def attach_release_info(db: Session, reads: list[QuizRead]) -> None:
    """For re-released quizzes: the first quiz's title and this quiz's number in the family (1 = first)."""
    families = {item.released_from_quiz_id for item in reads if item.released_from_quiz_id is not None}
    if not families:
        return
    titles = dict(db.execute(select(Quiz.id, Quiz.title).where(Quiz.id.in_(families))).all())
    members: dict[UUID, list[tuple[datetime, UUID]]] = {}
    for root, created_at, quiz_id in db.execute(
        select(Quiz.released_from_quiz_id, Quiz.created_at, Quiz.id).where(Quiz.released_from_quiz_id.in_(families))
    ).all():
        members.setdefault(root, []).append((created_at, quiz_id))
    for item in reads:
        root = item.released_from_quiz_id
        if root is None:
            continue
        item.released_from_title = titles.get(root)
        ordered = [quiz_id for _, quiz_id in sorted(members.get(root, []))]
        item.release_number = ordered.index(item.id) + 2 if item.id in ordered else 2


def attach_participant_counts(db: Session, reads: list[QuizRead]) -> None:
    if not reads:
        return
    counts = dict(
        db.execute(
            select(QuizAttempt.quiz_id, func.count(QuizAttempt.id))
            .where(QuizAttempt.quiz_id.in_([item.id for item in reads]))
            .group_by(QuizAttempt.quiz_id)
        ).all()
    )
    for item in reads:
        item.participant_count = counts.get(item.id, 0)


def serialize_quiz_with_counts(db: Session, quiz: Quiz) -> QuizRead:
    read = serialize_quiz(quiz)
    attach_participant_counts(db, [read])
    attach_release_info(db, [read])
    return read


def validate_class_tag(db: Session, user: User, classroom_id: UUID | None) -> None:
    """A teacher may tag only classes they are assigned to; super admins may tag any active class."""
    if classroom_id is None:
        return
    classroom = db.get(Classroom, classroom_id)
    if classroom is None or classroom.status != "active":
        raise HTTPException(status_code=422, detail="Choose an active class.")
    if user.role == "super_admin":
        return
    assignment = db.get(ClassroomTeacher, (classroom_id, user.id))
    if assignment is None or assignment.status != "active":
        raise HTTPException(status_code=403, detail="You are not assigned to this class.")


@router.post("", response_model=QuizEnvelope, status_code=status.HTTP_201_CREATED)
def create_quiz(
    payload: QuizCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    validate_class_tag(db, user, payload.classroom_id)
    fields = payload.model_dump()
    if fields["closes_end_of_day"]:
        fields["duration_minutes"] = None
    quiz = Quiz(owner_teacher_id=user.id, **fields)
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return QuizEnvelope(data=serialize_quiz(quiz))


@router.get("", response_model=QuizListEnvelope)
def list_quizzes(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    scope: str = Query(default="mine", pattern="^(mine|all)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizListEnvelope:
    """`scope=mine` (default) lists the caller's own quizzes; `scope=all` is for super admins."""
    if scope == "all" and user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Administrator access is required.")
    statement = visible_quiz_statement(user)
    if scope == "mine":
        statement = statement.where(Quiz.owner_teacher_id == user.id)
    total = db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    items = db.scalars(
        statement.options(selectinload(Quiz.classroom), selectinload(Quiz.current_version), selectinload(Quiz.owner))
        .order_by(Quiz.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    reads = [serialize_quiz(quiz) for quiz in items]
    attach_participant_counts(db, reads)
    attach_release_info(db, reads)
    return QuizListEnvelope(
        data=reads,
        meta=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quiz(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    quiz = get_visible_quiz(db, user, quiz_id)
    quiz.is_active = False
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{quiz_id}", response_model=QuizEnvelope)
def read_quiz(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    return QuizEnvelope(data=serialize_quiz_with_counts(db, quiz))


@router.patch("/{quiz_id}", response_model=QuizEnvelope)
def update_quiz(
    quiz_id: UUID,
    payload: QuizPatch,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft quizzes can be edited.")
    changes = payload.model_dump(exclude={"version"}, exclude_unset=True)
    if changes.get("title", "not-provided") is None or changes.get("language", "not-provided") is None:
        raise HTTPException(status_code=422, detail="Title and language cannot be null.")
    if "closes_end_of_day" in changes and changes["closes_end_of_day"] is None:
        del changes["closes_end_of_day"]
    if changes.get("closes_end_of_day"):
        changes["duration_minutes"] = None
    elif changes.get("duration_minutes") is not None:
        changes["closes_end_of_day"] = False
    if changes.get("classroom_id") is not None and changes["classroom_id"] != quiz.classroom_id:
        validate_class_tag(db, user, changes["classroom_id"])
    result = db.execute(
        update(Quiz)
        .where(Quiz.id == quiz_id, Quiz.version == payload.version)
        .values(**changes, version=Quiz.version + 1)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="This draft changed elsewhere. Reload and try again.")
    db.commit()
    db.refresh(quiz)
    return QuizEnvelope(data=serialize_quiz(quiz))


def serialize_source(source: QuizSource) -> QuizSourceRead:
    return QuizSourceRead(
        id=source.id,
        quiz_id=source.quiz_id,
        source_type=source.source_type,
        label=source.label,
        extracted_text=source.extracted_text,
        character_count=len(source.extracted_text),
        created_at=source.created_at,
    )


@router.post("/{quiz_id}/sources/text", response_model=QuizSourceEnvelope, status_code=status.HTTP_201_CREATED)
def create_text_source(
    quiz_id: UUID,
    payload: SourceTextCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizSourceEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Sources can only be added to a draft quiz.")
    bump_quiz_version(db, quiz.id, payload.quiz_version)
    source = QuizSource(
        quiz_id=quiz.id,
        source_type="pasted_text",
        label=payload.label.strip(),
        extracted_text=payload.text.strip(),
    )
    if not source.label or not source.extracted_text:
        db.rollback()
        raise HTTPException(status_code=422, detail="Enter a source label and some source text.")
    db.add(source)
    db.commit()
    db.refresh(source)
    return QuizSourceEnvelope(data=serialize_source(source))


@router.post("/{quiz_id}/generate-questions", response_model=QuestionListEnvelope)
def generate_quiz_questions(
    quiz_id: UUID,
    payload: GenerateQuestionsRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuestionListEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Questions can only be generated for a draft quiz.")
    source = db.get(QuizSource, payload.source_id)
    if source is None or source.quiz_id != quiz.id:
        raise HTTPException(status_code=422, detail="Choose a saved source belonging to this quiz.")

    # Questions already in this draft, so a second generation does not repeat them.
    existing_questions = list(db.scalars(select(Question.question_text).where(Question.quiz_id == quiz.id)))
    try:
        generated = generate_questions(
            title=quiz.title,
            chapter=quiz.chapter,
            language=quiz.language,
            source_text=source.extracted_text,
            count=payload.count,
            existing_questions=existing_questions,
        )
    except QuizGenerationError as exc:
        status_code = 429 if isinstance(exc, QuizQuotaError) else 503 if "not configured" in str(exc) else 502
        raise HTTPException(status_code=status_code, detail=str(exc)) from exc

    # Check the optimistic version after generation too, since the draft may have
    # changed while the external model request was in flight.
    bump_quiz_version(db, quiz.id, payload.quiz_version)
    start_position = db.scalar(select(func.count(Question.id)).where(Question.quiz_id == quiz.id)) or 0
    questions = []
    for offset, item in enumerate(generated):
        question = Question(
            quiz_id=quiz.id,
            source_id=source.id,
            position=start_position + offset,
            question_text=item.question_text,
            explanation=item.explanation,
            options=[
                QuestionOption(option_key=option.key, option_text=option.text, is_correct=option.is_correct, display_order=index)
                for index, option in enumerate(sorted(item.options, key=lambda option: option.key))
            ],
        )
        questions.append(question)
        db.add(question)
    db.commit()
    for question in questions:
        db.refresh(question)
    return QuestionListEnvelope(data=[serialize_question(question) for question in questions])


@router.get("/{quiz_id}/sources", response_model=QuizSourceListEnvelope)
def list_quiz_sources(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizSourceListEnvelope:
    get_visible_quiz(db, user, quiz_id)
    sources = db.scalars(
        select(QuizSource).where(QuizSource.quiz_id == quiz_id).order_by(QuizSource.created_at)
    ).all()
    return QuizSourceListEnvelope(data=[serialize_source(source) for source in sources])


@sources_router.delete("/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quiz_source(
    source_id: UUID,
    version: int = Query(ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    source = db.get(QuizSource, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Source not found.")
    quiz = get_visible_quiz(db, user, source.quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Sources cannot be removed after publishing.")
    if db.scalar(select(Question.id).where(Question.source_id == source.id).limit(1)) is not None:
        raise HTTPException(status_code=409, detail="Remove or update questions using this source before deleting it.")
    bump_quiz_version(db, quiz.id, version)
    db.delete(source)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def serialize_version(version: QuizVersion) -> QuizVersionRead:
    return QuizVersionRead(
        id=version.id,
        quiz_id=version.quiz_id,
        version_number=version.version_number,
        title_snapshot=version.title_snapshot,
        description_snapshot=version.description_snapshot,
        language_snapshot=version.language_snapshot,
        chapter_snapshot=version.chapter_snapshot,
        published_by=version.published_by,
        published_at=version.published_at,
        question_count=len(version.questions),
    )


@router.post("/{quiz_id}/publish", response_model=QuizVersionEnvelope, status_code=status.HTTP_201_CREATED)
def publish_quiz(
    quiz_id: UUID,
    payload: QuizPublishRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizVersionEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft quizzes can be published.")
    if not quiz.questions:
        raise HTTPException(status_code=409, detail="Add at least one question before publishing.")
    source_labels = {source.id: source.label for source in quiz.sources}
    if not source_labels:
        raise HTTPException(status_code=409, detail="Save at least one source before publishing.")
    for question in quiz.questions:
        if len(question.options) != 4 or sum(option.is_correct for option in question.options) != 1:
            raise HTTPException(status_code=409, detail="Every question must have four options and exactly one correct answer.")
        if question.source_id not in source_labels:
            raise HTTPException(status_code=409, detail="Assign a saved source to every question before publishing.")

    if payload.start_now or (quiz.starts_at is not None and quiz.starts_at <= datetime.now(timezone.utc)):
        quiz.starts_at = None  # open at publish time; a saved start that has passed also means "now"
    bump_quiz_version(db, quiz.id, payload.quiz_version)
    previous_number = db.scalar(select(func.max(QuizVersion.version_number)).where(QuizVersion.quiz_id == quiz.id)) or 0
    version = QuizVersion(
        quiz_id=quiz.id,
        version_number=previous_number + 1,
        title_snapshot=quiz.title,
        description_snapshot=quiz.description,
        language_snapshot=quiz.language,
        chapter_snapshot=quiz.chapter,
        published_by=user.id,
        questions=[
            QuizVersionQuestion(
                source_question_id=question.id,
                source_id_snapshot=question.source_id,
                source_label_snapshot=source_labels.get(question.source_id),
                position=question.position,
                question_text=question.question_text,
                explanation=question.explanation,
                options=[
                    QuizVersionOption(
                        option_key=option.option_key,
                        option_text=option.option_text,
                        is_correct=option.is_correct,
                        display_order=option.display_order,
                    )
                    for option in question.options
                ],
            )
            for question in quiz.questions
        ],
    )
    db.add(version)
    db.flush()
    quiz.status = "published"
    quiz.current_version_id = version.id
    db.commit()
    db.refresh(version)
    return QuizVersionEnvelope(data=serialize_version(version))


@router.post("/{quiz_id}/duplicate", response_model=QuizEnvelope, status_code=status.HTTP_201_CREATED)
def duplicate_quiz(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    """Copy a quiz (any state) into a new draft owned by the caller: metadata, sources, questions and options.

    Copying a published quiz is a re-release: the copy records the family's first quiz in
    ``released_from_quiz_id``. Timing is not copied. The class tag is kept only when the caller may still use it.
    """
    original = get_visible_quiz(db, user, quiz_id)
    classroom_id = original.classroom_id
    if classroom_id is not None:
        try:
            validate_class_tag(db, user, classroom_id)
        except HTTPException:
            classroom_id = None
    copy = Quiz(
        owner_teacher_id=user.id,
        title=original.title,
        description=original.description,
        language=original.language,
        chapter=original.chapter,
        classroom_id=classroom_id,
        released_from_quiz_id=original.released_from_quiz_id or (original.id if original.status != "draft" else None),
    )
    source_map: dict[UUID, QuizSource] = {}
    for source in original.sources:
        new_source = QuizSource(source_type=source.source_type, label=source.label, extracted_text=source.extracted_text)
        source_map[source.id] = new_source
        copy.sources.append(new_source)
    for question in original.questions:
        copy.questions.append(
            Question(
                position=question.position,
                question_text=question.question_text,
                explanation=question.explanation,
                options=[
                    QuestionOption(
                        option_key=option.option_key,
                        option_text=option.option_text,
                        is_correct=option.is_correct,
                        display_order=option.display_order,
                    )
                    for option in question.options
                ],
            )
        )
    db.add(copy)
    db.flush()
    for question, original_question in zip(copy.questions, original.questions):
        if original_question.source_id in source_map:
            question.source_id = source_map[original_question.source_id].id
    db.commit()
    db.refresh(copy)
    return QuizEnvelope(data=serialize_quiz_with_counts(db, copy))


@router.post("/{quiz_id}/suggest-title", response_model=SuggestTitleResponse)
def suggest_quiz_title(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SuggestTitleResponse:
    """Suggest a short Hindi title from the quiz's source text. Never fails: falls back to the first words."""
    quiz = get_visible_quiz(db, user, quiz_id)
    text = "\n".join(source.extracted_text for source in quiz.sources)[:6000]
    if not text.strip():
        raise HTTPException(status_code=409, detail="Add some source text first.")
    try:
        return SuggestTitleResponse(title=suggest_title(text, quiz.language), source="ai")
    except QuizGenerationError:
        return SuggestTitleResponse(title=fallback_title(text), source="fallback")


@router.post("/{quiz_id}/end", response_model=QuizEnvelope)
def end_quiz(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "published" or quiz.current_version_id is None:
        raise HTTPException(status_code=409, detail="Only an active published quiz can be ended.")
    now = datetime.now(timezone.utc)
    state = quiz_state(quiz, quiz.current_version.published_at, now)
    if state == "upcoming":
        raise HTTPException(status_code=409, detail="This quiz has not opened yet.")
    if state == "past":
        raise HTTPException(status_code=409, detail="This quiz has already closed.")
    quiz.status = "completed"
    quiz.ended_at = now
    db.commit()
    db.refresh(quiz)
    return QuizEnvelope(data=serialize_quiz(quiz))


@router.post("/{quiz_id}/start", response_model=QuizEnvelope)
def start_quiz_now(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    """Open a scheduled (upcoming) quiz early. A duration counts from now; "whole day" still ends at 23:59 today."""
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "published" or quiz.current_version_id is None:
        raise HTTPException(status_code=409, detail="Only a published quiz can be started.")
    now = datetime.now(timezone.utc)
    if quiz_state(quiz, quiz.current_version.published_at, now) != "upcoming":
        raise HTTPException(status_code=409, detail="Only a scheduled quiz that has not opened yet can be started now.")
    quiz.starts_at = now
    db.commit()
    db.refresh(quiz)
    return QuizEnvelope(data=serialize_quiz(quiz))


@router.post("/{quiz_id}/timing", response_model=QuizEnvelope)
def update_quiz_timing(
    quiz_id: UUID,
    payload: QuizTimingUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizEnvelope:
    """Change the timing of a published quiz that has not closed. Questions and title stay as published."""
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "published" or quiz.current_version_id is None:
        raise HTTPException(status_code=409, detail="Only a published quiz that has not closed can be re-timed.")
    now = datetime.now(timezone.utc)
    published_at = quiz.current_version.published_at
    state = quiz_state(quiz, published_at, now)
    if state == "past":
        raise HTTPException(status_code=409, detail="This quiz has already closed. Release it again instead.")
    if state == "upcoming":
        if payload.starts_at is None or payload.starts_at <= now:
            quiz.starts_at = now  # open it now
        else:
            quiz.starts_at = payload.starts_at
    elif "starts_at" in payload.model_fields_set and payload.starts_at != quiz_opens_at(quiz, published_at):
        raise HTTPException(status_code=409, detail="This quiz is already open. Only its closing time can change.")
    quiz.closes_end_of_day = payload.closes_end_of_day
    quiz.duration_minutes = None if payload.closes_end_of_day else payload.duration_minutes
    closes_at = quiz_closes_at(quiz, published_at)
    if closes_at is not None and closes_at <= now:
        db.rollback()
        raise HTTPException(status_code=422, detail="The new closing time has already passed.")
    quiz.version += 1
    db.commit()
    db.refresh(quiz)
    return QuizEnvelope(data=serialize_quiz_with_counts(db, quiz))


@router.get("/{quiz_id}/versions", response_model=QuizVersionListEnvelope)
def list_quiz_versions(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuizVersionListEnvelope:
    get_visible_quiz(db, user, quiz_id)
    versions = db.scalars(
        select(QuizVersion)
        .where(QuizVersion.quiz_id == quiz_id)
        .options(selectinload(QuizVersion.questions))
        .order_by(QuizVersion.version_number.desc())
    ).all()
    return QuizVersionListEnvelope(data=[serialize_version(version) for version in versions])


@router.get("/{quiz_id}/questions", response_model=QuestionListEnvelope)
def list_questions(
    quiz_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuestionListEnvelope:
    get_visible_quiz(db, user, quiz_id)
    questions = db.scalars(
        select(Question).where(Question.quiz_id == quiz_id).options(selectinload(Question.options)).order_by(Question.position)
    ).all()
    return QuestionListEnvelope(data=[serialize_question(question) for question in questions])


def serialize_question(question: Question) -> QuestionRead:
    return QuestionRead(
        id=question.id,
        position=question.position,
        source_id=question.source_id,
        question_text=question.question_text,
        explanation=question.explanation,
        options=[
            OptionRead(id=option.id, key=option.option_key, text=option.option_text, is_correct=option.is_correct)
            for option in question.options
        ],
    )


@router.post("/{quiz_id}/questions", response_model=QuestionEnvelope, status_code=status.HTTP_201_CREATED)
def create_question(
    quiz_id: UUID,
    payload: QuestionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuestionEnvelope:
    quiz = get_visible_quiz(db, user, quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Questions can only be added to a draft quiz.")
    validate_question_options(payload)
    validate_question_source(db, quiz.id, payload.source_id)
    bump_quiz_version(db, quiz.id, payload.quiz_version)

    question = Question(
        quiz_id=quiz.id,
        source_id=payload.source_id,
        position=len(quiz.questions),
        question_text=payload.question_text,
        explanation=payload.explanation,
        options=[
            QuestionOption(
                option_key=option.key,
                option_text=option.text,
                is_correct=option.is_correct,
                display_order=index,
            )
            for index, option in enumerate(payload.options)
        ],
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return QuestionEnvelope(data=serialize_question(question))


def get_visible_question(db: Session, user: User, question_id: UUID) -> Question:
    question = db.scalar(
        select(Question).where(Question.id == question_id).options(selectinload(Question.options))
    )
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found.")
    get_visible_quiz(db, user, question.quiz_id)
    return question


def validate_question_options(payload: QuestionCreate) -> None:
    if sum(option.is_correct for option in payload.options) != 1:
        raise HTTPException(status_code=422, detail="A question needs exactly one correct answer.")
    if {option.key for option in payload.options} != {"A", "B", "C", "D"}:
        raise HTTPException(status_code=422, detail="Option keys must be A, B, C, and D.")


def validate_question_source(db: Session, quiz_id: UUID, source_id: UUID | None) -> None:
    if source_id is None:
        raise HTTPException(status_code=422, detail="Choose a saved source for this question.")
    source = db.get(QuizSource, source_id)
    if source is None or source.quiz_id != quiz_id:
        raise HTTPException(status_code=422, detail="The selected source does not belong to this quiz.")


@questions_router.patch("/{question_id}", response_model=QuestionEnvelope)
def update_question(
    question_id: UUID,
    payload: QuestionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> QuestionEnvelope:
    question = get_visible_question(db, user, question_id)
    quiz = get_visible_quiz(db, user, question.quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Questions can only be edited while the quiz is a draft.")
    validate_question_options(payload)
    validate_question_source(db, quiz.id, payload.source_id)
    bump_quiz_version(db, quiz.id, payload.quiz_version)
    question.source_id = payload.source_id
    question.question_text = payload.question_text
    question.explanation = payload.explanation
    existing_options = {option.option_key: option for option in question.options}
    for index, option_payload in enumerate(payload.options):
        option = existing_options[option_payload.key]
        option.option_text = option_payload.text
        option.is_correct = option_payload.is_correct
        option.display_order = index
    db.commit()
    db.refresh(question)
    return QuestionEnvelope(data=serialize_question(question))


@questions_router.delete("/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(
    question_id: UUID,
    version: int = Query(ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    question = get_visible_question(db, user, question_id)
    quiz = get_visible_quiz(db, user, question.quiz_id)
    if quiz.status != "draft":
        raise HTTPException(status_code=409, detail="Questions can only be removed while the quiz is a draft.")
    bump_quiz_version(db, quiz.id, version)
    db.delete(question)
    db.flush()
    remaining = db.scalars(
        select(Question).where(Question.quiz_id == quiz.id).order_by(Question.position)
    ).all()
    for position, remaining_question in enumerate(remaining):
        remaining_question.position = position
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

