from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Channel, Language, RequestModel, ServiceInfo, Source

AskStatus = Literal["answered", "insufficient_evidence", "unsupported_topic"]
AskIntent = Literal["information", "complaint", "unsupported"]
GuideDisplay = Literal["full", "compact", "none"]


class ChatTurn(RequestModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AskRequest(RequestModel):
    question: str = Field(min_length=1, max_length=1000)
    language: Language | None = None
    session_id: str | None = Field(default=None, max_length=64)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)


class AskResponse(BaseModel):
    status: AskStatus
    intent: AskIntent
    answer: str | None
    topic_id: str | None
    language: Language
    sources: list[Source]
    services: list[ServiceInfo] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)
    follow_up_suggestions: list[str] = Field(default_factory=list)
    guide_display: GuideDisplay = "full"
    is_simplified: bool = False
    verification_note: str | None = None
    session_id: str | None = None
    official_channel: Channel | None = None
    disclaimer: str
    is_mock: bool = False
