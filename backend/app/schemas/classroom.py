from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ClassroomCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    academic_session: str | None = Field(default=None, max_length=100)
    display_order: int = Field(default=0, ge=0)


class ClassroomPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    academic_session: str | None = Field(default=None, max_length=100)
    display_order: int | None = Field(default=None, ge=0)
    status: str | None = None


class TeacherAssignmentCreate(BaseModel):
    teacher_id: UUID


class TeacherSummary(BaseModel):
    id: UUID
    full_name: str
    email: str | None
    role: str = "teacher"


class TeacherListEnvelope(BaseModel):
    data: list[TeacherSummary]
    meta: dict[str, str | int] = {}


class ClassroomTeacherRead(BaseModel):
    teacher: TeacherSummary
    assigned_at: datetime
    status: str


class ClassroomRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    academic_session: str | None
    display_order: int
    status: str
    created_at: datetime
    updated_at: datetime


class ClassroomDetail(ClassroomRead):
    teachers: list[ClassroomTeacherRead]


class ClassroomEnvelope(BaseModel):
    data: ClassroomDetail | ClassroomRead
    meta: dict[str, str | int] = {}


class ClassroomListEnvelope(BaseModel):
    data: list[ClassroomRead]
    meta: dict[str, str | int] = {}
