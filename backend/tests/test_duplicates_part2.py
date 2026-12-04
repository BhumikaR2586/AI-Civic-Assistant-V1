from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.duplicate_detector import TrainedDuplicateDetector


def test_duplicate_detector_loads_safely_when_missing(tmp_path):
    missing = tmp_path / "missing_dup.joblib"
    det = TrainedDuplicateDetector(missing)
    assert det.is_available is False
    assert det.score_pair("pothole", "roads_potholes", "pothole", "roads_potholes", 25.0) is None

    s = Settings(
        _env_file=None,
        environment="test",
        database_url="sqlite:///:memory:",
        duplicate_detector_model=missing,
        gemini_api_key="",
    )
    app = create_app(s)
    with TestClient(app) as client:
        r = client.get("/api/v1/complaints/nearby", params={"lat": 19.0178, "lng": 72.8478})
        assert r.status_code == 200
        assert r.json()["complaints"] == []


def test_nearby_returns_similarity_score_and_ranks_best_match_first(client):
    c_pothole = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "title": "Deep pothole near Dadar TT flyover",
            "description": "Large crater near Dadar TT Circle flyover ramp slowing traffic.",
            "location_text": "Dadar TT Circle",
            "latitude": 19.0178,
            "longitude": 72.8478,
        },
    ).json()
    c_light = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "streetlights",
            "title": "Streetlight dark near Dadar TT",
            "description": "Pole light is off near Dadar TT bus bay.",
            "location_text": "Dadar TT Circle",
            "latitude": 19.0178,
            "longitude": 72.8478,
        },
    ).json()

    r = client.get(
        "/api/v1/complaints/nearby",
        params={
            "lat": 19.0180,
            "lng": 72.8480,
            "q": "Deep pothole right next to Dadar TT Circle flyover ramp",
            "radius_m": 250,
        },
    )
    assert r.status_code == 200
    items = r.json()["complaints"]
    assert len(items) == 2
    assert items[0]["id"] == c_pothole["id"]
    assert items[1]["id"] == c_light["id"]
    assert isinstance(items[0]["similarity_score"], float)
    assert isinstance(items[1]["similarity_score"], float)
    assert items[0]["similarity_score"] > items[1]["similarity_score"]
