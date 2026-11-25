from functools import lru_cache
from supabase import Client, create_client

from app.core.config import settings
from app.core.errors import AppError


@lru_cache(maxsize=1)
def get_supabase_admin() -> Client:
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        raise AppError(500, "INTERNAL_ERROR", "Supabase backend credentials are not configured.")
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)


class PatientRepository:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client or get_supabase_admin()

    def get_caregiver_profile(self, caregiver_id: str) -> dict | None:
        resp = (
            self.client.table("caregiver_profiles")
            .select("id, display_name, created_at")
            .eq("id", caregiver_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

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
        return resp.data or []

    def get_patient_by_id(self, patient_id: str) -> dict | None:
        resp = (
            self.client.table("patients")
            .select("*")
            .eq("id", patient_id)
            .limit(1)
            .execute()
        )
        return resp.data[0] if resp.data else None

    def update_patient(self, patient_id: str, updates: dict) -> dict | None:
        resp = (
            self.client.table("patients")
            .update(updates)
            .eq("id", patient_id)
            .execute()
        )
        return resp.data[0] if resp.data else None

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
