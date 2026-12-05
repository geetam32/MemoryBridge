from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

CORE_ENTITY_TYPES: tuple[str, ...] = (
    "patient",
    "person",
    "memory",
    "photograph",
    "video",
    "audio",
    "story",
    "event",
    "place",
    "hobby",
    "music",
    "food",
    "life_period",
    "object",
    "emotion",
    "routine",
    "pet",
)

CORE_RELATIONSHIP_TYPES: tuple[str, ...] = (
    "IS_PARENT_OF",
    "IS_CHILD_OF",
    "IS_SPOUSE_OF",
    "IS_FRIEND_OF",
    "IS_CAREGIVER_OF",
    "IS_SIBLING_OF",
    "APPEARS_IN",
    "ATTENDED_EVENT",
    "OCCURRED_AT",
    "LIVED_IN",
    "WORKED_AT",
    "STUDIED_AT",
    "LIKES",
    "RELATED_TO",
    "PART_OF",
    "REMINDS_OF",
    "ASSOCIATED_WITH",
    "BELONGS_TO",
    "OCCURRED_DURING",
    "BEFORE",
    "AFTER",
)

INVERSE_RELATIONSHIP_MAP: dict[str, str] = {
    "IS_PARENT_OF": "IS_CHILD_OF",
    "IS_CHILD_OF": "IS_PARENT_OF",
    "IS_SPOUSE_OF": "IS_SPOUSE_OF",
    "IS_FRIEND_OF": "IS_FRIEND_OF",
    "IS_SIBLING_OF": "IS_SIBLING_OF",
    "BEFORE": "AFTER",
    "AFTER": "BEFORE",
    "RELATED_TO": "RELATED_TO",
    "ASSOCIATED_WITH": "ASSOCIATED_WITH",
}

VerificationStatus = Literal["pending", "verified", "rejected", "conflicting", "archived"]
SuggestionType = Literal[
    "entity",
    "relationship",
    "duplicate",
    "conflict",
    "missing_info",
    "category",
    "date",
]
GraphMode = Literal[
    "complete",
    "family",
    "life_journey",
    "places",
    "events",
    "connections",
    "focus",
    "communities",
]


class GraphNodeCreate(BaseModel):
    patient_id: str
    entity_type: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    attributes_json: dict[str, Any] = Field(default_factory=dict)
    alternative_names: list[str] = Field(default_factory=list)
    media_reference_id: str | None = None
    verification_status: VerificationStatus = "verified"
    confidence_score: float = Field(default=1.0, ge=0.0, le=1.0)
    source_memory_id: str | None = None
    evidence_text: str = ""


class GraphNodeUpdate(BaseModel):
    entity_type: str | None = Field(default=None, min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    attributes_json: dict[str, Any] | None = None
    alternative_names: list[str] | None = None
    media_reference_id: str | None = None
    verification_status: VerificationStatus | None = None


class GraphNodeMergeRequest(BaseModel):
    patient_id: str
    primary_node_id: str
    duplicate_node_id: str
    merge_alternative_names: bool = True
    note: str = ""


class GraphNodeRead(BaseModel):
    id: str
    patient_id: str
    entity_type: str
    name: str
    description: str = ""
    attributes_json: dict[str, Any] = Field(default_factory=dict)
    alternative_names: list[str] = Field(default_factory=list)
    media_reference_id: str | None = None
    verification_status: VerificationStatus = "pending"
    confidence_score: float = 1.0
    created_by: str | None = None
    verified_by: str | None = None
    verified_at: datetime | str | None = None
    created_at: datetime | str | None = None
    updated_at: datetime | str | None = None
    degree: int = 0
    signed_image_url: str | None = None


class GraphEdgeCreate(BaseModel):
    patient_id: str
    source_node_id: str
    target_node_id: str
    relationship_type: str = Field(..., min_length=1, max_length=80)
    confidence_score: float = Field(default=1.0, ge=0.0, le=1.0)
    verification_status: VerificationStatus = "verified"
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    create_inverse: bool = False
    source_memory_id: str | None = None
    evidence_text: str = ""


class GraphEdgeUpdate(BaseModel):
    relationship_type: str | None = Field(default=None, min_length=1, max_length=80)
    verification_status: VerificationStatus | None = None
    metadata_json: dict[str, Any] | None = None


class GraphEdgeRead(BaseModel):
    id: str
    patient_id: str
    source_node_id: str
    target_node_id: str
    relationship_type: str
    confidence_score: float = 1.0
    verification_status: VerificationStatus = "pending"
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    created_by: str | None = None
    verified_by: str | None = None
    verified_at: datetime | str | None = None
    created_at: datetime | str | None = None
    updated_at: datetime | str | None = None


class GraphSourceRead(BaseModel):
    id: str
    patient_id: str
    node_id: str | None = None
    edge_id: str | None = None
    source_memory_id: str | None = None
    evidence_text: str = ""
    source_type: str = "memory"
    source_metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime | str | None = None


class GraphPayloadRead(BaseModel):
    patient_id: str
    mode: GraphMode = "complete"
    nodes: list[GraphNodeRead] = Field(default_factory=list)
    edges: list[GraphEdgeRead] = Field(default_factory=list)
    total_nodes: int = 0
    total_edges: int = 0
    truncated: bool = False


class GraphNodeDetailRead(BaseModel):
    node: GraphNodeRead
    edges: list[GraphEdgeRead] = Field(default_factory=list)
    connected_nodes: list[GraphNodeRead] = Field(default_factory=list)
    sources: list[GraphSourceRead] = Field(default_factory=list)
    associated_memories: list[dict[str, Any]] = Field(default_factory=list)


class GraphSuggestionRead(BaseModel):
    id: str
    patient_id: str
    source_memory_id: str | None = None
    suggestion_type: SuggestionType
    suggested_payload: dict[str, Any] = Field(default_factory=dict)
    evidence_json: dict[str, Any] = Field(default_factory=dict)
    confidence_score: float = 0.5
    status: VerificationStatus = "pending"
    reviewed_by: str | None = None
    reviewed_at: datetime | str | None = None
    created_at: datetime | str | None = None


class SuggestionActionRequest(BaseModel):
    patient_id: str
    note: str = ""


class SuggestionEditApproveRequest(BaseModel):
    patient_id: str
    updated_payload: dict[str, Any] = Field(default_factory=dict)
    note: str = ""


class BulkSuggestionApproveRequest(BaseModel):
    patient_id: str
    suggestion_ids: list[str] = Field(..., min_length=1, max_length=50)
    note: str = ""


class GraphAnalyseRequest(BaseModel):
    patient_id: str
    memory_id: str | None = None
    backfill_all: bool = False


class GraphSuggestConnectionsRequest(BaseModel):
    patient_id: str
    memory_id: str | None = None


class GraphDetectDuplicatesRequest(BaseModel):
    patient_id: str


class GraphSearchRequest(BaseModel):
    patient_id: str
    query: str = Field(default="", max_length=300)
    entity_types: list[str] = Field(default_factory=list)
    verification_status: VerificationStatus | None = None
    person_node_id: str | None = None
    place_node_id: str | None = None
    event_node_id: str | None = None
    media_type: str | None = None
    language: str | None = None
    date_from: str | None = None
    date_to: str | None = None
    limit: int = Field(default=25, ge=1, le=100)


class GraphRetrieveContextRequest(BaseModel):
    patient_id: str
    query: str = Field(..., min_length=1, max_length=500)
    language: str = "en"
    max_items: int = Field(default=8, ge=1, le=20)


class GraphGenerateVideoRequest(BaseModel):
    patient_id: str
    node_id: str | None = None
    memory_ids: list[str] = Field(default_factory=list)
    title: str = Field(default="Connected Memory Film", min_length=1, max_length=160)
    language: str = "en"
    duration_per_photo: float = Field(default=5.0, ge=3.0, le=10.0)
    enable_narration: bool = True
    narration_text: str | None = None
    enable_music: bool = True
    music_track_id: str | None = "gentle_morning"
    aspect_ratio: Literal["16:9", "9:16"] = "16:9"


class GraphCreateSessionRequest(BaseModel):
    patient_id: str
    node_id: str | None = None
    title: str = Field(default="Guided Reminiscence Session", min_length=1, max_length=160)
    language: str = "en"
