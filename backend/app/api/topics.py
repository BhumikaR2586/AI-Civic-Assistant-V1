from typing import Literal

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel

from app.errors import AppError
from app.schemas.common import ServiceInfo

router = APIRouter(tags=["topics"])


class TopicOut(BaseModel):
    id: str
    name: str
    description: str
    complaint_enabled: bool
    example_questions: list[str]


class TopicsResponse(BaseModel):
    topics: list[TopicOut]


class ServicesResponse(BaseModel):
    services: list[ServiceInfo]


def _to_service_info(s, lang: str) -> ServiceInfo:
    return ServiceInfo(
        id=s.id,
        topic=s.topic,
        name=s.display_name(lang),
        authority=s.authority,
        jurisdiction=s.jurisdiction,
        official_url=s.official_url,
        verified=s.verified,
        summary=s.display_summary(lang),
        required_documents=s.required_documents,
        fees=s.fees,
        processing_time=s.processing_time,
        steps=s.steps,
        sub_services=s.sub_services,
        checked_on=s.checked_on,
    )


@router.get("/topics", response_model=TopicsResponse)
def list_topics(request: Request, lang: Literal["en", "mr", "hi"] = "en") -> TopicsResponse:
    registry = request.app.state.topics
    return TopicsResponse(
        topics=[
            TopicOut(
                id=t.id,
                name=t.display_name(lang),
                description=t.description,
                complaint_enabled=t.complaint_enabled,
                example_questions=t.example_questions,
            )
            for t in registry.all()
        ]
    )


@router.get("/services", response_model=ServicesResponse)
def list_services(
    request: Request,
    lang: Literal["en", "mr", "hi"] = "en",
    jurisdiction: Literal["bmc", "maharashtra", "central"] | None = None,
    topic: str | None = None,
    q: str | None = Query(default=None, max_length=120),
) -> ServicesResponse:
    catalog = request.app.state.service_catalog
    allow_unverified = request.app.state.settings.allow_unverified_data
    items = [s for s in catalog.all() if s.verified or allow_unverified]
    if jurisdiction:
        items = [s for s in items if s.jurisdiction == jurisdiction]
    if topic:
        items = [s for s in items if s.topic == topic]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            s
            for s in items
            if needle in s.display_name(lang).lower()
            or needle in s.display_summary(lang).lower()
            or any(needle in kw.lower() for kw in s.keywords)
        ]
    return ServicesResponse(services=[_to_service_info(s, lang) for s in items])


@router.get("/services/{service_id}", response_model=ServiceInfo)
def get_service(
    service_id: str,
    request: Request,
    lang: Literal["en", "mr", "hi"] = "en",
) -> ServiceInfo:
    svc = request.app.state.service_catalog.get(service_id)
    allow_unverified = request.app.state.settings.allow_unverified_data
    if svc is None or not (svc.verified or allow_unverified):
        raise AppError("not_found", "Service guide not found.", 404)
    return _to_service_info(svc, lang)