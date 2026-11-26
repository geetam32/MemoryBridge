from datetime import datetime, timezone
from supabase import Client

from app.repositories.patient_repository import get_supabase_admin


class MemoryRepository:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client or get_supabase_admin()

    # ------------------------------------------------------------------
    # Memories
    # ------------------------------------------------------------------

    def create_memory(
        self,
        *,
        patient_id: str,
        created_by: str,
        title: str,
        caption: str | None,
        story_text: str | None,
        category: str,
        event_date: str | None,
        people_notes: str | None,
        language: str,
    ) -> dict:
        resp = (
            self.client.table("memories")
            .insert(
                {
                    "patient_id": patient_id,
                    "created_by": created_by,
                    "title": title,
                    "caption": caption,
                    "story_text": story_text,
                    "category": category,
                    "event_date": event_date,
                    "people_notes": people_notes,
                    "language": language,
                    "approval_status": "pending_review",
                }
            )
            .execute()
        )
        return resp.data[0]

    def list_memories_for_patient(
        self,
        patient_id: str,
        *,
        category: str | None = None,
        approval_status: str | None = None,
    ) -> list[dict]:
        query = (
            self.client.table("memories")
            .select("*")
            .eq("patient_id", patient_id)
        )
        if category is not None:
            query = query.eq("category", category)
        if approval_status is not None:
            query = query.eq("approval_status", approval_status)
        resp = query.order("created_at", desc=True).execute()
        return resp.data or []

    def get_memory_by_id(self, memory_id: str, patient_id: str) -> dict | None:
        resp = (
            self.client.table("memories")
            .select("*")
            .eq("id", memory_id)
            .eq("patient_id", patient_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def update_memory(self, memory_id: str, patient_id: str, updates: dict) -> dict | None:
        resp = (
            self.client.table("memories")
            .update(updates)
            .eq("id", memory_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def delete_memory(self, memory_id: str, patient_id: str) -> bool:
        resp = (
            self.client.table("memories")
            .delete()
            .eq("id", memory_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return bool(resp.data)

    # ------------------------------------------------------------------
    # Memory Media
    # ------------------------------------------------------------------

    def create_memory_media(
        self,
        *,
        media_id: str,
        memory_id: str,
        patient_id: str,
        media_type: str,
        storage_bucket: str,
        storage_path: str,
        thumbnail_status: str,
        original_filename: str,
        mime_type: str,
        file_size_bytes: int,
        alt_text: str | None,
        sort_order: int,
        created_by: str,
    ) -> dict:
        resp = (
            self.client.table("memory_media")
            .insert(
                {
                    "id": media_id,
                    "memory_id": memory_id,
                    "patient_id": patient_id,
                    "media_type": media_type,
                    "storage_bucket": storage_bucket,
                    "storage_path": storage_path,
                    "thumbnail_status": thumbnail_status,
                    "thumbnail_bucket": None,
                    "thumbnail_path": None,
                    "original_filename": original_filename,
                    "mime_type": mime_type,
                    "file_size_bytes": file_size_bytes,
                    "upload_status": "pending",
                    "alt_text": alt_text,
                    "sort_order": sort_order,
                    "created_by": created_by,
                }
            )
            .execute()
        )
        return resp.data[0]

    def get_media_by_id(self, media_id: str, memory_id: str, patient_id: str) -> dict | None:
        resp = (
            self.client.table("memory_media")
            .select("*")
            .eq("id", media_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def list_media_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        resp = (
            self.client.table("memory_media")
            .select("*")
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .order("sort_order", desc=False)
            .execute()
        )
        return resp.data or []

    def update_media_fields(
        self, media_id: str, memory_id: str, patient_id: str, updates: dict
    ) -> dict | None:
        resp = (
            self.client.table("memory_media")
            .update(updates)
            .eq("id", media_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def claim_media_for_verification(
        self, media_id: str, memory_id: str, patient_id: str
    ) -> dict | None:
        """
        Atomically transition a media row from 'pending' to 'verifying'.
        Returns the claimed row if exactly one caller succeeded, else None.
        """
        now_iso = datetime.now(timezone.utc).isoformat()
        resp = (
            self.client.table("memory_media")
            .update({"upload_status": "verifying", "verifying_started_at": now_iso})
            .eq("id", media_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .eq("upload_status", "pending")
            .execute()
        )
        return resp.data[0] if resp.data else None

    def update_media_fields_if_status(
        self,
        media_id: str,
        memory_id: str,
        patient_id: str,
        *,
        expected_upload_status: str,
        updates: dict,
    ) -> dict | None:
        resp = (
            self.client.table("memory_media")
            .update(updates)
            .eq("id", media_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .eq("upload_status", expected_upload_status)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def delete_media(self, media_id: str, memory_id: str, patient_id: str) -> bool:
        resp = (
            self.client.table("memory_media")
            .delete()
            .eq("id", media_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return bool(resp.data)

    # ------------------------------------------------------------------
    # AI Suggestions
    # ------------------------------------------------------------------

    def list_suggestions_for_memory(self, memory_id: str, patient_id: str) -> list[dict]:
        resp = (
            self.client.table("memory_ai_suggestions")
            .select("*")
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .order("created_at", desc=False)
            .execute()
        )
        return resp.data or []

    # ------------------------------------------------------------------
    # Transactional Approval RPCs
    # ------------------------------------------------------------------

    def rpc_set_memory_approval(
        self,
        *,
        patient_id: str,
        memory_id: str,
        actor_id: str,
        actor_label: str,
        new_status: str,
        note: str | None = None,
    ) -> dict:
        resp = self.client.rpc(
            "rpc_set_memory_approval",
            {
                "p_patient_id": patient_id,
                "p_memory_id": memory_id,
                "p_actor_id": actor_id,
                "p_actor_label": actor_label,
                "p_new_status": new_status,
                "p_note": note,
            },
        ).execute()
        if isinstance(resp.data, list):
            return resp.data[0]
        return resp.data

    def rpc_review_suggestions(
        self,
        *,
        patient_id: str,
        actor_id: str,
        actor_label: str,
        action: str,
        items: list[dict],
    ) -> list[dict]:
        resp = self.client.rpc(
            "rpc_review_suggestions",
            {
                "p_patient_id": patient_id,
                "p_actor_id": actor_id,
                "p_actor_label": actor_label,
                "p_action": action,
                "p_items": items,
            },
        ).execute()
        return resp.data or []

    # ------------------------------------------------------------------
    # Collections
    # ------------------------------------------------------------------

    def create_collection(
        self,
        *,
        patient_id: str,
        created_by: str,
        title: str,
        description: str | None,
    ) -> dict:
        resp = (
            self.client.table("memory_collections")
            .insert(
                {
                    "patient_id": patient_id,
                    "created_by": created_by,
                    "title": title,
                    "description": description,
                }
            )
            .execute()
        )
        return resp.data[0]

    def list_collections_for_patient(self, patient_id: str) -> list[dict]:
        resp = (
            self.client.table("memory_collections")
            .select("*")
            .eq("patient_id", patient_id)
            .order("created_at", desc=True)
            .execute()
        )
        return resp.data or []

    def get_collection_by_id(self, collection_id: str, patient_id: str) -> dict | None:
        resp = (
            self.client.table("memory_collections")
            .select("*")
            .eq("id", collection_id)
            .eq("patient_id", patient_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def update_collection(self, collection_id: str, patient_id: str, updates: dict) -> dict | None:
        resp = (
            self.client.table("memory_collections")
            .update(updates)
            .eq("id", collection_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def delete_collection(self, collection_id: str, patient_id: str) -> bool:
        resp = (
            self.client.table("memory_collections")
            .delete()
            .eq("id", collection_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return bool(resp.data)

    def add_collection_item(
        self,
        *,
        collection_id: str,
        memory_id: str,
        patient_id: str,
        sort_order: int = 0,
    ) -> dict:
        resp = (
            self.client.table("collection_items")
            .insert(
                {
                    "collection_id": collection_id,
                    "memory_id": memory_id,
                    "patient_id": patient_id,
                    "sort_order": sort_order,
                }
            )
            .execute()
        )
        return resp.data[0]

    def remove_collection_item(self, collection_id: str, memory_id: str, patient_id: str) -> bool:
        resp = (
            self.client.table("collection_items")
            .delete()
            .eq("collection_id", collection_id)
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return bool(resp.data)

    # ------------------------------------------------------------------
    # Storage Helpers (Signed URLs & Verification IO)
    # ------------------------------------------------------------------

    def create_signed_upload_url(self, bucket: str, path: str) -> str:
        res = self.client.storage.from_(bucket).create_signed_upload_url(
            path, options={"upsert": "false"}
        )
        if isinstance(res, dict):
            return res.get("signed_url") or res.get("signedUrl") or res.get("url") or ""
        return getattr(res, "signed_url", "") or getattr(res, "signedUrl", "")

    def create_signed_read_url(self, bucket: str, path: str, expires_in: int = 900) -> str:
        res = self.client.storage.from_(bucket).create_signed_url(path, expires_in)
        if isinstance(res, dict):
            return res.get("signedURL") or res.get("signed_url") or ""
        return getattr(res, "signed_url", "") or ""

    def get_object_size(self, bucket: str, path: str) -> int | None:
        """
        Query object metadata size before downloading when supported by storage3.
        Returns integer byte size if present, or None if metadata is unavailable.
        """
        info = self.client.storage.from_(bucket).info(path)
        if isinstance(info, dict):
            raw_size = info.get("size") or (info.get("metadata") or {}).get("size")
            if raw_size is not None:
                return int(raw_size)
        return None

    def upload_object(self, bucket: str, path: str, data: bytes, content_type: str) -> None:
        self.client.storage.from_(bucket).upload(
            path,
            data,
            file_options={"content-type": content_type, "upsert": "true"},
        )

    def download_object(self, bucket: str, path: str) -> bytes:
        return self.client.storage.from_(bucket).download(path)

    def delete_object(self, bucket: str, path: str) -> None:
        self.client.storage.from_(bucket).remove([path])
