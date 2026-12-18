from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, field_validator


class AccessibilityPreferences(BaseModel):
    stage: Literal["unsure", "early", "middle", "late"] = "unsure"
    stop_signal: str = Field(default="", max_length=300)
    pinned_choice: Literal["stories", "music", "objects", "today", "activity"] = "stories"
    consent_by: Literal["self", "caregiver", "pending"] = "caregiver"
    allow_cloud_voice: bool = True
    large_text: bool = False
    high_contrast: bool = False
    reduced_motion: bool = False
    notes: str = Field(default="", max_length=500)
    interface_mode: Literal["independent", "simplified", "assisted"] = "independent"
    text_scale: Literal["normal", "large", "extra_large"] = "normal"
    speech_speed: Literal["slow", "normal", "gentle"] = "normal"
    show_orientation: bool = True
    orientation_message: str = Field(default="", max_length=200)
    enable_family_album: bool = True
    enable_guided_journey: bool = True
    enable_suggestions: bool = True
    enable_narration: bool = True
    assisted_activity: Literal["memories", "talk", "family", "journey"] = "memories"
    caregiver_contact_name: str = Field(default="", max_length=120)
    caregiver_contact_phone: str = Field(default="", max_length=40)


class PatientCreate(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    preferred_language: Literal["en", "te", "mixed"] = "en"
    accessibility_preferences: AccessibilityPreferences = Field(
        default_factory=AccessibilityPreferences
    )

    @field_validator("display_name")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("display_name must not be empty")
        return trimmed


class PatientUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    preferred_language: Literal["en", "te", "mixed"] | None = None
    accessibility_preferences: AccessibilityPreferences | None = None
    speech_cloud_consent: bool | None = None

    @field_validator("display_name")
    @classmethod
    def strip_non_empty_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("display_name must not be empty")
        return trimmed


class PatientRead(BaseModel):
    id: str
    display_name: str
    preferred_language: Literal["en", "te", "mixed"]
    accessibility_preferences: AccessibilityPreferences
    speech_cloud_consent: bool = False
    created_by: str
    created_at: datetime
    updated_at: datetime


class PatientAccessCreate(BaseModel):
    caregiver_id: UUID
    role: Literal["owner", "co_admin", "care_provider", "contributor", "family"] = "contributor"


class PatientAccessUpdate(BaseModel):
    status: Literal["active", "revoked"]


class PatientAccessRead(BaseModel):
    id: str
    caregiver_id: str
    patient_id: str
    role: Literal["owner", "co_admin", "care_provider", "contributor", "family"]
    status: Literal["active", "revoked"]
    created_at: datetime
    updated_at: datetime


class PatientInvitationCreate(BaseModel):
    invited_email: str = Field(min_length=5, max_length=254)
    role: Literal["co_admin", "care_provider", "contributor"] = "contributor"
    expires_in_hours: int = Field(default=72, ge=1, le=720)

    @field_validator("invited_email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        trimmed = value.strip().lower()
        if "@" not in trimmed or "." not in trimmed.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return trimmed


class PatientInvitationRead(BaseModel):
    id: str
    patient_id: str
    invited_email: str
    role: Literal["co_admin", "care_provider", "contributor"]
    status: Literal["pending", "accepted", "cancelled", "expired"]
    expires_at: datetime
    invited_by: str
    accepted_by: str | None = None
    accepted_at: datetime | None = None
    cancelled_by: str | None = None
    cancelled_at: datetime | None = None
    created_at: datetime
    invitation_token: str | None = None


class PatientInvitationAcceptRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
