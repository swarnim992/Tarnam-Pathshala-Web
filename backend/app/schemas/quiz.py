from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


MAX_DURATION_MINUTES = 60 * 24 * 14


class QuizCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str | None = None
    language: Literal["en", "hi"] = "hi"
    chapter: str | None = None
    classroom_id: UUID | None = None
    starts_at: datetime | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=MAX_DURATION_MINUTES)


class QuizPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = None
    language: Literal["en", "hi"] | None = None
    chapter: str | None = None
    classroom_id: UUID | None = None
    starts_at: datetime | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=MAX_DURATION_MINUTES)
    version: int = Field(ge=1)


class QuizRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str | None
    language: str
    chapter: str | None
    status: str
    state: str = "draft"
    version: int
    current_version_id: UUID | None
    classroom_id: UUID | None = None
    classroom_name: str | None = None
    starts_at: datetime | None
    duration_minutes: int | None = None
    ends_at: datetime | None = None
    ended_at: datetime | None
    participant_count: int = 0
    owner_id: UUID | None = None
    owner_name: str | None = None
    created_at: datetime
    updated_at: datetime


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total: int


class QuizEnvelope(BaseModel):
    data: QuizRead
    meta: dict[str, str | int] = Field(default_factory=dict)


class QuizListEnvelope(BaseModel):
    data: list[QuizRead]
    meta: PaginationMeta


class OptionCreate(BaseModel):
    key: str = Field(pattern="^[A-D]$")
    text: str = Field(min_length=1, max_length=1000)
    is_correct: bool = False


class OptionRead(BaseModel):
    id: UUID
    key: str
    text: str
    is_correct: bool


class QuestionCreate(BaseModel):
    quiz_version: int = Field(ge=1)
    source_id: UUID | None = None
    question_text: str = Field(min_length=1, max_length=3000)
    explanation: str | None = None
    options: list[OptionCreate] = Field(min_length=4, max_length=4)


class QuestionRead(BaseModel):
    id: UUID
    position: int
    source_id: UUID | None
    question_text: str
    explanation: str | None
    options: list[OptionRead]


class QuestionEnvelope(BaseModel):
    data: QuestionRead
    meta: dict[str, str | int] = Field(default_factory=dict)


class QuestionListEnvelope(BaseModel):
    data: list[QuestionRead]
    meta: dict[str, str | int] = Field(default_factory=dict)


class SourceTextCreate(BaseModel):
    quiz_version: int = Field(ge=1)
    label: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=100_000)


class GenerateQuestionsRequest(BaseModel):
    quiz_version: int = Field(ge=1)
    source_id: UUID
    count: int = Field(default=5, ge=1, le=20)


class QuizSourceRead(BaseModel):
    id: UUID
    quiz_id: UUID
    source_type: str
    label: str
    extracted_text: str
    character_count: int
    created_at: datetime


class QuizSourceEnvelope(BaseModel):
    data: QuizSourceRead
    meta: dict[str, str | int] = Field(default_factory=dict)


class QuizSourceListEnvelope(BaseModel):
    data: list[QuizSourceRead]
    meta: dict[str, str | int] = Field(default_factory=dict)


class QuizPublishRequest(BaseModel):
    quiz_version: int = Field(ge=1)


class QuizVersionRead(BaseModel):
    id: UUID
    quiz_id: UUID
    version_number: int
    title_snapshot: str
    description_snapshot: str | None
    language_snapshot: str
    chapter_snapshot: str | None
    published_by: UUID
    published_at: datetime
    question_count: int


class QuizVersionEnvelope(BaseModel):
    data: QuizVersionRead
    meta: dict[str, str | int] = Field(default_factory=dict)


class QuizVersionListEnvelope(BaseModel):
    data: list[QuizVersionRead]
    meta: dict[str, str | int] = Field(default_factory=dict)


class SuggestTitleResponse(BaseModel):
    title: str
    source: Literal["ai", "fallback"]
