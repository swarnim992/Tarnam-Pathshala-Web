from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class GuestSessionCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)
    mobile_number: str = Field(min_length=7, max_length=24)


class PublicOption(BaseModel):
    id: UUID
    key: str
    text: str
    is_correct: bool | None = None
    selected: bool | None = None


class PublicQuestion(BaseModel):
    id: UUID
    position: int
    question_text: str
    options: list[PublicOption]
    is_correct: bool | None = None


class PublicQuiz(BaseModel):
    id: UUID
    title: str
    description: str | None
    language: str
    chapter: str | None
    status: str
    question_count: int
    participant_count: int
    starts_at: datetime | None
    published_at: datetime


class PublicQuizList(BaseModel):
    data: list[PublicQuiz]
    page: int
    page_size: int
    total: int


class PublicAnswer(BaseModel):
    question_id: UUID
    option_id: UUID | None = None


class PublicAttemptCreate(BaseModel):
    answers: list[PublicAnswer]


class PublicAttemptResult(BaseModel):
    id: UUID
    quiz_id: UUID
    full_name: str
    score: int
    correct_count: int
    question_count: int
    submitted_at: datetime
    review: list[PublicQuestion] | None = None


class LeaderboardRow(BaseModel):
    rank: int
    full_name: str
    score: int
    question_count: int
    submitted_at: datetime


class LeaderboardResponse(BaseModel):
    data: list[LeaderboardRow]
