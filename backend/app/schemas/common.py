from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Language = Literal["en", "mr", "hi"]


class RequestModel(BaseModel):
    """Base for all inputs: trims whitespace, rejects unknown fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Source(BaseModel):
    title: str
    url: str
    retrieved_at: datetime | None = None  # None = catalog entry never checked
    verified: bool = False
    section: str | None = None


class Channel(BaseModel):
    name: str
    url: str | None = None
    instructions: str
    verified: bool = False


class ServiceInfo(BaseModel):
    id: str
    topic: str = ""
    name: str
    authority: str
    jurisdiction: Literal["bmc", "maharashtra", "central"]
    official_url: str
    verified: bool
    summary: str = ""
    required_documents: list[str] = Field(default_factory=list)
    fees: str = ""
    processing_time: str = ""
    steps: list[str] = Field(default_factory=list)
    sub_services: list[str] = Field(default_factory=list)
    checked_on: date | None = None