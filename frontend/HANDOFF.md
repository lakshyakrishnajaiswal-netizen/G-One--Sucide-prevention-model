# Frontend (Voice Session ID Card & Analytics)

Displays Voice Agent session JSON records (patient profile ID card + analytics) fetched from the backend's Supabase reader (`GET /api/sessions`), with local sample fallback.

## Run
    npm install
    npm run dev

Open `http://localhost:5173`.

## Configuration
- Copy `.env.example` to `.env` (`VITE_API_URL=http://127.0.0.1:8000`).
- In `backend/.env`, set `SUPABASE_URL`, `SUPABASE_KEY`, and `SUPABASE_TABLE` (default `voice_sessions`).
- Leave `SUPABASE_URL` empty to use the built-in sample (`samples/voice_sessions.json`), or click **Load JSON** in the UI to inspect any session JSON directly.
