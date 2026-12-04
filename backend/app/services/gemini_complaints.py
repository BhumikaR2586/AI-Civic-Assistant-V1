"""Optional Gemini-assisted complaint extraction & classification.

Falls back cleanly to RuleBasedComplaintService when GEMINI_API_KEY is unset
or if the external API call fails.
"""

import json
import logging

from google import genai
from google.genai import types

from app.domain.matching import best_topic
from app.domain.topics import TopicRegistry
from app.messages import normalize_lang, t
from app.schemas.complaints import (
    AnalyzeRequest,
    AnalyzeResponse,
    ExtractedFields,
    FollowUpQuestion,
)
from app.services.complaint_classifier import TrainedComplaintClassifier
from app.services.rule_based import RuleBasedComplaintService

logger = logging.getLogger("app.gemini")


class GeminiComplaintAnalyzer:
    """Complaint analyzer cascading: trained model (if confident) -> Gemini -> keyword rules."""

    def __init__(
        self,
        api_key: str,
        model: str,
        topics: TopicRegistry,
        fallback: RuleBasedComplaintService,
        *,
        trained_classifier: TrainedComplaintClassifier | None = None,
        confidence_threshold: float = 0.45,
    ):
        self._api_key = api_key.strip()
        self._model = model
        self._topics = topics
        self._fallback = fallback
        self._trained = trained_classifier
        self._confidence_threshold = confidence_threshold
        self._client = genai.Client(api_key=self._api_key) if self._api_key else None

    async def analyze(self, req: AnalyzeRequest) -> AnalyzeResponse:
        lang = normalize_lang(req.language)

        # Keep non-complaint queries (e.g. birth certificate, Aadhaar) out of the 5-class complaint model.
        any_topic, any_hits = best_topic(self._topics.all(), req.description, complaint_only=False)
        comp_topic, comp_hits = best_topic(self._topics.all(), req.description, complaint_only=True)
        likely_non_complaint = (
            any_topic is not None and not any_topic.complaint_enabled and comp_hits == 0 and any_hits > 0
        )

        # 1) Trained offline classifier (if loaded and confident)
        if not likely_non_complaint and self._trained is not None and self._trained.is_available:
            pred = self._trained.predict(req.description)
            if pred is not None and pred.confidence >= self._confidence_threshold:
                topic = self._topics.get(pred.category_id)
                if topic is not None and topic.complaint_enabled:
                    location = (req.location or "").strip() or None
                    missing: list[str] = []
                    questions: list[FollowUpQuestion] = []
                    if location is None:
                        missing.append("location")
                        questions.append(
                            FollowUpQuestion(field="location", question=t(lang, "q_location"))
                        )
                    return AnalyzeResponse(
                        category_id=topic.id,
                        category_name=topic.display_name(lang),
                        confidence=pred.confidence,
                        classification_source="trained_model",
                        explanation_terms=pred.top_terms,
                        extracted=ExtractedFields(description=req.description, location=location),
                        missing_fields=missing,
                        follow_up_questions=questions,
                        ready_to_draft=not missing,
                        language=lang,
                        is_mock=False,
                    )

        # 2) Gemini if available, else rule-based fallback
        if self._client is None:
            return await self._fallback.analyze(req)

        complaint_topics = [tp for tp in self._topics.all() if tp.complaint_enabled]
        valid_ids = {tp.id for tp in complaint_topics}
        topic_list = "\n".join(
            f"- {tp.id}: {tp.name} ({tp.description})" for tp in complaint_topics
        )

        prompt = (
            "You classify citizen civic complaints for Mumbai (BMC).\n"
            "Available complaint categories:\n"
            f"{topic_list}\n\n"
            "Given the citizen's description and optional location field, return ONLY JSON with:\n"
            '- "category_id": one of the category IDs above, or null if not a civic complaint\n'
            '- "location": extracted street/area/locality string if present in text or provided location, else null\n'
            '- "landmark": nearby landmark if mentioned, else null\n'
            '- "priority": "high" for safety/health hazards (open manhole, major water burst, live wire, massive garbage dump), "low" for minor issues, else "medium"\n'
            '- "confidence": float 0.0 to 1.0\n\n'
            f"Description: {req.description}\n"
            f"Provided location: {req.location or ''}"
        )

        try:
            resp = self._client.models.generate_content(
                model=self._model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            data = json.loads(resp.text or "{}")
        except Exception as exc:
            logger.warning("Gemini complaint analysis failed, falling back to rules: %s", exc)
            return await self._fallback.analyze(req)

        cat_id = data.get("category_id")
        topic = self._topics.get(cat_id) if isinstance(cat_id, str) and cat_id in valid_ids else None
        location = (req.location or "").strip() or (
            data.get("location").strip() if isinstance(data.get("location"), str) and data.get("location").strip() else None
        )
        landmark = (
            data.get("landmark").strip()
            if isinstance(data.get("landmark"), str) and data.get("landmark").strip()
            else None
        )
        priority = data.get("priority") if data.get("priority") in ("low", "medium", "high") else "medium"
        try:
            confidence = max(0.0, min(1.0, float(data.get("confidence", 0.85 if topic else 0.0))))
        except (TypeError, ValueError):
            confidence = 0.85 if topic else 0.0

        missing: list[str] = []
        questions: list[FollowUpQuestion] = []
        if topic is None:
            missing.append("description")
            questions.append(FollowUpQuestion(field="description", question=t(lang, "q_description")))
        if location is None:
            missing.append("location")
            questions.append(FollowUpQuestion(field="location", question=t(lang, "q_location")))

        return AnalyzeResponse(
            category_id=topic.id if topic else None,
            category_name=topic.display_name(lang) if topic else None,
            confidence=confidence if topic else 0.0,
            classification_source="gemini" if topic else None,
            explanation_terms=[],
            extracted=ExtractedFields(
                description=req.description,
                location=location,
                landmark=landmark,
                suggested_priority=priority,
            ),
            missing_fields=missing,
            follow_up_questions=questions,
            ready_to_draft=not missing,
            language=lang,
            is_mock=False,
        )

    def __getattr__(self, name: str):
        return getattr(self._fallback, name)
