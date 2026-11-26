from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, status
from pydantic import BaseModel, Field

from app.agents.orchestrator import orchestrator
from app.api.deps import get_current_user, get_patient_repository, require_patient_access, require_patient_owner
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import PatientRepository, get_supabase_admin
from app.workers.video_worker import process_video_job

router = APIRouter(tags=["videos"])


class VideoJobCreate(BaseModel):
    patient_id: str
    collection_id: str | None = None
    memory_ids: list[str] = Field(default_factory=list)
    title: str = Field(default="Memory Video Recreation", min_length=1, max_length=160)
    provider: Literal["magichour", "replicate"] = "magichour"
    aspect_ratio: Literal["16:9", "9:16"] = "16:9"
    idempotency_key: str | None = None


def _attach_signed_video_url(sb: Any, job: dict[str, Any]) -> dict[str, Any]:
    out = dict(job)
    out["signed_url"] = None
    if out.get("status") == "ready" and out.get("output_bucket") and out.get("output_path"):
        try:
            s = sb.storage.from_(out["output_bucket"]).create_signed_url(out["output_path"], 900)
            out["signed_url"] = s.get("signedURL") or s.get("signedUrl")
        except Exception:
            pass
    return out


@router.post("/videos", status_code=status.HTTP_202_ACCEPTED)
def create_video_job(
    payload: VideoJobCreate,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    access = patient_repo.get_active_access(current_user.id, payload.patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")

    sb = get_supabase_admin()
    idem_key = payload.idempotency_key or str(uuid.uuid4())

    # Idempotency check
    existing = (
        sb.table("video_jobs")
        .select("*")
        .eq("patient_id", payload.patient_id)
        .eq("idempotency_key", idem_key)
        .limit(1)
        .execute()
    )
    if existing.data:
        return _attach_signed_video_url(sb, existing.data[0])

    # Gather approved photo memories
    query = (
        sb.table("memories")
        .select("*")
        .eq("patient_id", payload.patient_id)
        .eq("approval_status", "approved")
    )
    if payload.memory_ids:
        query = query.in_("id", payload.memory_ids)
    elif payload.collection_id:
        items_res = (
            sb.table("collection_items")
            .select("memory_id")
            .eq("collection_id", payload.collection_id)
            .order("sort_order")
            .execute()
        )
        col_mem_ids = [r["memory_id"] for r in (items_res.data or [])]
        if not col_mem_ids:
            raise AppError(400, "EMPTY_COLLECTION", "The selected collection has no memories.")
        query = query.in_("id", col_mem_ids)

    mem_res = query.limit(10).execute()
    approved_memories = mem_res.data or []
    if not approved_memories:
        raise AppError(
            400,
            "NO_APPROVED_MEMORIES",
            "Only caregiver-approved photo memories can be used to generate a video.",
        )

    mem_ids = [m["id"] for m in approved_memories]
    media_res = (
        sb.table("memory_media")
        .select("*")
        .in_("memory_id", mem_ids)
        .eq("media_type", "image")
        .eq("upload_status", "uploaded")
        .order("sort_order")
        .execute()
    )
    media_by_mem: dict[str, list[dict[str, Any]]] = {}
    for asset in media_res.data or []:
        media_by_mem.setdefault(asset["memory_id"], []).append(asset)
    for m in approved_memories:
        m["media"] = media_by_mem.get(m["id"], [])

    storyboard = orchestrator.plan_video_storyboard(approved_memories)
    if not storyboard:
        raise AppError(
            400,
            "NO_APPROVED_PHOTOS",
            "No uploaded, caregiver-approved photographs were found in the selected memories.",
        )

    job_res = sb.table("video_jobs").insert(
        {
            "patient_id": payload.patient_id,
            "collection_id": payload.collection_id,
            "title": payload.title.strip(),
            "provider": payload.provider,
            "idempotency_key": idem_key,
            "status": "queued",
            "approval_status": "pending_review",
            "progress": 5,
            "storyboard_json": storyboard,
            "clips_json": [],
            "settings_json": {"aspect_ratio": payload.aspect_ratio},
            "created_by": current_user.id,
        }
    ).execute()
    created = job_res.data[0]
    background_tasks.add_task(process_video_job, created["id"])
    return _attach_signed_video_url(sb, created)


@router.get("/patients/{patient_id}/videos")
def list_video_jobs(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    res = (
        sb.table("video_jobs")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at", desc=True)
        .limit(30)
        .execute()
    )
    return [_attach_signed_video_url(sb, r) for r in (res.data or [])]


@router.get("/videos/{job_id}")
def get_video_job(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    if not patient_repo.get_active_access(current_user.id, job["patient_id"]):
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    return _attach_signed_video_url(sb, job)


@router.post("/videos/{job_id}/approve")
def approve_video_job(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    access = patient_repo.get_active_access(current_user.id, job["patient_id"])
    if not access:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    if access.get("role") != "owner":
        raise AppError(403, "FORBIDDEN_PATIENT", "Only a patient owner can approve generated videos.")
    if job["status"] != "ready":
        raise AppError(409, "VIDEO_NOT_READY", "Video must finish generating before it can be approved.")

    upd = (
        sb.table("video_jobs")
        .update(
            {
                "approval_status": "approved",
                "approved_by": current_user.id,
                "approved_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .eq("id", job_id)
        .execute()
    )
    return _attach_signed_video_url(sb, upd.data[0])


@router.post("/videos/{job_id}/reject")
def reject_video_job(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    access = patient_repo.get_active_access(current_user.id, job["patient_id"])
    if not access:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    if access.get("role") != "owner":
        raise AppError(403, "FORBIDDEN_PATIENT", "Only a patient owner can reject generated videos.")

    upd = sb.table("video_jobs").update({"approval_status": "rejected"}).eq("id", job_id).execute()
    return _attach_signed_video_url(sb, upd.data[0])


@router.post("/videos/{job_id}/retry", status_code=status.HTTP_202_ACCEPTED)
def retry_video_job(
    job_id: str,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    if not patient_repo.get_active_access(current_user.id, job["patient_id"]):
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")

    upd = (
        sb.table("video_jobs")
        .update({"status": "queued", "error_code": None, "error_message": None})
        .eq("id", job_id)
        .execute()
    )
    background_tasks.add_task(process_video_job, job_id)
    return _attach_signed_video_url(sb, upd.data[0])
