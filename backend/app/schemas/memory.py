from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

MemoryCategory = Literal["Family", "Celebration", "Travel", "Daily life"]
MemoryLanguage = Literal["en", "te", "mixed"]
ApprovalStatus = Literal["pending_review", "approved", "rejected"]
MediaType = Literal["image", "video", "audio"]
UploadStatus = Literal["pending", "verifying", "uploaded", "failed"]
ThumbnailStatus = Literal["not_applicable", "pending", "ready", "failed"]
SuggestionStatus = Literal["pending", "approved", "rejected"]
SuggestionType = Literal["title", "caption", "category", "event_date", "metadata_bundle"]


class MemoryCreate(BaseModel):
    patient_id: UUID
    title: str = Field(min_length=1, max_length=160)
    caption: str | None = Field(default=None, max_length=2000)
    story_text: str | None = None
    category: MemoryCategory = "Family"
    event_date: date | None = None
    people_notes: str | None = None
    language: MemoryLanguage = "en"

    @field_validator("title")
    @classmethod
    def strip_non_empty_title(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("title must not be empty")
        return trimmed


class MemoryUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    caption: str | None = Field(default=None, max_length=2000)
    story_text: str | None = None
    category: MemoryCategory | None = None
    event_date: date | None = None
    people_notes: str | None = None
    language: MemoryLanguage | None = None

    @field_validator("title")
    @classmethod
    def strip_non_empty_optional_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("title must not be empty")
        return trimmed


class MemoryMediaMetadataUpdate(BaseModel):
    alt_text: str | None = Field(default=None, max_length=500)
    sort_order: int | None = Field(default=None, ge=0)


class MemoryMediaRead(BaseModel):
    id: str
    memory_id: str
    patient_id: str
    media_type: MediaType
    original_filename: str
    mime_type: str
    file_size_bytes: int
    upload_status: UploadStatus
    thumbnail_status: ThumbnailStatus
    alt_text: str | None = None
    sort_order: int = 0
    metadata: dict = Field(default_factory=dict)
    signed_url: str | None = None
    thumbnail_url: str | None = None
    created_at: datetime
    updated_at: datetime


class MemoryRead(BaseModel):
    id: str
    patient_id: str
    title: str
    caption: str | None = None
    story_text: str | None = None
    category: MemoryCategory
    event_date: date | None = None
    people_notes: str | None = None
    language: MemoryLanguage
    approval_status: ApprovalStatus
    approved_by: str | None = None
    approved_at: datetime | None = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    media: list[MemoryMediaRead] = Field(default_factory=list)


class UploadIntentRequest(BaseModel):
    patient_id: UUID
    memory_id: UUID
    media_type: MediaType
    original_filename: str = Field(min_length=1, max_length=255)
    mime_type_hint: str = Field(min_length=3, max_length=120)
    file_size_hint: int = Field(gt=0, le=52_428_800)
    include_thumbnail: bool = False
    alt_text: str | None = Field(default=None, max_length=500)
    sort_order: int = Field(default=0, ge=0)

    @field_validator("original_filename")
    @classmethod
    def sanitize_filename(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("original_filename must not be empty")
        return trimmed


class UploadIntentResponse(BaseModel):
    media_id: str
    upload_url: str
    thumbnail_upload_url: str | None = None
    upload_status: UploadStatus = "pending"
    thumbnail_status: ThumbnailStatus


class UploadConfirmRequest(BaseModel):
    has_thumbnail: bool = False


class UploadConfirmResponse(BaseModel):
    media: MemoryMediaRead
    thumbnail_verified: bool = False


class SuggestionRead(BaseModel):
    id: str
    memory_id: str
    patient_id: str
    media_id: str | None = None
    provider: str
    model: str
    suggestion_type: SuggestionType
    suggestion_json: dict
    status: SuggestionStatus
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    review_note: str | None = None
    version: int
    created_at: datetime
    updated_at: datetime


class CollectionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("title")
    @classmethod
    def strip_non_empty_collection_title(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("title must not be empty")
        return trimmed


class CollectionRead(BaseModel):
    id: str
    patient_id: str
    title: str
    description: str | None = None
    created_by: str
    created_at: datetime
    updated_at: datetime


class CollectionItemCreate(BaseModel):
    memory_id: UUID
    sort_order: int = Field(default=0, ge=0)


class CollectionItemRead(BaseModel):
    id: str
    collection_id: str
    memory_id: str
    patient_id: str
    sort_order: int
    created_at: datetime


class MemoryApprovalRequest(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class SuggestionSingleReviewRequest(BaseModel):
    version: int = Field(ge=1)
    edits: dict | None = None
    review_note: str | None = Field(default=None, max_length=1000)


class SuggestionReviewItem(BaseModel):
    suggestion_id: UUID
    version: int = Field(ge=1)
    action: Literal["approve", "reject"] | None = None
    edits: dict | None = None
    review_note: str | None = Field(default=None, max_length=1000)


class BulkSuggestionReviewRequest(BaseModel):
    action: Literal["approve", "reject"] | None = None
    items: list[SuggestionReviewItem] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def validate_uniform_bulk_action(self) -> "BulkSuggestionReviewRequest":
        item_actions = {item.action for item in self.items if item.action is not None}
        if len(item_actions) > 1:
            raise ValueError("All items in a bulk review request must share the same action.")

        if item_actions:
            only_item_action = next(iter(item_actions))
            if self.action is not None and self.action != only_item_action:
                raise ValueError("Item actions must match the bulk request action.")
            if any(item.action is None for item in self.items) and self.action is None:
                raise ValueError("Every item must specify an action when top-level action is omitted.")
            self.action = only_item_action
        elif self.action is None:
            raise ValueError("action is required for bulk suggestion review.")

        if self.action == "reject" and any(item.edits is not None for item in self.items):
            raise ValueError("edits are not allowed when rejecting suggestions.")
        return self


class CollectionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("title")
    @classmethod
    def strip_non_empty_optional_collection_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("title must not be empty")
        return trimmed
