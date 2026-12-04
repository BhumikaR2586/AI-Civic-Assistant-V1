import re

from sqlalchemy import select

from app.db.models import ComplaintUpvote


def test_track_endpoint_masks_citizen_pii(client):
    r = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Large pothole near Dadar TT Circle",
            "location_text": "Dadar TT Circle",
            "citizen_name": "Secret Citizen Name",
            "citizen_contact": "9876543210",
        },
    )
    assert r.status_code == 201
    ref = r.json()["reference_no"]

    tracked = client.get(f"/api/v1/complaints/track/{ref}")
    assert tracked.status_code == 200
    raw_text = tracked.text
    assert "Secret Citizen Name" not in raw_text
    assert "9876543210" not in raw_text
    body = tracked.json()
    assert "citizen_name" not in body
    assert "citizen_contact" not in body
    assert body["updates"][0]["actor_name"] == "Citizen"


def test_complaint_references_are_non_sequential(client):
    refs: list[str] = []
    for idx in range(3):
        r = client.post(
            "/api/v1/complaints",
            json={
                "category_id": "drainage",
                "description": f"Blocked stormwater drain near Sion Circle {idx}",
                "location_text": "Sion Circle",
            },
        )
        assert r.status_code == 201
        ref = r.json()["reference_no"]
        assert re.match(r"^MCA-\d{4}-[A-Z0-9]{6}$", ref), ref
        refs.append(ref)

    assert len(set(refs)) == 3
    assert refs != ["MCA-2026-0001", "MCA-2026-0002", "MCA-2026-0003"]


def test_upvote_blocks_duplicate_support_from_same_client(app, client):
    r = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "streetlights",
            "description": "Broken streetlight near Shivaji Park",
            "location_text": "Shivaji Park, Dadar",
            "priority": "low",
        },
    )
    assert r.status_code == 201
    cid = r.json()["id"]

    headers = {"X-Support-Client": "browser-session-abc"}
    r1 = client.post(f"/api/v1/complaints/{cid}/upvote", headers=headers)
    assert r1.status_code == 200
    assert r1.json()["upvotes"] == 1

    r2 = client.post(f"/api/v1/complaints/{cid}/upvote", headers=headers)
    assert r2.status_code == 409
    assert r2.json()["error"]["code"] == "already_supported"

    # Without X-Support-Client header, fallback IP key in complaint_upvotes also blocks repeats
    r3 = client.post(f"/api/v1/complaints/{cid}/upvote")
    assert r3.status_code == 200
    assert r3.json()["upvotes"] == 2

    r4 = client.post(f"/api/v1/complaints/{cid}/upvote")
    assert r4.status_code == 409
    assert r4.json()["error"]["code"] == "already_supported"

    with app.state.session_factory() as db:
        rows = db.scalars(
            select(ComplaintUpvote).where(ComplaintUpvote.complaint_id == cid)
        ).all()
        assert len(rows) == 2
        assert {row.voter_key for row in rows} == {"client:browser-session-abc", "ip:testclient"}
