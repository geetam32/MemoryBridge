from fastapi import APIRouter, BackgroundTasks, Body, Depends, Query, status

from app.api.deps import (
    get_current_user,
    get_memory_service,
    require_patient_access,
    require_patient_owner,
)
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin
from app.schemas.memory import (
    ApprovalStatus,
    BulkSuggestionReviewRequest,
    CollectionCreate,
    CollectionItemCreate,
    CollectionItemRead,
    CollectionRead,
    CollectionUpdate,
    MemoryApprovalRequest,
    MemoryCategory,
    MemoryCreate,
    MemoryMediaMetadataUpdate,
    MemoryMediaRead,
    MemoryRead,
    MemoryUpdate,
    SuggestionRead,
    SuggestionReviewItem,
    SuggestionSingleReviewRequest,
    UploadConfirmRequest,
    UploadConfirmResponse,
    UploadIntentRequest,
    UploadIntentResponse,
)
from app.services.memory_graph_service import MemoryGraphService
from app.services.memory_service import MemoryService

router = APIRouter(tags=["memories"])


# ---------------------------------------------------------------------------
# Memory Endpoints
# ---------------------------------------------------------------------------


@router.post("/memories", response_model=MemoryRead, status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreate,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    mem = service.create_memory(user_id=current_user.id, payload=payload)
    background_tasks.add_task(
        MemoryGraphService().on_memory_created,
        user_id=current_user.id,
        patient_id=str(payload.patient_id),
        memory=mem,
    )
    return mem


@router.get("/patients/{patient_id}/memories", response_model=list[MemoryRead])
def list_memories(
    patient_id: str,
    category: MemoryCategory | None = Query(default=None),
    approval_status: ApprovalStatus | None = Query(default=None),
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.list_memories(
        user_id=current_user.id,
        patient_id=patient_id,
        category=category,
        approval_status=approval_status,
    )


@router.get("/patients/{patient_id}/memories/{memory_id}", response_model=MemoryRead)
def get_memory(
    patient_id: str,
    memory_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.get_memory(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
    )


@router.patch("/patients/{patient_id}/memories/{memory_id}", response_model=MemoryRead)
def update_draft_memory(
    patient_id: str,
    memory_id: str,
    payload: MemoryUpdate,
    background_tasks: BackgroundTasks,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    mem = service.update_draft_memory(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        payload=payload,
    )
    background_tasks.add_task(
        MemoryGraphService().on_memory_updated,
        user_id=current_user.id,
        patient_id=patient_id,
        memory=mem,
    )
    return mem


@router.post("/patients/{patient_id}/memories/{memory_id}/approve", response_model=MemoryRead)
def publish_memory(
    patient_id: str,
    memory_id: str,
    background_tasks: BackgroundTasks,
    payload: MemoryApprovalRequest = Body(default_factory=MemoryApprovalRequest),
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    mem = service.set_memory_approval(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        memory_id=memory_id,
        new_status="approved",
        note=payload.note,
    )
    background_tasks.add_task(
        MemoryGraphService().on_memory_updated,
        user_id=current_user.id,
        patient_id=patient_id,
        memory=mem,
    )
    return mem


@router.post("/patients/{patient_id}/memories/{memory_id}/reject", response_model=MemoryRead)
def reject_memory(
    patient_id: str,
    memory_id: str,
    payload: MemoryApprovalRequest = Body(default_factory=MemoryApprovalRequest),
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.set_memory_approval(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        memory_id=memory_id,
        new_status="rejected",
        note=payload.note,
    )


@router.post("/patients/{patient_id}/memories/{memory_id}/unpublish", response_model=MemoryRead)
def unpublish_memory(
    patient_id: str,
    memory_id: str,
    payload: MemoryApprovalRequest = Body(default_factory=MemoryApprovalRequest),
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.set_memory_approval(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        memory_id=memory_id,
        new_status="pending_review",
        note=payload.note,
    )


@router.delete(
    "/patients/{patient_id}/memories/{memory_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_memory(
    patient_id: str,
    memory_id: str,
    background_tasks: BackgroundTasks,
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    service.delete_memory(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
    )
    background_tasks.add_task(
        MemoryGraphService().on_memory_deleted,
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
    )


# ---------------------------------------------------------------------------
# Media Endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/memories/upload-intent",
    response_model=UploadIntentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_upload_intent(
    payload: UploadIntentRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.create_upload_intent(user_id=current_user.id, payload=payload)


@router.post(
    "/patients/{patient_id}/memories/{memory_id}/media/{media_id}/confirm",
    response_model=UploadConfirmResponse,
)
def confirm_media_upload(
    patient_id: str,
    memory_id: str,
    media_id: str,
    payload: UploadConfirmRequest = Body(default_factory=UploadConfirmRequest),
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    media, thumbnail_verified = service.confirm_media_upload(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        media_id=media_id,
        has_thumbnail=payload.has_thumbnail,
    )
    return UploadConfirmResponse(media=media, thumbnail_verified=thumbnail_verified)


@router.get(
    "/patients/{patient_id}/memories/{memory_id}/media/{media_id}",
    response_model=MemoryMediaRead,
)
def get_media(
    patient_id: str,
    memory_id: str,
    media_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.get_media(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        media_id=media_id,
    )


@router.patch(
    "/patients/{patient_id}/memories/{memory_id}/media/{media_id}",
    response_model=MemoryMediaRead,
)
def update_media_metadata(
    patient_id: str,
    memory_id: str,
    media_id: str,
    payload: MemoryMediaMetadataUpdate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.update_media_metadata(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        media_id=media_id,
        payload=payload,
    )


@router.post(
    "/patients/{patient_id}/memories/{memory_id}/media/{media_id}/thumbnail/retry",
    response_model=MemoryMediaRead,
)
def retry_thumbnail(
    patient_id: str,
    memory_id: str,
    media_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.retry_thumbnail(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        media_id=media_id,
    )


@router.delete(
    "/patients/{patient_id}/memories/{memory_id}/media/{media_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_media(
    patient_id: str,
    memory_id: str,
    media_id: str,
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    service.delete_media(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
        media_id=media_id,
    )


# ---------------------------------------------------------------------------
# AI Suggestion Endpoints
# ---------------------------------------------------------------------------


@router.get(
    "/patients/{patient_id}/memories/{memory_id}/suggestions",
    response_model=list[SuggestionRead],
)
def list_suggestions(
    patient_id: str,
    memory_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.list_suggestions(
        user_id=current_user.id,
        patient_id=patient_id,
        memory_id=memory_id,
    )


@router.post(
    "/patients/{patient_id}/suggestions/{suggestion_id}/approve",
    response_model=SuggestionRead,
)
def approve_suggestion(
    patient_id: str,
    suggestion_id: str,
    payload: SuggestionSingleReviewRequest,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    results = service.review_suggestions(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        action="approve",
        items=[
            SuggestionReviewItem(
                suggestion_id=suggestion_id,
                version=payload.version,
                edits=payload.edits,
                review_note=payload.review_note,
            )
        ],
    )
    return results[0]


@router.post(
    "/patients/{patient_id}/suggestions/{suggestion_id}/reject",
    response_model=SuggestionRead,
)
def reject_suggestion(
    patient_id: str,
    suggestion_id: str,
    payload: SuggestionSingleReviewRequest,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    results = service.review_suggestions(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        action="reject",
        items=[
            SuggestionReviewItem(
                suggestion_id=suggestion_id,
                version=payload.version,
                edits=None,
                review_note=payload.review_note,
            )
        ],
    )
    return results[0]


@router.post(
    "/patients/{patient_id}/suggestions/bulk-review",
    response_model=list[SuggestionRead],
)
def bulk_review_suggestions(
    patient_id: str,
    payload: BulkSuggestionReviewRequest,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.review_suggestions(
        user_id=current_user.id,
        user_email=current_user.email,
        patient_id=patient_id,
        action=payload.action,
        items=payload.items,
    )


# ---------------------------------------------------------------------------
# Collection Endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/patients/{patient_id}/collections",
    response_model=CollectionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_collection(
    patient_id: str,
    payload: CollectionCreate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.create_collection(
        user_id=current_user.id,
        patient_id=patient_id,
        payload=payload,
    )


@router.get("/patients/{patient_id}/collections", response_model=list[CollectionRead])
def list_collections(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.list_collections(user_id=current_user.id, patient_id=patient_id)


@router.patch(
    "/patients/{patient_id}/collections/{collection_id}",
    response_model=CollectionRead,
)
def update_collection(
    patient_id: str,
    collection_id: str,
    payload: CollectionUpdate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.update_collection(
        user_id=current_user.id,
        patient_id=patient_id,
        collection_id=collection_id,
        payload=payload,
    )


@router.delete(
    "/patients/{patient_id}/collections/{collection_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_collection(
    patient_id: str,
    collection_id: str,
    _owner: dict = Depends(require_patient_owner),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    service.delete_collection(
        user_id=current_user.id,
        patient_id=patient_id,
        collection_id=collection_id,
    )


@router.get("/patients/{patient_id}/collections/{collection_id}/items")
def list_collection_items(
    patient_id: str,
    collection_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    res = (
        sb.table("collection_items")
        .select("id, collection_id, memory_id, patient_id, sort_order, created_at")
        .eq("patient_id", patient_id)
        .eq("collection_id", collection_id)
        .order("sort_order")
        .execute()
    )
    return res.data or []


@router.post(
    "/patients/{patient_id}/collections/{collection_id}/items",
    response_model=CollectionItemRead,
    status_code=status.HTTP_201_CREATED,
)
def add_collection_item(
    patient_id: str,
    collection_id: str,
    payload: CollectionItemCreate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    return service.add_collection_item(
        user_id=current_user.id,
        patient_id=patient_id,
        collection_id=collection_id,
        payload=payload,
    )


@router.delete(
    "/patients/{patient_id}/collections/{collection_id}/items/{memory_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_collection_item(
    patient_id: str,
    collection_id: str,
    memory_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    service.remove_collection_item(
        user_id=current_user.id,
        patient_id=patient_id,
        collection_id=collection_id,
        memory_id=memory_id,
    )


@router.post(
    "/patients/{patient_id}/memories/{memory_id}/organise",
    response_model=list[SuggestionRead],
    status_code=status.HTTP_201_CREATED,
)
def organise_memory_with_curator(
    patient_id: str,
    memory_id: str,
    caregiver_context: str = Body(default="", embed=True),
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: MemoryService = Depends(get_memory_service),
):
    """Run Agent 1 (Memory Curator) on a memory and persist pending-review AI suggestions."""
    from app.agents.orchestrator import orchestrator
    from app.repositories.patient_repository import get_supabase_admin

    mem = service.get_memory(user_id=current_user.id, patient_id=patient_id, memory_id=memory_id)
    sb = get_supabase_admin()

    image_bytes = None
    mime_type = None
    media_id = None
    media_list = mem.get("media") or []
    img_asset = next((a for a in media_list if a.get("media_type") == "image" and a.get("upload_status") == "uploaded"), None)
    if img_asset:
        media_id = img_asset.get("id")
        mime_type = img_asset.get("mime_type")
        try:
            image_bytes = sb.storage.from_(img_asset.get("storage_bucket") or "memory-originals").download(img_asset["storage_path"])
        except Exception:
            image_bytes = None

    suggestion_payload, model_used, _latency = orchestrator.run_memory_curator(
        image_bytes=image_bytes,
        mime_type=mime_type,
        caregiver_context=caregiver_context or mem.get("caption") or mem.get("story_text") or "",
        existing_title=mem.get("title") or "",
    )

    actual_provider = "groq" if any(k in model_used.lower() for k in ("qwen", "llama", "groq")) else "gemini"

    inserted = (
        sb.table("memory_ai_suggestions")
        .insert(
            {
                "memory_id": memory_id,
                "patient_id": patient_id,
                "media_id": media_id,
                "provider": actual_provider,
                "model": model_used,
                "suggestion_type": "metadata_bundle",
                "suggestion_json": suggestion_payload.model_dump(),
                "status": "pending",
            }
        )
        .execute()
    )

    try:
        sb.table("notifications").insert(
            {
                "caregiver_id": current_user.id,
                "patient_id": patient_id,
                "kind": "memory_review",
                "title": "AI Memory Curator suggestions ready",
                "message": f"New pending suggestions for '{mem.get('title', 'Memory')}' are ready for your review.",
                "link_path": f"/caregiver/memories/{memory_id}",
            }
        ).execute()
    except Exception:
        pass

    return [SuggestionRead.model_validate(row) for row in (inserted.data or [])]
