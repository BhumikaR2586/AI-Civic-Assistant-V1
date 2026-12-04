from fastapi.testclient import TestClient

from sqlalchemy import create_engine, inspect, text

from app.config import Settings
from app.db.base import ensure_schema_columns
from app.db.seed import DEMO_PASSWORD, seed_demo_data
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


def test_ensure_schema_columns_is_idempotent():
    eng = create_engine("sqlite:///:memory:", future=True)
    with eng.begin() as conn:
        conn.execute(text("CREATE TABLE complaints (id INTEGER PRIMARY KEY, reference_no TEXT)"))
    ensure_schema_columns(eng)
    ensure_schema_columns(eng)  # second run must be a clean no-op
    cols = {c["name"] for c in inspect(eng).get_columns("complaints")}
    assert {
        "upvotes",
        "linked_to_complaint_id",
        "predicted_topic_id",
        "prediction_confidence",
        "needs_review",
    }.issubset(cols)


def test_officer_can_link_and_unlink_duplicate_complaint(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=False)

    master = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "title": "Deep pothole near Dadar TT",
            "description": "Large pothole outside Dadar TT circle.",
            "location_text": "Dadar TT",
            "latitude": 19.0178,
            "longitude": 72.8478,
        },
    ).json()
    dup = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "title": "Same Dadar TT pothole",
            "description": "Crater at Dadar TT circle ramp.",
            "location_text": "Dadar TT",
            "latitude": 19.0180,
            "longitude": 72.8480,
        },
    ).json()

    tok = client.post(
        "/api/v1/auth/login",
        json={"email": "roads.officer@civic.local", "password": DEMO_PASSWORD},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Self-link rejected
    r_self = client.post(
        f"/api/v1/officer/complaints/{dup['id']}/link-duplicate",
        json={"master_complaint_id": dup["id"]},
        headers=headers,
    )
    assert r_self.status_code == 422

    # Valid link succeeds
    r_link = client.post(
        f"/api/v1/officer/complaints/{dup['id']}/link-duplicate",
        json={"master_complaint_id": master["id"]},
        headers=headers,
    )
    assert r_link.status_code == 200
    body = r_link.json()
    assert body["linked_to_complaint_id"] == master["id"]
    assert body["linked_to_reference_no"] == master["reference_no"]
    assert any("Linked as duplicate" in u["note"] for u in body["updates"])

    # Unlink succeeds
    r_unlink = client.delete(
        f"/api/v1/officer/complaints/{dup['id']}/link-duplicate",
        headers=headers,
    )
    assert r_unlink.status_code == 200
    assert r_unlink.json()["linked_to_complaint_id"] is None
