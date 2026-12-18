from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, status
from pydantic import BaseModel, Field

from app.agents.orchestrator import orchestrator
from app.api.deps import get_current_user, get_patient_repository, require_patient_access
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import PatientRepository, get_supabase_admin
from app.workers.video_worker import process_video_job

router = APIRouter(tags=["videos"])


class VideoJobCreate(BaseModel):
    patient_id: str
    collection_id: str | None = None
    memory_ids: list[str] = Field(default_factory=list, max_length=15)
    photo_ids: list[str] = Field(default_factory=list, max_length=30)
    captions: list[str] = Field(default_factory=list)
    narration_media_id: str | None = None
    enable_narration: bool = False
    narration_text: str | None = Field(default=None, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    music_track_id: str | None = None
    parent_job_id: str | None = None
    title: str = Field(default="Memory Video Recreation", min_length=1, max_length=160)
    provider: Literal["ffmpeg_slideshow", "magichour", "replicate"] = "ffmpeg_slideshow"
    aspect_ratio: Literal["16:9", "9:16"] = "16:9"
    idempotency_key: str | None = None


def _attach_signed_video_url(sb: Any, job: dict[str, Any]) -> dict[str, Any]:
    out = dict(job)
    out["signed_url"] = None
    if out.get("status") == "ready" and out.get("approval_status") == "pending_review":
        out["review_state"] = "ready_for_review"
    else:
        out["review_state"] = out.get("status")
    if out.get("status") == "ready" and out.get("output_bucket") and out.get("output_path"):
        try:
            s = sb.storage.from_(out["output_bucket"]).create_signed_url(out["output_path"], 900)
            out["signed_url"] = s.get("signedURL") or s.get("signedUrl")
        except Exception:
            pass
    return out


def _extract_source_memory_ids(job: dict[str, Any]) -> list[str]:
    ids = list(job.get("source_memory_ids") or [])
    if not ids:
        for scene in job.get("storyboard_json") or []:
            if isinstance(scene, dict) and scene.get("memory_id"):
                ids.append(str(scene["memory_id"]))
    # Preserve order, deduplicate
    return list(dict.fromkeys(str(x) for x in ids if x))


def are_source_memories_approved(sb: Any, patient_id: str, memory_ids: list[str]) -> bool:
    """Recheck that every source memory referenced by a film is still caregiver-approved."""
    if not memory_ids:
        return True
    res = (
        sb.table("memories")
        .select("id, approval_status")
        .eq("patient_id", patient_id)
        .in_("id", memory_ids)
        .execute()
    )
    rows = res.data or []
    approved_ids = {str(r["id"]) for r in rows if r.get("approval_status") == "approved"}
    return all(str(mid) in approved_ids for mid in memory_ids)


@router.get("/music-tracks")
def list_permitted_music_tracks(
    _current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    try:
        res = sb.table("permitted_music_tracks").select("id, title, mood, duration_seconds").eq("is_active", True).execute()
        return res.data or []
    except Exception:
        return [
            {"id": "gentle_morning", "title": "Gentle Morning Acoustic", "mood": "calm"},
            {"id": "warm_evening", "title": "Warm Evening Strings", "mood": "nostalgic"},
            {"id": "soft_flute", "title": "Soft Bamboo Flute", "mood": "peaceful"},
        ]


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

    # 1. Resolve ordered photos (either explicit photo_ids or memory_ids / collection_id)
    ordered_photos: list[dict[str, Any]] = []
    memories_by_id: dict[str, dict[str, Any]] = {}

    if payload.photo_ids:
        if len(payload.photo_ids) > 30:
            raise AppError(400, "TOO_MANY_PHOTOS", "A family memory film supports 1 to 30 ordered photos.")
        media_res = (
            sb.table("memory_media")
            .select("*")
            .eq("patient_id", payload.patient_id)
            .in_("id", payload.photo_ids)
            .execute()
        )
        media_by_id = {str(r["id"]): r for r in (media_res.data or [])}
        mem_ids_needed = list({str(r["memory_id"]) for r in media_by_id.values()})
        if mem_ids_needed:
            mem_res = (
                sb.table("memories")
                .select("*")
                .eq("patient_id", payload.patient_id)
                .in_("id", mem_ids_needed)
                .execute()
            )
            memories_by_id = {str(m["id"]): m for m in (mem_res.data or [])}

        for idx, pid in enumerate(payload.photo_ids):
            asset = media_by_id.get(pid)
            if not asset or asset.get("media_type") != "image" or asset.get("upload_status") != "uploaded":
                raise AppError(400, "UNAPPROVED_OR_MISSING_PHOTO", f"Photo '{pid}' is missing or not uploaded.")
            parent_mem = memories_by_id.get(str(asset["memory_id"]))
            if not parent_mem or parent_mem.get("approval_status") != "approved":
                raise AppError(403, "PHOTO_NOT_APPROVED", f"Photo '{pid}' is not caregiver-approved.")
            custom_caption = payload.captions[idx].strip() if idx < len(payload.captions) else ""
            ordered_photos.append(
                {
                    "photo_id": str(asset["id"]),
                    "memory_id": str(parent_mem["id"]),
                    "title": parent_mem.get("title", "Memory"),
                    "caption": custom_caption or parent_mem.get("caption") or parent_mem.get("title", ""),
                    "storage_bucket": asset.get("storage_bucket", "memory-originals"),
                    "storage_path": asset["storage_path"],
                    "approved_at": parent_mem.get("approved_at"),
                    "updated_at": parent_mem.get("updated_at"),
                }
            )
    else:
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

        mem_res = query.limit(max(len(payload.memory_ids), 15)).execute()
        approved_memories = mem_res.data or []
        if not approved_memories:
            raise AppError(
                400,
                "NO_APPROVED_MEMORIES",
                "Only caregiver-approved photo memories can be used to generate a video.",
            )
        if payload.memory_ids:
            # Preserve caller's requested order and verify all requested memory_ids were approved
            by_id = {str(m["id"]): m for m in approved_memories}
            missing = [mid for mid in payload.memory_ids if mid not in by_id]
            if missing:
                raise AppError(
                    403,
                    "MEMORY_NOT_APPROVED",
                    "One or more selected memories are missing or not caregiver-approved.",
                )
            approved_memories = [by_id[mid] for mid in payload.memory_ids]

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
            memories_by_id[str(m["id"])] = m

        for m in approved_memories:
            for asset in m.get("media") or []:
                if len(ordered_photos) >= 30:
                    break
                idx = len(ordered_photos)
                custom_caption = payload.captions[idx].strip() if idx < len(payload.captions) else ""
                slide_caption = custom_caption or (asset.get("alt_text") or "").strip() or m.get("caption") or m.get("title", "")
                ordered_photos.append(
                    {
                        "photo_id": str(asset["id"]),
                        "memory_id": str(m["id"]),
                        "title": m.get("title", "Memory"),
                        "caption": slide_caption,
                        "memory_caption": m.get("caption") or m.get("title", ""),
                        "storage_bucket": asset.get("storage_bucket", "memory-originals"),
                        "storage_path": asset["storage_path"],
                        "approved_at": m.get("approved_at"),
                        "updated_at": m.get("updated_at"),
                    }
                )
            if len(ordered_photos) >= 30:
                break

    if not ordered_photos:
        raise AppError(
            400,
            "NO_APPROVED_PHOTOS",
            "No uploaded, caregiver-approved photographs were found in the selected memories.",
        )

    # 2. Verify optional caregiver narration recording (belongs to patient & approved)
    narration_snapshot: dict[str, Any] | None = None
    if payload.narration_media_id:
        nar_res = (
            sb.table("memory_media")
            .select("*")
            .eq("id", payload.narration_media_id)
            .eq("patient_id", payload.patient_id)
            .limit(1)
            .execute()
        )
        if not nar_res.data:
            raise AppError(404, "NARRATION_NOT_FOUND", "Narration recording not found for this patient.")
        nar_asset = nar_res.data[0]
        if nar_asset.get("media_type") != "audio" or nar_asset.get("upload_status") != "uploaded":
            raise AppError(400, "INVALID_NARRATION_MEDIA", "Narration must be an uploaded audio recording.")
        nar_mem_res = (
            sb.table("memories")
            .select("id, approval_status, updated_at")
            .eq("id", nar_asset["memory_id"])
            .eq("patient_id", payload.patient_id)
            .limit(1)
            .execute()
        )
        if not nar_mem_res.data or nar_mem_res.data[0].get("approval_status") != "approved":
            raise AppError(403, "NARRATION_NOT_APPROVED", "Narration recording's memory must be caregiver-approved.")
        narration_snapshot = {
            "media_id": str(nar_asset["id"]),
            "memory_id": str(nar_asset["memory_id"]),
            "storage_bucket": nar_asset.get("storage_bucket", "memory-originals"),
            "storage_path": nar_asset["storage_path"],
        }

    # 3. Verify optional permitted background music track
    music_snapshot: dict[str, Any] | None = None
    if payload.music_track_id:
        try:
            mus_res = (
                sb.table("permitted_music_tracks")
                .select("*")
                .eq("id", payload.music_track_id)
                .eq("is_active", True)
                .limit(1)
                .execute()
            )
            mus_rows = mus_res.data or []
        except Exception:
            mus_rows = []
        if mus_rows:
            mtrack = mus_rows[0]
            music_snapshot = {
                "id": mtrack["id"],
                "title": mtrack.get("title"),
                "storage_bucket": mtrack.get("storage_bucket"),
                "storage_path": mtrack.get("storage_path"),
            }
        elif payload.music_track_id in {"gentle_morning", "warm_evening", "soft_flute"}:
            music_snapshot = {"id": payload.music_track_id, "title": payload.music_track_id}
        else:
            raise AppError(400, "MUSIC_TRACK_NOT_PERMITTED", "Selected background music track is not permitted.")

    # 4. Build storyboard
    if payload.provider == "ffmpeg_slideshow":
        per_slide_duration = 4.0 if len(ordered_photos) > 10 else 5.0
        storyboard = [
            {
                "photo_id": p["photo_id"],
                "memory_id": p["memory_id"],
                "title": p["title"],
                "caption": p["caption"],
                "memory_caption": p.get("memory_caption") or p["caption"],
                "storage_bucket": p["storage_bucket"],
                "storage_path": p["storage_path"],
                "duration_seconds": per_slide_duration,
            }
            for p in ordered_photos
        ]
    else:
        # Preserve AI VideoDirectorAgent storyboard for Magic Hour / Replicate
        approved_list = list(memories_by_id.values())
        storyboard = orchestrator.plan_video_storyboard(approved_list)
        if not storyboard:
            raise AppError(
                400,
                "NO_APPROVED_PHOTOS",
                "No uploaded, caregiver-approved photographs were found in the selected memories.",
            )

    # 5. Compute version number & immutable input snapshot
    film_version_id = str(uuid.uuid4())
    version_number = 1
    if payload.parent_job_id:
        parent_res = (
            sb.table("video_jobs")
            .select("id, version_number")
            .eq("id", payload.parent_job_id)
            .eq("patient_id", payload.patient_id)
            .limit(1)
            .execute()
        )
        if parent_res.data:
            version_number = int(parent_res.data[0].get("version_number") or 1) + 1
    else:
        prev_res = (
            sb.table("video_jobs")
            .select("version_number")
            .eq("patient_id", payload.patient_id)
            .eq("title", payload.title.strip())
            .order("version_number", desc=True)
            .limit(1)
            .execute()
        )
        if prev_res.data:
            version_number = int(prev_res.data[0].get("version_number") or 0) + 1

    narration_text_clean = (payload.narration_text or "").strip() or None
    input_snapshot = {
        "photos": ordered_photos,
        "narration": narration_snapshot,
        "enable_narration": bool(payload.enable_narration or narration_text_clean),
        "narration_text": narration_text_clean,
        "language": payload.language,
        "music": music_snapshot,
        "aspect_ratio": payload.aspect_ratio,
        "provider": payload.provider,
    }
    input_hash = hashlib.sha256(
        json.dumps(input_snapshot, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()

    source_memory_ids = list(dict.fromkeys(p["memory_id"] for p in ordered_photos))
    if narration_snapshot:
        source_memory_ids = list(dict.fromkeys([*source_memory_ids, narration_snapshot["memory_id"]]))
    source_media_ids = [p["photo_id"] for p in ordered_photos]
    if narration_snapshot:
        source_media_ids.append(narration_snapshot["media_id"])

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
            "settings_json": {
                "aspect_ratio": payload.aspect_ratio,
                "narration": narration_snapshot,
                "enable_narration": bool(payload.enable_narration or narration_text_clean),
                "narration_text": narration_text_clean,
                "language": payload.language,
                "music": music_snapshot,
            },
            "film_version_id": film_version_id,
            "version_number": version_number,
            "parent_job_id": payload.parent_job_id,
            "input_hash": input_hash,
            "input_snapshot_json": input_snapshot,
            "source_memory_ids": source_memory_ids,
            "source_media_ids": source_media_ids,
            "created_by": current_user.id,
        }
    ).execute()
    created = job_res.data[0]
    background_tasks.add_task(process_video_job, created["id"], None, "api-background")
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

    source_mem_ids = _extract_source_memory_ids(job)
    if not are_source_memories_approved(sb, job["patient_id"], source_mem_ids):
        raise AppError(
            409,
            "SOURCE_MEDIA_WITHDRAWN",
            "One or more source photos or recordings are no longer caregiver-approved.",
        )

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
        .update(
            {
                "status": "queued",
                "progress": 5,
                "claim_token": None,
                "claimed_at": None,
                "claimed_by": None,
                "error_code": None,
                "error_message": None,
            }
        )
        .eq("id", job_id)
        .execute()
    )
    background_tasks.add_task(process_video_job, job_id, None, "api-retry")
    return _attach_signed_video_url(sb, upd.data[0])


@router.post("/videos/{job_id}/cancel")
def cancel_video_job(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    """Cancel a queued or planning video job before rendering starts."""
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    if not patient_repo.get_active_access(current_user.id, job["patient_id"]):
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    if job.get("status") not in {"queued", "planning"}:
        raise AppError(
            409,
            "VIDEO_CANNOT_CANCEL",
            "Only queued or planning jobs can be cancelled safely.",
        )
    upd = (
        sb.table("video_jobs")
        .update({"status": "failed", "error_code": "CANCELLED", "error_message": "Cancelled by caregiver."})
        .eq("id", job_id)
        .execute()
    )
    return _attach_signed_video_url(sb, upd.data[0])


@router.delete("/videos/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video_job(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    """Owner-only deletion of a failed or rejected video job and its generated file."""
    sb = get_supabase_admin()
    res = sb.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found.")
    job = res.data[0]
    access = patient_repo.get_active_access(current_user.id, job["patient_id"])
    if not access or access.get("role") != "owner":
        raise AppError(403, "FORBIDDEN_PATIENT", "Only the patient owner can delete video jobs.")
    if job.get("output_bucket") and job.get("output_path"):
        try:
            sb.storage.from_(job["output_bucket"]).remove([job["output_path"]])
        except Exception:
            pass
    sb.table("video_jobs").delete().eq("id", job_id).execute()
