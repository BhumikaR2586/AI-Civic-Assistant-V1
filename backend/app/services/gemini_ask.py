"""Gemini RAG conversational Ask service with RuleBased fallback."""

import json
import logging
from datetime import datetime, time, timezone

from google import genai
from google.genai import types

from app.domain.channel_catalog import ChannelCatalog
from app.domain.service_catalog import Service, ServiceCatalog
from app.domain.topics import TopicRegistry
from app.messages import normalize_lang, t
from app.rag.retriever import HybridRetriever
from app.schemas.ask import AskRequest, AskResponse
from app.schemas.common import ServiceInfo, Source
from app.services.rule_based import RuleBasedAskService, to_channel

logger = logging.getLogger("app.gemini_ask")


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
    ):
        self._api_key = api_key.strip()
        self._model = model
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

        try:
            resp = self._client.models.generate_content(
                model=self._model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            data = json.loads(resp.text or "{}")
        except Exception as exc:
            logger.warning("Gemini ask failed, falling back to RuleBasedAskService: %s", exc)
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
            official_channel=channel,
            disclaimer=t(lang, "disclaimer"),
            is_mock=False,
        )
