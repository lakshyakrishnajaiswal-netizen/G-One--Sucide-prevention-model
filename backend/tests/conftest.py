import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent.parent))
import auth  # noqa: E402
from main import app  # noqa: E402
from seed import seed  # noqa: E402


@pytest.fixture
def client(tmp_path, monkeypatch):
    # A temporary seeded database and test secrets; your real ones are untouched.
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setenv("API_KEY", "test-key")
    monkeypatch.setenv("DOCTOR_PASSWORD", "test-password")
    monkeypatch.setattr(auth, "ROUNDS", 1000)  # faster tests
    seed()
    with TestClient(app) as test_client:
        yield test_client
