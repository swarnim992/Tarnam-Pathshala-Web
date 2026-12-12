import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.core.auth import get_supabase_claims
from app.core.config import get_settings
from app.core.database import get_db
from app.models.user import AuditLog, Participant, StudentSession
from app.schemas.student import (
    StudentClaimRequest,
    StudentProfileEnvelope,
    StudentProfileRead,
    StudentSessionData,
    StudentSessionEnvelope,
)
from app.schemas.public import GuestSessionCreate

router = APIRouter(prefix="/students", tags=["students"])
STUDENT_SESSION_SECONDS = 60 * 60 * 24 * 30
E164_PATTERN = re.compile(r"^\+[1-9]\d{7,14}$")


def verified_phone_and_user(claims: dict[str, Any], db: Session) -> tuple[str, UUID]:
    phone = claims.get("phone")
    if not isinstance(phone, str) or not E164_PATTERN.fullmatch(phone):
        raise HTTPException(status_code=401, detail="A verified phone session is required.")
    try:
        auth_user_id = UUID(claims["sub"])
    except (ValueError, KeyError, TypeError):
        raise HTTPException(status_code=401, detail="A valid Supabase session is required.") from None
    if claims.get("is_anonymous") is True:
        raise HTTPException(status_code=401, detail="A verified phone session is required.")
    phone_confirmed_at = db.execute(
        text("SELECT phone_confirmed_at FROM auth.users WHERE id = :user_id AND phone = :phone"),
        {"user_id": auth_user_id, "phone": phone},
    ).scalar_one_or_none()
    if phone_confirmed_at is None:
        raise HTTPException(status_code=401, detail="A verified phone session is required.")
    return phone, auth_user_id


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
    """Create a lightweight participant profile; phone ownership is intentionally unverified for now."""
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
        mobile_verified_at=None,
    )
    if not participant.full_name:
        raise HTTPException(status_code=422, detail="Enter your name.")
    db.add(participant)
    db.flush()
    return create_student_session(db, participant)


@router.post("/claim", response_model=StudentSessionEnvelope, status_code=status.HTTP_201_CREATED)
def claim_roster_profile(
    payload: StudentClaimRequest,
    claims: dict[str, Any] = Depends(get_supabase_claims),
    db: Session = Depends(get_db),
) -> StudentSessionEnvelope:
    if not get_settings().student_otp_enabled:
        raise HTTPException(status_code=503, detail="Student OTP sign-in is currently disabled.")
    phone, auth_user_id = verified_phone_and_user(claims, db)
    code_hash = hashlib.sha256(payload.claim_code.upper().encode("ascii")).hexdigest()
    now = datetime.now(timezone.utc)
    participant = db.scalar(
        select(Participant).where(
            Participant.claim_code_hash == code_hash,
            Participant.claim_code_expires_at > now,
            Participant.claimed_at.is_(None),
            Participant.status == "active",
        )
        .with_for_update()
    )
    if participant is None:
        raise HTTPException(status_code=400, detail="This roster code is invalid, expired, or already used.")
    if db.scalar(
        select(Participant.id).where(
            Participant.mobile_e164 == phone,
            Participant.mobile_verified_at.is_not(None),
            Participant.status == "active",
            Participant.id != participant.id,
        )
    ) is not None:
        raise HTTPException(status_code=409, detail="This verified phone is already linked to another student profile.")
    participant.mobile_e164 = phone
    participant.mobile_verified_at = now
    participant.auth_user_id = auth_user_id
    participant.claimed_at = now
    participant.claim_code_hash = None
    participant.claim_code_expires_at = None
    db.flush()
    db.add(
        AuditLog(
            actor_participant_id=participant.id,
            action="student.identity_claimed",
            target_type="participant",
            target_id=participant.id,
            metadata_json={"participant_id": str(participant.id)},
        )
    )
    db.flush()
    return create_student_session(db, participant)


@router.post("/session", response_model=StudentSessionEnvelope)
def create_student_login_session(
    claims: dict[str, Any] = Depends(get_supabase_claims),
    db: Session = Depends(get_db),
) -> StudentSessionEnvelope:
    if not get_settings().student_otp_enabled:
        raise HTTPException(status_code=503, detail="Student OTP sign-in is currently disabled.")
    phone, auth_user_id = verified_phone_and_user(claims, db)
    participant = db.scalar(
        select(Participant).where(
            Participant.auth_user_id == auth_user_id,
            Participant.mobile_e164 == phone,
            Participant.mobile_verified_at.is_not(None),
            Participant.status == "active",
        )
    )
    if participant is None:
        raise HTTPException(status_code=404, detail="No verified student profile is linked to this phone session.")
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
