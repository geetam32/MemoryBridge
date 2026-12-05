from datetime import datetime, timezone

from app.core.errors import AppError
from app.repositories.patient_repository import PatientRepository
from app.schemas.auth import CaregiverRead
from app.schemas.patient import (
    PatientAccessCreate,
    PatientAccessUpdate,
    PatientCreate,
    PatientUpdate,
)


class PatientService:
    def __init__(self, repo: PatientRepository | None = None) -> None:
        self.repo = repo or PatientRepository()

    def get_me(self, *, user_id: str, email: str | None) -> CaregiverRead:
        profile = self.repo.get_caregiver_profile(user_id)
        if not profile:
            return CaregiverRead(id=user_id, display_name="", email=email, created_at=None)
        return CaregiverRead(
            id=profile["id"],
            display_name=profile.get("display_name", ""),
            email=email,
            created_at=profile.get("created_at"),
        )

    def create_patient(self, *, user_id: str, payload: PatientCreate) -> dict:
        return self.repo.create_patient(
            created_by=user_id,
            display_name=payload.display_name,
            preferred_language=payload.preferred_language,
            accessibility_preferences=payload.accessibility_preferences.model_dump(),
        )

    def list_patients(self, *, user_id: str) -> list[dict]:
        return self.repo.list_patients_for_caregiver(user_id)

    def get_patient(self, *, patient_id: str) -> dict:
        patient = self.repo.get_patient_by_id(patient_id)
        if not patient:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        return patient

    def update_patient(self, *, patient_id: str, payload: PatientUpdate) -> dict:
        updates = {}
        if payload.display_name is not None:
            updates["display_name"] = payload.display_name
        if payload.preferred_language is not None:
            updates["preferred_language"] = payload.preferred_language
        if payload.accessibility_preferences is not None:
            updates["accessibility_preferences"] = payload.accessibility_preferences.model_dump()
        if payload.speech_cloud_consent is not None:
            updates["speech_cloud_consent"] = payload.speech_cloud_consent
            updates["speech_consent_updated_at"] = datetime.now(timezone.utc).isoformat()

        if not updates:
            return self.get_patient(patient_id=patient_id)

        updated = self.repo.update_patient(patient_id, updates)
        if not updated:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        return updated

    def grant_access(self, *, patient_id: str, payload: PatientAccessCreate) -> dict:
        return self.repo.upsert_access(
            patient_id=patient_id,
            caregiver_id=str(payload.caregiver_id),
            role=payload.role,
        )

    def update_access(
        self,
        *,
        patient_id: str,
        access_id: str,
        payload: PatientAccessUpdate,
    ) -> dict:
        access_row = self.repo.get_access_by_id(access_id, patient_id)
        if not access_row:
            raise AppError(404, "ACCESS_NOT_FOUND", "Access record not found.")

        if (
            payload.status == "revoked"
            and access_row["role"] == "owner"
            and access_row["status"] == "active"
            and self.repo.count_active_owners(patient_id) <= 1
        ):
            raise AppError(
                400,
                "LAST_OWNER_PROTECTED",
                "Cannot revoke the last active owner of a patient.",
            )

        updated = self.repo.update_access_status(access_id, payload.status)
        if not updated:
            raise AppError(404, "ACCESS_NOT_FOUND", "Access record not found.")
        return updated
