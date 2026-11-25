from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, field_validator


class AccessibilityPreferences(BaseModel):
    large_text: bool = False
    high_contrast: bool = False
    reduced_motion: bool = False
    notes: str = Field(default="", max_length=500)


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
    created_by: str
    created_at: datetime
    updated_at: datetime


class PatientAccessCreate(BaseModel):
    caregiver_id: UUID
    role: Literal["owner", "family"] = "family"


class PatientAccessUpdate(BaseModel):
    status: Literal["active", "revoked"]


class PatientAccessRead(BaseModel):
    id: str
    caregiver_id: str
    patient_id: str
    role: Literal["owner", "family"]
    status: Literal["active", "revoked"]
    created_at: datetime
    updated_at: datetime
