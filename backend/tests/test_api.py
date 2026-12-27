import json
from pathlib import Path

import pytest

from assessor import assess
from seed import seed

KEY = {"X-API-Key": "test-key"}
SAMPLE = json.loads((Path(__file__).parents[2] / "samples" / "R-0003.json").read_text())
ASHA = {"name": "Test Patient", "age": 30, "sex": "O", "email": "t@demo.test",
        "password": "long-password", "consent": True}
CALM = {"mood": 4, "sleep_hours": 7, "note": "ok", "phq9": [0] * 9}
RECORD = {"record_id": "V-1", "patient_id": "P-001", "recorded_at": "2026-12-26T10:00:00+05:30",
          "language": "en", "transcript": [{"speaker": "agent", "text": "Hello"}],
          "markers": {"anything": 1}}
METRICS = {"accuracy": 0.5, "precision": 0.5, "recall": 0.5, "f1": 0.5,
           "confusion_matrix": [[1, 0, 0], [0, 1, 0], [0, 0, 1]], "dataset": "test only",
           "evaluated_at": "2026-12-26T10:00:00+05:30"}


def bearer(response):
    return {"Authorization": f"Bearer {response.json()['token']}"}


def doctor(client):
    return bearer(client.post("/api/auth/login",
                              json={"email": "doctor@demo.test", "password": "test-password"}))


def patient(client):
    return bearer(client.post("/api/auth/register", json=ASHA))


@pytest.mark.parametrize("total, ninth, level", [
    (0, 0, "low"), (9, 0, "low"), (10, 0, "medium"), (19, 0, "medium"),
    (20, 0, "high"), (24, 0, "high"), (1, 1, "high")])
def test_assessment_rule(total, ninth, level):
    rest, answers = total - ninth, []
    for _ in range(8):
        answers.append(min(3, rest))
        rest -= answers[-1]
    result = assess({"mood": 3, "sleep_hours": 7, "note": "", "phq9": answers + [ninth]})
    assert (result["risk_level"], result["score"], result["likelihood"]) == (level, total, None)


def test_register_and_login(client):
    first = client.post("/api/auth/register", json=ASHA)
    assert first.status_code == 201 and first.json()["patient_id"] == "P-004"
    assert client.post("/api/auth/register", json=ASHA).status_code == 409
    assert client.post("/api/auth/register", json={**ASHA, "consent": False}).status_code == 422
    good = {"email": "T@demo.test", "password": "long-password"}
    assert client.post("/api/auth/login", json=good).json()["role"] == "patient"
    assert client.post("/api/auth/login", json={**good, "password": "no"}).status_code == 401


DOCTOR_PATHS = ["/api/patients", "/api/patients/P-001", "/api/patients/P-001/history",
                "/api/patients/P-001/checkins", "/api/patients/P-001/reviews", "/api/analytics",
                "/api/patients/P-001/voice-sessions", "/api/model-metrics"]


@pytest.mark.parametrize("path", DOCTOR_PATHS)
def test_doctor_only(client, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers=KEY).status_code == 401
    assert client.get(path, headers=patient(client)).status_code == 403
    assert client.get(path, headers=doctor(client)).status_code == 200


def test_patient_cannot_act_as_doctor(client):
    me = patient(client)
    assert client.post("/api/patients/P-001/assess", headers=me).status_code == 403
    assert client.post("/api/patients/P-001/checkins", headers=me, json=CALM).status_code == 403
    assert client.post("/api/reports/R-0001/review", headers=me,
                       json={"note": "", "next_step": ""}).status_code == 403
    assert client.delete("/api/reports/R-0001", headers=me).status_code == 403
    assert client.get("/api/me", headers=doctor(client)).status_code == 403


def test_doctor_can_record_checkin_and_assess(client):
    doc = doctor(client)
    reg = client.post("/api/auth/register", json=ASHA)
    assert reg.status_code == 201
    pid = reg.json()["patient_id"]
    chk = client.post(f"/api/patients/{pid}/checkins", headers=doc, json={**CALM, "mood": 2, "phq9": [2] * 6 + [0] * 3})
    assert chk.status_code == 201
    rep = client.post(f"/api/patients/{pid}/assess", headers=doc)
    assert rep.status_code == 201 and rep.json()["assessment"]["risk_level"] == "medium"


def test_demo_flow(client):
    me, doc = patient(client), doctor(client)
    assert client.post("/api/patients/P-004/assess", headers=doc).status_code == 409
    saved = client.post("/api/me/checkins", headers=me, json={**CALM, "phq9": [0] * 8 + [1]})
    assert saved.status_code == 201 and saved.json()["show_help"]
    assert set(saved.json()) == {"checkin_id", "created_at", "show_help"}
    # flagged even before anyone runs an assessment
    item = next(p for p in client.get("/api/patients", headers=doc).json() if p["patient_id"] == "P-004")
    assert item["needs_review"] and item["risk_level"] is None
    report = client.post("/api/patients/P-004/assess", headers=doc)
    assert report.status_code == 201 and report.json()["assessment"]["risk_level"] == "high"
    report_id = report.json()["report_id"]
    review = client.post(f"/api/reports/{report_id}/review", headers=doc,
                         json={"note": "Spoke today", "next_step": "Follow up tomorrow"})
    assert review.status_code == 201
    items = client.get("/api/patients", headers=doc).json()
    assert items[-1]["patient_id"] == "P-004" and not items[-1]["needs_review"]
    assert client.get("/api/patients/P-004/reviews", headers=doc).json()[0]["report_id"] == report_id


def test_seed_twice_and_order(client):
    seed()
    doc = doctor(client)
    items = client.get("/api/patients", headers=doc).json()
    assert [(p["patient_id"], p["risk_level"]) for p in items] == [
        ("P-003", "high"), ("P-001", "medium"), ("P-002", "low")]
    data = client.get("/api/analytics", headers=doc).json()
    assert (data["total_patients"], data["total_assessments"]) == (3, 9)
    assert data["by_risk_level"] == {"low": 1, "medium": 1, "high": 1, "not_assessed": 0}
    assert len(data["recent"]) == 9 and len(data["mood_trend"]) == 9


def test_post_report(client):
    new = {**SAMPLE, "report_id": "R-0100"}
    assert client.post("/api/reports", json=new).status_code == 401
    assert client.post("/api/reports", json=new, headers=KEY).status_code == 201
    assert client.post("/api/reports", json=new, headers=KEY).status_code == 409
    unknown = {**new, "report_id": "R-0101", "patient": {**new["patient"], "patient_id": "P-999"}}
    assert client.post("/api/reports", json=unknown, headers=KEY).status_code == 404
    bad = {**new, "assessment": {**new["assessment"], "likelihood": 2}}
    assert client.post("/api/reports", json=bad, headers=KEY).status_code == 422


def test_voice_and_metrics(client):
    doc = doctor(client)
    assert client.get("/api/model-metrics", headers=doc).json() is None
    assert client.get("/api/patients/P-001/voice-sessions", headers=doc).json() == []
    assert client.post("/api/voice-records", json=RECORD, headers=KEY).status_code == 201
    assert client.post("/api/voice-records", json=RECORD, headers=KEY).status_code == 409
    other = {**RECORD, "record_id": "V-2", "patient_id": "P-999"}
    assert client.post("/api/voice-records", json=other, headers=KEY).status_code == 404
    assert client.get("/api/patients/P-001/voice-sessions", headers=doc).json() == [RECORD]
    assert client.post("/api/model-metrics", json=METRICS, headers=KEY).status_code == 201
    assert client.get("/api/model-metrics", headers=doc).json() == METRICS


def test_edit_delete(client):
    doc = doctor(client)
    assert client.put("/api/reports/R-0003", json=SAMPLE, headers=doc).status_code == 200
    assert client.delete("/api/reports/R-0003", headers=doc).status_code == 204
    assert client.delete("/api/reports/R-0003", headers=doc).status_code == 404


def test_cors(client):
    response = client.options("/api/patients", headers={
        "Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
