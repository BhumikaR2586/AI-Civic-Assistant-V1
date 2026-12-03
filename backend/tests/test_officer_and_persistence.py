from app.db.seed import DEMO_PASSWORD, seed_demo_data


def _seed(app):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=True)


def _login(client, email: str, password: str = DEMO_PASSWORD) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_submit_and_track_complaint_with_ward_detection(client):
    r = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Deep crater on the road outside station",
            "location_text": "Dadar West near station",
            "landmark": "Kabutar Khana",
            "latitude": 19.0195,
            "longitude": 72.8428,
            "priority": "high",
            "language": "en",
            "citizen_name": "Asha",
        },
    )
    assert r.status_code == 201
    body = r.json()
    ref = body["reference_no"]
    assert ref.startswith("MCA-")
    assert body["department_id"] == "roads_potholes"
    assert body["ward"].startswith("G/North")
    assert body["status"] == "submitted"
    assert len(body["updates"]) == 1

    track = client.get(f"/api/v1/complaints/track/{ref.lower()}")
    assert track.status_code == 200
    assert track.json()["reference_no"] == ref


def test_track_unknown_reference_returns_404(client):
    r = client.get("/api/v1/complaints/track/MCA-2026-9999")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


def test_officer_auth_and_department_isolation(app, client):
    _seed(app)

    assert client.get("/api/v1/officer/complaints").status_code == 401
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "roads.officer@civic.local", "password": "wrong"},
    )
    assert bad.status_code == 401

    roads_token = _login(client, "roads.officer@civic.local")
    headers = {"Authorization": f"Bearer {roads_token}"}

    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["department_id"] == "roads_potholes"

    listing = client.get("/api/v1/officer/complaints", headers=headers)
    assert listing.status_code == 200
    items = listing.json()["complaints"]
    assert len(items) >= 1
    assert all(c["department_id"] == "roads_potholes" for c in items)

    pins = client.get("/api/v1/officer/complaints/map", headers=headers)
    assert pins.status_code == 200
    assert all(p["department_id"] == "roads_potholes" for p in pins.json()["pins"])

    stats = client.get("/api/v1/officer/stats", headers=headers)
    assert stats.status_code == 200
    assert stats.json()["department_id"] == "roads_potholes"
    assert stats.json()["total"] == len(items)

    # Grab a solid_waste complaint using admin token and verify roads officer gets 403
    admin_token = _login(client, "admin@civic.local")
    waste_list = client.get(
        "/api/v1/officer/complaints?department_id=solid_waste",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()["complaints"]
    assert waste_list
    waste_id = waste_list[0]["id"]

    assert client.get(f"/api/v1/officer/complaints/{waste_id}", headers=headers).status_code == 403
    assert (
        client.patch(
            f"/api/v1/officer/complaints/{waste_id}",
            headers=headers,
            json={"status": "in_progress"},
        ).status_code
        == 403
    )


def test_officer_updates_status_and_citizen_sees_timeline(app, client):
    _seed(app)
    created = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "water_supply",
            "description": "Main pipe burst flooding lane",
            "location_text": "Marol Naka, Andheri East",
            "latitude": 19.1107,
            "longitude": 72.8825,
        },
    ).json()

    water_token = _login(client, "water.officer@civic.local")
    headers = {"Authorization": f"Bearer {water_token}"}

    patched = client.patch(
        f"/api/v1/officer/complaints/{created['id']}",
        headers=headers,
        json={"status": "resolved", "priority": "high", "note": "Valve replaced and tested."},
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["status"] == "resolved"
    assert body["priority"] == "high"
    assert body["resolved_at"] is not None
    assert "Valve replaced and tested." in body["updates"][-1]["note"]

    tracked = client.get(f"/api/v1/complaints/track/{created['reference_no']}").json()
    assert tracked["status"] == "resolved"
    assert len(tracked["updates"]) == 2
