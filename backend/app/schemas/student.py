from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class StudentClaimRequest(BaseModel):
    claim_code: str = Field(min_length=16, max_length=16, pattern="^[0-9A-Fa-f]{16}$")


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

