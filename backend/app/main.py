from contextlib import asynccontextmanager
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api import ask, auth, complaints, feedback, health, meta, officer, topics
from app.config import Settings, get_settings
from app.db.base import Base, create_db_engine, create_session_factory, ensure_schema_columns
from app.db.seed import sync_departments
from app.domain.channel_catalog import load_channels
from app.domain.service_catalog import load_services
from app.domain.sources import load_sources
from app.domain.topics import load_topics
from app.errors import register_error_handlers
from app.logging_config import configure_logging
from app.rag.retriever import HybridRetriever
from app.services.complaint_classifier import TrainedComplaintClassifier
from app.services.duplicate_detector import TrainedDuplicateDetector
from app.services.gemini_ask import GeminiAskService
from app.services.gemini_complaints import GeminiComplaintAnalyzer
from app.services.rule_based import RuleBasedAskService, RuleBasedComplaintService

logger = logging.getLogger("app.request")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    # Fail fast: bad YAML raises ConfigurationError at startup.
    registry = load_topics(settings.topics_file)
    allow_list = load_sources(settings.sources_file, registry.ids())
    catalog = load_services(settings.services_file, registry.ids(), allow_list)
    channels = load_channels(settings.channels_file, registry.ids(), allow_list)

    engine = create_db_engine(settings.database_url)
    session_factory = create_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if settings.auto_create_tables:
            Base.metadata.create_all(bind=engine)
            ensure_schema_columns(engine)
            with session_factory() as db:
                sync_departments(db, registry)
        if settings.environment != "test":
            retriever.warmup()
        yield
        engine.dispose()

    app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)
    app.state.settings = settings
    app.state.topics = registry
    app.state.allow_list = allow_list
    app.state.service_catalog = catalog
    app.state.channels = channels
    app.state.db_engine = engine
    app.state.session_factory = session_factory

    rule_ask = RuleBasedAskService(
        registry, catalog, channels, settings.allow_unverified_data
    )
    retriever = HybridRetriever(
        settings.guides_dir,
        catalog,
        allow_unverified=settings.allow_unverified_data,
        api_key=settings.gemini_api_key,
        embedding_model=settings.gemini_embedding_model,
        cache_path=None if settings.environment == "test" else settings.embedding_cache_file,
    )
    app.state.retriever = retriever
    app.state.ask_service = GeminiAskService(
        settings.gemini_api_key,
        settings.gemini_model,
        registry,
        catalog,
        channels,
        retriever,
        rule_ask,
        allow_unverified=settings.allow_unverified_data,
        fallback_models=settings.gemini_fallback_model_list,
        min_retrieval_score=settings.min_retrieval_score,
    )
    rule_complaints = RuleBasedComplaintService(
        registry, channels, settings.allow_unverified_data
    )
    trained_classifier = TrainedComplaintClassifier(
        settings.complaint_classifier_model,
        settings.complaint_classifier_meta,
        default_threshold=settings.complaint_classifier_threshold,
    )
    app.state.trained_classifier = trained_classifier
    app.state.duplicate_detector = TrainedDuplicateDetector(
        settings.duplicate_detector_model,
        settings.duplicate_detector_meta,
    )
    app.state.complaint_service = GeminiComplaintAnalyzer(
        settings.gemini_api_key,
        settings.gemini_model,
        registry,
        rule_complaints,
        trained_classifier=trained_classifier,
        confidence_threshold=settings.complaint_classifier_threshold,
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request.state.request_id = uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        logger.info(
            "request",
            extra={
                "request_id": request.state.request_id,
                "method": request.method,
                "path": request.url.path,  # path only; no query string or body
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - start) * 1000, 1),
            },
        )
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-Support-Client"],
        expose_headers=["X-Request-ID"],
    )

    register_error_handlers(app)
    app.include_router(health.router)
    for r in (
        meta.router,
        topics.router,
        ask.router,
        auth.router,
        complaints.router,
        officer.router,
        feedback.router,
    ):
        app.include_router(r, prefix="/api/v1")
    return app


app = create_app()