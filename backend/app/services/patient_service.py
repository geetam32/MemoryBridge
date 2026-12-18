from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from app.core.errors import AppError
from app.core.permissions import normalize_role
from app.repositories.patient_repository import PatientRepository
from app.schemas.auth import AccountState, CaregiverProfileUpdate, CaregiverRead
from app.schemas.patient import (
    PatientAccessCreate,
    PatientAccessUpdate,
    PatientCreate,
    PatientInvitationCreate,
    PatientUpdate,
)


def _hash_invitation_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


class PatientService:
    def __init__(self, repo: PatientRepository | None = None) -> None:
        self.repo = repo or PatientRepository()

    def get_me(
        self,
        *,
        user_id: str,
        email: str | None,
        email_verified: bool = True,
    ) -> CaregiverRead:
        profile = self.repo.get_caregiver_profile(user_id) or {}
        display_name = (profile.get("display_name") or "").strip()

        active_count = 0
        revoked_count = 0
        if hasattr(self.repo, "list_access_for_caregiver"):
            rows = self.repo.list_access_for_caregiver(user_id)
            active_count = sum(1 for r in rows if r.get("status") == "active")
            revoked_count = sum(1 for r in rows if r.get("status") == "revoked")
        else:
            active_count = len(self.repo.list_patients_for_caregiver(user_id))

        pending_inv_count = 0
        if email and email_verified and hasattr(self.repo, "list_pending_invitations_for_email"):
            pending_inv_count = len(self.repo.list_pending_invitations_for_email(email))

        terms_ok = bool(profile.get("accepted_terms_version") and profile.get("accepted_privacy_version"))
        profile_complete = bool(display_name) and terms_ok

        account_state: AccountState
        if not email_verified:
            account_state = "awaiting_email_verification"
        elif not profile_complete and active_count == 0:
            account_state = "incomplete_profile"
        elif active_count > 0:
            account_state = "authorized_workspace"
        elif pending_inv_count > 0:
            account_state = "pending_invitation"
        elif revoked_count > 0:
            account_state = "revoked_access"
        else:
            account_state = "no_linked_patients"

        can_create_patient = email_verified and (bool(display_name) or active_count > 0 or account_state == "no_linked_patients")

        return CaregiverRead(
            id=profile.get("id") or user_id,
            display_name=profile.get("display_name", ""),
            email=email,
            preferred_language=profile.get("preferred_language") or "en",
            caregiver_type=profile.get("caregiver_type"),
            phone=profile.get("phone"),
            photo_url=profile.get("photo_url"),
            accepted_terms_version=profile.get("accepted_terms_version"),
            accepted_privacy_version=profile.get("accepted_privacy_version"),
            terms_accepted_at=profile.get("terms_accepted_at"),
            email_verified=email_verified,
            account_state=account_state,
            can_create_patient=can_create_patient,
            active_patient_count=active_count,
            pending_invitation_count=pending_inv_count,
            revoked_patient_count=revoked_count,
            created_at=profile.get("created_at"),
        )

    def update_me(
        self,
        *,
        user_id: str,
        email: str | None,
        email_verified: bool,
        payload: CaregiverProfileUpdate,
    ) -> CaregiverRead:
        updates: dict = {}
        if payload.display_name is not None:
            updates["display_name"] = payload.display_name
        if payload.preferred_language is not None:
            updates["preferred_language"] = payload.preferred_language
        if payload.caregiver_type is not None:
            updates["caregiver_type"] = payload.caregiver_type
        if payload.phone is not None:
            updates["phone"] = payload.phone
        if payload.photo_url is not None:
            updates["photo_url"] = payload.photo_url
        if payload.accepted_terms_version is not None:
            updates["accepted_terms_version"] = payload.accepted_terms_version
        if payload.accepted_privacy_version is not None:
            updates["accepted_privacy_version"] = payload.accepted_privacy_version
        if payload.accepted_terms_version is not None or payload.accepted_privacy_version is not None:
            updates["terms_accepted_at"] = datetime.now(timezone.utc).isoformat()

        if updates:
            self.repo.update_caregiver_profile(user_id, updates)
        return self.get_me(user_id=user_id, email=email, email_verified=email_verified)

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

    def update_patient(
        self,
        *,
        patient_id: str,
        payload: PatientUpdate,
        actor_role: str = "owner",
    ) -> dict:
        existing = self.get_patient(patient_id=patient_id)
        is_owner = normalize_role(actor_role) == "owner"

        # Consent settings are strictly owner-restricted
        if payload.speech_cloud_consent is not None and not is_owner:
            raise AppError(
                403,
                "FORBIDDEN_CONSENT_CHANGE",
                "Only a patient owner can modify cloud speech consent settings.",
            )

        if payload.accessibility_preferences is not None and not is_owner:
            prev_prefs = existing.get("accessibility_preferences") or {}
            next_prefs = payload.accessibility_preferences.model_dump()
            if (
                prev_prefs.get("allow_cloud_voice") != next_prefs.get("allow_cloud_voice")
                or prev_prefs.get("consent_by") != next_prefs.get("consent_by")
            ):
                raise AppError(
                    403,
                    "FORBIDDEN_CONSENT_CHANGE",
                    "Only a patient owner can modify patient consent preferences.",
                )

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
            return existing

        updated = self.repo.update_patient(patient_id, updates)
        if not updated:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        return updated

    def grant_access(
        self,
        *,
        patient_id: str,
        payload: PatientAccessCreate,
        actor_role: str = "owner",
    ) -> dict:
        if normalize_role(actor_role) != "owner" and payload.role in ("owner", "co_admin"):
            raise AppError(
                403,
                "FORBIDDEN_PATIENT",
                "Only a patient owner can grant owner or co-admin roles.",
            )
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
        actor_role: str = "owner",
    ) -> dict:
        access_row = self.repo.get_access_by_id(access_id, patient_id)
        if not access_row:
            raise AppError(404, "ACCESS_NOT_FOUND", "Access record not found.")

        if normalize_role(actor_role) != "owner" and access_row["role"] in ("owner", "co_admin"):
            raise AppError(
                403,
                "FORBIDDEN_PATIENT",
                "Only a patient owner can modify owner or co-admin memberships.",
            )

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

    # ------------------------------------------------------------------
    # Secure Patient Invitations
    # ------------------------------------------------------------------

    def create_invitation(
        self,
        *,
        patient_id: str,
        invited_by: str,
        payload: PatientInvitationCreate,
    ) -> dict:
        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_invitation_token(raw_token)
        expires_at = (datetime.now(timezone.utc) + timedelta(hours=payload.expires_in_hours)).isoformat()

        row = self.repo.create_invitation(
            {
                "patient_id": patient_id,
                "invited_email": payload.invited_email.strip().lower(),
                "role": payload.role,
                "token_hash": token_hash,
                "status": "pending",
                "expires_at": expires_at,
                "invited_by": invited_by,
            }
        )
        return {**row, "invitation_token": raw_token}

    def list_invitations(self, *, patient_id: str) -> list[dict]:
        return self.repo.list_invitations_for_patient(patient_id)

    def cancel_invitation(self, *, patient_id: str, invitation_id: str, actor_id: str) -> dict:
        existing = self.repo.get_invitation_by_id(invitation_id, patient_id)
        if not existing:
            raise AppError(404, "INVITATION_NOT_FOUND", "Invitation not found.")
        if existing.get("status") != "pending":
            raise AppError(409, "INVITATION_NOT_PENDING", "Only pending invitations can be cancelled.")
        updated = self.repo.cancel_invitation(
            invitation_id,
            patient_id,
            actor_id,
            datetime.now(timezone.utc).isoformat(),
        )
        if not updated:
            raise AppError(409, "INVITATION_NOT_PENDING", "Only pending invitations can be cancelled.")
        return updated

    def list_my_invitations(self, *, email: str | None, email_verified: bool) -> list[dict]:
        if not email or not email_verified:
            return []
        return self.repo.list_pending_invitations_for_email(email)

    def accept_invitation(
        self,
        *,
        user_id: str,
        email: str | None,
        email_verified: bool,
        raw_token: str,
    ) -> dict:
        if not email_verified or not email:
            raise AppError(
                403,
                "EMAIL_NOT_VERIFIED",
                "A verified email address is required to accept a patient invitation.",
            )
        token_hash = _hash_invitation_token(raw_token)
        return self.repo.accept_invitation_by_hash(
            token_hash=token_hash,
            user_id=user_id,
            user_email=email,
        )
