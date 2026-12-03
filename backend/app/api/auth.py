from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import (
    create_access_token,
    get_current_user,
    verify_password,
)
from app.config import Settings, get_settings
from app.db.base import get_db
from app.db.models import Department, User
from app.errors import AppError
from app.schemas.auth import LoginRequest, TokenResponse, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _to_user_out(user: User, db: Session) -> UserOut:
    dept_name = None
    if user.department_id:
        dept = db.get(Department, user.department_id)
        dept_name = dept.name if dept else user.department_id
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        department_id=user.department_id,
        department_name=dept_name,
        ward=user.ward,
    )


@router.post("/login", response_model=TokenResponse)
def login(
    body: LoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    user = db.execute(
        select(User).where(User.email == body.email.lower())
    ).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(body.password, user.password_hash):
        raise AppError("invalid_credentials", "Invalid email or password.", 401)
    token = create_access_token(user, settings)
    return TokenResponse(access_token=token, user=_to_user_out(user, db))


@router.get("/me", response_model=UserOut)
def me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    return _to_user_out(user, db)
