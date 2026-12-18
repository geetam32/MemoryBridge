import threading
import httpx
from postgrest.exceptions import APIError as PostgrestAPIError
from supabase import Client, create_client
from supabase.lib.client_options import SyncClientOptions

from app.core.config import settings
from app.core.errors import AppError

_thread_local_supabase = threading.local()


def get_supabase_admin() -> Client:
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        raise AppError(500, "INTERNAL_ERROR", "Supabase backend credentials are not configured.")
    cache_key = (settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    cached_key = getattr(_thread_local_supabase, "key", None)
    cached_client = getattr(_thread_local_supabase, "client", None)
    if cached_client is not None and cached_key == cache_key:
        return cached_client
    client = create_client(
        settings.SUPABASE_URL,
        settings.SUPABASE_SERVICE_ROLE_KEY,
        options=SyncClientOptions(
            httpx_client=httpx.Client(
                http2=False,
                timeout=30.0,
                transport=httpx.HTTPTransport(retries=3),
            )
        ),
    )
    _thread_local_supabase.key = cache_key
    _thread_local_supabase.client = client
    return client


def _hydrate_patient_row(row: dict | None) -> dict | None:
    if not row:
        return None
    out = dict(row)
    if "speech_cloud_consent" not in out or out.get("speech_cloud_consent") is None:
        prefs = out.get("accessibility_preferences") or {}
        out["speech_cloud_consent"] = bool(prefs.get("allow_cloud_voice", False))
    return out


class PatientRepository:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client or get_supabase_admin()

    def get_caregiver_profile(self, caregiver_id: str) -> dict | None:
        resp = (
            self.client.table("caregiver_profiles")
            .select("*")
            .eq("id", caregiver_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def update_caregiver_profile(self, caregiver_id: str, updates: dict) -> dict | None:
        resp = (
            self.client.table("caregiver_profiles")
            .upsert({"id": caregiver_id, **updates}, on_conflict="id")
            .execute()
        )
        return resp.data[0] if resp.data else None

    def list_access_for_caregiver(self, caregiver_id: str) -> list[dict]:
        resp = (
            self.client.table("caregiver_patient_access")
            .select("id, patient_id, role, status")
            .eq("caregiver_id", caregiver_id)
            .execute()
        )
        return resp.data or []

    def create_patient(
        self,
        *,
        created_by: str,
        display_name: str,
        preferred_language: str,
        accessibility_preferences: dict,
    ) -> dict:
        # Owner access row is created automatically by the DB trigger on_patient_created.
        resp = (
            self.client.table("patients")
            .insert(
                {
                    "display_name": display_name,
                    "preferred_language": preferred_language,
                    "accessibility_preferences": accessibility_preferences,
                    "created_by": created_by,
                }
            )
            .execute()
        )
        return resp.data[0]

    def list_patients_for_caregiver(self, caregiver_id: str) -> list[dict]:
        access_resp = (
            self.client.table("caregiver_patient_access")
            .select("patient_id")
            .eq("caregiver_id", caregiver_id)
            .eq("status", "active")
            .execute()
        )
        patient_ids = [row["patient_id"] for row in (access_resp.data or [])]
        if not patient_ids:
            return []

        resp = (
            self.client.table("patients")
            .select("*")
            .in_("id", patient_ids)
            .order("created_at", desc=False)
            .execute()
        )
        return [_hydrate_patient_row(r) for r in (resp.data or []) if r]

    def get_patient_by_id(self, patient_id: str) -> dict | None:
        resp = (
            self.client.table("patients")
            .select("*")
            .eq("id", patient_id)
            .limit(1)
            .execute()
        )
        return _hydrate_patient_row(resp.data[0]) if resp.data else None

    def update_patient(self, patient_id: str, updates: dict) -> dict | None:
        try:
            resp = (
                self.client.table("patients")
                .update(updates)
                .eq("id", patient_id)
                .execute()
            )
            return _hydrate_patient_row(resp.data[0]) if resp.data else None
        except PostgrestAPIError as exc:
            if "42703" not in str(exc) and "speech_cloud_consent" not in str(exc) and "speech_consent_updated_at" not in str(exc):
                raise
            # Hosted DB lacks migration 006 columns; persist consent inside accessibility_preferences JSONB
            fallback_updates = {
                k: v for k, v in updates.items() if k not in {"speech_cloud_consent", "speech_consent_updated_at"}
            }
            if "speech_cloud_consent" in updates:
                current = self.get_patient_by_id(patient_id) or {}
                prefs = dict(fallback_updates.get("accessibility_preferences") or current.get("accessibility_preferences") or {})
                prefs["allow_cloud_voice"] = bool(updates["speech_cloud_consent"])
                if updates.get("speech_consent_updated_at"):
                    prefs["speech_consent_updated_at"] = updates["speech_consent_updated_at"]
                fallback_updates["accessibility_preferences"] = prefs
            if not fallback_updates:
                return self.get_patient_by_id(patient_id)
            resp = (
                self.client.table("patients")
                .update(fallback_updates)
                .eq("id", patient_id)
                .execute()
            )
            return _hydrate_patient_row(resp.data[0]) if resp.data else None

    def get_active_access(self, caregiver_id: str, patient_id: str) -> dict | None:
        resp = (
            self.client.table("caregiver_patient_access")
            .select("*")
            .eq("caregiver_id", caregiver_id)
            .eq("patient_id", patient_id)
            .eq("status", "active")
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def get_access_by_id(self, access_id: str, patient_id: str) -> dict | None:
        resp = (
            self.client.table("caregiver_patient_access")
            .select("*")
            .eq("id", access_id)
            .eq("patient_id", patient_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def upsert_access(self, *, patient_id: str, caregiver_id: str, role: str) -> dict:
        resp = (
            self.client.table("caregiver_patient_access")
            .upsert(
                {
                    "patient_id": patient_id,
                    "caregiver_id": caregiver_id,
                    "role": role,
                    "status": "active",
                },
                on_conflict="caregiver_id,patient_id",
            )
            .execute()
        )
        return resp.data[0]

    def update_access_status(self, access_id: str, status: str) -> dict | None:
        resp = (
            self.client.table("caregiver_patient_access")
            .update({"status": status})
            .eq("id", access_id)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def count_active_owners(self, patient_id: str) -> int:
        resp = (
            self.client.table("caregiver_patient_access")
            .select("id")
            .eq("patient_id", patient_id)
            .eq("role", "owner")
            .eq("status", "active")
            .execute()
        )
        return len(resp.data or [])

    # ------------------------------------------------------------------
    # Patient Invitations (requires migration 009)
    # ------------------------------------------------------------------

    def create_invitation(self, payload: dict) -> dict:
        try:
            resp = self.client.table("patient_invitations").insert(payload).execute()
            return resp.data[0]
        except Exception as exc:
            if "patient_invitations" in str(exc).lower() or "does not exist" in str(exc).lower():
                raise AppError(
                    503,
                    "INVITATIONS_SCHEMA_UNAVAILABLE",
                    "Invitation schema is not available in the active database.",
                ) from exc
            raise

    def list_invitations_for_patient(self, patient_id: str) -> list[dict]:
        try:
            resp = (
                self.client.table("patient_invitations")
                .select("*")
                .eq("patient_id", patient_id)
                .order("created_at", desc=True)
                .execute()
            )
            return resp.data or []
        except Exception:
            return []

    def get_invitation_by_id(self, invitation_id: str, patient_id: str) -> dict | None:
        try:
            resp = (
                self.client.table("patient_invitations")
                .select("*")
                .eq("id", invitation_id)
                .eq("patient_id", patient_id)
                .limit(1)
                .execute()
            )
            return resp.data[0] if resp.data else None
        except Exception:
            return None

    def cancel_invitation(self, invitation_id: str, patient_id: str, cancelled_by: str, cancelled_at: str) -> dict | None:
        resp = (
            self.client.table("patient_invitations")
            .update({"status": "cancelled", "cancelled_by": cancelled_by, "cancelled_at": cancelled_at})
            .eq("id", invitation_id)
            .eq("patient_id", patient_id)
            .eq("status", "pending")
            .execute()
        )
        return resp.data[0] if resp.data else None

    def list_pending_invitations_for_email(self, email: str) -> list[dict]:
        try:
            resp = (
                self.client.table("patient_invitations")
                .select("*")
                .ilike("invited_email", email.strip().lower())
                .eq("status", "pending")
                .order("created_at", desc=True)
                .execute()
            )
            return resp.data or []
        except Exception:
            return []

    def accept_invitation_by_hash(self, *, token_hash: str, user_id: str, user_email: str) -> dict:
        try:
            resp = self.client.rpc(
                "accept_patient_invitation",
                {
                    "p_token_hash": token_hash,
                    "p_accepting_user_id": user_id,
                    "p_accepting_email": user_email.strip().lower(),
                },
            ).execute()
            if resp.data:
                return resp.data[0] if isinstance(resp.data, list) else resp.data
            raise AppError(404, "INVITATION_NOT_FOUND", "Invitation not found.")
        except AppError:
            raise
        except Exception as exc:
            msg = str(exc)
            if "INVITATION_NOT_FOUND" in msg:
                raise AppError(404, "INVITATION_NOT_FOUND", "Invitation not found.") from exc
            if "INVITATION_EXPIRED" in msg:
                raise AppError(410, "INVITATION_EXPIRED", "This invitation has expired.") from exc
            if "INVITATION_EMAIL_MISMATCH" in msg:
                raise AppError(403, "INVITATION_EMAIL_MISMATCH", "This invitation was issued to a different email.") from exc
            if "INVITATION_NOT_PENDING" in msg:
                raise AppError(409, "INVITATION_ALREADY_USED", "This invitation is no longer pending.") from exc
            if "accept_patient_invitation" in msg.lower() or "does not exist" in msg.lower():
                raise AppError(
                    503,
                    "INVITATIONS_SCHEMA_UNAVAILABLE",
                    "Invitation schema is not available in the active database.",
                ) from exc
            raise AppError(400, "INVITATION_ACCEPT_FAILED", "Could not accept invitation.") from exc
