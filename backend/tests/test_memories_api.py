import asyncio
from datetime import datetime, timedelta, timezone
from io import BytesIO
import threading
from uuid import uuid4
from unittest.mock import Mock

import httpx
import jwt
from PIL import Image
import pytest

from app.api.deps import get_memory_repository, get_patient_repository
from app.core.config import settings
from app.main import app


class SyncASGITestClient:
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

    def delete(self, url: str, **kwargs) -> httpx.Response:
        return self.request("DELETE", url, **kwargs)


def _make_png_bytes(size: tuple[int, int] = (80, 60)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", size, color=(80, 140, 200)).save(buf, format="PNG")
    return buf.getvalue()


def _make_token(sub: str, email: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=30)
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


class InMemoryPatientRepo:
    def __init__(self) -> None:
        self.caregivers: dict[str, dict] = {}
        self.access: list[dict] = []

    def grant(self, caregiver_id: str, patient_id: str, role: str = "owner", display_name: str = "") -> None:
        self.caregivers[caregiver_id] = {"id": caregiver_id, "display_name": display_name}
        self.access.append({
            "id": str(uuid4()),
            "caregiver_id": caregiver_id,
            "patient_id": patient_id,
            "role": role,
            "status": "active",
        })

    def get_caregiver_profile(self, caregiver_id: str) -> dict | None:
        return self.caregivers.get(caregiver_id)

    def get_active_access(self, caregiver_id: str, patient_id: str) -> dict | None:
        for row in self.access:
            if (
                row["caregiver_id"] == caregiver_id
                and row["patient_id"] == patient_id
                and row["status"] == "active"
            ):
                return row
        return None


class InMemoryMemoryApiRepo:
    def __init__(self, patient_repo: InMemoryPatientRepo) -> None:
        self._lock = threading.Lock()
        self.patient_repo = patient_repo
        self.memories: dict[str, dict] = {}
        self.media: dict[str, dict] = {}
        self.suggestions: dict[str, dict] = {}
        self.audit_logs: list[dict] = []
        self.collections: dict[str, dict] = {}
        self.collection_items: list[dict] = []
        self.storage: dict[tuple[str, str], bytes] = {}
        self.fail_rpc: bool = False
        self.fail_delete_storage: bool = False

    def create_memory(self, **kwargs) -> dict:
        now = datetime.now(timezone.utc)
        mem_id = str(uuid4())
        row = {
            "id": mem_id,
            **kwargs,
            "approval_status": "pending_review",
            "approved_by": None,
            "approved_at": None,
            "created_at": now,
            "updated_at": now,
        }
        self.memories[mem_id] = row
        return row

    def list_memories_for_patient(self, patient_id: str, *, category=None, approval_status=None) -> list[dict]:
        rows = [m for m in self.memories.values() if m["patient_id"] == patient_id]
        if category is not None:
            rows = [m for m in rows if m["category"] == category]
        if approval_status is not None:
            rows = [m for m in rows if m["approval_status"] == approval_status]
        return rows

    def get_memory_by_id(self, memory_id: str, patient_id: str) -> dict | None:
        m = self.memories.get(memory_id)
        return m if m and m["patient_id"] == patient_id else None

    def update_memory(self, memory_id: str, patient_id: str, updates: dict) -> dict | None:
        m = self.get_memory_by_id(memory_id, patient_id)
        if not m:
            return None
        m.update(updates)
        m["updated_at"] = datetime.now(timezone.utc)
        return m

    def delete_memory(self, memory_id: str, patient_id: str) -> bool:
        m = self.get_memory_by_id(memory_id, patient_id)
        if not m:
            return False
        del self.memories[memory_id]
        for mid in [k for k, v in self.media.items() if v["memory_id"] == memory_id]:
            del self.media[mid]
        return True

    def create_memory_media(self, **kwargs) -> dict:
        now = datetime.now(timezone.utc)
        row = {
            "id": kwargs["media_id"],
            "memory_id": kwargs["memory_id"],
            "patient_id": kwargs["patient_id"],
            "media_type": kwargs["media_type"],
            "storage_bucket": kwargs["storage_bucket"],
            "storage_path": kwargs["storage_path"],
            "thumbnail_status": kwargs["thumbnail_status"],
            "thumbnail_bucket": None,
            "thumbnail_path": None,
            "original_filename": kwargs["original_filename"],
            "mime_type": kwargs["mime_type"],
            "file_size_bytes": kwargs["file_size_bytes"],
            "upload_status": "pending",
            "alt_text": kwargs.get("alt_text"),
            "sort_order": kwargs.get("sort_order", 0),
            "metadata": {},
            "created_by": kwargs["created_by"],
            "created_at": now,
            "updated_at": now,
        }
        self.media[row["id"]] = row
        return row

    def get_media_by_id(self, media_id: str, memory_id: str, patient_id: str) -> dict | None:
        row = self.media.get(media_id)
        return row if row and row["memory_id"] == memory_id and row["patient_id"] == patient_id else None

    def list_media_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        return [m for m in self.media.values() if m["memory_id"] == memory_id and m["patient_id"] == patient_id]

    def update_media_fields(self, media_id: str, memory_id: str, patient_id: str, updates: dict) -> dict | None:
        row = self.get_media_by_id(media_id, memory_id, patient_id)
        if not row:
            return None
        row.update(updates)
        row["updated_at"] = datetime.now(timezone.utc)
        return dict(row)

    def claim_media_for_verification(self, media_id: str, memory_id: str, patient_id: str) -> dict | None:
        with self._lock:
            row = self.get_media_by_id(media_id, memory_id, patient_id)
            if not row or row["upload_status"] != "pending":
                return None
            row["upload_status"] = "verifying"
            return dict(row)

    def update_media_fields_if_status(self, media_id: str, memory_id: str, patient_id: str, *, expected_upload_status: str, updates: dict) -> dict | None:
        with self._lock:
            row = self.get_media_by_id(media_id, memory_id, patient_id)
            if not row or row["upload_status"] != expected_upload_status:
                return None
            row.update(updates)
            row["updated_at"] = datetime.now(timezone.utc)
            return dict(row)

    def delete_media(self, media_id: str, memory_id: str, patient_id: str) -> bool:
        row = self.get_media_by_id(media_id, memory_id, patient_id)
        if not row:
            return False
        del self.media[media_id]
        return True

    def add_suggestion(self, *, memory_id: str, patient_id: str, suggestion_type: str = "title", payload: dict | None = None) -> dict:
        now = datetime.now(timezone.utc)
        sid = str(uuid4())
        row = {
            "id": sid,
            "memory_id": memory_id,
            "patient_id": patient_id,
            "media_id": None,
            "provider": "gemini",
            "model": "gemini-2.5-flash",
            "suggestion_type": suggestion_type,
            "suggestion_json": payload or {"title": "Suggested Title"},
            "status": "pending",
            "reviewed_by": None,
            "reviewed_at": None,
            "review_note": None,
            "version": 1,
            "created_at": now,
            "updated_at": now,
        }
        self.suggestions[sid] = row
        return row

    def list_suggestions_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        return [s for s in self.suggestions.values() if s["memory_id"] == memory_id and s["patient_id"] == patient_id]

    def rpc_set_memory_approval(self, *, patient_id: str, memory_id: str, actor_id: str, actor_label: str, new_status: str, note: str | None = None) -> dict:
        if self.fail_rpc:
            raise RuntimeError("Audit insert failed; transaction rolled back")
        mem = self.get_memory_by_id(memory_id, patient_id)
        if not mem:
            raise RuntimeError("MEMORY_NOT_FOUND")
        prev = mem["approval_status"]
        if prev == new_status:
            raise RuntimeError(f"INVALID_TRANSITION: Memory is already in status {new_status}")
        action_map = {
            "approved": "approve_memory",
            "rejected": "reject_memory",
            "pending_review": "unpublish_memory",
        }
        mem["approval_status"] = new_status
        mem["approved_by"] = actor_id if new_status == "approved" else None
        mem["approved_at"] = datetime.now(timezone.utc) if new_status == "approved" else None
        self.audit_logs.append({
            "target_type": "memory",
            "target_id": memory_id,
            "actor_id": actor_id,
            "actor_label": actor_label,
            "action": action_map[new_status],
            "previous_status": prev,
            "new_status": new_status,
            "changes_json": {
                "before": {"approval_status": prev},
                "after": {"approval_status": new_status},
                "note": note,
            },
        })
        return dict(mem)

    def rpc_review_suggestions(self, *, patient_id: str, actor_id: str, actor_label: str, action: str, items: list[dict]) -> list[dict]:
        if self.fail_rpc:
            raise RuntimeError("Audit insert failed; transaction rolled back")
        batch_id = str(uuid4()) if len(items) > 1 else None
        new_status = "approved" if action == "approve" else "rejected"
        # Validate all first (atomic simulation)
        for item in items:
            sug = self.suggestions.get(item["suggestion_id"])
            if not sug or sug["patient_id"] != patient_id:
                raise RuntimeError(f"SUGGESTION_NOT_FOUND: {item['suggestion_id']}")
            if sug["version"] != item["version"]:
                raise RuntimeError(f"CONFLICT: {item['suggestion_id']}")
            if sug["status"] == new_status:
                raise RuntimeError(f"INVALID_TRANSITION: {item['suggestion_id']}")
        updated = []
        for item in items:
            sug = self.suggestions[item["suggestion_id"]]
            prev = sug["status"]
            prev_json = dict(sug["suggestion_json"])
            updated_json = {**prev_json, **item["edits"]} if action == "approve" and item.get("edits") else dict(prev_json)
            sug["suggestion_json"] = updated_json
            sug["status"] = new_status
            sug["reviewed_by"] = actor_id
            sug["reviewed_at"] = datetime.now(timezone.utc)
            if item.get("review_note"):
                sug["review_note"] = item["review_note"]
            sug["version"] += 1
            self.audit_logs.append({
                "target_type": "suggestion",
                "target_id": sug["id"],
                "actor_id": actor_id,
                "actor_label": actor_label,
                "previous_status": prev,
                "new_status": new_status,
                "batch_id": batch_id,
                "changes_json": {
                    "before": prev_json,
                    "after": updated_json,
                    "note": item.get("review_note"),
                },
            })
            updated.append(dict(sug))
        return updated

    def create_collection(self, **kwargs) -> dict:
        now = datetime.now(timezone.utc)
        cid = str(uuid4())
        row = {"id": cid, **kwargs, "created_at": now, "updated_at": now}
        self.collections[cid] = row
        return row

    def list_collections_for_patient(self, patient_id: str) -> list[dict]:
        return [c for c in self.collections.values() if c["patient_id"] == patient_id]

    def get_collection_by_id(self, collection_id: str, patient_id: str) -> dict | None:
        c = self.collections.get(collection_id)
        return c if c and c["patient_id"] == patient_id else None

    def update_collection(self, collection_id: str, patient_id: str, updates: dict) -> dict | None:
        c = self.get_collection_by_id(collection_id, patient_id)
        if not c:
            return None
        c.update(updates)
        return dict(c)

    def delete_collection(self, collection_id: str, patient_id: str) -> bool:
        c = self.get_collection_by_id(collection_id, patient_id)
        if not c:
            return False
        del self.collections[collection_id]
        return True

    def add_collection_item(self, **kwargs) -> dict:
        row = {"id": str(uuid4()), **kwargs, "created_at": datetime.now(timezone.utc)}
        self.collection_items.append(row)
        return row

    def remove_collection_item(self, collection_id: str, memory_id: str, patient_id: str) -> bool:
        before = len(self.collection_items)
        self.collection_items = [
            i for i in self.collection_items
            if not (i["collection_id"] == collection_id and i["memory_id"] == memory_id and i["patient_id"] == patient_id)
        ]
        return len(self.collection_items) < before

    def create_signed_upload_url(self, bucket: str, path: str) -> str:
        return f"https://signed.example/upload/{bucket}/{path}"

    def create_signed_read_url(self, bucket: str, path: str, expires_in: int = 900) -> str:
        return f"https://signed.example/read/{bucket}/{path}?exp={expires_in}"

    def get_object_size(self, bucket: str, path: str) -> int | None:
        data = self.storage.get((bucket, path))
        return len(data) if data is not None else None

    def upload_object(self, bucket: str, path: str, data: bytes, content_type: str) -> None:
        self.storage[(bucket, path)] = data

    def download_object(self, bucket: str, path: str) -> bytes:
        if (bucket, path) not in self.storage:
            raise FileNotFoundError(path)
        return self.storage[(bucket, path)]

    def delete_object(self, bucket: str, path: str) -> None:
        if self.fail_delete_storage:
            raise RuntimeError("Storage unavailable")
        self.storage.pop((bucket, path), None)


@pytest.fixture()
def api_ctx(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr("app.api.v1.memories.MemoryGraphService", Mock())
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://test.supabase.co")
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "test-hs256-secret-key-32-bytes-minimum")
    monkeypatch.setattr(settings, "SUPABASE_ALLOW_HS256_FALLBACK", True)

    pat_repo = InMemoryPatientRepo()
    mem_repo = InMemoryMemoryApiRepo(pat_repo)
    app.dependency_overrides[get_patient_repository] = lambda: pat_repo
    app.dependency_overrides[get_memory_repository] = lambda: mem_repo
    yield SyncASGITestClient(app), pat_repo, mem_repo
    app.dependency_overrides.clear()


def test_endpoints_require_authentication_and_enforce_patient_access(api_ctx):
    client, pat_repo, _ = api_ctx
    patient_id = str(uuid4())
    caregiver_a = str(uuid4())
    caregiver_b = str(uuid4())
    pat_repo.grant(caregiver_a, patient_id, role="owner", display_name="Anand")

    assert client.get(f"/api/v1/patients/{patient_id}/memories").status_code == 401
    assert client.post("/api/v1/memories", json={"patient_id": patient_id, "title": "T"}).status_code == 401

    headers_b = {"Authorization": f"Bearer {_make_token(caregiver_b, 'b@example.com')}"}
    assert client.get(f"/api/v1/patients/{patient_id}/memories", headers=headers_b).status_code == 404
    assert client.post("/api/v1/memories", headers=headers_b, json={"patient_id": patient_id, "title": "T"}).status_code == 404


def test_memory_crud_upload_thumbnail_retry_and_owner_only_publish_delete(api_ctx):
    client, pat_repo, mem_repo = api_ctx
    patient_id = str(uuid4())
    owner_id = str(uuid4())
    family_id = str(uuid4())
    pat_repo.grant(owner_id, patient_id, role="owner", display_name="Anand")
    pat_repo.grant(family_id, patient_id, role="family", display_name="Geetham")

    h_owner = {"Authorization": f"Bearer {_make_token(owner_id, 'owner@example.com')}"}
    h_family = {"Authorization": f"Bearer {_make_token(family_id, 'family@example.com')}"}

    # Invalid payload rejected
    assert client.post("/api/v1/memories", headers=h_family, json={"patient_id": patient_id, "title": "   "}).status_code == 422

    # Family creates memory and uploads PNG without thumbnail
    mem = client.post(
        "/api/v1/memories",
        headers=h_family,
        json={"patient_id": patient_id, "title": "Courtyard Tea", "category": "Daily life"},
    ).json()
    intent = client.post(
        "/api/v1/memories/upload-intent",
        headers=h_family,
        json={
            "patient_id": patient_id,
            "memory_id": mem["id"],
            "media_type": "image",
            "original_filename": "tea.png",
            "mime_type_hint": "image/png",
            "file_size_hint": 1000,
        },
    )
    assert intent.status_code == 201
    media_id = intent.json()["media_id"]
    media_row = mem_repo.media[media_id]
    mem_repo.storage[("memory-originals", media_row["storage_path"])] = _make_png_bytes()

    confirm = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/media/{media_id}/confirm",
        headers=h_family,
        json={"has_thumbnail": False},
    )
    assert confirm.status_code == 200
    assert confirm.json()["media"]["upload_status"] == "uploaded"
    assert confirm.json()["media"]["thumbnail_status"] == "failed"

    # Duplicate confirmation returns 409
    dup = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/media/{media_id}/confirm",
        headers=h_family,
        json={"has_thumbnail": False},
    )
    assert dup.status_code == 409

    # Thumbnail retry generates valid WebP thumbnail and sets ready
    retry = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/media/{media_id}/thumbnail/retry",
        headers=h_family,
    )
    assert retry.status_code == 200
    assert retry.json()["thumbnail_status"] == "ready"
    assert retry.json()["thumbnail_url"].startswith("https://signed.example/read/")

    # Family CANNOT publish or delete memory (403 FORBIDDEN_PATIENT)
    assert client.post(f"/api/v1/patients/{patient_id}/memories/{mem['id']}/approve", headers=h_family).status_code == 403
    assert client.delete(f"/api/v1/patients/{patient_id}/memories/{mem['id']}", headers=h_family).status_code == 403
    assert client.delete(f"/api/v1/patients/{patient_id}/memories/{mem['id']}/media/{media_id}", headers=h_family).status_code == 403

    # Owner publishes memory -> audit log recorded
    pub = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/approve",
        headers=h_owner,
        json={"note": "Verified by owner"},
    )
    assert pub.status_code == 200
    assert pub.json()["approval_status"] == "approved"
    assert len(mem_repo.audit_logs) == 1
    assert mem_repo.audit_logs[0]["actor_label"] == "Anand"

    # Draft-only edit blocked after publish (409)
    assert client.patch(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}",
        headers=h_owner,
        json={"title": "Edited after publish"},
    ).status_code == 409

    # Storage delete failure aborts DB deletion (502 STORAGE_CLEANUP_FAILED)
    mem_repo.fail_delete_storage = True
    del_fail = client.delete(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/media/{media_id}",
        headers=h_owner,
    )
    assert del_fail.status_code == 502
    assert media_id in mem_repo.media  # DB row preserved!

    # Owner deletes memory cleanly once storage works
    mem_repo.fail_delete_storage = False
    assert client.delete(f"/api/v1/patients/{patient_id}/memories/{mem['id']}", headers=h_owner).status_code == 204
    assert mem["id"] not in mem_repo.memories


def test_suggestion_individual_bulk_and_audit_failure(api_ctx):
    client, pat_repo, mem_repo = api_ctx
    patient_id = str(uuid4())
    family_id = str(uuid4())
    pat_repo.grant(family_id, patient_id, role="family", display_name="Geetham")
    h_family = {"Authorization": f"Bearer {_make_token(family_id, 'family@example.com')}"}

    mem = client.post(
        "/api/v1/memories",
        headers=h_family,
        json={"patient_id": patient_id, "title": "Garden"},
    ).json()

    s1 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id, suggestion_type="title")
    s2 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id, suggestion_type="caption")
    s3 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id, suggestion_type="category")

    # Individual edit & approve s1 (memory stays pending_review!)
    app_s1 = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/{s1['id']}/approve",
        headers=h_family,
        json={"version": 1, "edits": {"title": "Jasmine Garden"}},
    )
    assert app_s1.status_code == 200
    assert app_s1.json()["status"] == "approved"
    assert app_s1.json()["version"] == 2
    assert mem_repo.memories[mem["id"]]["approval_status"] == "pending_review"

    # Bulk approve explicitly selected s2 only (s3 untouched)
    bulk = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/bulk-review",
        headers=h_family,
        json={
            "action": "approve",
            "items": [{"suggestion_id": s2["id"], "version": 1}],
        },
    )
    assert bulk.status_code == 200
    assert mem_repo.suggestions[s2["id"]]["status"] == "approved"
    assert mem_repo.suggestions[s3["id"]]["status"] == "pending"

    # Stale version conflict returns 409
    stale = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/{s1['id']}/reject",
        headers=h_family,
        json={"version": 1},
    )
    assert stale.status_code == 409

    # Audit RPC failure returns 500 without mutating suggestion s3
    mem_repo.fail_rpc = True
    rpc_fail = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/{s3['id']}/approve",
        headers=h_family,
        json={"version": 1},
    )
    assert rpc_fail.status_code == 500
    assert mem_repo.suggestions[s3["id"]]["status"] == "pending"


def test_collections_and_owner_only_delete(api_ctx):
    client, pat_repo, _ = api_ctx
    patient_id = str(uuid4())
    owner_id = str(uuid4())
    family_id = str(uuid4())
    pat_repo.grant(owner_id, patient_id, role="owner")
    pat_repo.grant(family_id, patient_id, role="family")

    h_owner = {"Authorization": f"Bearer {_make_token(owner_id, 'o@example.com')}"}
    h_family = {"Authorization": f"Bearer {_make_token(family_id, 'f@example.com')}"}

    mem = client.post("/api/v1/memories", headers=h_family, json={"patient_id": patient_id, "title": "Trip"}).json()
    col = client.post(
        f"/api/v1/patients/{patient_id}/collections",
        headers=h_family,
        json={"title": "Travel Memories"},
    ).json()

    assert client.get(f"/api/v1/patients/{patient_id}/collections", headers=h_family).status_code == 200
    assert client.patch(
        f"/api/v1/patients/{patient_id}/collections/{col['id']}",
        headers=h_family,
        json={"title": "Coastal Trips"},
    ).status_code == 200
    assert client.post(
        f"/api/v1/patients/{patient_id}/collections/{col['id']}/items",
        headers=h_family,
        json={"memory_id": mem["id"], "sort_order": 1},
    ).status_code == 201
    assert client.delete(
        f"/api/v1/patients/{patient_id}/collections/{col['id']}/items/{mem['id']}",
        headers=h_family,
    ).status_code == 204

    # Only owner can delete entire collection
    assert client.delete(f"/api/v1/patients/{patient_id}/collections/{col['id']}", headers=h_family).status_code == 403
    assert client.delete(f"/api/v1/patients/{patient_id}/collections/{col['id']}", headers=h_owner).status_code == 204


def test_rpc_audit_snapshots_unpublish_mixed_bulk_and_rollbacks(api_ctx):
    client, pat_repo, mem_repo = api_ctx
    patient_id = str(uuid4())
    owner_id = str(uuid4())
    family_id = str(uuid4())
    pat_repo.grant(owner_id, patient_id, role="owner", display_name="Anand")
    pat_repo.grant(family_id, patient_id, role="family", display_name="Geetham")

    h_owner = {"Authorization": f"Bearer {_make_token(owner_id, 'o@example.com')}"}
    h_family = {"Authorization": f"Bearer {_make_token(family_id, 'f@example.com')}"}

    mem = client.post(
        "/api/v1/memories",
        headers=h_family,
        json={"patient_id": patient_id, "title": "Original"},
    ).json()

    # 1. Suggestion before/after snapshot preserved
    s1 = mem_repo.add_suggestion(
        memory_id=mem["id"],
        patient_id=patient_id,
        suggestion_type="title",
        payload={"title": "AI Title"},
    )
    res_s1 = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/{s1['id']}/approve",
        headers=h_family,
        json={"version": 1, "edits": {"title": "Edited Title"}},
    )
    assert res_s1.status_code == 200
    assert mem_repo.audit_logs[-1]["changes_json"]["before"] == {"title": "AI Title"}
    assert mem_repo.audit_logs[-1]["changes_json"]["after"] == {"title": "Edited Title"}

    # 2. Empty and malformed bulk suggestion arrays rejected with 422
    assert client.post(
        f"/api/v1/patients/{patient_id}/suggestions/bulk-review",
        headers=h_family,
        json={"action": "approve", "items": []},
    ).status_code == 422
    assert client.post(
        f"/api/v1/patients/{patient_id}/suggestions/bulk-review",
        headers=h_family,
        json={"action": "approve", "items": ["not-an-object"]},
    ).status_code == 422

    # 3. Mixed-action bulk review rejected with 422
    s2 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id)
    s3 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id)
    mixed = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/bulk-review",
        headers=h_family,
        json={
            "items": [
                {"suggestion_id": s2["id"], "version": 1, "action": "approve"},
                {"suggestion_id": s3["id"], "version": 1, "action": "reject"},
            ]
        },
    )
    assert mixed.status_code == 422
    assert mem_repo.suggestions[s2["id"]]["status"] == "pending"
    assert mem_repo.suggestions[s3["id"]]["status"] == "pending"

    # Uniform item-level action bulk review succeeds
    uniform = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/bulk-review",
        headers=h_family,
        json={
            "items": [
                {"suggestion_id": s2["id"], "version": 1, "action": "approve"},
                {"suggestion_id": s3["id"], "version": 1, "action": "approve"},
            ]
        },
    )
    assert uniform.status_code == 200

    # 4. Memory approval audit failure leaves memory untouched
    mem_repo.fail_rpc = True
    fail_app = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/approve",
        headers=h_owner,
    )
    assert fail_app.status_code == 500
    assert mem_repo.memories[mem["id"]]["approval_status"] == "pending_review"
    mem_repo.fail_rpc = False

    # 5. Approve then unpublish records distinct 'unpublish_memory' audit action
    assert client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/approve",
        headers=h_owner,
    ).status_code == 200
    assert mem_repo.audit_logs[-1]["action"] == "approve_memory"

    # Repeated approve returns 409 INVALID_STATUS_TRANSITION (no-op prevented)
    assert client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/approve",
        headers=h_owner,
    ).status_code == 409

    unpub = client.post(
        f"/api/v1/patients/{patient_id}/memories/{mem['id']}/unpublish",
        headers=h_owner,
        json={"note": "Needs caption update"},
    )
    assert unpub.status_code == 200
    assert unpub.json()["approval_status"] == "pending_review"
    assert mem_repo.audit_logs[-1]["action"] == "unpublish_memory"
    assert mem_repo.audit_logs[-1]["previous_status"] == "approved"
    assert mem_repo.audit_logs[-1]["new_status"] == "pending_review"

    # 6. Unauthorized reviewer role mapped to 403
    pat_repo.grant(owner_id, patient_id, role="viewer")
    s4 = mem_repo.add_suggestion(memory_id=mem["id"], patient_id=patient_id)
    mem_repo.rpc_review_suggestions = lambda **_kw: (_ for _ in ()).throw(
        RuntimeError("FORBIDDEN_PATIENT: Only owner or family caregivers can review suggestions")
    )
    unauth_role = client.post(
        f"/api/v1/patients/{patient_id}/suggestions/{s4['id']}/approve",
        headers=h_owner,
        json={"version": 1},
    )
    assert unauth_role.status_code == 403
