import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas.complaints import AnalyzeRequest
from app.services.complaint_classifier import TrainedComplaintClassifier
from app.services.gemini_complaints import GeminiComplaintAnalyzer
from app.services.rule_based import RuleBasedComplaintService
from app.services.text_normalizer import normalize_complaint_text


def test_text_normalizer_handles_romanized_variants_and_preserves_devanagari():
    out = normalize_complaint_text("Streatlight aur potehole rastyavar khadda; आमचा रस्ता!")
    assert "streetlight" in out
    assert "pothole" in out
    assert "khadda" in out
    assert "आमचा" in out
    assert "रस्ता" in out


def test_app_starts_and_analyzes_when_model_file_missing(tmp_path):
    missing_model = tmp_path / "does_not_exist.joblib"
    loader = TrainedComplaintClassifier(missing_model)
    assert loader.is_available is False
    assert loader.predict("Big pothole near Dadar") is None

    s = Settings(
        _env_file=None,
        environment="test",
        database_url="sqlite:///:memory:",
        complaint_classifier_model=missing_model,
        gemini_api_key="",
    )
    app = create_app(s)
    with TestClient(app) as client:
        r = client.post(
            "/api/v1/complaints/analyze",
            json={"description": "Large pothole near Dadar TT", "location": "Dadar"},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["category_id"] == "roads_potholes"
        assert body["classification_source"] == "rule_based"


def test_trained_classifier_loaded_and_provides_explainability(client):
    r = client.post(
        "/api/v1/complaints/analyze",
        json={"description": "Amchya gallitla kachra ajun uchalla nahi, khup durgandhi yete.", "location": "Andheri"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["category_id"] == "solid_waste"
    assert body["classification_source"] == "trained_model"
    assert 0.0 <= body["confidence"] <= 1.0
    assert isinstance(body["explanation_terms"], list)
    assert len(body["explanation_terms"]) >= 1


def test_analyze_fallback_order_trained_then_gemini_then_rules(app):
    topics = app.state.topics
    rule_svc = RuleBasedComplaintService(topics, app.state.channels, True)
    trained = app.state.trained_classifier
    assert trained.is_available

    # 1) Trained model confident -> used before Gemini (Gemini mock should NOT be called)
    svc = GeminiComplaintAnalyzer(
        api_key="test-key",
        model="gemini-3.5-flash-lite",
        topics=topics,
        fallback=rule_svc,
        trained_classifier=trained,
        confidence_threshold=0.45,
    )
    svc._client = MagicMock()
    res1 = asyncio.run(svc.analyze(AnalyzeRequest(description="Deep pothole outside station", location="Dadar")))
    assert res1.category_id == "roads_potholes"
    assert res1.classification_source == "trained_model"
    assert svc._client.models.generate_content.call_count == 0

    # 2) Below threshold -> falls through to Gemini
    svc_strict = GeminiComplaintAnalyzer(
        api_key="test-key",
        model="gemini-3.5-flash-lite",
        topics=topics,
        fallback=rule_svc,
        trained_classifier=trained,
        confidence_threshold=0.9999,
    )
    svc_strict._client = MagicMock()
    svc_strict._client.models.generate_content.return_value = SimpleNamespace(
        text=json.dumps({"category_id": "drainage", "confidence": 0.91})
    )
    res2 = asyncio.run(svc_strict.analyze(AnalyzeRequest(description="Water pooled near gate", location="Kurla")))
    assert res2.category_id == "drainage"
    assert res2.classification_source == "gemini"
    assert svc_strict._client.models.generate_content.call_count == 1

    # 3) Gemini errors -> falls back to keyword rules
    svc_strict._client.models.generate_content.side_effect = RuntimeError("API down")
    res3 = asyncio.run(svc_strict.analyze(AnalyzeRequest(description="Drainage line blocked near road", location="Kurla")))
    assert res3.category_id == "drainage"
    assert res3.classification_source == "rule_based"
