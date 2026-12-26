# Handoff

## Built
Register and login, check-ins, assessment, patient list and detail, history, reviews,
analytics, report intake, voice-record and model-metrics slots, seed data, tests.
Extras: edit and delete a report, ASQ quiz, optional HTTPS. Setup is in `README.md`.

## Lakshya
- Base URL `http://ROUNIT-IP:8000`; run the frontend at `http://localhost:5173`
- Register returns 201 with the same body as login. 409 means the email is taken. Password: 8+ characters
- Creating a check-in, review or assessment returns 201
- 401: show the login page. 403: wrong role. Tokens last 8 hours
- When `show_help` is true, show: "Help is available. Call Tele-MANAS 14416 (free, 24x7) or 112 in an emergency."
- `latest` can be `null`; history, reviews and voice sessions can be `[]`
- `likelihood` is `null` for `demo_rules`. Show nothing, not 0%
- A `null` marker means "not assessed", not "No"
- Extras: `PUT` and `DELETE /api/reports/{report_id}` (doctor); `POST /api/quiz/next`
  with `{"age": 24, "answers": {}}`, adding each answer under the returned question `id`

## Nishan and Kushagra
Get the URL and API key from Rounit; never commit the key. Use `curl.exe` in Windows
PowerShell. The patient must already exist (404 otherwise). Unknown fields are rejected.

### POST /api/reports

Save as `body.json`:

```json
{
  "schema_version": "1.0",
  "report_id": "R-0100",
  "generated_at": "2026-12-27T10:00:00+05:30",
  "patient": {
    "patient_id": "P-001",
    "name": "Demo Patient A",
    "age": 24,
    "sex": "F"
  },
  "assessment": {
    "method": "model",
    "risk_level": "medium",
    "likelihood": null,
    "score": 12,
    "reasons": [
      "PHQ-9 total 12",
      "Slept 4 hours",
      "Mood 2 out of 5"
    ],
    "markers": {
      "past_attempts": null,
      "coexisting_conditions": null,
      "sudden_changes": null,
      "crisis_language": null
    }
  },
  "source_record_ids": [
    "C-003"
  ]
}
```

```bash
curl -i -X POST http://ROUNIT-IP:8000/api/reports -H "X-API-Key: YOUR-KEY" -H "Content-Type: application/json" --data-binary "@body.json"
```

### POST /api/voice-records

Save as `body.json`:

```json
{
  "record_id": "V-001",
  "patient_id": "P-001",
  "recorded_at": "2026-12-27T10:00:00+05:30",
  "language": "en",
  "transcript": [
    {
      "speaker": "agent",
      "text": "How have you been sleeping?"
    },
    {
      "speaker": "patient",
      "text": "Not very well."
    }
  ],
  "markers": {}
}
```

```bash
curl -i -X POST http://ROUNIT-IP:8000/api/voice-records -H "X-API-Key: YOUR-KEY" -H "Content-Type: application/json" --data-binary "@body.json"
```

### POST /api/model-metrics

Save as `body.json`:

```json
{
  "accuracy": 0,
  "precision": 0,
  "recall": 0,
  "f1": 0,
  "confusion_matrix": [
    [
      0,
      0,
      0
    ],
    [
      0,
      0,
      0
    ],
    [
      0,
      0,
      0
    ]
  ],
  "dataset": "REPLACE with your dataset name",
  "evaluated_at": "2026-12-27T10:00:00+05:30"
}
```

```bash
curl -i -X POST http://ROUNIT-IP:8000/api/model-metrics -H "X-API-Key: YOUR-KEY" -H "Content-Type: application/json" --data-binary "@body.json"
```

The metrics example is a format only. **Send real figures from a real evaluation, never
these zeros.**

Kushagra: to replace the rule, edit `assess()` in `assessor.py` and return the same keys
with `method` set to `"model"`.

## Unfinished
- Voice agent and model are not connected
- No password reset, no lockout, HTTP by default
- Not yet run on Windows or a Mac, or tested between two laptops
