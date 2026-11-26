from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO
import logging
import threading
from uuid import uuid4
from PIL import Image
import pytest

from app.core.errors import AppError
from app.schemas.memory import (
    CollectionCreate,
    CollectionItemCreate,
    MemoryCreate,
    MemoryMediaMetadataUpdate,
    MemoryUpdate,
    UploadIntentRequest,
)
from app.services.memory_service import MemoryService


def _make_webp_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (20, 20), color=(200, 160, 120)).save(buf, format="WEBP")
    return buf.getvalue()


def _make_png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (40, 30), color=(90, 140, 190)).save(buf, format="PNG")
    return buf.getvalue()


class InMemoryAccessRepo:
    def __init__(self) -> None:
        self.access: list[dict] = []

    def grant(self, user_id: str, patient_id: str, role: str = "owner", status: str = "active") -> None:
        self.access.append({
            "caregiver_id": user_id,
            "patient_id": patient_id,
            "role": role,
            "status": status,
        })

    def get_active_access(self, caregiver_id: str, patient_id: str) -> dict | None:
        for row in self.access:
            if (
                row["caregiver_id"] == caregiver_id
                and row["patient_id"] == patient_id
                and row["status"] == "active"
            ):
                return row
        return None


class InMemoryMemoryRepo:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.memories: dict[str, dict] = {}
        self.media: dict[str, dict] = {}
        self.suggestions: list[dict] = []
        self.collections: dict[str, dict] = {}
        self.collection_items: list[dict] = []
        self.storage: dict[tuple[str, str], bytes] = {}
        self.deleted_objects: list[tuple[str, str]] = []
        self.download_calls: int = 0
        self.fail_on_delete: bool = False
        self.fail_on_final_update: bool = False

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
        if m and m["patient_id"] == patient_id:
            return m
        return None

    def update_memory(self, memory_id: str, patient_id: str, updates: dict) -> dict | None:
        m = self.get_memory_by_id(memory_id, patient_id)
        if not m:
            return None
        m.update(updates)
        m["updated_at"] = datetime.now(timezone.utc)
        return m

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
        if row and row["memory_id"] == memory_id and row["patient_id"] == patient_id:
            return row
        return None

    def list_media_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        return [
            row
            for row in self.media.values()
            if row["memory_id"] == memory_id and row["patient_id"] == patient_id
        ]

    def update_media_fields(self, media_id: str, memory_id: str, patient_id: str, updates: dict) -> dict | None:
        with self._lock:
            row = self.get_media_by_id(media_id, memory_id, patient_id)
            if not row:
                return None
            row.update(updates)
            row["updated_at"] = datetime.now(timezone.utc)
            return dict(row)

    def claim_media_for_verification(self, media_id: str, memory_id: str, patient_id: str) -> dict | None:
        with self._lock:
            row = self.get_media_by_id(media_id, memory_id, patient_id)
            if not row or row.get("upload_status") != "pending":
                return None
            row["upload_status"] = "verifying"
            row["verifying_started_at"] = datetime.now(timezone.utc).isoformat()
            return dict(row)

    def update_media_fields_if_status(
        self,
        media_id: str,
        memory_id: str,
        patient_id: str,
        *,
        expected_upload_status: str,
        updates: dict,
    ) -> dict | None:
        if self.fail_on_final_update and updates.get("upload_status") == "uploaded":
            raise RuntimeError("Simulated DB failure")
        with self._lock:
            row = self.get_media_by_id(media_id, memory_id, patient_id)
            if not row or row.get("upload_status") != expected_upload_status:
                return None
            row.update(updates)
            row["updated_at"] = datetime.now(timezone.utc)
            return dict(row)

    def list_suggestions_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        return [s for s in self.suggestions if s["memory_id"] == memory_id and s["patient_id"] == patient_id]

    def create_collection(self, **kwargs) -> dict:
        now = datetime.now(timezone.utc)
        col_id = str(uuid4())
        row = {"id": col_id, **kwargs, "created_at": now, "updated_at": now}
        self.collections[col_id] = row
        return row

    def get_collection_by_id(self, collection_id: str, patient_id: str) -> dict | None:
        c = self.collections.get(collection_id)
        if c and c["patient_id"] == patient_id:
            return c
        return None

    def add_collection_item(self, **kwargs) -> dict:
        row = {"id": str(uuid4()), **kwargs, "created_at": datetime.now(timezone.utc)}
        self.collection_items.append(row)
        return row

    def create_signed_upload_url(self, bucket: str, path: str) -> str:
        return f"https://signed.example/{bucket}/{path}"

    def create_signed_download_url(self, bucket: str, path: str, expires_in: int = 3600) -> str:
        return f"https://signed-read.example/{bucket}/{path}"

    def get_object_size(self, bucket: str, path: str) -> int | None:
        key = (bucket, path)
        if key not in self.storage:
            return None
        return len(self.storage[key])

    def download_object(self, bucket: str, path: str) -> bytes:
        self.download_calls += 1
        key = (bucket, path)
        if key not in self.storage:
            raise FileNotFoundError(path)
        return self.storage[key]

    def delete_object(self, bucket: str, path: str) -> None:
        if self.fail_on_delete:
            raise RuntimeError("Storage delete failed")
        self.deleted_objects.append((bucket, path))
        self.storage.pop((bucket, path), None)


def _setup_service():
    access_repo = InMemoryAccessRepo()
    mem_repo = InMemoryMemoryRepo()
    svc = MemoryService(memory_repo=mem_repo, patient_repo=access_repo)
    return svc, mem_repo, access_repo


def test_cross_patient_access_prevented():
    svc, _mem_repo, access_repo = _setup_service()
    caregiver_a = str(uuid4())
    caregiver_b = str(uuid4())
    patient_a = str(uuid4())
    patient_b = str(uuid4())

    access_repo.grant(caregiver_a, patient_a, role="owner")
    access_repo.grant(caregiver_b, patient_b, role="owner")

    created = svc.create_memory(
        user_id=caregiver_b,
        payload=MemoryCreate(patient_id=patient_b, title="Caregiver B Memory"),
    )

    with pytest.raises(AppError) as read_exc:
        svc.get_memory(user_id=caregiver_a, patient_id=patient_b, memory_id=created["id"])
    assert read_exc.value.status_code == 404

    with pytest.raises(AppError) as list_exc:
        svc.list_memories(user_id=caregiver_a, patient_id=patient_b)
    assert list_exc.value.status_code == 404


def test_owner_and_family_permission_boundaries():
    svc, _mem_repo, access_repo = _setup_service()
    owner_id = str(uuid4())
    family_id = str(uuid4())
    patient_id = str(uuid4())

    access_repo.grant(owner_id, patient_id, role="owner")
    access_repo.grant(family_id, patient_id, role="family")

    # Family can create and edit draft memory
    mem = svc.create_memory(
        user_id=family_id,
        payload=MemoryCreate(patient_id=patient_id, title="Family Draft"),
    )
    updated = svc.update_draft_memory(
        user_id=family_id,
        patient_id=patient_id,
        memory_id=mem["id"],
        payload=MemoryUpdate(title="Updated Draft"),
    )
    assert updated["title"] == "Updated Draft"

    # Owner-only guard blocks family, allows owner
    with pytest.raises(AppError) as family_exc:
        svc._require_patient_owner(family_id, patient_id)
    assert family_exc.value.status_code == 403
    assert svc._require_patient_owner(owner_id, patient_id)["role"] == "owner"


def test_invalid_memory_media_and_collection_relationships():
    svc, _mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_a = str(uuid4())
    patient_b = str(uuid4())
    access_repo.grant(caregiver, patient_a, role="owner")
    access_repo.grant(caregiver, patient_b, role="owner")

    mem_a = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_a, title="A"))
    mem_b = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_b, title="B"))
    col_a = svc.create_collection(user_id=caregiver, patient_id=patient_a, payload=CollectionCreate(title="Col A"))

    # Cannot attach upload to memory belonging to another patient
    with pytest.raises(AppError) as cross_upload:
        svc.create_upload_intent(
            user_id=caregiver,
            payload=UploadIntentRequest(
                patient_id=patient_a,
                memory_id=mem_b["id"],
                media_type="image",
                original_filename="photo.png",
                mime_type_hint="image/png",
                file_size_hint=1024,
            ),
        )
    assert cross_upload.value.status_code == 404

    # Cannot add patient B's memory to patient A's collection
    with pytest.raises(AppError) as cross_col:
        svc.add_collection_item(
            user_id=caregiver,
            patient_id=patient_a,
            collection_id=col_a["id"],
            payload=CollectionItemCreate(memory_id=mem_b["id"]),
        )
    assert cross_col.value.status_code == 404


def test_upload_confirm_verification_and_independent_thumbnail_failure():
    svc, mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_id = str(uuid4())
    access_repo.grant(caregiver, patient_id, role="owner")

    mem = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_id, title="Picnic"))

    # Audio sets thumbnail_status = 'not_applicable' explicitly
    audio_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="audio",
            original_filename="story.mp3",
            mime_type_hint="audio/mpeg",
            file_size_hint=1000,
        ),
    )
    assert audio_intent.thumbnail_status == "not_applicable"

    # Image with corrupt thumbnail: original succeeds, thumbnail marked failed
    img_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="picnic.png",
            mime_type_hint="image/png",
            file_size_hint=1000,
            include_thumbnail=True,
        ),
    )
    media_row = mem_repo.media[img_intent.media_id]
    mem_repo.storage[("memory-originals", media_row["storage_path"])] = _make_png_bytes()
    thumb_path = f"patient/{patient_id}/memories/{mem['id']}/{img_intent.media_id}/thumb.webp"
    mem_repo.storage[("memory-thumbnails", thumb_path)] = b"corrupt-thumb"

    confirmed, thumb_ok = svc.confirm_media_upload(
        user_id=caregiver,
        patient_id=patient_id,
        memory_id=mem["id"],
        media_id=img_intent.media_id,
        has_thumbnail=True,
    )
    assert confirmed["upload_status"] == "uploaded"
    assert confirmed["thumbnail_status"] == "failed"
    assert thumb_ok is False
    assert ("memory-thumbnails", thumb_path) in mem_repo.deleted_objects

    # Spoofed original deletes object and marks upload_status='failed'
    spoof_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="fake.png",
            mime_type_hint="image/png",
            file_size_hint=100,
        ),
    )
    spoof_row = mem_repo.media[spoof_intent.media_id]
    mem_repo.storage[("memory-originals", spoof_row["storage_path"])] = b"not a real png"
    with pytest.raises(AppError) as spoof_exc:
        svc.confirm_media_upload(
            user_id=caregiver,
            patient_id=patient_id,
            memory_id=mem["id"],
            media_id=spoof_intent.media_id,
        )
    assert spoof_exc.value.code == "UPLOAD_VERIFICATION_FAILED"
    assert mem_repo.media[spoof_intent.media_id]["upload_status"] == "failed"
    assert ("memory-originals", spoof_row["storage_path"]) in mem_repo.deleted_objects


def test_approved_memory_cannot_be_edited_as_draft():
    svc, mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_id = str(uuid4())
    access_repo.grant(caregiver, patient_id, role="owner")

    mem = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_id, title="Approved"))
    mem_repo.memories[mem["id"]]["approval_status"] = "approved"

    with pytest.raises(AppError) as edit_exc:
        svc.update_draft_memory(
            user_id=caregiver,
            patient_id=patient_id,
            memory_id=mem["id"],
            payload=MemoryUpdate(title="Tamper"),
        )
    assert edit_exc.value.status_code == 409

    media = mem_repo.create_memory_media(
        media_id=str(uuid4()),
        memory_id=mem["id"],
        patient_id=patient_id,
        media_type="image",
        storage_bucket="memory-originals",
        storage_path="patient/p/memories/m/1/original.webp",
        thumbnail_status="pending",
        original_filename="a.webp",
        mime_type="image/webp",
        file_size_bytes=len(_make_webp_bytes()),
        alt_text=None,
        sort_order=0,
        created_by=caregiver,
    )
    with pytest.raises(AppError) as media_edit_exc:
        svc.update_media_metadata(
            user_id=caregiver,
            patient_id=patient_id,
            memory_id=mem["id"],
            media_id=media["id"],
            payload=MemoryMediaMetadataUpdate(alt_text="New alt"),
        )
    assert media_edit_exc.value.status_code == 409


def test_revoked_access_and_missing_user_rejected():
    svc, _mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_id = str(uuid4())
    access_repo.grant(caregiver, patient_id, role="owner", status="revoked")

    with pytest.raises(AppError) as rev_exc:
        svc.list_memories(user_id=caregiver, patient_id=patient_id)
    assert rev_exc.value.status_code == 404

    with pytest.raises(AppError) as empty_user_exc:
        svc.list_memories(user_id="", patient_id=patient_id)
    assert empty_user_exc.value.status_code == 404


def test_double_confirm_and_concurrent_confirm_race():
    svc, mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_id = str(uuid4())
    access_repo.grant(caregiver, patient_id, role="owner")

    mem = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_id, title="Race"))
    intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="race.png",
            mime_type_hint="image/png",
            file_size_hint=500,
        ),
    )
    media_row = mem_repo.media[intent.media_id]
    mem_repo.storage[("memory-originals", media_row["storage_path"])] = _make_png_bytes()

    # Two concurrent confirmations: exactly one claims & succeeds, second gets 409
    barrier = threading.Barrier(2)

    def _run_confirm():
        barrier.wait()
        return svc.confirm_media_upload(
            user_id=caregiver,
            patient_id=patient_id,
            memory_id=mem["id"],
            media_id=intent.media_id,
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_run_confirm)
        f2 = pool.submit(_run_confirm)
        results = []
        errors = []
        for f in (f1, f2):
            try:
                results.append(f.result())
            except AppError as exc:
                errors.append(exc)

    assert len(results) == 1
    assert len(errors) == 1
    assert errors[0].status_code == 409
    assert errors[0].code == "INVALID_UPLOAD_STATE"
    assert mem_repo.download_calls == 1
    assert mem_repo.deleted_objects == []

    # Second confirmation after upload is complete also returns 409
    with pytest.raises(AppError) as second_exc:
        svc.confirm_media_upload(
            user_id=caregiver,
            patient_id=patient_id,
            memory_id=mem["id"],
            media_id=intent.media_id,
        )
    assert second_exc.value.status_code == 409
    assert second_exc.value.code == "INVALID_UPLOAD_STATE"


def test_confirm_download_missing_oversized_db_failure_and_delete_logging(caplog: pytest.LogCaptureFixture):
    svc, mem_repo, access_repo = _setup_service()
    caregiver = str(uuid4())
    patient_id = str(uuid4())
    access_repo.grant(caregiver, patient_id, role="owner")
    mem = svc.create_memory(user_id=caregiver, payload=MemoryCreate(patient_id=patient_id, title="Failures"))

    # 1. Missing object in Storage -> marks upload_status='failed'
    missing_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="missing.png",
            mime_type_hint="image/png",
            file_size_hint=500,
        ),
    )
    with pytest.raises(AppError) as miss_exc:
        svc.confirm_media_upload(
            user_id=caregiver, patient_id=patient_id, memory_id=mem["id"], media_id=missing_intent.media_id
        )
    assert miss_exc.value.code == "UPLOAD_VERIFICATION_FAILED"
    assert mem_repo.media[missing_intent.media_id]["upload_status"] == "failed"

    # 2. Oversized object caught by get_object_size BEFORE download_object
    oversize_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="huge.png",
            mime_type_hint="image/png",
            file_size_hint=500,
        ),
    )
    oversize_row = mem_repo.media[oversize_intent.media_id]
    mem_repo.storage[("memory-originals", oversize_row["storage_path"])] = b"\x89PNG" + b"\x00" * 52_428_805
    calls_before = mem_repo.download_calls
    with pytest.raises(AppError) as over_exc:
        svc.confirm_media_upload(
            user_id=caregiver, patient_id=patient_id, memory_id=mem["id"], media_id=oversize_intent.media_id
        )
    assert over_exc.value.code == "UPLOAD_VERIFICATION_FAILED"
    assert mem_repo.download_calls == calls_before  # Rejected before downloading
    assert ("memory-originals", oversize_row["storage_path"]) in mem_repo.deleted_objects
    assert mem_repo.media[oversize_intent.media_id]["upload_status"] == "failed"

    # 3. Failed Storage deletion logs warning safely without masking validation error
    bad_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="bad.png",
            mime_type_hint="image/png",
            file_size_hint=100,
        ),
    )
    bad_row = mem_repo.media[bad_intent.media_id]
    mem_repo.storage[("memory-originals", bad_row["storage_path"])] = b"not-an-image"
    mem_repo.fail_on_delete = True
    with caplog.at_level(logging.WARNING, logger="app.services.memory_service"):
        with pytest.raises(AppError) as bad_exc:
            svc.confirm_media_upload(
                user_id=caregiver, patient_id=patient_id, memory_id=mem["id"], media_id=bad_intent.media_id
            )
    assert bad_exc.value.code == "UPLOAD_VERIFICATION_FAILED"
    assert "Storage cleanup failed" in caplog.text
    assert bad_intent.media_id in caplog.text
    mem_repo.fail_on_delete = False

    # 4. DB failure on final state persistence raises 500 UPLOAD_CONFIRMATION_FAILED
    db_fail_intent = svc.create_upload_intent(
        user_id=caregiver,
        payload=UploadIntentRequest(
            patient_id=patient_id,
            memory_id=mem["id"],
            media_type="image",
            original_filename="ok.png",
            mime_type_hint="image/png",
            file_size_hint=500,
        ),
    )
    db_fail_row = mem_repo.media[db_fail_intent.media_id]
    mem_repo.storage[("memory-originals", db_fail_row["storage_path"])] = _make_png_bytes()
    mem_repo.fail_on_final_update = True
    with pytest.raises(AppError) as db_exc:
        svc.confirm_media_upload(
            user_id=caregiver, patient_id=patient_id, memory_id=mem["id"], media_id=db_fail_intent.media_id
        )
    assert db_exc.value.status_code == 500
    assert db_exc.value.code == "UPLOAD_CONFIRMATION_FAILED"
