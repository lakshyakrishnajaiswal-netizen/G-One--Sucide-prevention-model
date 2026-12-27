"""Create the doctor, three demo patients, their check-ins and reports. Safe to run twice."""
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

import auth
import database
from models import CheckinIn, Report

SAMPLES = Path(__file__).parent.parent / "samples"
load_dotenv(Path(__file__).parent / ".env", encoding="utf-8-sig")


def seed() -> None:
    password = os.getenv("DOCTOR_PASSWORD", "")
    if len(password) < 8 or password.startswith("change-me"):
        sys.exit("Set DOCTOR_PASSWORD (8+ characters) in .env first.")
    database.init_db()
    checkins = json.loads((SAMPLES / "checkins.json").read_text(encoding="utf-8")) if (SAMPLES / "checkins.json").exists() else []
    reports = ([(Report.model_validate_json(text), text) for text in
                (p.read_text(encoding="utf-8-sig") for p in sorted(SAMPLES.glob("R-*.json")))]
               if SAMPLES.exists() else [])

    with database.connect(write=True) as conn:
        # running again also updates the doctor's password from .env
        conn.execute(
            "INSERT INTO users (role, name, email, password_hash) "
            "VALUES ('doctor', 'Demo Doctor', 'doctor@demo.test', ?) "
            "ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash",
            (auth.hash_password(password),))
        for report, _ in reports:
            p = report.patient
            conn.execute(
                "INSERT OR IGNORE INTO users (role, name, age, sex, email, patient_id, registered_at) "
                "VALUES ('patient', ?, ?, ?, ?, ?, '2026-12-01T09:00:00+05:30')",
                (p.name, p.age, p.sex, f"{p.patient_id.lower()}@demo.test", p.patient_id))
        for row in checkins:
            if conn.execute("SELECT 1 FROM checkins WHERE checkin_id = ?", (row["checkin_id"],)).fetchone():
                continue
            data = CheckinIn.model_validate(
                {k: row[k] for k in ("mood", "sleep_hours", "note", "phq9")}).model_dump()
            database.add_checkin(conn, row["patient_id"], data, row["created_at"])
        for report, text in reports:
            if not conn.execute("SELECT 1 FROM reports WHERE report_id = ?", (report.report_id,)).fetchone():
                database.add_report(conn, report.model_dump(), text)


if __name__ == "__main__":
    seed()
    print("Seeded: doctor@demo.test, 3 patients, 9 check-ins, 9 reports.")
