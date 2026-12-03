"""Gemini RAG conversational Ask service with RuleBased fallback."""

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Sequence
from datetime import datetime, time, timezone

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.domain.channel_catalog import ChannelCatalog
from app.domain.matching import best_topic, has_complaint_signal
from app.domain.service_catalog import Service, ServiceCatalog
from app.domain.topics import TopicRegistry
from app.messages import normalize_lang, t
from app.rag.retriever import HybridRetriever
from app.schemas.ask import AskRequest, AskResponse, ChatTurn, GuideDisplay
from app.schemas.common import ServiceInfo, Source
from app.services.rule_based import RuleBasedAskService, to_channel

logger = logging.getLogger("app.gemini_ask")

DEFAULT_FALLBACK_MODELS: tuple[str, ...] = ("gemini-3.5-flash-lite", "gemini-3.5-flash")
_FALLBACK_STATUS_CODES: frozenset[int] = frozenset({404, 429, 500, 502, 503, 504})


def _build_model_chain(primary: str, fallbacks: Sequence[str] | None) -> list[str]:
    """Return deduplicated model order with the primary model first."""
    candidates = [primary, *(DEFAULT_FALLBACK_MODELS if fallbacks is None else fallbacks)]
    seen: set[str] = set()
    ordered: list[str] = []
    for m in candidates:
        name = m.strip()
        if name and name not in seen:
            seen.add(name)
            ordered.append(name)
    return ordered


def _should_try_next_model(exc: Exception) -> bool:
    """True when the error is model-specific or transient (e.g. 503/429/404)."""
    if isinstance(exc, genai_errors.APIError):
        return exc.code in _FALLBACK_STATUS_CODES
    return False


_FULL_GUIDE_HINTS = (
    "complete guide",
    "full guide",
    "full details",
    "everything about",
    "documents, fees, and steps",
    "all details",
    "overview",
)

_MULTI_SERVICE_HINTS = ("compare", "difference", "vs", "versus", "options", "which one", "all ")


def _wants_full_guide(question: str) -> bool:
    q = question.lower()
    return any(h in q for h in _FULL_GUIDE_HINTS)


def _wants_multiple_services(question: str) -> bool:
    q = question.lower()
    return any(h in q for h in _MULTI_SERVICE_HINTS)


def _build_follow_ups(
    service: Service | None,
    question: str,
    history: Sequence[ChatTurn],
    lang: str,
) -> list[str]:
    """Generate context-aware follow-up suggestions skipping already-asked facets."""
    if service is None:
        return []

    recent_user_text = " ".join(
        [question, *(t_.content for t_ in history[-4:] if t_.role == "user")]
    ).lower()
    asked_docs = any(
        k in recent_user_text
        for k in ("document", "proof", "id ", "kaagaz", "दस्तावेज़", "कागद")
    )
    asked_fees = any(
        k in recent_user_text
        for k in ("fee", "cost", "charge", "price", "time", "days", "timeline", "long", "शुल्क", "फीस", "समय", "वेळ")
    )
    asked_steps = any(
        k in recent_user_text
        for k in ("step", "apply", "process", "procedure", "how to", "कैसे", "प्रक्रिया", "कसे", "पायऱ्या")
    )

    name = service.display_name(lang)
    short_name = name.split("(", 1)[0].strip()
    suggestions: list[str] = []

    if lang == "hi":
        if not asked_docs and service.required_documents:
            suggestions.append(f"{short_name} के लिए कौन से दस्तावेज़ चाहिए?")
        if not asked_fees and (service.fees or service.processing_time):
            suggestions.append(f"{short_name} की फीस और समय सीमा क्या है?")
        if not asked_steps and service.steps:
            suggestions.append(f"{short_name} के लिए आवेदन करने के चरण क्या हैं?")
        if service.sub_services and len(suggestions) < 3:
            sub = service.sub_services[0]
            if sub.lower() not in recent_user_text:
                suggestions.append(f"{sub} के बारे में बताएं")
    elif lang == "mr":
        if not asked_docs and service.required_documents:
            suggestions.append(f"{short_name} साठी कोणती कागदपत्रे लागतात?")
        if not asked_fees and (service.fees or service.processing_time):
            suggestions.append(f"{short_name} साठी शुल्क आणि किती वेळ लागतो?")
        if not asked_steps and service.steps:
            suggestions.append(f"{short_name} साठी अर्ज करण्याची प्रक्रिया काय आहे?")
        if service.sub_services and len(suggestions) < 3:
            sub = service.sub_services[0]
            if sub.lower() not in recent_user_text:
                suggestions.append(f"{sub} बद्दल माहिती द्या")
    else:
        if not asked_docs and service.required_documents:
            suggestions.append(f"What documents are required for {short_name}?")
        if not asked_fees and (service.fees or service.processing_time):
            suggestions.append(f"What are the fees and timeline for {short_name}?")
        if not asked_steps and service.steps:
            suggestions.append(f"What is the step-by-step process for {short_name}?")
        if service.sub_services and len(suggestions) < 3:
            sub = service.sub_services[0]
            if sub.lower() not in recent_user_text:
                suggestions.append(f"How does {sub} work?")

    return suggestions[:3]


class GeminiAskService:
    def __init__(
        self,
        api_key: str,
        model: str,
        topics: TopicRegistry,
        catalog: ServiceCatalog,
        channels: ChannelCatalog,
        retriever: HybridRetriever,
        fallback: RuleBasedAskService,
        allow_unverified: bool = True,
        fallback_models: Sequence[str] | None = None,
    ):
        self._api_key = api_key.strip()
        self._model = model
        self._models = _build_model_chain(model, fallback_models)
        self._topics = topics
        self._catalog = catalog
        self._channels = channels
        self._retriever = retriever
        self._fallback = fallback
        self._allow_unverified = allow_unverified
        self._client = genai.Client(api_key=self._api_key) if self._api_key else None

    def _to_service_info(self, s: Service, lang: str) -> ServiceInfo:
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

    async def ask(self, req: AskRequest) -> AskResponse:
        if self._client is None:
            return await self._fallback.ask(req)

        lang = normalize_lang(req.language)
        history_text = "\n".join(
            f"{turn.role.upper()}: {turn.content}" for turn in req.history[-8:]
        )
        retrieval_query = (
            f"{req.history[-1].content} {req.question}" if req.history else req.question
        )
        chunks = self._retriever.retrieve(retrieval_query, top_k=6)
        context_block = "\n\n---\n\n".join(
            f"[{c.id}] Title: {c.title}\nSource URL: {c.source_url}\n{c.text}"
            for c in chunks
        )

        topic_summary = "\n".join(
            f"- {tp.id} (complaint_enabled={tp.complaint_enabled}): {tp.name}"
            for tp in self._topics.all()
        )
        service_ids_list = ", ".join(s.id for s in self._catalog.all())

        prompt = (
            "You are an independent Indian civic & government document assistant (Mumbai BMC, Maharashtra state, and Central India IDs like Aadhaar, PAN, Passport, Voter ID, Driving Licence).\n"
            "Answer strictly using ONLY the provided Verified Context below. Never invent URLs, fees, or procedures not in the context.\n"
            f"Respond in language code '{lang}' ('en'=English, 'hi'=Hindi Devanagari, 'mr'=Marathi Devanagari).\n\n"
            "Topics:\n"
            f"{topic_summary}\n"
            f"Catalog service IDs: {service_ids_list}\n\n"
            "Conversation history:\n"
            f"{history_text or '(new conversation)'}\n\n"
            "Verified Context:\n"
            f"{context_block or '(no matching context)'}\n\n"
            f"User question: {req.question}\n\n"
            "Return ONLY valid JSON with these keys:\n"
            '- "intent": "information" | "complaint" | "unsupported"\n'
            '- "status": "answered" | "insufficient_evidence" | "unsupported_topic"\n'
            '- "topic_id": matching topic id or null\n'
            '- "service_ids": list of up to 3 matching catalog service IDs from above (empty if none or complaint)\n'
            '- "answer": concise, helpful conversational answer in the requested language (or explain scope if unsupported)\n'
            '- "steps": list of clear actionable steps (empty list if not applicable)\n'
            '- "follow_up_suggestions": 2 or 3 short natural follow-up questions in the requested language\n'
        )

        data = None
        last_exc: Exception | None = None
        for idx, model_name in enumerate(self._models):
            try:
                resp = self._client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.2,
                    ),
                )
                data = json.loads(resp.text or "{}")
                break
            except Exception as exc:
                last_exc = exc
                if _should_try_next_model(exc) and idx + 1 < len(self._models):
                    logger.warning(
                        "Gemini ask model %s failed (%s), trying fallback model %s",
                        model_name,
                        exc,
                        self._models[idx + 1],
                    )
                    continue
                break

        if data is None:
            logger.warning("Gemini ask failed, falling back to RuleBasedAskService: %s", last_exc)
            return await self._fallback.ask(req)

        intent = data.get("intent")
        if intent not in ("information", "complaint", "unsupported"):
            return await self._fallback.ask(req)

        status = data.get("status")
        if status not in ("answered", "insufficient_evidence", "unsupported_topic"):
            status = "answered"

        topic_id = data.get("topic_id")
        if not isinstance(topic_id, str) or self._topics.get(topic_id) is None:
            topic_id = None

        matched_services: list[Service] = []
        raw_ids = data.get("service_ids") or []
        if isinstance(raw_ids, list):
            for sid in raw_ids[:3]:
                if isinstance(sid, str):
                    svc = self._catalog.get(sid)
                    if svc and (svc.verified or self._allow_unverified):
                        matched_services.append(svc)

        if topic_id is None and matched_services:
            topic_id = matched_services[0].topic

        sources = [
            Source(
                title=f"{s.display_name(lang)} — {s.authority}",
                url=s.official_url,
                retrieved_at=(
                    datetime.combine(s.checked_on, time.min, tzinfo=timezone.utc)
                    if s.checked_on
                    else None
                ),
                verified=s.verified,
            )
            for s in matched_services
        ]

        all_bmc = bool(matched_services) and all(s.jurisdiction == "bmc" for s in matched_services)
        channel = None
        if (all_bmc or (status == "insufficient_evidence" and topic_id)) and topic_id:
            usable = [
                c
                for c in self._channels.for_topic(topic_id)
                if c.verified or self._allow_unverified
            ]
            if usable:
                channel = to_channel(usable[0], lang)

        steps = [str(x) for x in (data.get("steps") or []) if isinstance(x, str) and x.strip()]
        follow_ups = [
            str(x)
            for x in (data.get("follow_up_suggestions") or [])[:3]
            if isinstance(x, str) and x.strip()
        ]
        answer = data.get("answer")
        if not isinstance(answer, str) or not answer.strip():
            return await self._fallback.ask(req)

        guide_display: GuideDisplay = (
            "none"
            if (not matched_services or intent != "information")
            else ("full" if _wants_full_guide(req.question) else "compact")
        )

        return AskResponse(
            status=status,
            intent=intent,
            answer=answer.strip(),
            topic_id=topic_id,
            language=lang,
            sources=sources,
            services=[self._to_service_info(s, lang) for s in matched_services],
            steps=steps,
            follow_up_suggestions=follow_ups,
            guide_display=guide_display,
            official_channel=channel,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )

    async def ask_stream(self, req: AskRequest) -> AsyncIterator[tuple[str, object]]:
        """Yield ('delta', text) chunks followed by ('meta', AskResponse)."""
        lang = normalize_lang(req.language)

        if self._client is None:
            resp = await self._fallback.ask(req)
            text = resp.answer or ""
            words = text.split(" ")
            for i in range(0, len(words), 4):
                chunk = " ".join(words[i : i + 4])
                if i + 4 < len(words):
                    chunk += " "
                yield ("delta", chunk)
                await asyncio.sleep(0.01)
            yield ("meta", resp)
            return

        # Pre-check complaint intent or matching catalog services for rich cards
        complaint_topic, _ = best_topic(self._topics.all(), req.question, complaint_only=True)
        if complaint_topic and has_complaint_signal(req.question):
            resp = await self._fallback.ask(req)
            yield ("delta", resp.answer or "")
            yield ("meta", resp)
            return

        last_user = next(
            (turn.content for turn in reversed(req.history) if turn.role == "user"),
            req.history[-1].content if req.history else "",
        )
        retrieval_query = f"{last_user} {req.question}".strip() if last_user else req.question
        chunks = self._retriever.retrieve(retrieval_query, top_k=5)

        q_topic, _ = best_topic(self._topics.all(), req.question)
        q_ranked = self._fallback._rank_services(req.question, q_topic)
        if q_ranked:
            topic = q_topic
            ranked = q_ranked
        else:
            topic, _ = best_topic(self._topics.all(), retrieval_query)
            ranked = self._fallback._rank_services(retrieval_query, topic)

        limit = 3 if _wants_multiple_services(req.question) else 1
        matched_services = [
            s for s in ranked if (s.verified or self._allow_unverified)
        ][:limit]
        if not matched_services:
            for c in chunks:
                if c.service_id:
                    svc = self._catalog.get(c.service_id)
                    if svc and svc not in matched_services and (svc.verified or self._allow_unverified):
                        matched_services.append(svc)
                if len(matched_services) >= limit:
                    break

        history_text = "\n".join(
            f"{turn.role.upper()}: {turn.content}" for turn in req.history[-8:]
        )
        context_block = "\n\n---\n\n".join(
            f"[{c.id}] Title: {c.title}\nSource URL: {c.source_url}\n{c.text}"
            for c in chunks
        )

        prompt = (
            "You are an independent Indian civic & government document assistant (Aadhaar, PAN, Passport, Voter ID, Driving Licence, Maharashtra certificates, Mumbai BMC).\n"
            "Answer strictly using ONLY the Verified Context below. Never invent URLs, fees, or steps.\n"
            "Be concise and answer ONLY what the user asked — do NOT dump the entire guide (all documents, fees, and steps) unless the user asked for a full overview.\n"
            "Use clean Markdown (short bullet points, **bold** key figures/documents, and numbered steps only when steps are requested). Never print chunk IDs like [service:...] or repeat a legal disclaimer.\n"
            f"Respond naturally in language '{lang}' ('en'=English, 'hi'=Hindi Devanagari, 'mr'=Marathi Devanagari).\n\n"
            f"Conversation history:\n{history_text or '(new conversation)'}\n\n"
            f"Verified Context:\n{context_block or '(no matching context)'}\n\n"
            f"User question: {req.question}"
        )

        accumulated: list[str] = []
        last_exc: Exception | None = None
        for idx, model_name in enumerate(self._models):
            try:
                stream = self._client.models.generate_content_stream(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(temperature=0.2),
                )
                for part in stream:
                    delta = getattr(part, "text", None)
                    if delta:
                        accumulated.append(delta)
                        yield ("delta", delta)
                last_exc = None
                break
            except Exception as exc:
                last_exc = exc
                if not accumulated and _should_try_next_model(exc) and idx + 1 < len(self._models):
                    logger.warning(
                        "Gemini stream model %s failed (%s), trying fallback model %s",
                        model_name,
                        exc,
                        self._models[idx + 1],
                    )
                    continue
                break

        if last_exc is not None:
            if not accumulated:
                logger.warning("Gemini stream failed, falling back: %s", last_exc)
                resp = await self._fallback.ask(req)
                yield ("delta", resp.answer or "")
                yield ("meta", resp)
                return
            logger.warning("Gemini stream interrupted after partial output: %s", last_exc)

        full_answer = "".join(accumulated).strip()
        if not full_answer:
            resp = await self._fallback.ask(req)
            yield ("delta", resp.answer or "")
            yield ("meta", resp)
            return

        topic_id = matched_services[0].topic if matched_services else (topic.id if topic else None)
        sources = [
            Source(
                title=f"{s.display_name(lang)} — {s.authority}",
                url=s.official_url,
                retrieved_at=(
                    datetime.combine(s.checked_on, time.min, tzinfo=timezone.utc)
                    if s.checked_on
                    else None
                ),
                verified=s.verified,
            )
            for s in matched_services
        ]
        all_bmc = bool(matched_services) and all(s.jurisdiction == "bmc" for s in matched_services)
        channel = None
        if all_bmc and topic_id:
            usable = [
                c
                for c in self._channels.for_topic(topic_id)
                if c.verified or self._allow_unverified
            ]
            if usable:
                channel = to_channel(usable[0], lang)

        guide_display: GuideDisplay = (
            "none"
            if not matched_services
            else ("full" if _wants_full_guide(req.question) else "compact")
        )
        follow_ups = _build_follow_ups(
            matched_services[0] if matched_services else None,
            req.question,
            req.history,
            lang,
        )

        resp = AskResponse(
            status="answered" if (matched_services or chunks) else "insufficient_evidence",
            intent="information",
            answer=full_answer,
            topic_id=topic_id,
            language=lang,
            sources=sources,
            services=[self._to_service_info(s, lang) for s in matched_services],
            steps=matched_services[0].steps if (guide_display == "full" and len(matched_services) == 1) else [],
            follow_up_suggestions=follow_ups,
            guide_display=guide_display,
            official_channel=channel,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )
        yield ("meta", resp)
