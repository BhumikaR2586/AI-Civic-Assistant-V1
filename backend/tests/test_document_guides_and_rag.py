import pytest


@pytest.mark.parametrize(
    "question,expected_service_id",
    [
        ("What documents are needed for Aadhaar address update?", "aadhaar_card"),
        ("How do I apply for a new PAN card?", "pan_card"),
        ("How to get free instant e-PAN?", "instant_epan"),
        ("What are the fees for a fresh passport?", "passport"),
        ("How do I register for a Voter ID?", "voter_id"),
        ("How do I apply for a learner driving licence?", "driving_license"),
    ],
)
def test_central_document_guides_via_ask(client, question, expected_service_id):
    r = client.post("/api/v1/ask", json={"question": question})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "answered"
    assert body["intent"] == "information"
    svc = body["services"][0]
    assert svc["id"] == expected_service_id
    assert svc["jurisdiction"] == "central"
    assert svc["required_documents"]
    assert svc["fees"]
    assert svc["steps"]
    assert body["official_channel"] is None


def test_services_catalog_api_filtering(client):
    r = client.get("/api/v1/services?jurisdiction=central")
    assert r.status_code == 200
    ids = {s["id"] for s in r.json()["services"]}
    assert {"aadhaar_card", "pan_card", "instant_epan", "passport", "voter_id", "driving_license"} <= ids

    search = client.get("/api/v1/services?q=aadhaar")
    assert search.status_code == 200
    assert any(s["id"] == "aadhaar_card" for s in search.json()["services"])

    detail = client.get("/api/v1/services/aadhaar_card")
    assert detail.status_code == 200
    assert detail.json()["required_documents"]


def test_chat_session_persistence_and_history(client):
    r1 = client.post("/api/v1/ask", json={"question": "How do I apply for a new PAN card?"})
    assert r1.status_code == 200
    sid = r1.json()["session_id"]
    assert sid

    r2 = client.post(
        "/api/v1/ask",
        json={
            "question": "How do I get a passport?",
            "session_id": sid,
            "history": [
                {"role": "user", "content": "How do I apply for a new PAN card?"},
                {"role": "assistant", "content": r1.json()["answer"]},
            ],
        },
    )
    assert r2.status_code == 200
    assert r2.json()["session_id"] == sid

    hist = client.get(f"/api/v1/ask/history/{sid}")
    assert hist.status_code == 200
    assert len(hist.json()["messages"]) == 4


def test_hybrid_retriever_finds_guides(app):
    chunks = app.state.retriever.retrieve("Tatkaal passport fee and police verification", top_k=3)
    assert chunks
    combined = " ".join(c.text for c in chunks).lower()
    assert "tatkaal" in combined
    assert "passport" in combined
