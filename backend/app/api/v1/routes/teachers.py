from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models.user import AuditLog, User

router = APIRouter(prefix="/admin", tags=["teachers"])


class TeacherCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("A teacher name is required.")
        return value

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        value = value.strip().lower()
        local, separator, domain = value.partition("@")
        if not separator or not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
            raise ValueError("Enter a valid email address.")
        return value


class TeacherPasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class TeacherRead(BaseModel):
    id: UUID
    full_name: str
    email: str
    role: str = "teacher"


class AdminUserRead(BaseModel):
    id: UUID
    full_name: str
    email: str | None
    role: str
    status: str


class AdminUserListEnvelope(BaseModel):
    data: list[AdminUserRead]


class AdminUserStatusPatch(BaseModel):
    status: str = Field(pattern="^(active|inactive)$")


class TeacherEnvelope(BaseModel):
    data: TeacherRead


def require_admin(user: User) -> None:
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Administrator access is required.")


def admin_auth_request(method: str, path: str, payload: dict | None = None) -> httpx.Response:
    settings = get_settings()
    # Supabase's current server-side key is the `sb_secret_...` key. Keep the
    # legacy setting as a fallback for existing deployments, but send either
    # key as an API key rather than as a JWT bearer token.
    admin_key = settings.supabase_secret_key or settings.supabase_service_role_key
    if not admin_key:
        raise HTTPException(status_code=503, detail="Teacher account management is not configured.")
    try:
        response = httpx.request(
            method,
            f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/{path}",
            headers={
                "apikey": admin_key,
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=10,
        )
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Supabase Auth is unavailable.") from None
    return response


@router.post("/teachers", response_model=TeacherEnvelope, status_code=status.HTTP_201_CREATED)
def create_teacher(
    payload: TeacherCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TeacherEnvelope:
    require_admin(user)
    auth_response = admin_auth_request(
        "POST",
        "users",
        {
            "email": payload.email,
            "password": payload.password,
            "email_confirm": True,
            "user_metadata": {"full_name": payload.full_name},
        },
    )
    if auth_response.status_code >= 400:
        if auth_response.status_code in {400, 422}:
            raise HTTPException(status_code=409, detail="An account with that email may already exist, or the credentials were rejected.")
        raise HTTPException(status_code=502, detail="Supabase could not create the teacher account.")

    try:
        auth_user = auth_response.json()
        teacher_id = UUID(auth_user["id"])
        teacher = User(id=teacher_id, full_name=payload.full_name, email=payload.email, role="teacher", status="active")
        db.add(teacher)
        db.add(AuditLog(actor_user_id=user.id, action="teacher_created", target_type="user", target_id=teacher_id))
        db.commit()
        db.refresh(teacher)
    except Exception:
        db.rollback()
        if "teacher_id" in locals():
            admin_auth_request("DELETE", f"users/{teacher_id}")
        raise HTTPException(status_code=500, detail="The teacher profile could not be saved.") from None

    return TeacherEnvelope(data=TeacherRead(id=teacher.id, full_name=teacher.full_name, email=teacher.email or ""))


@router.post("/users/{user_id}/password", status_code=status.HTTP_204_NO_CONTENT)
def reset_teacher_password(
    user_id: UUID,
    payload: TeacherPasswordReset,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_admin(user)
    teacher = db.get(User, user_id)
    if teacher is None or teacher.role != "teacher":
        raise HTTPException(status_code=404, detail="Teacher not found.")
    response = admin_auth_request("PUT", f"users/{teacher.id}", {"password": payload.password})
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Supabase could not update the teacher password.")
    db.add(AuditLog(actor_user_id=user.id, action="teacher_password_reset", target_type="user", target_id=teacher.id))
    db.commit()


@router.get("/teachers", response_model=AdminUserListEnvelope)
def list_teachers(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> AdminUserListEnvelope:
    """All teacher and super-admin accounts, including deactivated ones."""
    require_admin(user)
    users = db.scalars(select(User).where(User.role.in_({"teacher", "super_admin"})).order_by(User.full_name)).all()
    return AdminUserListEnvelope(
        data=[AdminUserRead(id=u.id, full_name=u.full_name, email=u.email, role=u.role, status=u.status) for u in users]
    )


@router.patch("/users/{user_id}", response_model=AdminUserRead)
def set_user_status(
    user_id: UUID,
    payload: AdminUserStatusPatch,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdminUserRead:
    """Deactivate or reactivate a teacher/admin. The last active super admin cannot be deactivated."""
    require_admin(user)
    target = db.get(User, user_id)
    if target is None or target.role not in {"teacher", "super_admin"}:
        raise HTTPException(status_code=404, detail="Teacher not found.")
    if payload.status == "inactive" and target.status == "active" and target.role == "super_admin":
        active_admins = db.scalars(
            select(User.id).where(User.role == "super_admin", User.status == "active").with_for_update()
        ).all()
        if len(active_admins) <= 1:
            raise HTTPException(status_code=409, detail="The last active administrator cannot be deactivated.")
    if target.status != payload.status:
        target.status = payload.status
        db.add(
            AuditLog(
                actor_user_id=user.id,
                action="user_deactivated" if payload.status == "inactive" else "user_reactivated",
                target_type="user",
                target_id=target.id,
            )
        )
        db.commit()
        db.refresh(target)
    return AdminUserRead(id=target.id, full_name=target.full_name, email=target.email, role=target.role, status=target.status)
