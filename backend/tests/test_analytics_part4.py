from datetime import datetime, timedelta, timezone

from app.db.models import Complaint
from app.db.seed import DEMO_PASSWORD, seed_demo_data


def _login(client, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_analytics_requires_auth(client):
    assert client.get("/api/v1/officer/analytics").status_code == 401


def test_officer_analytics_metrics_resolution_duplicates_and_dbscan(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=False)

    # 2 close complaints at Dadar TT (should form 1 DBSCAN hotspot) + 1 far away in Andheri
    c1 = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Pothole 1 at Dadar TT Circle",
            "location_text": "Dadar TT Circle",
            "latitude": 19.0178,
            "longitude": 72.8478,
        },
    ).json()
    c2 = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Pothole 2 near Dadar TT Circle",
            "location_text": "Dadar TT Circle",
            "latitude": 19.0185,
            "longitude": 72.8482,
        },
    ).json()
    c3 = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Footpath tiles broken in Andheri West",
            "location_text": "Andheri West",
            "latitude": 19.1197,
            "longitude": 72.8464,
        },
    ).json()

    # Set explicit resolution timestamps on c1 (10h) and c3 (20h) and add another resolved (30h) -> avg 20h, median 20h
    now = datetime.now(timezone.utc)
    with app.state.session_factory() as db:
        r1 = db.get(Complaint, c1["id"])
        r3 = db.get(Complaint, c3["id"])
        assert r1 is not None and r3 is not None
        r1.status = "resolved"
        r1.created_at = now - timedelta(hours=10)
        r1.resolved_at = now
        r3.status = "resolved"
        r3.created_at = now - timedelta(hours=20)
        r3.resolved_at = now
        db.commit()

    tok = _login(client, "roads.officer@civic.local")
    headers = {"Authorization": f"Bearer {tok}"}

    # Link c2 as duplicate of c1
    r_link = client.post(
        f"/api/v1/officer/complaints/{c2['id']}/link-duplicate",
        json={"master_complaint_id": c1["id"]},
        headers=headers,
    )
    assert r_link.status_code == 200

    res = client.get("/api/v1/officer/analytics", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["total_complaints"] == 3
    assert body["includes_demo_data"] is False
    assert body["linked_duplicates_count"] == 1
    assert body["status_breakdown"]["resolved"] == 2
    assert body["status_breakdown"]["submitted"] == 1
    assert len(body["ward_counts"]) >= 1

    dept_res = body["department_resolution"][0]
    assert dept_res["department_id"] == "roads_potholes"
    assert dept_res["resolved_count"] == 2
    assert 14.9 <= dept_res["avg_hours"] <= 15.1
    assert 14.9 <= dept_res["median_hours"] <= 15.1

    # Exactly 1 DBSCAN cluster containing the 2 Dadar TT complaints (~90m apart)
    assert len(body["hotspots"]) == 1
    assert body["hotspots"][0]["count"] == 2
    assert 19.017 <= body["hotspots"][0]["center_lat"] <= 19.019


def test_analytics_labels_seeded_demo_data(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=True)

    admin_tok = _login(client, "admin@civic.local")
    body = client.get(
        "/api/v1/officer/analytics",
        headers={"Authorization": f"Bearer {admin_tok}"},
    ).json()
    assert body["includes_demo_data"] is True
    assert body["total_complaints"] == 20
