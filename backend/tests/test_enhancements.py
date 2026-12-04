from datetime import datetime, timedelta, timezone

from app.db.models import Complaint
from app.db.seed import DEMO_PASSWORD, seed_demo_data


def _login(client, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_sources_endpoint_returns_allow_list(client):
    r = client.get("/api/v1/sources")
    assert r.status_code == 200
    hosts = {s["host"] for s in r.json()["sources"]}
    assert "uidai.gov.in" in hosts
    assert "portal.mcgm.gov.in" in hosts


def test_nearby_complaints_and_upvote_escalation(client):
    c1 = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Large pothole near Dadar TT",
            "location_text": "Dadar TT Circle",
            "latitude": 19.0178,
            "longitude": 72.8478,
            "priority": "low",
        },
    ).json()

    # ~35 meters away
    nearby = client.get(
        "/api/v1/complaints/nearby",
        params={"lat": 19.0180, "lng": 72.8480, "topic_id": "roads_potholes", "radius_m": 200},
    )
    assert nearby.status_code == 200
    items = nearby.json()["complaints"]
    assert len(items) == 1
    assert items[0]["reference_no"] == c1["reference_no"]
    assert items[0]["distance_m"] < 100

    # Far away (~5km north) should not match
    far = client.get(
        "/api/v1/complaints/nearby",
        params={"lat": 19.0700, "lng": 72.8480, "radius_m": 200},
    )
    assert far.json()["complaints"] == []

    # 5 upvotes from 5 distinct clients auto-escalates priority from low to high
    latest = None
    for idx in range(5):
        r = client.post(
            f"/api/v1/complaints/{c1['id']}/upvote",
            headers={"X-Support-Client": f"voter-{idx}"},
        )
        assert r.status_code == 200
        latest = r.json()
    assert latest["upvotes"] == 5
    assert latest["priority"] == "high"
    assert any("auto-escalated" in u["note"] for u in latest["updates"])


def test_officer_sla_overdue_and_csv_export(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=False)

    created = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "drainage",
            "description": "Blocked drain near Kurla",
            "location_text": "Kurla West",
            "latitude": 19.0658,
            "longitude": 72.8794,
            "priority": "high",
        },
    ).json()

    # Backdate created_at by 36 hours so 24h high-priority SLA is overdue
    with app.state.session_factory() as db:
        row = db.get(Complaint, created["id"])
        row.created_at = datetime.now(timezone.utc) - timedelta(hours=36)
        db.commit()

    token = _login(client, "drainage.officer@civic.local")
    headers = {"Authorization": f"Bearer {token}"}

    stats = client.get("/api/v1/officer/stats", headers=headers).json()
    assert stats["overdue_sla"] == 1

    overdue = client.get("/api/v1/officer/complaints?overdue_only=true", headers=headers).json()
    assert len(overdue["complaints"]) == 1
    assert overdue["complaints"][0]["sla_overdue"] is True

    csv_resp = client.get("/api/v1/officer/complaints/export.csv", headers=headers)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    assert created["reference_no"] in csv_resp.text


def test_ask_stream_sse_emits_chunks_and_persists(client):
    r = client.post(
        "/api/v1/ask/stream",
        json={"question": "What documents are needed for Aadhaar address update?"},
    )
    assert r.status_code == 200
    assert "text/event-stream" in r.headers["content-type"]
    text = r.text
    assert "event: chunk" in text
    assert "event: meta" in text
    assert "event: done" in text
    assert "aadhaar_card" in text
