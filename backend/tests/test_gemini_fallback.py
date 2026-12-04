import asyncio
import json
from types import SimpleNamespace
from unittest.mock import MagicMock

from google.genai import errors as genai_errors

from app.schemas.ask import AskRequest
from app.services.gemini_ask import GeminiAskService, _build_model_chain


def _make_ask_service(app, *, model="gemini-3.8-flash", fallback_models=None):
    rule_ask = app.state.ask_service._fallback
    return GeminiAskService(
        api_key="test-key",
        model=model,
        topics=app.state.topics,
        catalog=app.state.service_catalog,
        channels=app.state.channels,
        retriever=app.state.retriever,
        fallback=rule_ask,
        allow_unverified=True,
        fallback_models=fallback_models,
    )


def test_build_model_chain_deduplicates_preserving_order():
    assert _build_model_chain("gemini-3.8-flash", ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash"]) == [
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
    ]
    assert _build_model_chain("gemini-3.5-flash-lite", None) == [
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
    ]


def test_ask_falls_back_on_503_to_next_model(app):
    svc = _make_ask_service(
        app,
        model="gemini-3.8-flash",
        fallback_models=["gemini-3.5-flash-lite"],
    )
    called_models = []

    def fake_generate_content(*, model, contents, config):
        called_models.append(model)
        if model == "gemini-3.8-flash":
            raise genai_errors.ServerError(
                503,
                {"error": {"code": 503, "message": "high demand", "status": "UNAVAILABLE"}},
            )
        return SimpleNamespace(
            text=json.dumps(
                {
                    "intent": "information",
                    "status": "answered",
                    "topic_id": "pan_card",
                    "service_ids": ["pan_card"],
                    "answer": "PAN fee is Rs 107 for physical + e-PAN.",
                    "steps": ["Apply on Protean or UTIITSL."],
                    "follow_up_suggestions": ["What documents are required?"],
                }
            )
        )

    svc._client = MagicMock()
    svc._client.models.generate_content.side_effect = fake_generate_content
    svc._retriever._client = None

    resp = asyncio.run(svc.ask(AskRequest(question="What are the fees?", language="en")))
    assert called_models == ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
    assert resp.status == "answered"
    assert resp.answer == "PAN fee is Rs 107 for physical + e-PAN."


def test_ask_stream_falls_back_on_503_and_404(app):
    svc = _make_ask_service(
        app,
        model="gemini-3.8-flash",
        fallback_models=["gemini-2.5-flash", "gemini-3.5-flash-lite"],
    )
    called_models = []

    def fake_generate_content_stream(*, model, contents, config):
        called_models.append(model)
        if model == "gemini-3.8-flash":
            raise genai_errors.ServerError(
                503,
                {"error": {"code": 503, "message": "high demand", "status": "UNAVAILABLE"}},
            )
        if model == "gemini-2.5-flash":
            raise genai_errors.ClientError(
                404,
                {"error": {"code": 404, "message": "not found", "status": "NOT_FOUND"}},
            )
        return iter([SimpleNamespace(text="Physical PAN "), SimpleNamespace(text="costs Rs 107.")])

    svc._client = MagicMock()
    svc._client.models.generate_content_stream.side_effect = fake_generate_content_stream
    svc._retriever._client = None

    async def collect():
        return [item async for item in svc.ask_stream(AskRequest(question="PAN fees?", language="en"))]

    events = asyncio.run(collect())
    assert called_models == ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.5-flash-lite"]
    deltas = [payload for kind, payload in events if kind == "delta"]
    metas = [payload for kind, payload in events if kind == "meta"]
    assert "".join(deltas) == "Physical PAN costs Rs 107."
    assert len(metas) == 1
    assert metas[0].answer == "Physical PAN costs Rs 107."


def test_ask_does_not_retry_other_models_on_401(app):
    svc = _make_ask_service(
        app,
        model="gemini-3.8-flash",
        fallback_models=["gemini-3.5-flash-lite"],
    )
    called_models = []

    def fake_generate_content(*, model, contents, config):
        called_models.append(model)
        raise genai_errors.ClientError(
            401,
            {"error": {"code": 401, "message": "invalid key", "status": "UNAUTHENTICATED"}},
        )

    svc._client = MagicMock()
    svc._client.models.generate_content.side_effect = fake_generate_content
    svc._retriever._client = None

    resp = asyncio.run(svc.ask(AskRequest(question="What are the fees for a PAN card?", language="en")))
    assert called_models == ["gemini-3.8-flash"]
    assert resp.status == "answered"
    assert resp.is_simplified is True


def test_ask_stream_uses_compact_guide_and_skips_asked_followups(app):
    svc = _make_ask_service(app, model="gemini-3.5-flash-lite")
    svc._client = MagicMock()
    svc._client.models.generate_content_stream.return_value = iter(
        [SimpleNamespace(text="Physical PAN costs Rs 107.")]
    )
    svc._retriever._client = None

    async def collect(req):
        return [item async for item in svc.ask_stream(req)]

    events = asyncio.run(
        collect(AskRequest(question="What are the fees and timeline for PAN card?", language="en"))
    )
    meta = [payload for kind, payload in events if kind == "meta"][0]
    assert meta.guide_display == "compact"
    assert len(meta.services) == 1
    assert meta.steps == []
    assert all("fee" not in s.lower() for s in meta.follow_up_suggestions)
    assert any("documents" in s.lower() for s in meta.follow_up_suggestions)

    full_events = asyncio.run(
        collect(AskRequest(question="Give me the complete guide for PAN card", language="en"))
    )
    full_meta = [payload for kind, payload in full_events if kind == "meta"][0]
    assert full_meta.guide_display == "full"
    assert full_meta.steps


def test_embedding_disk_cache_reuses_unchanged_chunks(tmp_path, app):
    from app.rag.retriever import HybridRetriever

    cache_file = tmp_path / "emb_cache.json"
    calls = []

    def make_retriever():
        r = HybridRetriever(
            app.state.settings.guides_dir,
            app.state.service_catalog,
            allow_unverified=True,
            api_key="",
            embedding_model="gemini-embedding-001",
            cache_path=cache_file,
        )
        fake_client = MagicMock()

        def fake_embed(*, model, contents):
            if isinstance(contents, list):
                calls.append(len(contents))
                return SimpleNamespace(
                    embeddings=[SimpleNamespace(values=[1.0, 0.0, 0.0]) for _ in contents]
                )
            return SimpleNamespace(embeddings=[SimpleNamespace(values=[1.0, 0.0, 0.0])])

        fake_client.models.embed_content.side_effect = fake_embed
        r._client = fake_client
        return r

    r1 = make_retriever()
    stats1 = r1.warmup()
    assert stats1["embedded"] == len(r1._chunks)
    assert stats1["cached"] == 0
    assert cache_file.is_file()
    assert len(calls) == 1

    # Second instance (simulating restart) must hit disk cache with 0 embed calls
    r2 = make_retriever()
    stats2 = r2.warmup()
    assert stats2["embedded"] == 0
    assert stats2["cached"] == len(r2._chunks)
    assert len(calls) == 1


def test_model_trace_records_fallback_http_code_and_latency(app):
    svc = _make_ask_service(
        app,
        model="gemini-3.8",
        fallback_models=["gemini-3.5-flash-lite"],
    )

    def fake_gen(*, model, contents, config):
        if model == "gemini-3.8":
            raise genai_errors.ClientError(
                404,
                {"error": {"code": 404, "message": "not found", "status": "NOT_FOUND"}},
            )
        return SimpleNamespace(
            text=json.dumps(
                {
                    "intent": "information",
                    "status": "answered",
                    "topic_id": "pan_card",
                    "service_ids": ["pan_card"],
                    "answer": "PAN fee is Rs 107.",
                    "steps": [],
                    "follow_up_suggestions": [],
                }
            )
        )

    svc._client = MagicMock()
    svc._client.models.generate_content.side_effect = fake_gen
    svc._retriever._client = None

    asyncio.run(svc.ask(AskRequest(question="PAN fees?", language="en")))
    assert svc.last_trace is not None
    assert svc.last_trace["primary_model"] == "gemini-3.8"
    assert svc.last_trace["model_used"] == "gemini-3.5-flash-lite"
    assert svc.last_trace["fallback_errors"] == [
        {"model": "gemini-3.8", "status_code": 404, "error": "ClientError"}
    ]
    assert svc.last_trace["latency_ms"] >= 0.0
