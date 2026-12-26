# Frontend handoff

## Run
    npm install
    npm run dev
Open the http://localhost:5173 link. Demo logins (password demo123): doctor@demo.in, a@demo.in.

## Real backend
Copy `.env.example` to `.env`, set `VITE_API_URL`, restart. The real mode has not been tested against a backend.

## Done (second pass)
Wellness pages, Analytics, printable report, Voice sessions tab. Journal, appointment requests and feedback are saved in the browser only (no API endpoint yet).

## Earlier
Login, registration with consent, patient Home / Check-in / Get Help, doctor Dashboard / Patients / Patient page.


## For Rounit
The mock assumes /checkins, /history, /reviews return plain arrays, oldest first.

## Mock data
Stored in the browser (localStorage key `gone-db`). Delete that key to reset.
