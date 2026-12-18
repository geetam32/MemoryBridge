import logging
from uuid import uuid4

from app.core.errors import AppError
from app.media.thumbnails import generate_webp_thumbnail
from app.media.validation import (
    MAX_ORIGINAL_BYTES,
    MAX_THUMBNAIL_BYTES,
    verify_media_bytes,
)
from app.repositories.memory_repository import MemoryRepository
from app.repositories.patient_repository import PatientRepository
from app.schemas.memory import (
    CollectionCreate,
    CollectionItemCreate,
    CollectionUpdate,
    MemoryCreate,
    MemoryMediaMetadataUpdate,
    MemoryUpdate,
    SuggestionReviewItem,
    UploadIntentRequest,
    UploadIntentResponse,
)

logger = logging.getLogger(__name__)

ORIGINALS_BUCKET = "memory-originals"
THUMBNAILS_BUCKET = "memory-thumbnails"

_HINT_EXTENSION_MAP: dict[str, dict[str, str]] = {
    "image": {
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    },
    "video": {
        "video/mp4": "mp4",
        "video/webm": "webm",
        "video/quicktime": "mov",
    },
    "audio": {
        "audio/mpeg": "mp3",
        "audio/mp3": "mp3",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/ogg": "ogg",
        "audio/mp4": "m4a",
        "audio/x-m4a": "m4a",
        "audio/webm": "webm",
    },
}


class MemoryService:
    def __init__(
        self,
        memory_repo: MemoryRepository | None = None,
        patient_repo: PatientRepository | None = None,
    ) -> None:
        self.memory_repo = memory_repo or MemoryRepository()
        self.patient_repo = patient_repo or PatientRepository()

    # ------------------------------------------------------------------
    # Explicit Authorization Helpers (Service-Role Defense-in-Depth)
    # ------------------------------------------------------------------

    def _require_patient_access(self, user_id: str, patient_id: str) -> dict:
        access = self.patient_repo.get_active_access(user_id, patient_id)
        if not access:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        return access

    def _require_patient_owner(self, user_id: str, patient_id: str) -> dict:
        access = self._require_patient_access(user_id, patient_id)
        if access.get("role") != "owner":
            raise AppError(
                403,
                "FORBIDDEN_PATIENT",
                "Only a patient owner can perform this action.",
            )
        return access

    def _resolve_actor_label(self, user_id: str, email: str | None) -> str:
        try:
            profile = self.patient_repo.get_caregiver_profile(user_id)
            display_name = (profile or {}).get("display_name", "").strip()
            if display_name:
                return display_name
        except Exception:
            pass
        if email and email.strip():
            return email.strip()
        return f"caregiver:{user_id}"

    def _attach_signed_urls(self, media_row: dict) -> dict:
        row = dict(media_row)
        signed_url: str | None = None
        thumbnail_url: str | None = None

        if row.get("upload_status") == "uploaded" and row.get("storage_path"):
            try:
                signed_url = self.memory_repo.create_signed_read_url(
                    row.get("storage_bucket") or ORIGINALS_BUCKET,
                    row["storage_path"],
                )
            except Exception as exc:
                logger.warning(
                    "Could not sign read URL for media_id=%s (%s)",
                    row.get("id"),
                    type(exc).__name__,
                )

        if row.get("thumbnail_status") == "ready" and row.get("thumbnail_path"):
            try:
                thumbnail_url = self.memory_repo.create_signed_read_url(
                    row.get("thumbnail_bucket") or THUMBNAILS_BUCKET,
                    row["thumbnail_path"],
                )
            except Exception as exc:
                logger.warning(
                    "Could not sign thumbnail URL for media_id=%s (%s)",
                    row.get("id"),
                    type(exc).__name__,
                )

        row["signed_url"] = signed_url
        row["thumbnail_url"] = thumbnail_url
        return row

    # ------------------------------------------------------------------
    # Memories
    # ------------------------------------------------------------------

    def create_memory(self, *, user_id: str, payload: MemoryCreate) -> dict:
        patient_id = str(payload.patient_id)
        self._require_patient_access(user_id, patient_id)

        mem = self.memory_repo.create_memory(
            patient_id=patient_id,
            created_by=user_id,
            title=payload.title,
            caption=payload.caption,
            story_text=payload.story_text,
            category=payload.category,
            event_date=payload.event_date.isoformat() if payload.event_date else None,
            people_notes=payload.people_notes,
            language=payload.language,
        )
        return {**mem, "media": []}

    def list_memories(
        self,
        *,
        user_id: str,
        patient_id: str,
        category: str | None = None,
        approval_status: str | None = None,
    ) -> list[dict]:
        self._require_patient_access(user_id, patient_id)
        memories = self.memory_repo.list_memories_for_patient(
            patient_id,
            category=category,
            approval_status=approval_status,
        )
        if not memories:
            return []

        mem_ids = [m["id"] for m in memories]
        all_media_res = (
            self.memory_repo.client.table("memory_media")
            .select("*")
            .eq("patient_id", patient_id)
            .in_("memory_id", mem_ids)
            .order("sort_order")
            .execute()
        ) if hasattr(self.memory_repo, "client") else None

        if all_media_res is not None:
            assets = all_media_res.data or []
            signed_by_path: dict[tuple[str, str], str | None] = {}
            paths_by_bucket: dict[str, list[str]] = {}
            for asset in assets:
                if asset.get("upload_status") == "uploaded" and asset.get("storage_path"):
                    paths_by_bucket.setdefault(asset.get("storage_bucket") or ORIGINALS_BUCKET, []).append(asset["storage_path"])
                if asset.get("thumbnail_status") == "ready" and asset.get("thumbnail_path"):
                    paths_by_bucket.setdefault(asset.get("thumbnail_bucket") or THUMBNAILS_BUCKET, []).append(asset["thumbnail_path"])

            for bucket, paths in paths_by_bucket.items():
                try:
                    batch = self.memory_repo.client.storage.from_(bucket).create_signed_urls(list(dict.fromkeys(paths)), 900)
                    for item in batch or []:
                        p = item.get("path")
                        u = item.get("signedURL") or item.get("signedUrl")
                        if p and u:
                            signed_by_path[(bucket, p)] = u
                except Exception:
                    pass

            media_by_mem: dict[str, list[dict]] = {}
            for asset in assets:
                b_orig = asset.get("storage_bucket") or ORIGINALS_BUCKET
                b_thumb = asset.get("thumbnail_bucket") or THUMBNAILS_BUCKET
                row = {
                    **asset,
                    "signed_url": signed_by_path.get((b_orig, asset.get("storage_path", "")))
                    if asset.get("upload_status") == "uploaded"
                    else None,
                    "thumbnail_url": signed_by_path.get((b_thumb, asset.get("thumbnail_path", "")))
                    if asset.get("thumbnail_status") == "ready"
                    else None,
                }
                media_by_mem.setdefault(asset["memory_id"], []).append(row)

            return [{**mem, "media": media_by_mem.get(mem["id"], [])} for mem in memories]

        result = []
        for mem in memories:
            media_rows = self.memory_repo.list_media_for_memory(mem["id"], patient_id)
            result.append({
                **mem,
                "media": [self._attach_signed_urls(m) for m in media_rows],
            })
        return result

    def get_memory(self, *, user_id: str, patient_id: str, memory_id: str) -> dict:
        self._require_patient_access(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        media_rows = self.memory_repo.list_media_for_memory(memory_id, patient_id)
        return {
            **memory,
            "media": [self._attach_signed_urls(m) for m in media_rows],
        }

    def update_draft_memory(
        self,
        *,
        user_id: str,
        patient_id: str,
        memory_id: str,
        payload: MemoryUpdate,
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        if memory.get("approval_status") != "pending_review":
            raise AppError(
                409,
                "MEMORY_NOT_EDITABLE",
                "Only draft memories in pending_review status can be edited.",
            )

        updates = payload.model_dump(exclude_unset=True)
        if "event_date" in updates and updates["event_date"] is not None:
            updates["event_date"] = updates["event_date"].isoformat()

        if not updates:
            return self.get_memory(user_id=user_id, patient_id=patient_id, memory_id=memory_id)

        updated = self.memory_repo.update_memory(memory_id, patient_id, updates)
        if not updated:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        media_rows = self.memory_repo.list_media_for_memory(memory_id, patient_id)
        return {**updated, "media": [self._attach_signed_urls(m) for m in media_rows]}

    def set_memory_approval(
        self,
        *,
        user_id: str,
        user_email: str | None,
        patient_id: str,
        memory_id: str,
        new_status: str,
        note: str | None = None,
    ) -> dict:
        self._require_patient_owner(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")

        actor_label = self._resolve_actor_label(user_id, user_email)
        try:
            updated = self.memory_repo.rpc_set_memory_approval(
                patient_id=patient_id,
                memory_id=memory_id,
                actor_id=user_id,
                actor_label=actor_label,
                new_status=new_status,
                note=note,
            )
        except Exception as exc:
            msg = str(exc)
            if "FORBIDDEN_PATIENT" in msg:
                raise AppError(403, "FORBIDDEN_PATIENT", "Only a patient owner can perform this action.") from exc
            if "MEMORY_NOT_FOUND" in msg:
                raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.") from exc
            if "INVALID_TRANSITION" in msg:
                raise AppError(409, "INVALID_STATUS_TRANSITION", "Memory is already in the requested status.") from exc
            if any(code in msg for code in ("INVALID_ARGUMENT", "INVALID_STATUS", "INVALID_ACTOR")):
                raise AppError(422, "VALIDATION_ERROR", msg) from exc
            raise AppError(
                500,
                "APPROVAL_TRANSACTION_FAILED",
                "Could not complete memory approval and audit logging.",
            ) from exc

        media_rows = self.memory_repo.list_media_for_memory(memory_id, patient_id)
        return {**updated, "media": [self._attach_signed_urls(m) for m in media_rows]}

    def delete_memory(self, *, user_id: str, patient_id: str, memory_id: str) -> None:
        self._require_patient_owner(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")

        media_rows = self.memory_repo.list_media_for_memory(memory_id, patient_id)
        self._delete_storage_assets_strict(media_rows)

        deleted = self.memory_repo.delete_memory(memory_id, patient_id)
        if not deleted:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")

    # ------------------------------------------------------------------
    # Media Upload Lifecycle, Retrieval, Thumbnails & Deletion
    # ------------------------------------------------------------------

    def create_upload_intent(
        self, *, user_id: str, payload: UploadIntentRequest
    ) -> UploadIntentResponse:
        patient_id = str(payload.patient_id)
        memory_id = str(payload.memory_id)
        self._require_patient_access(user_id, patient_id)

        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        if memory.get("approval_status") != "pending_review":
            raise AppError(
                409,
                "MEMORY_NOT_EDITABLE",
                "Media can only be added to draft memories in pending_review status.",
            )

        allowed_hints = _HINT_EXTENSION_MAP[payload.media_type]
        normalized_hint = payload.mime_type_hint.strip().lower()
        if normalized_hint not in allowed_hints:
            raise AppError(
                422,
                "UNSUPPORTED_MEDIA_TYPE",
                f"MIME type '{normalized_hint}' is not supported for {payload.media_type}.",
            )

        ext = allowed_hints[normalized_hint]
        media_id = str(uuid4())
        storage_path = f"patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}"
        thumbnail_status = "not_applicable" if payload.media_type == "audio" else "pending"

        self.memory_repo.create_memory_media(
            media_id=media_id,
            memory_id=memory_id,
            patient_id=patient_id,
            media_type=payload.media_type,
            storage_bucket=ORIGINALS_BUCKET,
            storage_path=storage_path,
            thumbnail_status=thumbnail_status,
            original_filename=payload.original_filename,
            mime_type=normalized_hint,
            file_size_bytes=payload.file_size_hint,
            alt_text=payload.alt_text,
            sort_order=payload.sort_order,
            created_by=user_id,
        )

        upload_url = self.memory_repo.create_signed_upload_url(ORIGINALS_BUCKET, storage_path)
        thumb_upload_url: str | None = None
        if payload.media_type in ("image", "video") and payload.include_thumbnail:
            thumb_path = f"patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp"
            thumb_upload_url = self.memory_repo.create_signed_upload_url(
                THUMBNAILS_BUCKET, thumb_path
            )

        return UploadIntentResponse(
            media_id=media_id,
            upload_url=upload_url,
            thumbnail_upload_url=thumb_upload_url,
            upload_status="pending",
            thumbnail_status=thumbnail_status,
        )

    def confirm_media_upload(
        self,
        *,
        user_id: str,
        patient_id: str,
        memory_id: str,
        media_id: str,
        has_thumbnail: bool = False,
    ) -> tuple[dict, bool]:
        self._require_patient_access(user_id, patient_id)

        media = self.memory_repo.claim_media_for_verification(media_id, memory_id, patient_id)
        if not media:
            existing = self.memory_repo.get_media_by_id(media_id, memory_id, patient_id)
            if not existing:
                raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")
            raise AppError(
                409,
                "INVALID_UPLOAD_STATE",
                "Media upload is already being verified or has already been processed.",
            )

        storage_path = media["storage_path"]
        storage_bucket = media["storage_bucket"]
        thumb_path = f"patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp"
        failed_thumb = "not_applicable" if media["media_type"] == "audio" else "failed"

        try:
            obj_size = self.memory_repo.get_object_size(storage_bucket, storage_path)
        except Exception:
            obj_size = None

        if obj_size is not None and (obj_size <= 0 or obj_size > MAX_ORIGINAL_BYTES):
            self._safe_delete_storage(
                storage_bucket, storage_path, media_id=media_id, patient_id=patient_id
            )
            self._mark_verification_failed(media_id, memory_id, patient_id, failed_thumb)
            raise AppError(
                422,
                "UPLOAD_VERIFICATION_FAILED",
                "Uploaded object is empty or exceeds maximum allowed size of 50 MB.",
            )

        try:
            raw_bytes = self.memory_repo.download_object(storage_bucket, storage_path)
        except Exception as exc:
            self._mark_verification_failed(media_id, memory_id, patient_id, failed_thumb)
            raise AppError(
                422,
                "UPLOAD_VERIFICATION_FAILED",
                "Uploaded media object could not be found in storage.",
            ) from exc

        try:
            verified = verify_media_bytes(
                raw_bytes,
                declared_media_type=media["media_type"],
                is_thumbnail=False,
            )
        except AppError:
            self._safe_delete_storage(
                storage_bucket, storage_path, media_id=media_id, patient_id=patient_id
            )
            if has_thumbnail:
                self._safe_delete_storage(
                    THUMBNAILS_BUCKET, thumb_path, media_id=media_id, patient_id=patient_id
                )
            self._mark_verification_failed(media_id, memory_id, patient_id, failed_thumb)
            raise

        updates: dict = {
            "upload_status": "uploaded",
            "mime_type": verified.mime_type,
            "file_size_bytes": verified.file_size_bytes,
            "metadata": verified.metadata,
        }

        thumbnail_verified = False
        if media["media_type"] == "audio":
            updates["thumbnail_status"] = "not_applicable"
            updates["thumbnail_bucket"] = None
            updates["thumbnail_path"] = None
        elif has_thumbnail:
            try:
                thumb_size = self.memory_repo.get_object_size(THUMBNAILS_BUCKET, thumb_path)
                if thumb_size is not None and (thumb_size <= 0 or thumb_size > MAX_THUMBNAIL_BYTES):
                    raise AppError(422, "UPLOAD_VERIFICATION_FAILED", "Thumbnail exceeds size limit.")
                thumb_bytes = self.memory_repo.download_object(THUMBNAILS_BUCKET, thumb_path)
                verify_media_bytes(
                    thumb_bytes,
                    declared_media_type="image",
                    is_thumbnail=True,
                )
                updates["thumbnail_status"] = "ready"
                updates["thumbnail_bucket"] = THUMBNAILS_BUCKET
                updates["thumbnail_path"] = thumb_path
                thumbnail_verified = True
            except Exception:
                self._safe_delete_storage(
                    THUMBNAILS_BUCKET, thumb_path, media_id=media_id, patient_id=patient_id
                )
                updates["thumbnail_status"] = "failed"
                updates["thumbnail_bucket"] = None
                updates["thumbnail_path"] = None
        else:
            updates["thumbnail_status"] = "failed"
            updates["thumbnail_bucket"] = None
            updates["thumbnail_path"] = None

        try:
            updated = self.memory_repo.update_media_fields_if_status(
                media_id,
                memory_id,
                patient_id,
                expected_upload_status="verifying",
                updates=updates,
            )
        except Exception as exc:
            raise AppError(
                500,
                "UPLOAD_CONFIRMATION_FAILED",
                "Could not persist upload verification state.",
            ) from exc

        if not updated:
            raise AppError(
                409,
                "INVALID_UPLOAD_STATE",
                "Media upload state changed unexpectedly during verification.",
            )
        return self._attach_signed_urls(updated), thumbnail_verified

    def get_media(
        self, *, user_id: str, patient_id: str, memory_id: str, media_id: str
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        media = self.memory_repo.get_media_by_id(media_id, memory_id, patient_id)
        if not media:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")
        return self._attach_signed_urls(media)

    def update_media_metadata(
        self,
        *,
        user_id: str,
        patient_id: str,
        memory_id: str,
        media_id: str,
        payload: MemoryMediaMetadataUpdate,
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        if memory.get("approval_status") != "pending_review":
            raise AppError(
                409,
                "MEMORY_NOT_EDITABLE",
                "Media metadata can only be edited when the parent memory is pending_review.",
            )

        media = self.memory_repo.get_media_by_id(media_id, memory_id, patient_id)
        if not media:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return self._attach_signed_urls(media)

        updated = self.memory_repo.update_media_fields(media_id, memory_id, patient_id, updates)
        if not updated:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")
        return self._attach_signed_urls(updated)

    def retry_thumbnail(
        self, *, user_id: str, patient_id: str, memory_id: str, media_id: str
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        media = self.memory_repo.get_media_by_id(media_id, memory_id, patient_id)
        if not media:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")
        if media.get("upload_status") != "uploaded":
            raise AppError(
                409,
                "MEDIA_NOT_UPLOADED",
                "Thumbnail can only be generated after the original file is verified.",
            )
        if media.get("media_type") == "audio":
            raise AppError(
                422,
                "THUMBNAIL_NOT_APPLICABLE",
                "Thumbnails are not applicable for audio memories.",
            )

        thumb_path = f"patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp"
        try:
            original_bytes = self.memory_repo.download_object(
                media["storage_bucket"], media["storage_path"]
            )
            thumb_bytes = generate_webp_thumbnail(
                original_bytes,
                media_type=media["media_type"],
                mime_type=media["mime_type"],
            )
            self.memory_repo.upload_object(
                THUMBNAILS_BUCKET, thumb_path, thumb_bytes, "image/webp"
            )
            updated = self.memory_repo.update_media_fields(
                media_id,
                memory_id,
                patient_id,
                {
                    "thumbnail_status": "ready",
                    "thumbnail_bucket": THUMBNAILS_BUCKET,
                    "thumbnail_path": thumb_path,
                },
            )
            return self._attach_signed_urls(updated or media)
        except AppError as exc:
            self.memory_repo.update_media_fields(
                media_id,
                memory_id,
                patient_id,
                {"thumbnail_status": "failed", "thumbnail_bucket": None, "thumbnail_path": None},
            )
            raise exc
        except Exception as exc:
            self.memory_repo.update_media_fields(
                media_id,
                memory_id,
                patient_id,
                {"thumbnail_status": "failed", "thumbnail_bucket": None, "thumbnail_path": None},
            )
            raise AppError(
                422,
                "THUMBNAIL_GENERATION_FAILED",
                "Thumbnail generation failed; original media remains intact.",
            ) from exc

    def delete_media(
        self, *, user_id: str, patient_id: str, memory_id: str, media_id: str
    ) -> None:
        self._require_patient_owner(user_id, patient_id)
        media = self.memory_repo.get_media_by_id(media_id, memory_id, patient_id)
        if not media:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")

        self._delete_storage_assets_strict([media])

        deleted = self.memory_repo.delete_media(media_id, memory_id, patient_id)
        if not deleted:
            raise AppError(404, "MEDIA_NOT_FOUND", "Media asset not found.")

    # ------------------------------------------------------------------
    # AI Suggestions (Transactional RPC + Audit)
    # ------------------------------------------------------------------

    def list_suggestions(self, *, user_id: str, patient_id: str, memory_id: str) -> list[dict]:
        self._require_patient_access(user_id, patient_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        return self.memory_repo.list_suggestions_for_memory(memory_id, patient_id)

    def review_suggestions(
        self,
        *,
        user_id: str,
        user_email: str | None,
        patient_id: str,
        action: str,
        items: list[SuggestionReviewItem],
    ) -> list[dict]:
        self._require_patient_access(user_id, patient_id)
        if not items:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "At least one suggestion must be explicitly selected.",
            )

        actor_label = self._resolve_actor_label(user_id, user_email)
        rpc_items = [
            {
                "suggestion_id": str(item.suggestion_id),
                "version": item.version,
                "edits": item.edits if action == "approve" else None,
                "review_note": item.review_note,
            }
            for item in items
        ]

        try:
            return self.memory_repo.rpc_review_suggestions(
                patient_id=patient_id,
                actor_id=user_id,
                actor_label=actor_label,
                action=action,
                items=rpc_items,
            )
        except Exception as exc:
            msg = str(exc)
            if "FORBIDDEN_PATIENT" in msg:
                raise AppError(403, "FORBIDDEN_PATIENT", "Only owner or family caregivers can review suggestions.") from exc
            if "CONFLICT" in msg:
                raise AppError(
                    409,
                    "SUGGESTION_VERSION_CONFLICT",
                    "One or more suggestions were modified by another caregiver. Refresh and retry.",
                ) from exc
            if "INVALID_TRANSITION" in msg:
                raise AppError(409, "INVALID_STATUS_TRANSITION", "One or more suggestions are already in the requested status.") from exc
            if "SUGGESTION_NOT_FOUND" in msg:
                raise AppError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found.") from exc
            if any(code in msg for code in ("INVALID_ARGUMENT", "INVALID_ACTION", "INVALID_ITEMS", "INVALID_EDITS", "INVALID_ACTOR")):
                raise AppError(422, "VALIDATION_ERROR", msg) from exc
            raise AppError(
                500,
                "APPROVAL_TRANSACTION_FAILED",
                "Could not complete suggestion review and audit logging.",
            ) from exc

    # ------------------------------------------------------------------
    # Collections
    # ------------------------------------------------------------------

    def create_collection(
        self, *, user_id: str, patient_id: str, payload: CollectionCreate
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        return self.memory_repo.create_collection(
            patient_id=patient_id,
            created_by=user_id,
            title=payload.title,
            description=payload.description,
        )

    def list_collections(self, *, user_id: str, patient_id: str) -> list[dict]:
        self._require_patient_access(user_id, patient_id)
        return self.memory_repo.list_collections_for_patient(patient_id)

    def update_collection(
        self,
        *,
        user_id: str,
        patient_id: str,
        collection_id: str,
        payload: CollectionUpdate,
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        existing = self.memory_repo.get_collection_by_id(collection_id, patient_id)
        if not existing:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return existing
        updated = self.memory_repo.update_collection(collection_id, patient_id, updates)
        if not updated:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")
        return updated

    def delete_collection(self, *, user_id: str, patient_id: str, collection_id: str) -> None:
        self._require_patient_owner(user_id, patient_id)
        existing = self.memory_repo.get_collection_by_id(collection_id, patient_id)
        if not existing:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")
        deleted = self.memory_repo.delete_collection(collection_id, patient_id)
        if not deleted:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")

    def add_collection_item(
        self,
        *,
        user_id: str,
        patient_id: str,
        collection_id: str,
        payload: CollectionItemCreate,
    ) -> dict:
        self._require_patient_access(user_id, patient_id)
        collection = self.memory_repo.get_collection_by_id(collection_id, patient_id)
        if not collection:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")

        memory_id = str(payload.memory_id)
        memory = self.memory_repo.get_memory_by_id(memory_id, patient_id)
        if not memory:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")

        return self.memory_repo.add_collection_item(
            collection_id=collection_id,
            memory_id=memory_id,
            patient_id=patient_id,
            sort_order=payload.sort_order,
        )

    def remove_collection_item(
        self,
        *,
        user_id: str,
        patient_id: str,
        collection_id: str,
        memory_id: str,
    ) -> None:
        self._require_patient_access(user_id, patient_id)
        collection = self.memory_repo.get_collection_by_id(collection_id, patient_id)
        if not collection:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Collection not found.")
        removed = self.memory_repo.remove_collection_item(collection_id, memory_id, patient_id)
        if not removed:
            raise AppError(404, "COLLECTION_ITEM_NOT_FOUND", "Collection item not found.")

    # ------------------------------------------------------------------
    # Storage Cleanup Helpers
    # ------------------------------------------------------------------

    def _delete_storage_assets_strict(self, media_rows: list[dict]) -> None:
        """
        Remove original and thumbnail Storage objects BEFORE deleting database rows.
        Aborts with 502 STORAGE_CLEANUP_FAILED if any removal fails so database records
        are never orphaned from still-existing Storage objects.
        """
        for row in media_rows:
            if row.get("storage_path"):
                try:
                    self.memory_repo.delete_object(
                        row.get("storage_bucket") or ORIGINALS_BUCKET,
                        row["storage_path"],
                    )
                except Exception as exc:
                    logger.warning(
                        "Aborting DB delete; failed to remove original object media_id=%s (%s)",
                        row.get("id"),
                        type(exc).__name__,
                    )
                    raise AppError(
                        502,
                        "STORAGE_CLEANUP_FAILED",
                        "Could not remove media files from storage; please retry.",
                    ) from exc

            if row.get("thumbnail_path"):
                try:
                    self.memory_repo.delete_object(
                        row.get("thumbnail_bucket") or THUMBNAILS_BUCKET,
                        row["thumbnail_path"],
                    )
                except Exception as exc:
                    logger.warning(
                        "Aborting DB delete; failed to remove thumbnail object media_id=%s (%s)",
                        row.get("id"),
                        type(exc).__name__,
                    )
                    raise AppError(
                        502,
                        "STORAGE_CLEANUP_FAILED",
                        "Could not remove media thumbnail from storage; please retry.",
                    ) from exc

    def _mark_verification_failed(
        self, media_id: str, memory_id: str, patient_id: str, failed_thumb: str
    ) -> None:
        try:
            self.memory_repo.update_media_fields_if_status(
                media_id,
                memory_id,
                patient_id,
                expected_upload_status="verifying",
                updates={"upload_status": "failed", "thumbnail_status": failed_thumb},
            )
        except Exception as exc:
            logger.warning(
                "Failed to persist failed upload_status for media_id=%s (%s)",
                media_id,
                type(exc).__name__,
            )

    def _safe_delete_storage(
        self,
        bucket: str,
        path: str,
        *,
        media_id: str | None = None,
        patient_id: str | None = None,
    ) -> None:
        try:
            self.memory_repo.delete_object(bucket, path)
        except Exception as exc:
            logger.warning(
                "Storage cleanup failed: bucket=%s media_id=%s patient_id=%s error_type=%s",
                bucket,
                media_id,
                patient_id,
                type(exc).__name__,
            )
