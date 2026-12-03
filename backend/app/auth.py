from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db.base import get_db
from app.db.models import User
from app.errors import AppError


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user: User, settings: Settings) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "dept": user.department_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str, settings: Settings) -> dict:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError as e:
        raise AppError("token_expired", "Your session has expired. Please sign in again.", 401) from e
    except jwt.InvalidTokenError as e:
        raise AppError("invalid_token", "Invalid authentication token.", 401) from e


def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError("unauthorized", "Authentication required.", 401)
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise AppError("unauthorized", "Authentication required.", 401)
    payload = decode_access_token(token, settings)
    try:
        user_id = int(payload["sub"])
    except (KeyError, ValueError, TypeError) as e:
        raise AppError("invalid_token", "Invalid authentication token.", 401) from e
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AppError("unauthorized", "User account is inactive or missing.", 401)
    return user


def get_current_officer(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("officer", "admin"):
        raise AppError("forbidden", "Officer access required.", 403)
    if user.role == "officer" and not user.department_id:
        raise AppError("forbidden", "Officer account has no assigned department.", 403)
    return user
