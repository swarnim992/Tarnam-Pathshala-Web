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
    explanation: str | None = None
    options: list[PublicOption]
    is_correct: bool | None = None


class PublicQuiz(BaseModel):
    id: UUID
    title: str
    description: str | None
    language: str
    chapter: str | None
    status: str
    classroom_id: UUID | None = None
    classroom_name: str | None = None
    question_count: int
    participant_count: int
    starts_at: datetime | None
    duration_minutes: int | None = None
    ends_at: datetime | None = None
    published_at: datetime


class PublicClassroom(BaseModel):
    id: UUID
    name: str


class PublicClassroomList(BaseModel):
    data: list[PublicClassroom]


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
    quiz_status: str = "active"
    answers_released: bool = False
    rank: int | None = None
    review: list[PublicQuestion] | None = None


class LeaderboardRow(BaseModel):
    rank: int
    full_name: str
    score: int
    question_count: int
    submitted_at: datetime


class LeaderboardResponse(BaseModel):
    data: list[LeaderboardRow]


class MonthlyLeaderboardRow(BaseModel):
    rank: int
    full_name: str
    total_score: int
    total_questions: int
    quizzes_taken: int


class MonthlyLeaderboardResponse(BaseModel):
    month: str
    classroom_id: str | None = None
    data: list[MonthlyLeaderboardRow]
