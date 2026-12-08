from datetime import datetime
from pydantic import BaseModel, Field, field_validator


class CaregiverRead(BaseModel):
    id: str
    display_name: str
    email: str | None = None
    created_at: datetime | None = None


class CaregiverRegister(BaseModel):
    display_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        trimmed = value.strip().lower()
        if "@" not in trimmed or "." not in trimmed.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return trimmed
