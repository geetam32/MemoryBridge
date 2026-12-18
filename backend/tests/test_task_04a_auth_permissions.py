from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_memory_repository, get_patient_repository
from app.core.config import settings
from app.core.errors import AppError
from app.main import app


def _make_jwt(
    *,
    sub: str,
    email: str = "caregiver@test.local",
    expired: bool = False,
    iss: str | None = None,
    aud: str = "authenticated",
    alg: str = "HS256",
    secret: str = "test-jwt-secret-that-is-at-least-32-bytes-long",
    email_verified: bool = True,
) -> str:
    now = datetime.now(timezone.utc)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(minutes=30)
    payload = {
        "sub": sub,
        "email": email,
        "aud": aud,
        "iss": iss or settings.supabase_issuer,
        "exp": int(exp.timestamp()),
        "iat": int(now.timestamp()),
        "email_verified": email_verified,
    }
    return jwt.encode(payload, secret, algorithm=alg)


class IsolatedPatientRepo:
    def __init__(self) -> None:
        self.caregivers: dict[str, dict] = {}
        self.patients: dict[str, dict] = {}
        self.access: list[dict] = []
        self.invitations: dict[str, dict] = {}
        self.simulate_missing_inv_schema = False

    def get_caregiver_profile(self, caregiver_id: str) -> dict | None:
        return self.caregivers.get(caregiver_id)

    def update_caregiver_profile(self, caregiver_id: str, updates: dict) -> dict | None:
        prof = self.caregivers.setdefault(
            caregiver_id,
            {"id": caregiver_id, "display_name": "", "preferred_language": "en", "created_at": datetime.now(timezone.utc)},
        )
        prof.update(updates)
        return dict(prof)

    def list_access_for_caregiver(self, caregiver_id: str) -> list[dict]:
        return [dict(r) for r in self.access if r["caregiver_id"] == caregiver_id]

    def create_patient(self, *, created_by: str, display_name: str, preferred_language: str, accessibility_preferences: dict) -> dict:
        now = datetime.now(timezone.utc)
        pid = str(uuid4())
        p = {
            "id": pid,
            "display_name": display_name,
            "preferred_language": preferred_language,
            "accessibility_preferences": accessibility_preferences,
            "speech_cloud_consent": False,
            "created_by": created_by,
            "created_at": now,
            "updated_at": now,
        }
        self.patients[pid] = p
        self.access.append(
            {
                "id": str(uuid4()),
                "caregiver_id": created_by,
                "patient_id": pid,
                "role": "owner",
                "status": "active",
                "created_at": now,
                "updated_at": now,
            }
        )
        return dict(p)

    def list_patients_for_caregiver(self, caregiver_id: str) -> list[dict]:
        pids = {r["patient_id"] for r in self.access if r["caregiver_id"] == caregiver_id and r["status"] == "active"}
        return [dict(p) for pid, p in self.patients.items() if pid in pids]

    def get_patient_by_id(self, patient_id: str) -> dict | None:
        p = self.patients.get(patient_id)
        return dict(p) if p else None

    def update_patient(self, patient_id: str, updates: dict) -> dict | None:
        p = self.patients.get(patient_id)
        if not p:
            return None
        p.update(updates)
        p["updated_at"] = datetime.now(timezone.utc)
        return dict(p)

    def get_active_access(self, caregiver_id: str, patient_id: str) -> dict | None:
        for r in self.access:
            if r["caregiver_id"] == caregiver_id and r["patient_id"] == patient_id and r["status"] == "active":
                return dict(r)
        return None

    def get_access_by_id(self, access_id: str, patient_id: str) -> dict | None:
        for r in self.access:
            if r["id"] == access_id and r["patient_id"] == patient_id:
                return dict(r)
        return None

    def upsert_access(self, *, patient_id: str, caregiver_id: str, role: str) -> dict:
        now = datetime.now(timezone.utc)
        for r in self.access:
            if r["caregiver_id"] == caregiver_id and r["patient_id"] == patient_id:
                if r["role"] != "owner":
                    r["role"] = role
                r["status"] = "active"
                r["updated_at"] = now
                return dict(r)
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
        return dict(row)

    def update_access_status(self, access_id: str, status: str) -> dict | None:
        for r in self.access:
            if r["id"] == access_id:
                r["status"] = status
                r["updated_at"] = datetime.now(timezone.utc)
                return dict(r)
        return None

    def count_active_owners(self, patient_id: str) -> int:
        return sum(1 for r in self.access if r["patient_id"] == patient_id and r["role"] == "owner" and r["status"] == "active")

    # Invitations
    def create_invitation(self, payload: dict) -> dict:
        if self.simulate_missing_inv_schema:
            raise AppError(503, "INVITATIONS_SCHEMA_UNAVAILABLE", "Invitation schema is not available in the active database.")
        iid = str(uuid4())
        row = {"id": iid, "created_at": datetime.now(timezone.utc), **payload}
        self.invitations[iid] = row
        return dict(row)

    def list_invitations_for_patient(self, patient_id: str) -> list[dict]:
        return [dict(i) for i in self.invitations.values() if i["patient_id"] == patient_id]

    def get_invitation_by_id(self, invitation_id: str, patient_id: str) -> dict | None:
        i = self.invitations.get(invitation_id)
        if not i or i["patient_id"] != patient_id:
            return None
        return dict(i)

    def cancel_invitation(self, invitation_id: str, patient_id: str, cancelled_by: str, cancelled_at: str) -> dict | None:
        i = self.invitations.get(invitation_id)
        if not i or i["patient_id"] != patient_id or i["status"] != "pending":
            return None
        i["status"] = "cancelled"
        i["cancelled_by"] = cancelled_by
        i["cancelled_at"] = cancelled_at
        return dict(i)

    def list_pending_invitations_for_email(self, email: str) -> list[dict]:
        return [
            dict(i) for i in self.invitations.values()
            if i["status"] == "pending" and i["invited_email"].lower() == email.strip().lower()
        ]

    def accept_invitation_by_hash(self, *, token_hash: str, user_id: str, user_email: str) -> dict:
        if self.simulate_missing_inv_schema:
            raise AppError(503, "INVITATIONS_SCHEMA_UNAVAILABLE", "Invitation schema is not available in the active database.")
        inv = next((i for i in self.invitations.values() if i["token_hash"] == token_hash), None)
        if not inv:
            raise AppError(404, "INVITATION_NOT_FOUND", "Invitation not found.")
        if inv["status"] != "pending":
            raise AppError(409, "INVITATION_ALREADY_USED", "This invitation is no longer pending.")
        if datetime.fromisoformat(inv["expires_at"]) <= datetime.now(timezone.utc):
            inv["status"] = "expired"
            raise AppError(410, "INVITATION_EXPIRED", "This invitation has expired.")
        if inv["invited_email"].lower() != user_email.strip().lower():
            raise AppError(403, "INVITATION_EMAIL_MISMATCH", "This invitation was issued to a different email.")
        inv["status"] = "accepted"
        inv["accepted_by"] = user_id
        inv["accepted_at"] = datetime.now(timezone.utc).isoformat()
        return self.upsert_access(patient_id=inv["patient_id"], caregiver_id=user_id, role=inv["role"])


class IsolatedMemoryRepo:
    def __init__(self) -> None:
        self.memories: dict[str, dict] = {}

    def create_memory(self, **kwargs) -> dict:
        now = datetime.now(timezone.utc)
        mid = str(uuid4())
        row = {"id": mid, "approval_status": "pending_review", "created_at": now, "updated_at": now, **kwargs}
        self.memories[mid] = row
        return dict(row)

    def get_memory_by_id(self, memory_id: str, patient_id: str) -> dict | None:
        m = self.memories.get(memory_id)
        if not m or m["patient_id"] != patient_id:
            return None
        return dict(m)

    def get_memory(self, patient_id: str, memory_id: str) -> dict | None:
        return self.get_memory_by_id(memory_id, patient_id)

    def list_media_for_memories(self, memory_ids: list[str]) -> dict[str, list[dict]]:
        return {mid: [] for mid in memory_ids}

    def list_media_for_memory(self, memory_id: str, patient_id: str | None = None) -> list[dict]:
        return []

    def rpc_set_memory_approval(self, *, patient_id: str, memory_id: str, new_status: str, **_kwargs) -> dict:
        m = self.memories[memory_id]
        m["approval_status"] = new_status
        m["updated_at"] = datetime.now(timezone.utc)
        return dict(m)


@pytest.fixture()
def isolated_env(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_ALLOW_HS256_FALLBACK", True)
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "test-jwt-secret-that-is-at-least-32-bytes-long")
    p_repo = IsolatedPatientRepo()
    m_repo = IsolatedMemoryRepo()
    app.dependency_overrides[get_patient_repository] = lambda: p_repo
    app.dependency_overrides[get_memory_repository] = lambda: m_repo
    yield TestClient(app), p_repo, m_repo
    app.dependency_overrides.clear()


def test_jwt_validation_failures(isolated_env, monkeypatch):
    client, _, _ = isolated_env
    # Missing token
    assert client.get("/api/v1/me").status_code == 401
    # Expired token
    tok_exp = _make_jwt(sub="u1", expired=True)
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_exp}"}).status_code == 401
    # Wrong issuer
    tok_iss = _make_jwt(sub="u1", iss="https://evil.example.com/auth/v1")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_iss}"}).status_code == 401
    # Wrong audience
    tok_aud = _make_jwt(sub="u1", aud="anon")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_aud}"}).status_code == 401
    # Bad signature
    tok_bad = _make_jwt(sub="u1", secret="wrong-secret-that-is-also-at-least-32-bytes")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_bad}"}).status_code == 401
    # HS256 rejected when fallback disabled
    monkeypatch.setattr(settings, "SUPABASE_ALLOW_HS256_FALLBACK", False)
    tok_ok = _make_jwt(sub="u1")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_ok}"}).status_code == 401


def test_multi_patient_role_permissions_and_revocation(isolated_env):
    client, p_repo, _ = isolated_env
    cg1 = str(uuid4())
    cg2 = str(uuid4())
    tok1 = _make_jwt(sub=cg1, email="cg1@test.local")

    # Patient A: owned by cg1
    pat_a = p_repo.create_patient(created_by=cg1, display_name="Patient A", preferred_language="en", accessibility_preferences={})
    # Patient B: owned by cg2, cg1 is contributor
    pat_b = p_repo.create_patient(created_by=cg2, display_name="Patient B", preferred_language="te", accessibility_preferences={})
    b_access = p_repo.upsert_access(patient_id=pat_b["id"], caregiver_id=cg1, role="contributor")
    # Patient C: owned by cg2, cg1 has NO membership
    pat_c = p_repo.create_patient(created_by=cg2, display_name="Patient C", preferred_language="en", accessibility_preferences={})

    # 1. cg1 can contribute & publish for Patient A
    mem_a = client.post(
        "/api/v1/memories",
        headers={"Authorization": f"Bearer {tok1}"},
        json={"patient_id": pat_a["id"], "title": "Memory A"},
    )
    assert mem_a.status_code == 201
    pub_a = client.post(
        f"/api/v1/patients/{pat_a['id']}/memories/{mem_a.json()['id']}/approve",
        headers={"Authorization": f"Bearer {tok1}"},
        json={},
    )
    assert pub_a.status_code == 200

    # 2. cg1 can contribute for Patient B, but CANNOT publish for Patient B
    mem_b = client.post(
        "/api/v1/memories",
        headers={"Authorization": f"Bearer {tok1}"},
        json={"patient_id": pat_b["id"], "title": "Memory B"},
    )
    assert mem_b.status_code == 201
    pub_b = client.post(
        f"/api/v1/patients/{pat_b['id']}/memories/{mem_b.json()['id']}/approve",
        headers={"Authorization": f"Bearer {tok1}"},
        json={},
    )
    assert pub_b.status_code == 403

    # 3. cg1 CANNOT read Patient C even with C's exact ID
    read_c = client.get(f"/api/v1/patients/{pat_c['id']}", headers={"Authorization": f"Bearer {tok1}"})
    assert read_c.status_code == 404

    # 4. Revoke cg1's access to B -> next protected request for B is denied
    p_repo.update_access_status(b_access["id"], "revoked")
    read_b_after = client.get(f"/api/v1/patients/{pat_b['id']}", headers={"Authorization": f"Bearer {tok1}"})
    assert read_b_after.status_code == 404


def test_profile_states_and_role_elevation_blocked(isolated_env):
    client, p_repo, _ = isolated_env
    cg = str(uuid4())

    # Unverified email state
    tok_unver = _make_jwt(sub=cg, email="cg@test.local", email_verified=False)
    r1 = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_unver}"})
    assert r1.status_code == 200
    assert r1.json()["account_state"] == "awaiting_email_verification"

    # Incomplete profile
    tok_ver = _make_jwt(sub=cg, email="cg@test.local", email_verified=True)
    r2 = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_ver}"})
    assert r2.json()["account_state"] == "incomplete_profile"

    # Attempted role elevation via PATCH /me -> 422
    elev = client.patch(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {tok_ver}"},
        json={"display_name": "Caregiver", "role": "owner"},
    )
    assert elev.status_code == 422

    # Valid profile update with independent caregiver language (e.g. 'hi')
    upd = client.patch(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {tok_ver}"},
        json={
            "display_name": "Priya",
            "preferred_language": "hi",
            "accepted_terms_version": "1.0",
            "accepted_privacy_version": "1.0",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["preferred_language"] == "hi"
    assert upd.json()["account_state"] == "no_linked_patients"

    # Revoked access state
    pat = p_repo.create_patient(created_by=str(uuid4()), display_name="P", preferred_language="en", accessibility_preferences={})
    acc = p_repo.upsert_access(patient_id=pat["id"], caregiver_id=cg, role="contributor")
    p_repo.update_access_status(acc["id"], "revoked")
    r3 = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok_ver}"})
    assert r3.json()["account_state"] == "revoked_access"


def test_unauthorized_consent_changes_blocked(isolated_env):
    client, p_repo, _ = isolated_env
    owner_id = str(uuid4())
    co_admin_id = str(uuid4())
    pat = p_repo.create_patient(created_by=owner_id, display_name="Lakshmi", preferred_language="te", accessibility_preferences={})
    p_repo.upsert_access(patient_id=pat["id"], caregiver_id=co_admin_id, role="co_admin")

    tok_coadmin = _make_jwt(sub=co_admin_id, email="coadmin@test.local")
    res_denied = client.patch(
        f"/api/v1/patients/{pat['id']}",
        headers={"Authorization": f"Bearer {tok_coadmin}"},
        json={"speech_cloud_consent": True},
    )
    assert res_denied.status_code == 403

    tok_owner = _make_jwt(sub=owner_id, email="owner@test.local")
    res_ok = client.patch(
        f"/api/v1/patients/{pat['id']}",
        headers={"Authorization": f"Bearer {tok_owner}"},
        json={"speech_cloud_consent": True},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["speech_cloud_consent"] is True


def test_secure_invitations_lifecycle_and_guards(isolated_env):
    client, p_repo, _ = isolated_env
    owner_id = str(uuid4())
    invitee_id = str(uuid4())
    other_id = str(uuid4())
    pat = p_repo.create_patient(created_by=owner_id, display_name="Rao", preferred_language="en", accessibility_preferences={})

    tok_owner = _make_jwt(sub=owner_id, email="owner@test.local")
    tok_invitee = _make_jwt(sub=invitee_id, email="invitee@test.local")
    tok_other = _make_jwt(sub=other_id, email="other@test.local")

    # Create invitation -> stores only token_hash
    inv_res = client.post(
        f"/api/v1/patients/{pat['id']}/invitations",
        headers={"Authorization": f"Bearer {tok_owner}"},
        json={"invited_email": "invitee@test.local", "role": "care_provider", "expires_in_hours": 24},
    )
    assert inv_res.status_code == 201
    raw_token = inv_res.json()["invitation_token"]
    inv_id = inv_res.json()["id"]
    stored = p_repo.invitations[inv_id]
    assert stored["token_hash"] == hashlib.sha256(raw_token.encode()).hexdigest()
    assert "invitation_token" not in stored

    # Wrong recipient rejected
    wrong_res = client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {tok_other}"},
        json={"token": raw_token},
    )
    assert wrong_res.status_code == 403

    # Valid acceptance
    ok_res = client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {tok_invitee}"},
        json={"token": raw_token},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["role"] == "care_provider"

    # Replayed acceptance rejected, no duplicate memberships
    replay_res = client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {tok_invitee}"},
        json={"token": raw_token},
    )
    assert replay_res.status_code == 409

    # Cancelled & expired invitations
    inv2 = client.post(
        f"/api/v1/patients/{pat['id']}/invitations",
        headers={"Authorization": f"Bearer {tok_owner}"},
        json={"invited_email": "other@test.local", "role": "contributor"},
    ).json()
    cancel_res = client.post(
        f"/api/v1/patients/{pat['id']}/invitations/{inv2['id']}/cancel",
        headers={"Authorization": f"Bearer {tok_owner}"},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"
    assert client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {tok_other}"},
        json={"token": inv2["invitation_token"]},
    ).status_code == 409

    # Expired invitation
    inv3 = client.post(
        f"/api/v1/patients/{pat['id']}/invitations",
        headers={"Authorization": f"Bearer {tok_owner}"},
        json={"invited_email": "other@test.local", "role": "contributor"},
    ).json()
    p_repo.invitations[inv3["id"]]["expires_at"] = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    assert client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {tok_other}"},
        json={"token": inv3["invitation_token"]},
    ).status_code == 410

    # Unavailable schema returns 503 clearly
    p_repo.simulate_missing_inv_schema = True
    unavail = client.post(
        f"/api/v1/patients/{pat['id']}/invitations",
        headers={"Authorization": f"Bearer {tok_owner}"},
        json={"invited_email": "x@test.local", "role": "contributor"},
    )
    assert unavail.status_code == 503
