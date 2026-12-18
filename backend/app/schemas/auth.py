from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

AccountState = Literal[
    "awaiting_email_verification",
    "incomplete_profile",
    "pending_invitation",
    "no_linked_patients",
    "authorized_workspace",
    "revoked_access",
]


class CaregiverRead(BaseModel):
    id: str
    display_name: str
    email: str | None = None
    preferred_language: str = "en"
    caregiver_type: str | None = None
    phone: str | None = None
    photo_url: str | None = None
    accepted_terms_version: str | None = None
    accepted_privacy_version: str | None = None
    terms_accepted_at: datetime | None = None
    email_verified: bool = True
    account_state: AccountState = "no_linked_patients"
    can_create_patient: bool = True
    active_patient_count: int = 0
    pending_invitation_count: int = 0
    revoked_patient_count: int = 0
    created_at: datetime | None = None


class CaregiverProfileUpdate(BaseModel):
    """Editable caregiver profile fields. Forbids extra fields to block role-elevation attempts."""

    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: str | None = Field(default=None, min_length=2, max_length=16)
    caregiver_type: str | None = Field(default=None, max_length=64)
    phone: str | None = Field(default=None, max_length=40)
    photo_url: str | None = Field(default=None, max_length=500)
    accepted_terms_version: str | None = Field(default=None, max_length=32)
    accepted_privacy_version: str | None = Field(default=None, max_length=32)

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if len(trimmed) < 2:
            raise ValueError("display_name must be at least 2 characters.")
        return trimmed

    @field_validator("preferred_language")
    @classmethod
    def validate_language(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip().lower()
        if not trimmed or len(trimmed) < 2:
            raise ValueError("preferred_language must be a valid language code.")
        return trimmed


class CaregiverRegister(BaseModel):
    display_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: str = Field(default="en", min_length=2, max_length=16)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        trimmed = value.strip().lower()
        if "@" not in trimmed or "." not in trimmed.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return trimmed
