"""SQLite storage."""
import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from models import to_utc_micros

DEFAULT_DB = Path("/tmp/app.db") if os.getenv("VERCEL") else Path(__file__).parent / "app.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, age INTEGER, sex TEXT,
    email TEXT UNIQUE NOT NULL, password_hash TEXT, patient_id TEXT UNIQUE, registered_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS checkins (
    checkin_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, created_at TEXT NOT NULL,
    created_utc INTEGER NOT NULL, mood INTEGER, sleep_hours REAL, note TEXT, phq9 TEXT);
CREATE TABLE IF NOT EXISTS reports (
    report_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, generated_utc INTEGER NOT NULL,
    report_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reviews (
    report_id TEXT NOT NULL, patient_id TEXT NOT NULL, note TEXT, next_step TEXT,
    reviewed_at TEXT NOT NULL, reviewed_utc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS report_changes (
    report_id TEXT, action TEXT, changed_at TEXT DEFAULT CURRENT_TIMESTAMP, old_json TEXT);
CREATE TABLE IF NOT EXISTS voice_records (
    record_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, recorded_utc INTEGER NOT NULL,
    record_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS model_metrics (evaluated_utc INTEGER NOT NULL, metrics_json TEXT NOT NULL);
"""


def now_iso() -> str:
    """Current time with this computer's time zone."""
    return datetime.now().astimezone().isoformat(timespec="milliseconds")


@contextmanager
def connect(write: bool = False):
    conn = sqlite3.connect(os.getenv("DB_PATH") or DEFAULT_DB, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        with conn:  # commits on success, rolls back on error
            if write:
                conn.execute("BEGIN IMMEDIATE")  # so two requests cannot take the same new ID
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def next_id(conn, table: str, column: str, prefix: str, width: int) -> str:
    values = (row[0] for row in conn.execute(f"SELECT {column} FROM {table}"))
    numbers = [int(v[len(prefix):]) for v in values
               if v and re.fullmatch(prefix + r"[0-9]{1,12}", v)]
    return f"{prefix}{max(numbers, default=0) + 1:0{width}d}"


# ---------- patients and check-ins ----------
def get_patient(patient_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT patient_id, name, age, sex FROM users WHERE patient_id = ?",
                           (patient_id,)).fetchone()
    return dict(row) if row else None


def add_checkin(conn, patient_id: str, data: dict, created_at: str) -> str:
    checkin_id = next_id(conn, "checkins", "checkin_id", "C-", 3)
    conn.execute("INSERT INTO checkins VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                 (checkin_id, patient_id, created_at, to_utc_micros(created_at), data["mood"],
                  data["sleep_hours"], data["note"], json.dumps(data["phq9"])))
    return checkin_id


def checkins(patient_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT checkin_id, created_at, mood, sleep_hours, note, phq9 FROM checkins "
            "WHERE patient_id = ? ORDER BY created_utc DESC, rowid DESC", (patient_id,)).fetchall()
    return [{**dict(row), "phq9": json.loads(row["phq9"])} for row in rows]


# ---------- reports and reviews ----------
def add_report(conn, report: dict, raw_json: str) -> None:
    conn.execute("INSERT INTO reports VALUES (?, ?, ?, ?)",
                 (report["report_id"], report["patient"]["patient_id"],
                  to_utc_micros(report["generated_at"]), raw_json))


def report_exists(report_id: str) -> str | None:
    """Return the patient_id of a report, or None."""
    with connect() as conn:
        row = conn.execute("SELECT patient_id FROM reports WHERE report_id = ?",
                           (report_id,)).fetchone()
    return row["patient_id"] if row else None


def history(patient_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT report_json FROM reports WHERE patient_id = ? "
            "ORDER BY generated_utc DESC, rowid DESC", (patient_id,)).fetchall()
    return [json.loads(row[0]) for row in rows]


def change_report(report_id: str, new: dict | None, raw_json: str = "") -> bool:
    """Edit a report (or delete it when new is None), keeping the old version."""
    with connect(write=True) as conn:
        kept = conn.execute(
            "INSERT INTO report_changes (report_id, action, old_json) "
            "SELECT report_id, ?, report_json FROM reports WHERE report_id = ?",
            ("edit" if new else "delete", report_id)).rowcount
        if not kept:
            return False
        if new:
            conn.execute("UPDATE reports SET patient_id = ?, generated_utc = ?, report_json = ? "
                         "WHERE report_id = ?",
                         (new["patient"]["patient_id"], to_utc_micros(new["generated_at"]),
                          raw_json, report_id))
        else:
            conn.execute("DELETE FROM reports WHERE report_id = ?", (report_id,))
            conn.execute("DELETE FROM reviews WHERE report_id = ?", (report_id,))
    return True


def add_review(report_id: str, patient_id: str, note: str, next_step: str) -> dict:
    reviewed_at = now_iso()
    with connect() as conn:
        conn.execute("INSERT INTO reviews VALUES (?, ?, ?, ?, ?, ?)",
                     (report_id, patient_id, note, next_step, reviewed_at,
                      to_utc_micros(reviewed_at)))
    return {"report_id": report_id, "note": note, "next_step": next_step, "reviewed_at": reviewed_at}


def reviews(patient_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT report_id, note, next_step, reviewed_at FROM reviews WHERE patient_id = ? "
            "ORDER BY reviewed_utc DESC, rowid DESC", (patient_id,)).fetchall()
    return [dict(row) for row in rows]


# ---------- doctor overview ----------
def patient_items() -> list[dict]:
    """Every patient, in the order the doctor should look at them."""
    ranked = []
    with connect() as conn:
        patients = conn.execute("SELECT patient_id, name, age, sex, registered_at FROM users "
                                "WHERE role = 'patient'").fetchall()
        for p in patients:
            pid = p["patient_id"]
            report = conn.execute(
                "SELECT report_id, generated_utc, report_json FROM reports WHERE patient_id = ? "
                "ORDER BY generated_utc DESC, rowid DESC LIMIT 1", (pid,)).fetchone()
            last_review = conn.execute(
                "SELECT MAX(reviewed_utc) FROM reviews WHERE patient_id = ?", (pid,)).fetchone()[0]
            unreviewed = report is not None and conn.execute(
                "SELECT 1 FROM reviews WHERE report_id = ?", (report["report_id"],)).fetchone() is None
            waiting_help = False
            for c in conn.execute("SELECT created_utc, phq9 FROM checkins WHERE patient_id = ?", (pid,)):
                if last_review is None or c["created_utc"] > last_review:
                    answers = json.loads(c["phq9"])
                    waiting_help = waiting_help or show_help(answers)
            last_checkin = conn.execute(
                "SELECT MAX(created_utc) FROM checkins WHERE patient_id = ?", (pid,)).fetchone()[0]

            data = json.loads(report["report_json"]) if report else None
            level = data["assessment"]["risk_level"] if data else None
            item = {
                "patient_id": pid, "name": p["name"], "age": p["age"], "sex": p["sex"],
                "risk_level": level,
                "likelihood": data["assessment"]["likelihood"] if data else None,
                "generated_at": data["generated_at"] if data else None,
                "needs_review": bool(unreviewed or waiting_help),
            }
            newest = (report["generated_utc"] if report
                      else last_checkin or to_utc_micros(p["registered_at"]))
            rank = {"high": 0, "medium": 1, "low": 2, None: 3}[level]
            ranked.append(((not item["needs_review"], rank, -newest, pid), item))
    return [item for _, item in sorted(ranked, key=lambda pair: pair[0])]


def show_help(phq9: list[int]) -> bool:
    return phq9[8] > 0 or sum(phq9) >= 20


def report_totals() -> tuple[int, list[dict]]:
    with connect() as conn:
        total = conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
        rows = conn.execute("SELECT report_json FROM reports "
                            "ORDER BY generated_utc DESC, rowid DESC LIMIT 10").fetchall()
    return total, [json.loads(row[0]) for row in rows]


def mood_trend() -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT substr(created_at, 1, 10) AS date, ROUND(AVG(mood), 2) AS average_mood "
            "FROM checkins GROUP BY date ORDER BY date").fetchall()
    return [dict(row) for row in rows]


# ---------- teammate slots ----------
def add_voice_record(record: dict, raw_json: str) -> bool:
    try:
        with connect() as conn:
            conn.execute("INSERT INTO voice_records VALUES (?, ?, ?, ?)",
                         (record["record_id"], record["patient_id"],
                          to_utc_micros(record["recorded_at"]), raw_json))
    except sqlite3.IntegrityError:
        return False
    return True


def voice_records(patient_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute("SELECT record_json FROM voice_records WHERE patient_id = ? "
                            "ORDER BY recorded_utc DESC, rowid DESC", (patient_id,)).fetchall()
    return [json.loads(row[0]) for row in rows]


def add_metrics(evaluated_at: str, raw_json: str) -> None:
    with connect() as conn:
        conn.execute("INSERT INTO model_metrics VALUES (?, ?)",
                     (to_utc_micros(evaluated_at), raw_json))


def latest_metrics() -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT metrics_json FROM model_metrics "
                           "ORDER BY evaluated_utc DESC, rowid DESC LIMIT 1").fetchone()
    return json.loads(row[0]) if row else None
