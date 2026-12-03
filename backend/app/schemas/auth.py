from pydantic import BaseModel, Field

from app.schemas.common import RequestModel


class LoginRequest(RequestModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    department_id: str | None = None
    department_name: str | None = None
    ward: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
