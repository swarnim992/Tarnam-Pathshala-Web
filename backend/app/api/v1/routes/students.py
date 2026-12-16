import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.user import Participant, StudentSession
from app.schemas.student import (
    StudentProfileEnvelope,
    StudentProfileRead,
    StudentSessionData,
    StudentSessionEnvelope,
)
from app.schemas.public import GuestSessionCreate

router = APIRouter(prefix="/students", tags=["students"])
STUDENT_SESSION_SECONDS = 60 * 60 * 24 * 30


def create_student_session(db: Session, participant: Participant) -> StudentSessionEnvelope:
    now = datetime.now(timezone.utc)
    raw_token = secrets.token_urlsafe(32)
    session = StudentSession(
        participant_id=participant.id,
        token_hash=hashlib.sha256(raw_token.encode("ascii")).hexdigest(),
        expires_at=now + timedelta(seconds=STUDENT_SESSION_SECONDS),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return StudentSessionEnvelope(
        data=StudentSessionData(id=participant.id, full_name=participant.full_name, expires_at=session.expires_at),
        session_token=raw_token,
    )


def get_current_student(request: Request, db: Session = Depends(get_db)) -> StudentSession:
    authorization = request.headers.get("authorization", "")
    token = authorization[7:].strip() if authorization.lower().startswith("bearer ") else request.cookies.get("student_session")
    if not token:
        raise HTTPException(status_code=401, detail="A valid student session is required.")
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc)
    session = db.scalar(
        select(StudentSession)
        .where(
            StudentSession.token_hash == token_hash,
            StudentSession.revoked_at.is_(None),
            StudentSession.expires_at > now,
        )
        .options(selectinload(StudentSession.participant))
    )
    if session is None or session.participant.status != "active":
        raise HTTPException(status_code=401, detail="A valid student session is required.")
    session.last_used_at = now
    db.commit()
    return session


@router.post("/guest-session", response_model=StudentSessionEnvelope, status_code=status.HTTP_201_CREATED)
def create_guest_session(payload: GuestSessionCreate, db: Session = Depends(get_db)) -> StudentSessionEnvelope:
    """Create a lightweight participant profile; the mobile number is never verified."""
    if re.search(r"[^0-9+().\s-]", payload.mobile_number):
        raise HTTPException(status_code=422, detail="Enter a valid mobile number.")
    mobile = re.sub(r"[^0-9]", "", payload.mobile_number)
    if len(mobile) == 10:
        mobile = f"91{mobile}"
    elif len(mobile) == 11 and mobile.startswith("0"):
        mobile = f"91{mobile[1:]}"
    if not 8 <= len(mobile) <= 15 or mobile.startswith("0"):
        raise HTTPException(status_code=422, detail="Enter a valid mobile number.")
    participant = Participant(
        full_name=payload.full_name.strip(),
        mobile_e164=f"+{mobile}",
    )
    if not participant.full_name:
        raise HTTPException(status_code=422, detail="Enter your name.")
    db.add(participant)
    db.flush()
    return create_student_session(db, participant)


@router.get("/me", response_model=StudentProfileEnvelope)
def read_student_profile(session: StudentSession = Depends(get_current_student)) -> StudentProfileEnvelope:
    participant = session.participant
    return StudentProfileEnvelope(data=StudentProfileRead(id=participant.id, full_name=participant.full_name))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout_student(
    session: StudentSession = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> Response:
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
