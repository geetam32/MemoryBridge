import asyncio
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import httpx
import jwt
import pytest

from app.api.deps import get_patient_repository
from app.core.config import settings
from app.main import app


class SyncASGITestClient:
    """Lightweight sync wrapper around httpx.AsyncClient + ASGITransport."""

    def __init__(self, asgi_app) -> None:
        self._app = asgi_app

    def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _send():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=self._app), base_url="http://test"
            ) as client:
                return await client.request(method, url, **kwargs)

        return asyncio.run(_send())

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self.request("POST", url, **kwargs)

    def patch(self, url: str, **kwargs) -> httpx.Response:
        return self.request("PATCH", url, **kwargs)


class InMemoryPatientRepository:
    """In-memory repository simulating Supabase tables + on_patient_created trigger."""

    def __init__(self) -> None:
        self.caregivers: dict[str, dict] = {}
        self.patients: dict[str, dict] = {}
        self.access: list[dict] = []

    def get_caregiver_profile(self, caregiver_id: str) -> dict | None:
        return self.caregivers.get(caregiver_id)

    def create_patient(
        self,
        *,
        created_by: str,
        display_name: str,
        preferred_language: str,
        accessibility_preferences: dict,
    ) -> dict:
        now = datetime.now(timezone.utc)
        patient_id = str(uuid4())
        patient = {
            "id": patient_id,
            "display_name": display_name,
            "preferred_language": preferred_language,
            "accessibility_preferences": accessibility_preferences,
            "created_by": created_by,
            "created_at": now,
            "updated_at": now,
        }
        self.patients[patient_id] = patient
        # Simulates DB trigger on_patient_created
        self.access.append(
            {
                "id": str(uuid4()),
                "caregiver_id": created_by,
                "patient_id": patient_id,
                "role": "owner",
                "status": "active",
                "created_at": now,
                "updated_at": now,
            }
        )
        return patient

    def list_patients_for_caregiver(self, caregiver_id: str) -> list[dict]:
        allowed_ids = {
            row["patient_id"]
            for row in self.access
            if row["caregiver_id"] == caregiver_id and row["status"] == "active"
        }
        return [p for pid, p in self.patients.items() if pid in allowed_ids]

    def get_patient_by_id(self, patient_id: str) -> dict | None:
        return self.patients.get(patient_id)

    def update_patient(self, patient_id: str, updates: dict) -> dict | None:
        patient = self.patients.get(patient_id)
        if not patient:
            return None
        patient.update(updates)
        patient["updated_at"] = datetime.now(timezone.utc)
        return patient

    def get_active_access(self, caregiver_id: str, patient_id: str) -> dict | None:
        for row in self.access:
            if (
                row["caregiver_id"] == caregiver_id
                and row["patient_id"] == patient_id
                and row["status"] == "active"
            ):
                return row
        return None

    def get_access_by_id(self, access_id: str, patient_id: str) -> dict | None:
        for row in self.access:
            if row["id"] == access_id and row["patient_id"] == patient_id:
                return row
        return None

    def upsert_access(self, *, patient_id: str, caregiver_id: str, role: str) -> dict:
        now = datetime.now(timezone.utc)
        for row in self.access:
            if row["caregiver_id"] == caregiver_id and row["patient_id"] == patient_id:
                row["role"] = role
                row["status"] = "active"
                row["updated_at"] = now
                return row
        row = {
            "id": str(uuid4()),
            "caregiver_id": caregiver_id,
            "patient_id": patient_id,
            "role": role,
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
        self.access.append(row)
        return row

    def update_access_status(self, access_id: str, status: str) -> dict | None:
        for row in self.access:
            if row["id"] == access_id:
                row["status"] = status
                row["updated_at"] = datetime.now(timezone.utc)
                return row
        return None

    def count_active_owners(self, patient_id: str) -> int:
        return sum(
            1
            for row in self.access
            if row["patient_id"] == patient_id
            and row["role"] == "owner"
            and row["status"] == "active"
        )


def _make_token(sub: str, email: str, expired: bool = False) -> str:
    now = datetime.now(timezone.utc)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(minutes=30)
    return jwt.encode(
        {
            "sub": sub,
            "email": email,
            "aud": "authenticated",
            "iss": settings.supabase_issuer,
            "exp": int(exp.timestamp()),
        },
        settings.SUPABASE_JWT_SECRET,
        algorithm="HS256",
    )


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://test.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "test-hs256-secret-key-32-bytes-minimum")
    monkeypatch.setattr(settings, "SUPABASE_ALLOW_HS256_FALLBACK", True)

    repo = InMemoryPatientRepository()
    app.dependency_overrides[get_patient_repository] = lambda: repo
    yield SyncASGITestClient(app), repo
    app.dependency_overrides.clear()


def test_1_missing_token_returns_401(client):
    test_client, _ = client
    resp = test_client.get("/api/v1/patients")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHENTICATED"


def test_2_invalid_or_expired_token_returns_401(client):
    test_client, _ = client
    bad_resp = test_client.get(
        "/api/v1/patients",
        headers={"Authorization": "Bearer not-a-valid-jwt"},
    )
    assert bad_resp.status_code == 401
    assert bad_resp.json()["error"]["code"] == "UNAUTHENTICATED"

    expired_token = _make_token(str(uuid4()), "a@example.com", expired=True)
    exp_resp = test_client.get(
        "/api/v1/patients",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert exp_resp.status_code == 401
    assert exp_resp.json()["error"]["code"] == "UNAUTHENTICATED"


def test_3_caregiver_a_can_create_and_read_own_patient(client):
    test_client, _ = client
    caregiver_a = str(uuid4())
    token_a = _make_token(caregiver_a, "a@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}

    create_resp = test_client.post(
        "/api/v1/patients",
        headers=headers_a,
        json={
            "display_name": "Lakshmi Narayana",
            "preferred_language": "mixed",
            "accessibility_preferences": {"large_text": True, "high_contrast": False},
        },
    )
    assert create_resp.status_code == 201
    patient = create_resp.json()
    assert patient["display_name"] == "Lakshmi Narayana"

    list_resp = test_client.get("/api/v1/patients", headers=headers_a)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    get_resp = test_client.get(f"/api/v1/patients/{patient['id']}", headers=headers_a)
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == patient["id"]


def test_4_security_caregiver_a_cannot_access_caregiver_b_patient(client):
    test_client, _ = client
    caregiver_a = str(uuid4())
    caregiver_b = str(uuid4())
    headers_a = {"Authorization": f"Bearer {_make_token(caregiver_a, 'a@example.com')}"}
    headers_b = {"Authorization": f"Bearer {_make_token(caregiver_b, 'b@example.com')}"}

    created = test_client.post(
        "/api/v1/patients",
        headers=headers_b,
        json={"display_name": "Caregiver B Patient", "preferred_language": "en"},
    ).json()

    # Caregiver A cannot list, read, or update Caregiver B's patient (returns 404 PATIENT_NOT_FOUND)
    assert test_client.get("/api/v1/patients", headers=headers_a).json() == []
    read_resp = test_client.get(f"/api/v1/patients/{created['id']}", headers=headers_a)
    assert read_resp.status_code == 404
    assert read_resp.json()["error"]["code"] == "PATIENT_NOT_FOUND"

    patch_resp = test_client.patch(
        f"/api/v1/patients/{created['id']}",
        headers=headers_a,
        json={"display_name": "Tampered"},
    )
    assert patch_resp.status_code == 404
    assert patch_resp.json()["error"]["code"] == "PATIENT_NOT_FOUND"


def test_5_revoked_access_removes_access_immediately(client):
    test_client, _ = client
    owner_id = str(uuid4())
    family_id = str(uuid4())
    headers_owner = {"Authorization": f"Bearer {_make_token(owner_id, 'owner@example.com')}"}
    headers_family = {"Authorization": f"Bearer {_make_token(family_id, 'family@example.com')}"}

    patient = test_client.post(
        "/api/v1/patients",
        headers=headers_owner,
        json={"display_name": "Padmavathi Devi", "preferred_language": "te"},
    ).json()

    grant_resp = test_client.post(
        f"/api/v1/patients/{patient['id']}/access",
        headers=headers_owner,
        json={"caregiver_id": family_id, "role": "family"},
    )
    assert grant_resp.status_code == 201
    access_id = grant_resp.json()["id"]

    # Family caregiver can read while active
    assert test_client.get(f"/api/v1/patients/{patient['id']}", headers=headers_family).status_code == 200

    # Owner revokes access
    revoke_resp = test_client.patch(
        f"/api/v1/patients/{patient['id']}/access/{access_id}",
        headers=headers_owner,
        json={"status": "revoked"},
    )
    assert revoke_resp.status_code == 200
    assert revoke_resp.json()["status"] == "revoked"

    # Family caregiver loses access immediately
    assert test_client.get(f"/api/v1/patients/{patient['id']}", headers=headers_family).status_code == 404


def test_6_only_owner_can_add_or_revoke_access_and_last_owner_protected(client):
    test_client, repo = client
    owner_id = str(uuid4())
    family_id = str(uuid4())
    third_id = str(uuid4())
    headers_owner = {"Authorization": f"Bearer {_make_token(owner_id, 'owner@example.com')}"}
    headers_family = {"Authorization": f"Bearer {_make_token(family_id, 'family@example.com')}"}

    patient = test_client.post(
        "/api/v1/patients",
        headers=headers_owner,
        json={"display_name": "Rama Rao", "preferred_language": "en"},
    ).json()

    grant_resp = test_client.post(
        f"/api/v1/patients/{patient['id']}/access",
        headers=headers_owner,
        json={"caregiver_id": family_id, "role": "family"},
    )
    family_access_id = grant_resp.json()["id"]

    # Family member cannot add or revoke access (403 FORBIDDEN_PATIENT)
    add_by_family = test_client.post(
        f"/api/v1/patients/{patient['id']}/access",
        headers=headers_family,
        json={"caregiver_id": third_id, "role": "family"},
    )
    assert add_by_family.status_code == 403
    assert add_by_family.json()["error"]["code"] == "FORBIDDEN_PATIENT"

    revoke_by_family = test_client.patch(
        f"/api/v1/patients/{patient['id']}/access/{family_access_id}",
        headers=headers_family,
        json={"status": "revoked"},
    )
    assert revoke_by_family.status_code == 403

    # Last owner cannot be revoked
    owner_access = repo.get_active_access(owner_id, patient["id"])
    last_owner_revoke = test_client.patch(
        f"/api/v1/patients/{patient['id']}/access/{owner_access['id']}",
        headers=headers_owner,
        json={"status": "revoked"},
    )
    assert last_owner_revoke.status_code == 400
    assert last_owner_revoke.json()["error"]["code"] == "LAST_OWNER_PROTECTED"


def test_7_validation_rejects_bad_language_and_empty_name(client):
    test_client, _ = client
    headers = {"Authorization": f"Bearer {_make_token(str(uuid4()), 'a@example.com')}"}

    bad_lang = test_client.post(
        "/api/v1/patients",
        headers=headers,
        json={"display_name": "Valid Name", "preferred_language": "fr"},
    )
    assert bad_lang.status_code == 422
    assert bad_lang.json()["error"]["code"] == "VALIDATION_ERROR"

    empty_name = test_client.post(
        "/api/v1/patients",
        headers=headers,
        json={"display_name": "   ", "preferred_language": "en"},
    )
    assert empty_name.status_code == 422
    assert empty_name.json()["error"]["code"] == "VALIDATION_ERROR"
