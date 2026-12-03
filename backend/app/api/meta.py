from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(tags=["system"])


class MetaResponse(BaseModel):
    app_name: str
    version: str
    disclaimer: str
    supported_languages: list[str]


class SourceRuleOut(BaseModel):
    id: str
    name: str
    host: str
    topics: list[str]
    languages: list[str]
    verified: bool
    notes: str = ""


class SourcesResponse(BaseModel):
    sources: list[SourceRuleOut]


@router.get("/meta", response_model=MetaResponse)
def meta(request: Request) -> MetaResponse:
    s = request.app.state.settings
    return MetaResponse(
        app_name=s.app_name,
        version=s.app_version,
        disclaimer=s.disclaimer,
        supported_languages=["en", "mr", "hi"],
    )


@router.get("/sources", response_model=SourcesResponse)
def list_sources(request: Request) -> SourcesResponse:
    rules = request.app.state.allow_list.all_rules()
    return SourcesResponse(
        sources=[
            SourceRuleOut(
                id=r.id,
                name=r.name,
                host=r.host,
                topics=r.topics,
                languages=r.languages,
                verified=r.verified,
                notes=r.notes,
            )
            for r in rules
        ]
    )