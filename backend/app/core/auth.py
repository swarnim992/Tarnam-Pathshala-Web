from functools import lru_cache
import logging
from typing import Any
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, decode
from jwt.exceptions import PyJWTError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)
logger = logging.getLogger(__name__)


@lru_cache(maxsize=4)
def get_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url)


def decode_supabase_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    if settings.supabase_jwt_secret:
        return decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            issuer=settings.jwt_issuer,
            options={"require": ["sub", "exp", "iss", "aud"]},
        )
    jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    signing_key = get_jwks_client(jwks_url).get_signing_key_from_jwt(token)
    return decode(
        token,
        signing_key.key,
        algorithms=["ES256", "RS256"],
        audience="authenticated",
        issuer=settings.jwt_issuer,
        options={"require": ["sub", "exp", "iss", "aud"]},
    )


def get_supabase_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="A valid Supabase session is required.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized
    try:
        return decode_supabase_token(credentials.credentials)
    except (PyJWTError, ValueError, KeyError):
        raise unauthorized from None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="A valid Supabase session is required.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized

    try:
        claims = decode_supabase_token(credentials.credentials)
        user_id = UUID(claims["sub"])
    except (PyJWTError, ValueError, KeyError) as exc:
        logger.warning("Supabase token verification failed (%s). Check backend Supabase URL and JWT signing configuration.", type(exc).__name__)
        raise unauthorized from None

    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase token is valid, but no matching public.users profile exists. Provision this Auth user as an active teacher or super_admin.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase token is valid, but the public.users profile is not active.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.role not in {"teacher", "super_admin"}:
        raise HTTPException(status_code=403, detail="Teacher access is required.")
    return user
