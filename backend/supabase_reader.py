"""Simple Supabase REST reader for voice-agent session records."""
import json
import os
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parent.parent
LOCAL_SAMPLES = [
    ROOT / "samples" / "voice_sessions.json",
    ROOT / "frontend" / "src" / "data" / "sessions.json",
]
JSON_COLUMNS = ("session_json", "data", "payload", "session", "record", "record_json", "raw_json")


def _parse_json(value: Any) -> Any:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value
    return value


def extract_session(row: dict[str, Any]) -> dict[str, Any] | None:
    """Normalize a Supabase row (JSONB column like session_json or flat columns) into a session dict."""
    if not isinstance(row, dict):
        return None

    explicit_col = os.getenv("SUPABASE_JSON_COLUMN", "").strip()
    candidate = None

    if explicit_col and explicit_col in row:
        candidate = _parse_json(row[explicit_col])
    else:
        for col in JSON_COLUMNS:
            if col in row and row[col] is not None:
                parsed = _parse_json(row[col])
                if isinstance(parsed, dict):
                    candidate = parsed
                    break
        if candidate is None and row.get("session_id"):
            candidate = {k: _parse_json(v) for k, v in row.items()}

    if not isinstance(candidate, dict):
        return None

    session = dict(candidate)
    if not session.get("session_id"):
        fallback_id = row.get("session_id") or row.get("id")
        if fallback_id is not None:
            session["session_id"] = str(fallback_id)
    for meta_key in ("patient_id", "patient_name", "started_at", "ended_at", "status", "classification", "risk_level_score", "duration_seconds"):
        if session.get(meta_key) is None and row.get(meta_key) is not None:
            session[meta_key] = row[meta_key]

    return session if session.get("session_id") else None


def _local_fallback() -> list[dict[str, Any]]:
    for path in LOCAL_SAMPLES:
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            items = data if isinstance(data, list) else [data]
            return [s for s in (extract_session(item) for item in items) if s]
    return []


def fetch_sessions() -> dict[str, Any]:
    """Fetch all voice session records from Supabase, or fall back to local sample JSON."""
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_KEY", "").strip()
    table = os.getenv("SUPABASE_TABLE", "call_sessions").strip() or "call_sessions"

    if not url or not key or url.startswith("https://your-") or key.startswith("your-"):
        return {"source": "local_sample", "table": None, "sessions": _local_fallback()}

    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    endpoint = f"{url}/rest/v1/{table}"

    resp = httpx.get(endpoint, params={"select": "*", "order": "started_at.desc"}, headers=headers, timeout=10.0)
    if resp.status_code == 400:
        resp = httpx.get(endpoint, params={"select": "*"}, headers=headers, timeout=10.0)
    resp.raise_for_status()

    rows = resp.json()
    sessions = [s for s in (extract_session(r) for r in (rows if isinstance(rows, list) else [])) if s]
    return {"source": "supabase", "table": table, "sessions": sessions}
