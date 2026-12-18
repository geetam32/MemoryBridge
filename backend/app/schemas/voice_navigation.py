from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

VoiceNavigationIntent = Literal[
    "SHOW_MEMORIES",
    "SHOW_PERSON_PHOTOS",
    "SHOW_CATEGORY_PHOTOS",
    "PLAY_FAMILY_MESSAGE",
    "PLAY_MEMORY_VIDEO",
    "NEXT_PHOTO",
    "PREVIOUS_PHOTO",
    "STOP_PLAYBACK",
    "GO_BACK",
    "UNKNOWN_INTENT",
]

MemoryCategoryLiteral = Literal["Family", "Celebration", "Travel", "Daily life"]


class VoiceNavigationParams(BaseModel):
    person: str | None = None
    relationship: str | None = None
    category: MemoryCategoryLiteral | None = None
    topic: str | None = None
    approximate_date: str | None = None
    media_preference: Literal["photo", "video", "audio", "any"] = "any"
    play_current: bool = False


class VoiceNavigationContext(BaseModel):
    current_route: str = "home"  # home | memory | talk | family | journey
    active_memory_id: str | None = None
    active_family_member_id: str | None = None
    active_video_id: str | None = None
    active_filter_category: str | None = None
    active_filter_person: str | None = None
    active_filter_topic: str | None = None
    slide_index: int = 0
    memory_index: int = 0


class VoiceNavigationCandidate(BaseModel):
    candidate_type: Literal["person", "memory", "video", "category"]
    id: str
    label: str
    subtitle: str = ""
    thumbnail_url: str | None = None
    memory_ids: list[str] = Field(default_factory=list)
    voice_url: str | None = None
    video_url: str | None = None
    route: str


class VoiceNavigationAction(BaseModel):
    action_type: Literal[
        "open_gallery",
        "open_family",
        "play_video",
        "play_audio",
        "play_current",
        "next",
        "previous",
        "stop",
        "go_back",
        "clarify",
        "none",
    ] = "none"
    route: str | None = None
    memory_ids: list[str] = Field(default_factory=list)
    matched_count: int = 0
    family_member_id: str | None = None
    family_member_name: str | None = None
    video_id: str | None = None
    video_title: str | None = None
    video_url: str | None = None
    audio_url: str | None = None
    filter_label: str | None = None
    category: str | None = None
    person: str | None = None
    topic: str | None = None


class VoiceNavigationRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    language: Literal["en", "te", "mixed"] = "en"
    synthesize_speech: bool = True
    context: VoiceNavigationContext = Field(default_factory=VoiceNavigationContext)


class VoiceNavigationResult(BaseModel):
    request_id: str
    session_id: str
    transcript: str
    language: Literal["en", "te", "mixed"]
    intent: VoiceNavigationIntent
    params: VoiceNavigationParams = Field(default_factory=VoiceNavigationParams)
    confidence: float = 0.0
    status: Literal[
        "executed",
        "ambiguous",
        "not_found",
        "confirmation_required",
        "unsupported",
    ]
    clarification_needed: bool = False
    confirmation_text: str
    action: VoiceNavigationAction = Field(default_factory=VoiceNavigationAction)
    candidates: list[VoiceNavigationCandidate] = Field(default_factory=list)
    audio_status: Literal["ready", "consent_required", "unavailable"] = "unavailable"
    audio_source: str | None = None
    audio_url: str | None = None
    audio_base64: str | None = None
    audio_mime_type: str | None = None
    provider: str = "deterministic"
    model: str = "voice-navigator-v1"
