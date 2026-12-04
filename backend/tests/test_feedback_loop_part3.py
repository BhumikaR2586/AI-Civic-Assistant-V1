from sqlalchemy import select

from app.db.models import ComplaintCorrection
from app.db.seed import DEMO_PASSWORD, seed_demo_data
from scripts.retrain_from_corrections import retrain_with_corrections


def _login(client, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_submission_records_confidence_and_low_confidence_queue(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=False)

    # Clear high-confidence complaint -> should NOT need review
    clear_c = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Deep pothole near Dadar TT Circle damaging bikes.",
            "location_text": "Dadar TT Circle",
        },
    )
    assert clear_c.status_code == 201
    c_high = clear_c.json()
    assert c_high["predicted_topic_id"] == "roads_potholes"
    assert c_high["prediction_confidence"] >= 0.45
    assert c_high["needs_review"] is False

    # Lower confidence below threshold -> flagged needs_review in officer queue
    orig_thresh = app.state.trained_classifier.confidence_threshold
    app.state.trained_classifier.confidence_threshold = 0.99
    try:
        ambig_c = client.post(
            "/api/v1/complaints",
            json={
                "category_id": "roads_potholes",
                "description": "Mixed civic problem near building gate needs inspection.",
                "location_text": "Dadar West",
            },
        )
    finally:
        app.state.trained_classifier.confidence_threshold = orig_thresh
    assert ambig_c.status_code == 201
    c_low = ambig_c.json()
    assert c_low["prediction_confidence"] < 0.99
    assert c_low["needs_review"] is True

    tok = _login(client, "roads.officer@civic.local")
    headers = {"Authorization": f"Bearer {tok}"}

    stats = client.get("/api/v1/officer/stats", headers=headers).json()
    assert stats["needs_review"] == 1

    queued = client.get("/api/v1/officer/complaints", params={"needs_review": "true"}, headers=headers).json()
    assert queued["total"] == 1
    assert queued["complaints"][0]["id"] == c_low["id"]


def test_officer_department_correction_logs_audit_and_restricts_text_snapshot(app, client):
    with app.state.session_factory() as db:
        seed_demo_data(db, app.state.topics, include_sample_complaints=False)

    created = client.post(
        "/api/v1/complaints",
        json={
            "category_id": "roads_potholes",
            "description": "Drain cover on footpath is broken and exposed near Dadar market.",
            "location_text": "Dadar Market",
        },
    ).json()
    cid = created["id"]

    # Public users MUST NOT access officer corrections text snapshots
    unauth = client.get("/api/v1/officer/corrections")
    assert unauth.status_code == 401

    tok = _login(client, "roads.officer@civic.local")
    headers = {"Authorization": f"Bearer {tok}"}
    patched = client.patch(
        f"/api/v1/officer/complaints/{cid}",
        json={"department_id": "drainage", "note": "This is a broken SWD cover, routing to SWD."},
        headers=headers,
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["department_id"] == "drainage"
    assert body["topic_id"] == "drainage"
    assert body["needs_review"] is False
    assert any("Reassigned department from roads_potholes to drainage" in u["note"] for u in body["updates"])

    # Verify DB row persisted & accessible to authenticated officer/admin
    admin_tok = _login(client, "admin@civic.local")
    corrs = client.get(
        "/api/v1/officer/corrections",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert corrs.status_code == 200
    items = corrs.json()
    assert len(items) == 1
    assert items[0]["original_department_id"] in ("roads_potholes", created["predicted_topic_id"])
    assert items[0]["corrected_department_id"] == "drainage"
    assert "Drain cover on footpath" in items[0]["text_snapshot"]

    # Track endpoint must never expose correction internals
    tracked = client.get(f"/api/v1/complaints/track/{body['reference_no']}")
    assert tracked.status_code == 200
    assert "text_snapshot" not in tracked.text


def test_retrain_from_corrections_evaluates_on_unchanged_human_test():
    res = retrain_with_corrections(
        [
            {
                "text": "Gutter lid beside walking pavement snapped near Shivaji Chowk.",
                "department_label": "drainage",
                "language": "en",
            }
        ],
        save=False,
    )
    assert res["corrections_loaded"] == 1
    assert res["held_out_test_rows"] == 53
    assert res["augmented_train_rows"] == res["base_train_rows"] + 1
    assert 0.0 <= res["before_macro_f1"] <= 1.0
    assert 0.0 <= res["after_macro_f1"] <= 1.0
    assert res["saved"] is False
