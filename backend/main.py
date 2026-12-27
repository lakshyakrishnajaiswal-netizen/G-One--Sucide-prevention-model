"""The web app: endpoints and CORS."""
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import APIKeyHeader

import assessor
import auth
import database
import quiz
import supabase_reader
from models import (Analytics, Checkin, CheckinIn, CheckinSaved, Login, ModelMetrics, Patient,
                    PatientDetail, PatientItem, QuizRequest, QuizStep, Register, Report, Review,
                    ReviewIn, Saved, Session, VoiceRecord)

# utf-8-sig also copes with the hidden marker some Windows editors add to files
load_dotenv(Path(__file__).parent / ".env", encoding="utf-8-sig")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not os.getenv("API_KEY"):
        raise RuntimeError("API_KEY is not set. Copy .env.example to .env and set it.")
    database.init_db()
    if os.getenv("VERCEL") and os.getenv("DOCTOR_PASSWORD"):
        with database.connect() as conn:
            has_users = conn.execute("SELECT 1 FROM users LIMIT 1").fetchone()
        if not has_users:
            import seed
            seed.seed()
    yield


app = FastAPI(title="Suicide-risk screening demo backend", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "X-API-Key", "Authorization"],
)

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def api_key(key: str | None = Depends(api_key_header)) -> None:
    expected = os.getenv("API_KEY", "")
    if not expected or not key or not secrets.compare_digest(key.encode(), expected.encode()):
        raise HTTPException(401, "Missing or wrong API key")


DOCTOR = [Depends(auth.doctor)]
KEY = [Depends(api_key)]


@app.exception_handler(RequestValidationError)
async def invalid_body(request: Request, exc: RequestValidationError):
    # Say where and why, without echoing the input back (it may hold a password).
    detail = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


async def raw_body(request: Request) -> str:
    return (await request.body()).decode("utf-8-sig")


def patient_or_404(patient_id: str) -> dict:
    found = database.get_patient(patient_id)
    if not found:
        raise HTTPException(404, "Patient not found")
    return found


@app.get("/")
def hello():
    return {"message": "hello"}


@app.get("/api/sessions")
def list_voice_sessions():
    try:
        return supabase_reader.fetch_sessions()
    except Exception as exc:
        raise HTTPException(502, f"Failed to read Supabase sessions: {exc}")


# ---------- auth ----------
@app.post("/api/auth/register", status_code=201, response_model=Session)
def register(body: Register):
    password_hash = auth.hash_password(body.password)
    try:
        with database.connect(write=True) as conn:
            patient_id = database.next_id(conn, "users", "patient_id", "P-", 3)
            conn.execute(
                "INSERT INTO users (role, name, age, sex, email, password_hash, patient_id, registered_at) "
                "VALUES ('patient', ?, ?, ?, ?, ?, ?, ?)",
                (body.name, body.age, body.sex, body.email.lower(), password_hash, patient_id,
                 database.now_iso()))
            user = conn.execute("SELECT * FROM users WHERE patient_id = ?", (patient_id,)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This email is already registered")
    return auth.start_session(user)


@app.post("/api/auth/login", response_model=Session)
def login(body: Login):
    return auth.login(body.email, body.password)


# ---------- patient ----------
@app.get("/api/me", response_model=Patient)
def me(user=Depends(auth.patient)):
    return database.get_patient(user["patient_id"])


@app.post("/api/me/checkins", status_code=201, response_model=CheckinSaved)
def create_checkin(body: CheckinIn, user=Depends(auth.patient)):
    created_at = database.now_iso()
    with database.connect(write=True) as conn:
        checkin_id = database.add_checkin(conn, user["patient_id"], body.model_dump(), created_at)
    return {"checkin_id": checkin_id, "created_at": created_at,
            "show_help": database.show_help(body.phq9)}


@app.get("/api/me/checkins", response_model=list[Checkin])
def my_checkins(user=Depends(auth.patient)):
    return database.checkins(user["patient_id"])


# ---------- doctor ----------
@app.get("/api/patients", dependencies=DOCTOR, response_model=list[PatientItem])
def list_patients():
    return database.patient_items()


@app.get("/api/patients/{patient_id}", dependencies=DOCTOR, response_model=PatientDetail)
def get_patient(patient_id: str):
    found = patient_or_404(patient_id)
    reports = database.history(patient_id)
    return {"patient": found, "latest": reports[0] if reports else None}


@app.get("/api/patients/{patient_id}/history", dependencies=DOCTOR, response_model=list[Report])
def get_history(patient_id: str):
    patient_or_404(patient_id)
    return database.history(patient_id)


@app.get("/api/patients/{patient_id}/checkins", dependencies=DOCTOR, response_model=list[Checkin])
def get_checkins(patient_id: str):
    patient_or_404(patient_id)
    return database.checkins(patient_id)


@app.post("/api/patients/{patient_id}/checkins", dependencies=DOCTOR, status_code=201,
          response_model=CheckinSaved)
def add_patient_checkin(patient_id: str, body: CheckinIn):
    patient_or_404(patient_id)
    created_at = database.now_iso()
    with database.connect(write=True) as conn:
        checkin_id = database.add_checkin(conn, patient_id, body.model_dump(), created_at)
    return {"checkin_id": checkin_id, "created_at": created_at,
            "show_help": database.show_help(body.phq9)}


@app.post("/api/patients/{patient_id}/assess", dependencies=DOCTOR, status_code=201,
          response_model=Report)
def assess(patient_id: str):
    found = patient_or_404(patient_id)
    checkins = database.checkins(patient_id)
    if not checkins:
        raise HTTPException(409, "This patient has no check-in yet")
    with database.connect(write=True) as conn:
        report = {
            "schema_version": "1.0",
            "report_id": database.next_id(conn, "reports", "report_id", "R-", 4),
            "generated_at": database.now_iso(),
            "patient": found,
            "assessment": assessor.assess(checkins[0]),
            "source_record_ids": [checkins[0]["checkin_id"]],
        }
        database.add_report(conn, report, json.dumps(report))
    return report


@app.post("/api/reports/{report_id}/review", dependencies=DOCTOR, status_code=201,
          response_model=Review)
def review(report_id: str, body: ReviewIn):
    patient_id = database.report_exists(report_id)
    if not patient_id:
        raise HTTPException(404, "Report not found")
    return database.add_review(report_id, patient_id, body.note, body.next_step)


@app.get("/api/patients/{patient_id}/reviews", dependencies=DOCTOR, response_model=list[Review])
def get_reviews(patient_id: str):
    patient_or_404(patient_id)
    return database.reviews(patient_id)


@app.get("/api/analytics", dependencies=DOCTOR, response_model=Analytics)
def analytics():
    items = database.patient_items()
    total, recent = database.report_totals()
    counts = {level or "not_assessed": sum(p["risk_level"] == level for p in items)
              for level in ("low", "medium", "high", None)}
    return {
        "total_patients": len(items),
        "total_assessments": total,
        "by_risk_level": counts,
        "high_risk": [p for p in items if p["risk_level"] == "high"],
        "recent": recent,
        "mood_trend": database.mood_trend(),
    }


# ---------- extras: edit and delete a report ----------
@app.put("/api/reports/{report_id}", dependencies=DOCTOR, response_model=Saved)
def edit_report(report_id: str, report: Report, raw_json: str = Depends(raw_body)):
    if report.report_id != report_id:
        raise HTTPException(422, "report_id in the body must match the address")
    patient_or_404(report.patient.patient_id)
    if not database.change_report(report_id, report.model_dump(), raw_json):
        raise HTTPException(404, "Report not found")
    return {"report_id": report_id, "status": "updated"}


@app.delete("/api/reports/{report_id}", dependencies=DOCTOR, status_code=204)
def delete_report(report_id: str):
    if not database.change_report(report_id, None):
        raise HTTPException(404, "Report not found")


# ---------- teammates (X-API-Key) ----------
@app.post("/api/reports", dependencies=KEY, status_code=201, response_model=Saved)
def create_report(report: Report, raw_json: str = Depends(raw_body)):
    patient_or_404(report.patient.patient_id)
    try:
        with database.connect() as conn:
            database.add_report(conn, report.model_dump(), raw_json)
    except sqlite3.IntegrityError:
        raise HTTPException(409, "report_id already exists")
    return {"report_id": report.report_id, "status": "saved"}


@app.post("/api/voice-records", dependencies=KEY, status_code=201)
def create_voice_record(record: VoiceRecord, raw_json: str = Depends(raw_body)):
    patient_or_404(record.patient_id)
    if not database.add_voice_record(record.model_dump(), raw_json):
        raise HTTPException(409, "record_id already exists")
    return {"record_id": record.record_id, "status": "saved"}


@app.get("/api/patients/{patient_id}/voice-sessions", dependencies=DOCTOR,
         response_model=list[VoiceRecord])
def voice_sessions(patient_id: str):
    patient_or_404(patient_id)
    return database.voice_records(patient_id)


@app.post("/api/model-metrics", dependencies=KEY, status_code=201)
def create_metrics(metrics: ModelMetrics, raw_json: str = Depends(raw_body)):
    database.add_metrics(metrics.evaluated_at, raw_json)
    return {"status": "saved"}


@app.get("/api/model-metrics", dependencies=DOCTOR, response_model=ModelMetrics | None)
def get_metrics():
    return database.latest_metrics()


# ---------- extra: ASQ screening quiz, stores nothing ----------
@app.post("/api/quiz/next", response_model=QuizStep)
def quiz_next(body: QuizRequest):
    try:
        return quiz.next_step(body.age, body.answers)
    except ValueError as error:
        raise HTTPException(422, str(error))
