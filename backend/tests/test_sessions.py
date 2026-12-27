import json

import supabase_reader


SAMPLE_SESSION = {
    "session_id": "call_test_001",
    "started_at": "2026-12-26T14:50:12.104Z",
    "status": "completed",
    "duration_seconds": 120.5,
    "call_attributes": {"language": "en-IN", "agent_name": "Simran"},
    "metrics": {"total_turns": 4},
    "risk_report": {"severity_tier": "moderate", "risk_level_score": 0.62},
}


def test_extract_session_formats(monkeypatch):
    # 1. Flat row with session_id
    flat = supabase_reader.extract_session({**SAMPLE_SESSION, "metrics": json.dumps({"total_turns": 4})})
    assert flat["session_id"] == "call_test_001"
    assert flat["metrics"] == {"total_turns": 4}

    # 2. JSONB column `data` + row-level patient metadata
    wrapped = supabase_reader.extract_session({"id": 9, "patient_id": "P-010", "data": SAMPLE_SESSION})
    assert wrapped["session_id"] == "call_test_001"
    assert wrapped["patient_id"] == "P-010"

    # 3. `call_sessions` row having both `session_id` and `session_json` column
    call_row = {"session_id": "call_test_001", "status": "completed", "session_json": SAMPLE_SESSION}
    unwrapped = supabase_reader.extract_session(call_row)
    assert unwrapped["call_attributes"]["agent_name"] == "Simran"
    assert "session_json" not in unwrapped

    # 4. Explicit column override via SUPABASE_JSON_COLUMN
    monkeypatch.setenv("SUPABASE_JSON_COLUMN", "custom_blob")
    custom = supabase_reader.extract_session({"custom_blob": json.dumps(SAMPLE_SESSION)})
    assert custom["session_id"] == "call_test_001"


def test_sessions_endpoint_local_fallback(client, monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_KEY", raising=False)
    resp = client.get("/api/sessions")
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "local_sample"
    assert len(body["sessions"]) >= 1
    assert body["sessions"][0]["session_id"] == "call_20261226_145012_a4f91c"


def test_sessions_endpoint_supabase_mock(client, monkeypatch):
    class FakeResp:
        status_code = 200

        def raise_for_status(self):
            pass

        def json(self):
            return [{"id": 1, "patient_id": "P-099", "payload": SAMPLE_SESSION}]

    def fake_get(url, params=None, headers=None, timeout=None):
        assert url == "https://demo.supabase.co/rest/v1/va_calls"
        assert headers["apikey"] == "sb-secret"
        return FakeResp()

    monkeypatch.setenv("SUPABASE_URL", "https://demo.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "sb-secret")
    monkeypatch.setenv("SUPABASE_TABLE", "va_calls")
    monkeypatch.setattr(supabase_reader.httpx, "get", fake_get)

    resp = client.get("/api/sessions")
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "supabase"
    assert body["table"] == "va_calls"
    assert body["sessions"][0]["session_id"] == "call_test_001"
    assert body["sessions"][0]["patient_id"] == "P-099"
