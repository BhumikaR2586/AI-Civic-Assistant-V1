import json
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.db.models import ChatMessage, ChatSession
from app.errors import AppError
from app.schemas.ask import AskRequest, AskResponse, ChatTurn

router = APIRouter(tags=["ask"])


class StoredMessageOut(BaseModel):
    id: int
    role: str
    content: str
    intent: str | None = None
    topic_id: str | None = None
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    session_id: str
    language: str
    messages: list[StoredMessageOut]


@router.post("/ask", response_model=AskResponse)
async def ask(
    body: AskRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AskResponse:
    session_id = (body.session_id or "").strip() or uuid.uuid4().hex[:16]
    session = db.get(ChatSession, session_id)
    if session is None:
        session = ChatSession(id=session_id, language=body.language or "en")
        db.add(session)
        db.flush()

    history = list(body.history)
    if not history:
        prior = (
            db.execute(
                select(ChatMessage)
                .where(ChatMessage.session_id == session_id)
                .order_by(ChatMessage.id.desc())
                .limit(8)
            )
            .scalars()
            .all()
        )
        history = [
            ChatTurn(role=m.role, content=m.content)  # type: ignore[arg-type]
            for m in reversed(prior)
            if m.role in ("user", "assistant")
        ]

    enriched = body.model_copy(update={"session_id": session_id, "history": history})
    resp = await request.app.state.ask_service.ask(enriched)
    resp.session_id = session_id

    db.add(
        ChatMessage(
            session_id=session_id,
            role="user",
            content=body.question,
            intent=resp.intent,
            topic_id=resp.topic_id,
        )
    )
    db.add(
        ChatMessage(
            session_id=session_id,
            role="assistant",
            content=resp.answer or "",
            intent=resp.intent,
            topic_id=resp.topic_id,
        )
    )
    db.commit()
    return resp


@router.post("/ask/stream")
async def ask_stream(
    body: AskRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    session_id = (body.session_id or "").strip() or uuid.uuid4().hex[:16]
    session = db.get(ChatSession, session_id)
    if session is None:
        session = ChatSession(id=session_id, language=body.language or "en")
        db.add(session)
        db.flush()

    history = list(body.history)
    if not history:
        prior = (
            db.execute(
                select(ChatMessage)
                .where(ChatMessage.session_id == session_id)
                .order_by(ChatMessage.id.desc())
                .limit(8)
            )
            .scalars()
            .all()
        )
        history = [
            ChatTurn(role=m.role, content=m.content)  # type: ignore[arg-type]
            for m in reversed(prior)
            if m.role in ("user", "assistant")
        ]
    db.commit()

    enriched = body.model_copy(update={"session_id": session_id, "history": history})
    session_factory = request.app.state.session_factory
    ask_svc = request.app.state.ask_service

    async def event_generator():
        final_resp: AskResponse | None = None
        async for kind, payload in ask_svc.ask_stream(enriched):
            if kind == "delta":
                yield f"event: chunk\ndata: {json.dumps({'delta': payload})}\n\n"
            elif kind == "meta":
                final_resp = payload  # type: ignore[assignment]
                final_resp.session_id = session_id
                with session_factory() as save_db:
                    save_db.add(
                        ChatMessage(
                            session_id=session_id,
                            role="user",
                            content=body.question,
                            intent=final_resp.intent,
                            topic_id=final_resp.topic_id,
                        )
                    )
                    save_db.add(
                        ChatMessage(
                            session_id=session_id,
                            role="assistant",
                            content=final_resp.answer or "",
                            intent=final_resp.intent,
                            topic_id=final_resp.topic_id,
                        )
                    )
                    save_db.commit()
                yield f"event: meta\ndata: {final_resp.model_dump_json()}\n\n"
        yield 'event: done\ndata: {"ok": true}\n\n'

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/ask/history/{session_id}", response_model=ChatHistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)) -> ChatHistoryResponse:
    session = db.get(ChatSession, session_id)
    if session is None:
        raise AppError("not_found", "Chat session not found.", 404)
    msgs = (
        db.execute(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.id.asc())
        )
        .scalars()
        .all()
    )
    return ChatHistoryResponse(
        session_id=session.id,
        language=session.language,
        messages=[
            StoredMessageOut(
                id=m.id,
                role=m.role,
                content=m.content,
                intent=m.intent,
                topic_id=m.topic_id,
                created_at=m.created_at,
            )
            for m in msgs
        ],
    )
