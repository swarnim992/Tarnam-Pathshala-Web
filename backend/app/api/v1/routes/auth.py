from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.auth import get_current_user
from app.models.user import User

router = APIRouter(prefix="/auth", tags=["auth"])


class CurrentUserRead(BaseModel):
    id: str
    full_name: str
    email: str | None
    role: str


class CurrentUserEnvelope(BaseModel):
    data: CurrentUserRead
    meta: dict[str, str | int] = {}


@router.get("/me", response_model=CurrentUserEnvelope)
def read_current_user(user: User = Depends(get_current_user)) -> CurrentUserEnvelope:
    return CurrentUserEnvelope(
        data=CurrentUserRead(id=str(user.id), full_name=user.full_name, email=user.email, role=user.role)
    )
