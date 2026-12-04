"""Gemini RAG conversational Ask service with RuleBased fallback."""

import asyncio
import json
import logging
import time as _time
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
from app.rag.retriever import GuideChunk, HybridRetriever
from app.schemas.ask import AskRequest, AskResponse, ChatTurn, GuideDisplay
from app.schemas.common import Channel, ServiceInfo, Source
from app.services.rule_based import RuleBasedAskService, to_channel
from app.services.verification import is_prompt_injection, verify_answer_numbers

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


def _http_error_code(exc: Exception) -> int | None:
    if isinstance(exc, genai_errors.APIError):
        return exc.code
    return None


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
_FOLLOWUP_CUES = (
    "and ",
    "what about",
    "how about",
    "its ",
    "their ",
    "that ",
    "this ",
    "also ",
    "same ",
    "fees",
    "cost",
    "documents",
    "steps",
    "timeline",
    "how long",
    "iska",
    "uska",
    "aur ",
    "tyachi",
    "yachi",
    "शुल्क",
    "फीस",
    "कागदपत्रे",
    "दस्तावेज़",
)


def _wants_full_guide(question: str) -> bool:
    q = question.lower()
    return any(h in q for h in _FULL_GUIDE_HINTS)


def _looks_like_llm_refusal(answer: str) -> bool:
    low = answer.strip().lower()[:160]
    return any(
        phrase in low
        for phrase in (
            "i cannot assist",
            "i can't assist",
            "i cannot help with",
            "i can't help with",
            "i can only assist",
            "i am unable to",
            "outside my scope",
        )
    )


def _wants_multiple_services(question: str) -> bool:
    q = question.lower()
    return any(h in q for h in _MULTI_SERVICE_HINTS)


def _looks_like_followup(question: str, has_direct_match: bool) -> bool:
    q = question.strip().lower()
    if not has_direct_match:
        return True
    if any(q.startswith(cue) or f" {cue}" in q for cue in _FOLLOWUP_CUES):
        return len(q.split()) <= 10
    return False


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
        min_retrieval_score: float = 0.50,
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
        self._min_retrieval_score = min_retrieval_score
        self._client = genai.Client(api_key=self._api_key) if self._api_key else None
        self.last_trace: dict[str, object] | None = None

    def _record_trace(
        self,
        *,
        endpoint: str,
        model_used: str,
        fallback_errors: list[dict[str, object]],
        start_ts: float,
        ttft_ms: float | None = None,
        rewritten_query: str | None = None,
        rewrite_method: str | None = None,
        rewrite_ms: float | None = None,
        embed_ms: float | None = None,
        retrieval_ms: float | None = None,
    ) -> None:
        latency_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
        trace: dict[str, object] = {
            "endpoint": endpoint,
            "primary_model": self._models[0] if self._models else None,
            "model_used": model_used,
            "fallback_errors": fallback_errors,
            "latency_ms": latency_ms,
        }
        if ttft_ms is not None:
            trace["ttft_ms"] = ttft_ms
        if rewritten_query is not None:
            trace["rewritten_query"] = rewritten_query
        if rewrite_method is not None:
            trace["rewrite_method"] = rewrite_method
        if rewrite_ms is not None:
            trace["rewrite_ms"] = rewrite_ms
        if embed_ms is not None:
            trace["embed_ms"] = embed_ms
        if retrieval_ms is not None:
            trace["retrieval_ms"] = retrieval_ms
        self.last_trace = trace
        logger.info("ask_model_trace", extra=trace)

    def _rule_based_followup_rewrite(self, req: AskRequest, lang: str) -> str:
        for turn in reversed(req.history):
            tp, _ = best_topic(self._topics.all(), turn.content)
            ranked = self._fallback._rank_services(turn.content, tp)
            if ranked:
                return f"{req.question} ({ranked[0].display_name(lang)})"
            if tp is not None:
                return f"{req.question} ({tp.display_name(lang)})"
        last_user = next(
            (turn.content for turn in reversed(req.history) if turn.role == "user"),
            req.history[-1].content if req.history else "",
        )
        return f"{last_user} {req.question}".strip()

    def _rewrite_followup(self, req: AskRequest, lang: str) -> tuple[str, str]:
        """Rewrite follow-up queries into standalone search queries using history."""
        if not req.history:
            return req.question, "none"

        q_topic, _ = best_topic(self._topics.all(), req.question)
        q_ranked = self._fallback._rank_services(req.question, q_topic)
        has_direct = bool(q_ranked) or q_topic is not None
        if not _looks_like_followup(req.question, has_direct):
            return req.question, "none"

        if self._client is not None:
            hist_snippet = "\n".join(
                f"{turn.role.upper()}: {turn.content[:300]}" for turn in req.history[-4:]
            )
            rewrite_prompt = (
                "Rewrite the user's latest follow-up message into a concise standalone search question "
                "using the conversation history. Keep the same language or key service names. "
                "Output ONLY the standalone question, nothing else.\n\n"
                f"History:\n{hist_snippet}\n\nLatest question: {req.question}"
            )
            for model_name in self._models:
                try:
                    r = self._client.models.generate_content(
                        model=model_name,
                        contents=rewrite_prompt,
                        config=types.GenerateContentConfig(temperature=0.0),
                    )
                    rewritten = (r.text or "").strip().splitlines()[0].strip()
                    if rewritten:
                        return rewritten, f"gemini:{model_name}"
                except Exception as exc:
                    if _should_try_next_model(exc):
                        continue
                    break

        return self._rule_based_followup_rewrite(req, lang), "rule_based"

    def _build_refusal_response(self, lang: str, *, is_simplified: bool = False) -> AskResponse:
        service_names = ", ".join(tp.display_name(lang) for tp in self._topics.all())
        examples = [
            tp.example_questions[0]
            for tp in self._topics.all()
            if tp.example_questions
        ][:3]
        if lang == "hi":
            msg = (
                "मैं केवल इन नागरिक और दस्तावेज़ सेवाओं में मदद कर सकता हूँ: "
                f"{service_names}। कृपया इनमें से किसी विषय पर प्रश्न पूछें।"
            )
        elif lang == "mr":
            msg = (
                "मी फक्त खालील नागरी आणि कागदपत्र सेवांमध्ये मदत करू शकतो: "
                f"{service_names}. कृपया यापैकी एका विषयावर प्रश्न विचारा."
            )
        else:
            msg = (
                "I can only assist with the listed Mumbai civic and Indian document services: "
                f"{service_names}. Try asking one of the suggested questions below."
            )
        return AskResponse(
            status="unsupported_topic",
            intent="unsupported",
            answer=msg,
            topic_id=None,
            language=lang,
            sources=[],
            services=[],
            steps=[],
            follow_up_suggestions=examples,
            guide_display="none",
            is_simplified=is_simplified,
            official_channel=None,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )

    def _build_sources(
        self,
        matched_services: Sequence[Service],
        chunks: Sequence[GuideChunk],
        lang: str,
    ) -> list[Source]:
        sources: list[Source] = []
        for s in matched_services:
            guide_chunk = next(
                (
                    c
                    for c in chunks
                    if c.id.startswith("guide:")
                    and (s.id.split("_")[0] in c.id.lower() or s.id.split("_")[0] in c.title.lower())
                ),
                None,
            )
            section = guide_chunk.title if guide_chunk else s.display_name(lang)
            sources.append(
                Source(
                    title=f"{s.display_name(lang)} — {s.authority}",
                    url=s.official_url,
                    retrieved_at=(
                        datetime.combine(s.checked_on, time.min, tzinfo=timezone.utc)
                        if s.checked_on
                        else None
                    ),
                    verified=s.verified,
                    section=section,
                )
            )
        return sources

    def _build_source_corpus(
        self,
        chunks: Sequence[GuideChunk],
        matched_services: Sequence[Service],
        channel: Channel | None,
    ) -> str:
        parts = [f"{c.title}\n{c.text}\n{c.source_url}" for c in chunks]
        for s in matched_services:
            parts.extend(
                [
                    s.name,
                    s.summary,
                    s.fees,
                    s.processing_time,
                    " ".join(s.required_documents),
                    " ".join(s.steps),
                    " ".join(s.sub_services),
                    s.checked_on.isoformat() if s.checked_on else "",
                    s.official_url,
                ]
            )
        if channel:
            parts.extend([channel.name, channel.instructions, channel.url or ""])
        return "\n".join(p for p in parts if p)

    def _apply_verification(
        self,
        answer: str,
        chunks: Sequence[GuideChunk],
        matched_services: Sequence[Service],
        channel: Channel | None,
        lang: str,
    ) -> tuple[str, str | None]:
        corpus = self._build_source_corpus(chunks, matched_services, channel)
        cleaned, bad_fees, bad_other = verify_answer_numbers(answer, corpus)
        notes: list[str] = []
        if bad_fees:
            if lang == "hi":
                notes.append("असत्यापित शुल्क विवरण हटा दिया गया है; कृपया आधिकारिक पोर्टल पर शुल्क जाँचें।")
            elif lang == "mr":
                notes.append("पडताळणी न झालेले शुल्क काढून टाकले आहे; कृपया अधिकृत पोर्टलवर शुल्क तपासा.")
            else:
                notes.append("Unverified fee figure(s) were removed; please confirm fees on the official portal.")
        if bad_other:
            joined = ", ".join(bad_other[:5])
            if lang == "hi":
                notes.append(f"आंकड़े स्रोतों से सत्यापित नहीं हो सके: {joined}।")
            elif lang == "mr":
                notes.append(f"काही आकडे/तारखा स्रोतांमध्ये पडताळता आल्या नाहीत: {joined}.")
            else:
                notes.append(f"Figure(s) not matched verbatim in retrieved sources: {joined}.")
        return cleaned, (" ".join(notes) if notes else None)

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
        start_ts = _time.perf_counter()
        fallback_errors: list[dict[str, object]] = []
        lang = normalize_lang(req.language)

        if is_prompt_injection(req.question):
            resp = self._build_refusal_response(lang)
            self._record_trace(
                endpoint="/ask",
                model_used="guard_refusal",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
            )
            return resp

        if self._client is None:
            resp = await self._fallback.ask(req)
            self._record_trace(
                endpoint="/ask",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
            )
            return resp

        t_rw = _time.perf_counter()
        retrieval_query, rewrite_method = self._rewrite_followup(req, lang)
        rewrite_ms = round((_time.perf_counter() - t_rw) * 1000, 1)
        t_ret = _time.perf_counter()
        scored_chunks = self._retriever.retrieve_with_scores(retrieval_query, top_k=6)
        total_ret_ms = round((_time.perf_counter() - t_ret) * 1000, 1)
        embed_ms = float(getattr(self._retriever, "last_embed_ms", 0.0) or 0.0)
        retrieval_ms = float(getattr(self._retriever, "last_retrieve_ms", total_ret_ms) or total_ret_ms)
        chunks = [c for c, _ in scored_chunks]
        top_score = scored_chunks[0][1] if scored_chunks else 0.0

        q_topic, q_hits = best_topic(self._topics.all(), retrieval_query)
        q_ranked = self._fallback._rank_services(retrieval_query, q_topic)
        has_vectors = bool(self._retriever._vectors)
        score_threshold = self._min_retrieval_score if has_vectors else 0.27
        if (not scored_chunks) or (top_score < score_threshold and not q_ranked and q_hits == 0):
            resp = self._build_refusal_response(lang)
            self._record_trace(
                endpoint="/ask",
                model_used="retrieval_refusal",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            return resp

        history_text = "\n".join(
            f"{turn.role.upper()}: {turn.content}" for turn in req.history[-8:]
        )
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
        model_used = "rule_based"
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
                model_used = model_name
                break
            except Exception as exc:
                last_exc = exc
                err_code = _http_error_code(exc)
                fallback_errors.append(
                    {
                        "model": model_name,
                        "status_code": err_code,
                        "error": type(exc).__name__,
                    }
                )
                if _should_try_next_model(exc) and idx + 1 < len(self._models):
                    logger.warning(
                        "Gemini ask model %s failed (status=%s: %s), trying fallback model %s",
                        model_name,
                        err_code,
                        exc,
                        self._models[idx + 1],
                    )
                    continue
                break

        if data is None:
            logger.warning("Gemini ask failed, falling back to RuleBasedAskService: %s", last_exc)
            resp = await self._fallback.ask(req)
            self._record_trace(
                endpoint="/ask",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            return resp

        intent = data.get("intent")
        if intent not in ("information", "complaint", "unsupported"):
            resp = await self._fallback.ask(req)
            self._record_trace(
                endpoint="/ask",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            return resp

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

        sources = self._build_sources(matched_services, chunks, lang)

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
            resp = await self._fallback.ask(req)
            self._record_trace(
                endpoint="/ask",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            return resp

        verified_answer, verification_note = (
            self._apply_verification(answer.strip(), chunks, matched_services, channel, lang)
            if status == "answered" and intent == "information"
            else (answer.strip(), None)
        )
        if status == "unsupported_topic" and not follow_ups:
            follow_ups = [
                tp.example_questions[0]
                for tp in self._topics.all()
                if tp.example_questions
            ][:3]

        guide_display: GuideDisplay = (
            "none"
            if (not matched_services or intent != "information")
            else ("full" if _wants_full_guide(req.question) else "compact")
        )

        self._record_trace(
            endpoint="/ask",
            model_used=model_used,
            fallback_errors=fallback_errors,
            start_ts=start_ts,
            rewritten_query=retrieval_query,
            rewrite_method=rewrite_method,
            rewrite_ms=rewrite_ms,
            embed_ms=embed_ms,
            retrieval_ms=retrieval_ms,
        )
        return AskResponse(
            status=status,
            intent=intent,
            answer=verified_answer,
            topic_id=topic_id,
            language=lang,
            sources=sources,
            services=[self._to_service_info(s, lang) for s in matched_services],
            steps=steps,
            follow_up_suggestions=follow_ups,
            guide_display=guide_display,
            is_simplified=False,
            verification_note=verification_note,
            official_channel=channel,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )

    async def ask_stream(self, req: AskRequest) -> AsyncIterator[tuple[str, object]]:
        """Yield ('delta', text) chunks followed by ('meta', AskResponse)."""
        start_ts = _time.perf_counter()
        fallback_errors: list[dict[str, object]] = []
        lang = normalize_lang(req.language)

        if is_prompt_injection(req.question):
            resp = self._build_refusal_response(lang)
            ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
            yield ("delta", resp.answer or "")
            self._record_trace(
                endpoint="/ask/stream",
                model_used="guard_refusal",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
            )
            yield ("meta", resp)
            return

        if self._client is None:
            resp = await self._fallback.ask(req)
            text = resp.answer or ""
            words = text.split(" ")
            ttft_ms = None
            for i in range(0, len(words), 4):
                chunk = " ".join(words[i : i + 4])
                if i + 4 < len(words):
                    chunk += " "
                if ttft_ms is None:
                    ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
                yield ("delta", chunk)
                await asyncio.sleep(0.01)
            self._record_trace(
                endpoint="/ask/stream",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
            )
            yield ("meta", resp)
            return

        # Pre-check complaint intent so UI shows "Report & Pin on Map" button.
        complaint_topic, _ = best_topic(self._topics.all(), req.question, complaint_only=True)
        if complaint_topic and has_complaint_signal(req.question):
            resp = await self._fallback.ask(req)
            resp.is_simplified = False
            ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
            yield ("delta", resp.answer or "")
            self._record_trace(
                endpoint="/ask/stream",
                model_used="complaint_preroute",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
            )
            yield ("meta", resp)
            return

        t_rw = _time.perf_counter()
        retrieval_query, rewrite_method = self._rewrite_followup(req, lang)
        rewrite_ms = round((_time.perf_counter() - t_rw) * 1000, 1)
        t_ret = _time.perf_counter()
        scored_chunks = self._retriever.retrieve_with_scores(retrieval_query, top_k=5)
        total_ret_ms = round((_time.perf_counter() - t_ret) * 1000, 1)
        embed_ms = float(getattr(self._retriever, "last_embed_ms", 0.0) or 0.0)
        retrieval_ms = float(getattr(self._retriever, "last_retrieve_ms", total_ret_ms) or total_ret_ms)
        chunks = [c for c, _ in scored_chunks]
        top_score = scored_chunks[0][1] if scored_chunks else 0.0

        q_topic, q_hits = best_topic(self._topics.all(), retrieval_query)
        q_ranked = self._fallback._rank_services(retrieval_query, q_topic)
        has_vectors = bool(self._retriever._vectors)
        score_threshold = self._min_retrieval_score if has_vectors else 0.27
        if (not scored_chunks) or (top_score < score_threshold and not q_ranked and q_hits == 0):
            resp = self._build_refusal_response(lang)
            ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
            yield ("delta", resp.answer or "")
            self._record_trace(
                endpoint="/ask/stream",
                model_used="retrieval_refusal",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            yield ("meta", resp)
            return

        topic = q_topic
        ranked = q_ranked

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
        model_used = "rule_based"
        ttft_ms: float | None = None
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
                        if ttft_ms is None:
                            ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
                        accumulated.append(delta)
                        yield ("delta", delta)
                last_exc = None
                model_used = model_name
                break
            except Exception as exc:
                last_exc = exc
                err_code = _http_error_code(exc)
                fallback_errors.append(
                    {
                        "model": model_name,
                        "status_code": err_code,
                        "error": type(exc).__name__,
                    }
                )
                if not accumulated and _should_try_next_model(exc) and idx + 1 < len(self._models):
                    logger.warning(
                        "Gemini stream model %s failed (status=%s: %s), trying fallback model %s",
                        model_name,
                        err_code,
                        exc,
                        self._models[idx + 1],
                    )
                    continue
                break

        if last_exc is not None:
            if not accumulated:
                logger.warning("Gemini stream failed, falling back: %s", last_exc)
                resp = await self._fallback.ask(req)
                ttft_ms = round((_time.perf_counter() - start_ts) * 1000, 1)
                yield ("delta", resp.answer or "")
                self._record_trace(
                    endpoint="/ask/stream",
                    model_used="rule_based",
                    fallback_errors=fallback_errors,
                    start_ts=start_ts,
                    ttft_ms=ttft_ms,
                    rewritten_query=retrieval_query,
                    rewrite_method=rewrite_method,
                    rewrite_ms=rewrite_ms,
                    embed_ms=embed_ms,
                    retrieval_ms=retrieval_ms,
                )
                yield ("meta", resp)
                return
            logger.warning("Gemini stream interrupted after partial output: %s", last_exc)

        full_answer = "".join(accumulated).strip()
        if not full_answer:
            resp = await self._fallback.ask(req)
            ttft_ms = ttft_ms or round((_time.perf_counter() - start_ts) * 1000, 1)
            yield ("delta", resp.answer or "")
            self._record_trace(
                endpoint="/ask/stream",
                model_used="rule_based",
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            yield ("meta", resp)
            return

        if _looks_like_llm_refusal(full_answer):
            resp = self._build_refusal_response(lang)
            resp.answer = full_answer
            self._record_trace(
                endpoint="/ask/stream",
                model_used=model_used,
                fallback_errors=fallback_errors,
                start_ts=start_ts,
                ttft_ms=ttft_ms,
                rewritten_query=retrieval_query,
                rewrite_method=rewrite_method,
                rewrite_ms=rewrite_ms,
                embed_ms=embed_ms,
                retrieval_ms=retrieval_ms,
            )
            yield ("meta", resp)
            return

        topic_id = matched_services[0].topic if matched_services else (topic.id if topic else None)
        sources = self._build_sources(matched_services, chunks, lang)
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

        verified_answer, verification_note = self._apply_verification(
            full_answer, chunks, matched_services, channel, lang
        )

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
            answer=verified_answer,
            topic_id=topic_id,
            language=lang,
            sources=sources,
            services=[self._to_service_info(s, lang) for s in matched_services],
            steps=matched_services[0].steps if (guide_display == "full" and len(matched_services) == 1) else [],
            follow_up_suggestions=follow_ups,
            guide_display=guide_display,
            is_simplified=False,
            verification_note=verification_note,
            official_channel=channel,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )
        self._record_trace(
            endpoint="/ask/stream",
            model_used=model_used,
            fallback_errors=fallback_errors,
            start_ts=start_ts,
            ttft_ms=ttft_ms,
            rewritten_query=retrieval_query,
            rewrite_method=rewrite_method,
            rewrite_ms=rewrite_ms,
            embed_ms=embed_ms,
            retrieval_ms=retrieval_ms,
        )
        yield ("meta", resp)
