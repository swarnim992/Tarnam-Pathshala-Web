from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class StudentProfileRead(BaseModel):
    id: UUID
    full_name: str


class StudentSessionData(StudentProfileRead):
    expires_at: datetime


class StudentSessionEnvelope(BaseModel):
    data: StudentSessionData
    session_token: str


class StudentProfileEnvelope(BaseModel):
    data: StudentProfileRead

