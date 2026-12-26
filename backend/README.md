# Backend

FastAPI + SQLite backend for a college demo of AI-assisted suicide-risk screening.

> **Made-up data only.** This is a class demo, not a medical tool. The assessment is a
> plain PHQ-9 rule. PHQ-9 measures depression symptoms and cannot predict suicide.

Run everything from the `backend` folder. Python 3.10 or newer.

## Windows (PowerShell)

```powershell
python -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env    # skip if you already have .env
notepad .env                   # set API_KEY and DOCTOR_PASSWORD
python seed.py
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Mac (Terminal)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env           # then edit it
python seed.py
uvicorn main:app --reload --port 8000
```

Do not copy `.venv` between computers; create it on each one.

Open http://localhost:8000/docs. Log in with `POST /api/auth/login`
(`doctor@demo.test` and your `DOCTOR_PASSWORD`), then paste the token under
**Authorize > HTTPBearer**. Tests: `pytest`. To reset, stop the server, delete `app.db`, seed again.

## Letting Lakshya's Mac connect (Windows, trusted network only)

1. `Get-NetConnectionProfile` should show `Private`. If it says `Public`, run as Administrator:
   `Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Private`
2. As Administrator:
   `New-NetFirewallRule -DisplayName "Rounit backend 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private`
3. Find your IPv4 address with `ipconfig`. On the Mac open `http://YOUR-IP:8000/docs`.

College Wi-Fi often stops laptops reaching each other; try a phone hotspot.

## Optional HTTPS

`python make_cert.py YOUR-IP`, then add `--ssl-keyfile key.pem --ssl-certfile cert.pem`
to the uvicorn command. Browsers warn about the certificate. Plain HTTP sends passwords
unencrypted, so use made-up passwords and a network you trust.

## Files

| File | What it does |
| --- | --- |
| `main.py` | Endpoints and CORS |
| `models.py` | All request and response shapes |
| `database.py` | SQLite tables and queries |
| `auth.py` | Passwords, tokens, roles |
| `assessor.py` | The assessment rule (replaceable) |
| `seed.py` | Demo doctor, patients and `../samples/` |
| `quiz.py`, `quiz_demo.py` | Extra: [ASQ](https://www.nimh.nih.gov/asq) screening quiz |
| `make_cert.py` | Extra: certificate for HTTPS |
