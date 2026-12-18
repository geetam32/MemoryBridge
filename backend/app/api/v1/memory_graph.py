from __future__ import annotations

import hashlib
import secrets
import uuid
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Response, status

from app.api.deps import get_current_user, get_patient_repository, require_patient_access
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import PatientRepository, get_supabase_admin
from app.schemas.memory_graph import (
    BulkSuggestionApproveRequest,
    GraphAnalyseRequest,
    GraphCreateSessionRequest,
    GraphDetectDuplicatesRequest,
    GraphEdgeCreate,
    GraphEdgeUpdate,
    GraphGenerateVideoRequest,
    GraphMode,
    GraphNodeCreate,
    GraphNodeMergeRequest,
    GraphNodeUpdate,
    GraphRetrieveContextRequest,
    GraphSearchRequest,
    GraphSuggestConnectionsRequest,
    SuggestionActionRequest,
    SuggestionEditApproveRequest,
    SuggestionType,
    VerificationStatus,
)
from app.services.memory_graph_service import MemoryGraphService
from app.workers.video_worker import process_video_job

router = APIRouter(prefix="/memory-graph", tags=["memory-graph"])


def get_memory_graph_service(
    patient_repo: PatientRepository = Depends(get_patient_repository),
) -> MemoryGraphService:
    return MemoryGraphService(patient_repo=patient_repo)


# ---------------------------------------------------------------------------
# Verification Centre (placed before /{patient_id} to avoid route shadowing)
# ---------------------------------------------------------------------------


@router.get("/suggestions")
def list_suggestions(
    patient_id: str = Query(...),
    suggestion_status: VerificationStatus | None = Query(default=None, alias="status"),
    suggestion_type: SuggestionType | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.list_suggestions(
        user_id=current_user.id,
        patient_id=patient_id,
        status=suggestion_status,
        suggestion_type=suggestion_type,
    )


@router.post("/suggestions/bulk-approve")
def bulk_approve_suggestions(
    payload: BulkSuggestionApproveRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.bulk_approve_suggestions(user_id=current_user.id, req=payload)


@router.post("/suggestions/{suggestion_id}/approve")
def approve_suggestion(
    suggestion_id: str,
    payload: SuggestionActionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.approve_suggestion(
        user_id=current_user.id,
        suggestion_id=suggestion_id,
        patient_id=payload.patient_id,
        note=payload.note,
    )


@router.post("/suggestions/{suggestion_id}/reject")
def reject_suggestion(
    suggestion_id: str,
    payload: SuggestionActionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.reject_suggestion(
        user_id=current_user.id,
        suggestion_id=suggestion_id,
        patient_id=payload.patient_id,
        note=payload.note,
    )


@router.post("/suggestions/{suggestion_id}/edit")
def edit_and_approve_suggestion(
    suggestion_id: str,
    payload: SuggestionEditApproveRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.edit_and_approve_suggestion(
        user_id=current_user.id,
        suggestion_id=suggestion_id,
        req=payload,
    )


# ---------------------------------------------------------------------------
# Entity (Node) Management
# ---------------------------------------------------------------------------


@router.post("/nodes", status_code=status.HTTP_201_CREATED)
def create_node(
    payload: GraphNodeCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.create_node(user_id=current_user.id, payload=payload)


@router.post("/nodes/merge")
def merge_nodes(
    payload: GraphNodeMergeRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.merge_nodes(user_id=current_user.id, payload=payload)


@router.get("/nodes/{node_id}")
def get_node(
    node_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.get_node_detail(user_id=current_user.id, node_id=node_id)


@router.patch("/nodes/{node_id}")
def update_node(
    node_id: str,
    payload: GraphNodeUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.update_node(user_id=current_user.id, node_id=node_id, payload=payload)


@router.delete("/nodes/{node_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_node(
    node_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    service.delete_node(user_id=current_user.id, node_id=node_id)


# ---------------------------------------------------------------------------
# Relationship (Edge) Management
# ---------------------------------------------------------------------------


@router.post("/edges", status_code=status.HTTP_201_CREATED)
def create_edge(
    payload: GraphEdgeCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.create_edge(user_id=current_user.id, payload=payload)


@router.patch("/edges/{edge_id}")
def update_edge(
    edge_id: str,
    payload: GraphEdgeUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.update_edge(user_id=current_user.id, edge_id=edge_id, payload=payload)


@router.delete("/edges/{edge_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_edge(
    edge_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    service.delete_edge(user_id=current_user.id, edge_id=edge_id)


# ---------------------------------------------------------------------------
# AI Intelligence & Search
# ---------------------------------------------------------------------------


@router.post("/analyse")
def analyse_memory(
    payload: GraphAnalyseRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.analyse_memory(
        user_id=current_user.id,
        patient_id=payload.patient_id,
        memory_id=payload.memory_id,
        backfill_all=payload.backfill_all,
    )


@router.post("/suggest-connections")
def suggest_connections(
    payload: GraphSuggestConnectionsRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.suggest_connections(
        user_id=current_user.id,
        patient_id=payload.patient_id,
        memory_id=payload.memory_id,
    )


@router.post("/detect-duplicates")
def detect_duplicates(
    payload: GraphDetectDuplicatesRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.detect_duplicates(user_id=current_user.id, patient_id=payload.patient_id)


@router.post("/search")
def search_graph(
    payload: GraphSearchRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.search_graph(user_id=current_user.id, req=payload)


@router.post("/retrieve-context")
def retrieve_context(
    payload: GraphRetrieveContextRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    access = patient_repo.get_active_access(current_user.id, payload.patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
    return service.retrieve_verified_context(
        patient_id=payload.patient_id,
        query=payload.query,
        max_items=payload.max_items,
    )


# ---------------------------------------------------------------------------
# Connected Memory Experiences (FFmpeg Video, Guided Sessions, Related)
# ---------------------------------------------------------------------------


@router.get("/related-memories/{node_id}")
def get_related_memories(
    node_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    detail = service.get_node_detail(user_id=current_user.id, node_id=node_id)
    return {
        "node": detail["node"],
        "related_memories": detail["associated_memories"],
        "connected_entities": detail["connected_nodes"],
    }


@router.post("/generate-video", status_code=status.HTTP_202_ACCEPTED)
def generate_connected_video(
    payload: GraphGenerateVideoRequest,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    """Create an FFmpeg memory film job from a graph entity or selected memory_ids."""
    access = patient_repo.get_active_access(current_user.id, payload.patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")

    sb = get_supabase_admin()
    memory_ids = list(payload.memory_ids)
    if payload.node_id and not memory_ids:
        detail = service.get_node_detail(user_id=current_user.id, node_id=payload.node_id)
        memory_ids = [
            str(m["id"])
            for m in detail["associated_memories"]
            if m.get("approval_status") == "approved"
        ]

    if not memory_ids:
        raise AppError(
            400,
            "NO_APPROVED_MEMORIES",
            "No caregiver-approved memories found for this entity.",
        )

    # Sort chronologically where event_date is known
    mems_res = (
        sb.table("memories")
        .select("*")
        .eq("patient_id", payload.patient_id)
        .eq("approval_status", "approved")
        .in_("id", memory_ids)
        .execute()
    )
    mems = sorted(
        mems_res.data or [],
        key=lambda m: (m.get("event_date") is None, str(m.get("event_date") or "")),
    )
    if not mems:
        raise AppError(400, "NO_APPROVED_MEMORIES", "Selected memories are not caregiver-approved.")

    ordered_mem_ids = [str(m["id"]) for m in mems]
    media_res = (
        sb.table("memory_media")
        .select("*")
        .eq("patient_id", payload.patient_id)
        .eq("media_type", "image")
        .eq("upload_status", "uploaded")
        .in_("memory_id", ordered_mem_ids)
        .order("sort_order")
        .execute()
    )
    media_by_mem: dict[str, list[dict[str, Any]]] = {}
    for row in media_res.data or []:
        media_by_mem.setdefault(str(row["memory_id"]), []).append(row)

    storyboard: list[dict[str, Any]] = []
    source_media_ids: list[str] = []
    for m in mems:
        imgs = media_by_mem.get(str(m["id"]), [])
        for img in imgs:
            if len(storyboard) >= 30:
                break
            source_media_ids.append(str(img["id"]))
            storyboard.append(
                {
                    "memory_id": str(m["id"]),
                    "photo_id": str(img["id"]),
                    "title": m.get("title", "Memory"),
                    "caption": (img.get("alt_text") or "").strip() or m.get("caption") or m.get("title", ""),
                    "memory_caption": m.get("caption") or m.get("title", ""),
                    "storage_bucket": img.get("storage_bucket", "memory-originals"),
                    "storage_path": img["storage_path"],
                    "motion_prompt": "Gentle slow zoom with calm natural lighting",
                    "duration_seconds": payload.duration_per_photo,
                }
            )
        if len(storyboard) >= 30:
            break

    if not storyboard:
        raise AppError(400, "NO_APPROVED_PHOTOS", "Selected approved memories do not have uploaded photos yet.")

    job_row = {
        "patient_id": payload.patient_id,
        "title": payload.title,
        "provider": "ffmpeg_slideshow",
        "idempotency_key": str(uuid.uuid4()),
        "status": "queued",
        "approval_status": "pending_review",
        "progress": 0,
        "storyboard_json": storyboard,
        "source_memory_ids": ordered_mem_ids,
        "source_media_ids": source_media_ids,
        "settings_json": {
            "aspect_ratio": payload.aspect_ratio,
            "language": payload.language,
            "enable_narration": payload.enable_narration,
            "narration_text": payload.narration_text,
            "music_track_id": payload.music_track_id if payload.enable_music else None,
            "graph_node_id": payload.node_id,
        },
        "created_by": current_user.id,
    }
    res = sb.table("video_jobs").insert(job_row).execute()
    created_job = res.data[0]
    background_tasks.add_task(process_video_job, created_job["id"])
    return created_job


@router.post("/create-session", status_code=status.HTTP_201_CREATED)
def create_guided_session_from_graph(
    payload: GraphCreateSessionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    """Create a caregiver-controlled guided reminiscence session from a graph entity."""
    access = patient_repo.get_active_access(current_user.id, payload.patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")

    sb = get_supabase_admin()
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    collection_id = None
    if payload.node_id:
        detail = service.get_node_detail(user_id=current_user.id, node_id=payload.node_id)
        if detail["node"].get("patient_id") != payload.patient_id:
            raise AppError(404, "GRAPH_NODE_NOT_FOUND", "Graph node not found for this patient.")
        approved_mems = [
            m for m in detail["associated_memories"]
            if m.get("patient_id") == payload.patient_id and m.get("approval_status") == "approved"
        ]
        if not approved_mems:
            raise AppError(400, "NO_APPROVED_MEMORIES", "No approved memories found for this entity.")
        if approved_mems:
            col_res = sb.table("memory_collections").insert(
                {
                    "patient_id": payload.patient_id,
                    "title": f"{detail['node']['name']} Reminiscence",
                    "description": f"Guided session around {detail['node']['name']}",
                    "created_by": current_user.id,
                }
            ).execute()
            if col_res.data:
                collection_id = col_res.data[0]["id"]
                items = [
                    {
                        "collection_id": collection_id,
                        "memory_id": m["id"],
                        "patient_id": payload.patient_id,
                        "sort_order": idx,
                    }
                    for idx, m in enumerate(approved_mems[:12])
                ]
                sb.table("collection_items").insert(items).execute()

    session_res = sb.table("reminiscence_sessions").insert(
        {
            "patient_id": payload.patient_id,
            "collection_id": collection_id,
            "title": payload.title,
            "language": payload.language if payload.language in ("en", "te", "mixed") else "en",
            "status": "active",
            "access_token_hash": token_hash,
            "created_by": current_user.id,
        }
    ).execute()
    row = session_res.data[0]
    row.pop("access_token_hash", None)
    row["patient_access_token"] = raw_token
    return row


# ---------------------------------------------------------------------------
# Graph Retrieval, Summary, Communities, Timeline, Backfill & Export
# ---------------------------------------------------------------------------


@router.post("/backfill/{patient_id}")
def backfill_graph(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.backfill_patient_graph(user_id=current_user.id, patient_id=patient_id)


@router.get("/{patient_id}/summary")
def get_graph_summary(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.get_graph_summary(user_id=current_user.id, patient_id=patient_id)


@router.get("/{patient_id}/communities")
def get_graph_communities(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.get_communities(user_id=current_user.id, patient_id=patient_id)


@router.get("/{patient_id}/timeline")
def get_graph_timeline(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.get_life_timeline(user_id=current_user.id, patient_id=patient_id)


@router.get("/{patient_id}/export")
def export_graph(
    patient_id: str,
    fmt: str = Query(default="json", pattern="^(json|csv|graphml|timeline)$"),
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    content, media_type, filename = service.export_graph(
        user_id=current_user.id,
        patient_id=patient_id,
        fmt=fmt,
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{patient_id}")
def get_graph(
    patient_id: str,
    mode: GraphMode = Query(default="complete"),
    verification_status: VerificationStatus | None = Query(default=None),
    focus_node_id: str | None = Query(default=None),
    depth: int = Query(default=1, ge=1, le=3),
    limit: int = Query(default=300, ge=10, le=1000),
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryGraphService = Depends(get_memory_graph_service),
):
    return service.get_graph(
        user_id=current_user.id,
        patient_id=patient_id,
        mode=mode,
        verification_status=verification_status,
        focus_node_id=focus_node_id,
        depth=depth,
        limit=limit,
    )
