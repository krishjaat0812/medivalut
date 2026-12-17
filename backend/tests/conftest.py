import os
import shutil
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_DB = BACKEND_DIR / "tests" / "test_medivault.db"
TEST_STORAGE = BACKEND_DIR / "tests" / "_test_storage"
if TEST_DB.exists():
    TEST_DB.unlink()
if TEST_STORAGE.exists():
    shutil.rmtree(TEST_STORAGE)
TEST_STORAGE.mkdir(parents=True, exist_ok=True)

# Configure the app for tests BEFORE importing app modules.
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["STORAGE_DIR"] = str(TEST_STORAGE)
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["SECRET_KEY"] = "test-secret-key-for-medivault-tests-only"
os.environ["FERNET_KEY"] = ""
os.environ["ZKP_ENABLED"] = "true"

from fastapi.testclient import TestClient  # noqa: E402

from app.db.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

DEFAULT_PASSWORD = "TestPass@123"


@pytest.fixture(autouse=True)
def _fresh_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    # clear stored files between tests
    for child in TEST_STORAGE.iterdir():
        if child.is_file():
            child.unlink()
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_user(client):
    counter = {"n": 0}

    def _make(role: str = "patient", email: str | None = None, password: str = DEFAULT_PASSWORD):
        counter["n"] += 1
        if email is None:
            email = f"{role}{counter['n']}@example.com"
        body = {
            "email": email,
            "password": password,
            "full_name": f"Test {role.title()} {counter['n']}",
            "role": role,
        }
        if role == "doctor":
            body["license_number"] = f"TEST-LIC-{counter['n']}"
            body["specialization"] = "General Medicine"
            body["hospital"] = "Test Hospital"
        r = client.post("/auth/register", json=body)
        assert r.status_code == 201, r.text
        user = r.json()
        login = client.post("/auth/login", json={"email": email, "password": password})
        assert login.status_code == 200, login.text
        token = login.json()["access_token"]
        return {
            "id": user["id"],
            "email": email,
            "password": password,
            "role": role,
            "token": token,
            "refresh_token": login.json()["refresh_token"],
            "headers": {"Authorization": f"Bearer {token}"},
        }

    return _make


@pytest.fixture
def make_admin():
    """Create an admin directly in the DB (public registration cannot create admins)."""
    from app.core.security import hash_password
    from app.db.database import SessionLocal
    from app.db.models import User
    from app.services.audit_service import log_event

    def _make(email: str = "admin@example.com", password: str = DEFAULT_PASSWORD):
        db = SessionLocal()
        try:
            user = User(
                email=email,
                hashed_password=hash_password(password),
                full_name="Test Admin",
                role="admin",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            log_event(db, actor_user_id=user.id, action="auth.register", resource_type="user", resource_id=user.id)
            user_id = user.id
        finally:
            db.close()
        return {"id": user_id, "email": email, "password": password, "role": "admin", "headers": {}}

    return _make


SYNTHETIC_PDF = b"%PDF-1.4\n% synthetic test pdf content\n%%EOF\n"


@pytest.fixture
def upload_pdf(client):
    def _upload(token_headers: dict, *, filename: str = "report.pdf", title: str = "Test Report", category: str = "lab_report"):
        r = client.post(
            "/records/upload",
            headers=token_headers,
            data={"title": title, "category": category, "description": "synthetic test upload"},
            files={"file": (filename, SYNTHETIC_PDF, "application/pdf")},
        )
        return r

    return _upload


def approve_consent(client, patient_headers, consent_id):
    r = client.post(f"/consents/{consent_id}/approve", headers=patient_headers, json={})
    assert r.status_code == 200, r.text
    return r.json()
