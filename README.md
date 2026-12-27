# G-One — AI-Assisted Mental Health Screening & Voice Check-in Portal

> **Disclaimer:** This is a 3rd-semester PBL academic demo, **not** a medical device or standalone clinical diagnosis tool. If you or someone you know needs immediate support in India, call **Tele-MANAS 14416** (free, 24×7) or **112** in an emergency.

**G-One** connects a patient-friendly wellness & PHQ-9 screening portal, an empathetic conversational Voice Agent (**Simran**), a **Supabase** session store, and a **Doctor Dashboard** for clinical decision support.

---

## Live Links

- **G-One Web Portal (Vercel):** https://g-one-suicide-prevention-portal.vercel.app
- **Voice Agent — Simran (Vercel):** https://therapy-blond.vercel.app
- **GitHub Repository:** https://github.com/lakshyakrishnajaiswal-netizen/G-One--Sucide-prevention-model

---

## Test Logins & Credentials

### Doctor Account
- **Email:** `doctor@demo.test`
- **Password:** `demodoctor123`

### Patient Account
- **On the Live Vercel Site:** Click **Register as a patient** on the login page (use any email + an 8+ character password), or create a patient directly from the Doctor portal via **`+ Add Patient`**.
- **On Localhost (after running `python seed.py`):**
  - You can register any new patient, or use `patient@demo.test` / `demopatient123` if created during local testing.

---

## How Everything Works

```
┌──────────────────────────┐       Voice Call (?patient_id, ?patient_name)       ┌──────────────────────────────┐
│   G-One Patient Portal   │ ──────────────────────────────────────────────────► │   Voice Agent (Simran)       │
│  (React + Vite + Recharts)│                                                    │  Sarvam ASR/TTS + Gemini LLM │
└────────────┬─────────────┘                                                     └──────────────┬───────────────┘
             │                                                                                  │
             │ REST (/api/auth, /api/me, /api/patients, /api/sessions)                          │ Saves session_json
             ▼                                                                                  ▼
┌──────────────────────────┐        Reads call_sessions via REST API             ┌──────────────────────────────┐
│   FastAPI Backend        │ ◄────────────────────────────────────────────────── │          Supabase            │
│  (SQLite + Supabase)     │                                                     │   Table: call_sessions       │
└────────────┬─────────────┘                                                     └──────────────────────────────┘
             │
             ▼
┌──────────────────────────┐
│   Doctor Portal          │
│  • All Patient Details   │
│  • PHQ-9 Risk Scoring    │
│  • Patient-Wise Voice    │
│    Check-ins (ID Card)   │
│  • Pie & Trend Analytics │
└──────────────────────────┘
```

### 1. How the Voice Agent (**Simran**) Works
Simran (`https://therapy-blond.vercel.app`) is designed as a warm, non-judgmental **`friend_checkin`** companion (`en-IN` Indian English) that patients can launch directly from the Patient Home page, the **Assistant** page, or the Doctor's patient view:
- **Speech-to-Text (ASR):** Uses **Sarvam** (`saaras:v4`, `16000 Hz` web mic input) to transcribe patient speech accurately in `en-IN`.
- **Conversational LLM:** Uses **Gemini** (`gemini-3.1-flash-lite` / `gemini-3.5-flash-lite`) to respond empathetically without sounding robotic or clinical.
- **Text-to-Speech (TTS):** Uses **Sarvam** (`bulbul:v4-flash`, voice `simran_en_therapist`) for natural spoken replies.
- **Real-Time Turn Evaluation & Risk Report:** Evaluates each user turn (`turn_evaluations`) and generates a structured `risk_report` at the end of the call (risk score `0–1`, confidence, classification, mood & affect, conversation trajectory, signal breakdown, key evidence quotes, protective factors, and recommended follow-up).
- **Persistence:** The complete session payload is stored in **Supabase** (`call_sessions` table, `session_json` column).

### 2. Backend (`backend/`)
Built with **FastAPI** and **SQLite** (plus `httpx` for Supabase REST):
- **Authentication & Roles ([`auth.py`](backend/auth.py)):** PBKDF2-SHA256 password hashing (600,000 rounds) and bearer session tokens (8-hour expiry) separating `patient` and `doctor` roles.
- **PHQ-9 Screening & Risk Assessment ([`assessor.py`](backend/assessor.py)):** Computes `low`, `medium`, or `high` risk from check-ins (`mood`, `sleep_hours`, and 9-item PHQ-9), flagging `show_help: true` whenever item 9 > 0 or total ≥ 20.
- **Supabase Session Reader ([`supabase_reader.py`](backend/supabase_reader.py)):** `GET /api/sessions` fetches all records from Supabase `call_sessions`, unwraps `session_json` (with automatic fallback to `samples/voice_sessions.json` if Supabase env vars are unset).
- **Additional Endpoints ([`main.py`](backend/main.py)):** ASQ screening quiz (`POST /api/quiz/next`), doctor reviews, report editing/deletion with audit trail, and teammate API-key slots (`/api/reports`, `/api/voice-records`, `/api/model-metrics`).

### 3. Frontend (`frontend/`)
Built with **React 18**, **Vite**, and **Recharts**:
- **Patient UI:**
  - **Home:** 3-step onboarding guide, daily affirmation, quick action tiles, blooming check-in **Garden**, and direct **Talk to Voice Agent (Simran)** launch.
  - **Check-in:** Mood (1–5), sleep hours, personal note, and PHQ-9 questionnaire with automatic crisis helpline banner when needed.
  - **Calm:** Circular meditation timer (`1m` / `3m` / `5m`), a **Growing Tree** SVG that grows from seed to full bloom as you meditate, 10 shuffled peaceful quotes, ambient tone generator, and myth/fact quiz.
  - **Assistant:** Centered around **Simran** with clear privacy & doctor-only sharing assurances, 24×7 helpline links, and gentle reflection prompts.
  - **My History:** Mood & Sleep trend line chart + **Mood Distribution Pie Chart** + check-in log.
  - **Journal & Privacy Centre:** Local-device goals, sleep, gratitude, appointment requests, and one-click local cleanup.
- **Doctor UI:**
  - **Dashboard:** KPI summary cards, **All Patient Details** table at the top, **Risk Level Share Pie Chart**, Bar Chart, `Needs Review`, and `Recent Assessments`.
  - **Patients & Patient Detail:** Search patients, **`+ Add Patient`** with optional immediate PHQ-9 screening & risk score calculation, printable report, clinical notes/next steps, and patient-specific voice sessions.
  - **Voice Check-ins:** Patient-wise sidebar filter + clean **Patient ID Card** displaying patient name, date & time, call duration, risk score, confidence, signals, triggers, evidence quotes, and full transcript.
  - **Analytics:** All-patients risk pie chart & roster summary followed by patient-wise mood, assessment, and voice check-in analytics.

---

## Local Development Setup

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env: set API_KEY, DOCTOR_PASSWORD, and optionally SUPABASE_URL + SUPABASE_KEY
python seed.py
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Run backend tests:
```powershell
pytest tests
```

### 2. Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
# frontend/.env uses VITE_API_URL=http://127.0.0.1:8000 and VITE_VOICE_AGENT_URL=https://therapy-blond.vercel.app
npm run dev
```
Open **http://localhost:5173/**.

---

## Deployment (Vercel Services)

Configured via [`vercel.json`](vercel.json) using **Vercel Services**:
- `frontend` (`frontend/`) is served as a Vite SPA at `/*`.
- `backend` (`backend/main.py`) is served at `/api/*`.
- Required Vercel environment variables: `API_KEY`, `DOCTOR_PASSWORD`, `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_TABLE` (`call_sessions`), `SUPABASE_JSON_COLUMN` (`session_json`), `VITE_API_URL` (`/`), and `VITE_VOICE_AGENT_URL` (`https://therapy-blond.vercel.app`).
