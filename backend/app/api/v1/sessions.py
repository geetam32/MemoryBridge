from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field

from app.api.deps import get_current_user, get_patient_repository, require_patient_access
from app.api.v1.videos import _extract_source_memory_ids, are_source_memories_approved
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, verify_supabase_token
from app.repositories.patient_repository import PatientRepository, get_supabase_admin

router = APIRouter(tags=["sessions"])


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class SessionCreate(BaseModel):
    patient_id: str
    collection_id: str | None = None
    title: str = Field(default="Guided Reminiscence Session", min_length=1, max_length=160)
    language: Literal["en", "te", "mixed"] = "en"


class SessionUpdate(BaseModel):
    status: Literal["active", "paused", "completed"]


class SessionActivityCreate(BaseModel):
    memory_id: str | None = None
    activity_type: Literal["view_memory", "play_audio", "voice_turn", "watch_video", "pause", "resume"]
    duration_seconds: int = Field(default=0, ge=0, le=86400)
    metadata: dict[str, Any] = Field(default_factory=dict)


class ObservationCreate(BaseModel):
    session_id: str | None = None
    note: str = Field(min_length=1, max_length=2000)


PATIENT_SESSION_LIFETIME = timedelta(hours=24)


def authorize_session_access(
    *,
    session_id: str,
    authorization: str | None = None,
    x_session_token: str | None = None,
    token_query: str | None = None,
    require_active: bool = True,
) -> dict[str, Any]:
    """Authorize a patient credential or an independently authorized caregiver."""
    if x_session_token is not None and token_query is not None and x_session_token != token_query:
        raise AppError(400, "CONFLICTING_CREDENTIALS", "Session credentials conflict.")
    raw_session_token = x_session_token if x_session_token is not None else token_query
    if raw_session_token is None and not authorization:
        raise AppError(401, "UNAUTHENTICATED", "Valid caregiver login or session token is required.")

    try:
        uuid.UUID(session_id)
    except ValueError as exc:
        raise AppError(404, "SESSION_NOT_FOUND", "Reminiscence session not found.") from exc

    sb = get_supabase_admin()
    res = sb.table("reminiscence_sessions").select("*").eq("id", session_id).limit(1).execute()
    if not res.data or not res.data[0].get("patient_id"):
        raise AppError(404, "SESSION_NOT_FOUND", "Reminiscence session not found.")
    session_row = res.data[0]

    if raw_session_token is not None:
        token_hash = session_row.get("access_token_hash") or ""
        if not raw_session_token or not secrets.compare_digest(_hash_token(raw_session_token), token_hash):
            raise AppError(401, "INVALID_SESSION_TOKEN", "Session access token is invalid.")
        if session_row.get("status") != "active" or session_row.get("ended_at") is not None:
            raise AppError(403, "SESSION_INACTIVE", "This visit is no longer active.")
        try:
            started = datetime.fromisoformat(session_row.get("started_at") or "")
            now = datetime.now(timezone.utc)
            valid_window = started.tzinfo is not None and timedelta(0) <= now - started < PATIENT_SESSION_LIFETIME
        except (TypeError, ValueError, OverflowError):
            valid_window = False
        if not valid_window:
            raise AppError(403, "SESSION_EXPIRED", "This visit has expired.")
        issuer = session_row.get("created_by")
        if not issuer or not PatientRepository(sb).get_active_access(issuer, session_row["patient_id"]):
            raise AppError(403, "SESSION_REVOKED", "This visit is no longer available.")

    # Existing signed-in previews send both credentials. Each must independently pass.
    if authorization is not None:
        scheme, _, jwt_token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not jwt_token.strip():
            raise AppError(401, "UNAUTHENTICATED", "Valid caregiver login is required.")
        user = verify_supabase_token(jwt_token.strip())
        if not PatientRepository(sb).get_active_access(user.id, session_row["patient_id"]):
            raise AppError(403, "FORBIDDEN_PATIENT", "You do not have access to this patient's session.")
        if require_active and (session_row.get("status") != "active" or session_row.get("ended_at") is not None):
            raise AppError(403, "SESSION_INACTIVE", "This visit is no longer active.")
    return session_row


def session_collection_memory_ids(sb: Any, session: dict[str, Any]) -> set[str] | None:
    collection_id = session.get("collection_id")
    if not collection_id:
        return None
    result = (sb.table("collection_items").select("memory_id")
              .eq("patient_id", session["patient_id"]).eq("collection_id", collection_id).execute())
    return {str(item["memory_id"]) for item in result.data or []}


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def create_session(
    payload: SessionCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    access = patient_repo.get_active_access(current_user.id, payload.patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")

    sb = get_supabase_admin()
    if payload.collection_id:
        collection = (sb.table("memory_collections").select("id").eq("id", payload.collection_id)
                      .eq("patient_id", payload.patient_id).limit(1).execute())
        if not collection.data:
            raise AppError(404, "COLLECTION_NOT_FOUND", "Memory collection not found.")
    raw_token = secrets.token_urlsafe(32)
    row = {
        "patient_id": payload.patient_id,
        "collection_id": payload.collection_id,
        "title": payload.title.strip(),
        "language": payload.language,
        "status": "active",
        "access_token_hash": _hash_token(raw_token),
        "created_by": current_user.id,
    }
    res = sb.table("reminiscence_sessions").insert(row).execute()
    created = res.data[0]
    created.pop("access_token_hash", None)
    return {**created, "patient_access_token": raw_token}


@router.get("/patients/{patient_id}/sessions")
def list_sessions(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    res = (
        sb.table("reminiscence_sessions")
        .select("id, patient_id, collection_id, title, language, status, started_at, ended_at, created_by, created_at, updated_at")
        .eq("patient_id", patient_id)
        .order("started_at", desc=True)
        .limit(50)
        .execute()
    )
    return res.data or []


@router.get("/sessions/{session_id}")
def get_session(
    session_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    patient_res = sb.table("patients").select("id, display_name, preferred_language, accessibility_preferences").eq("id", session_row["patient_id"]).limit(1).execute()
    acts_res = sb.table("session_activities").select("*").eq("session_id", session_id).eq("patient_id", session_row["patient_id"]).order("created_at", desc=True).limit(50).execute()
    if patient_res.data:
        prefs = patient_res.data[0].get("accessibility_preferences") or {}
        patient_res.data[0]["accessibility_preferences"] = {
            k: prefs[k] for k in ("large_text", "reduced_motion", "high_contrast", "pinned_choice") if k in prefs
        }
    safe_session = {k: v for k, v in session_row.items() if k != "access_token_hash"}
    return {
        "session": safe_session,
        "patient": patient_res.data[0] if patient_res.data else None,
        "activities": acts_res.data or [],
    }


@router.patch("/sessions/{session_id}")
def update_session(
    session_id: str,
    payload: SessionUpdate,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    patient_credential = x_session_token is not None or token is not None
    session = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
        require_active=False,
    )
    if session.get("ended_at") is not None or session.get("status") not in {"active", "paused"}:
        raise AppError(403, "SESSION_INACTIVE", "This visit is no longer active.")
    if patient_credential and payload.status != "completed":
        raise AppError(403, "CAREGIVER_REQUIRED", "A caregiver must manage this visit.")
    update_data: dict[str, Any] = {"status": payload.status}
    if payload.status == "completed":
        update_data["ended_at"] = datetime.now(timezone.utc).isoformat()
    query = (get_supabase_admin().table("reminiscence_sessions").update(update_data)
             .eq("id", session_id).eq("status", session["status"]).is_("ended_at", "null"))
    if patient_credential:
        query = query.eq("access_token_hash", session["access_token_hash"])
    res = query.execute()
    if not res.data:
        raise AppError(409, "SESSION_CHANGED", "This visit changed. Please try again.")
    row = res.data[0]
    row.pop("access_token_hash", None)
    return row


@router.post("/sessions/{session_id}/activities", status_code=status.HTTP_201_CREATED)
def record_session_activity(
    session_id: str,
    payload: SessionActivityCreate,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    if payload.memory_id:
        scope = session_collection_memory_ids(sb, session_row)
        if scope is not None and payload.memory_id not in scope:
            raise AppError(404, "MEMORY_NOT_FOUND", "Approved memory not found for this session.")
        match = (sb.table("memories").select("id").eq("id", payload.memory_id)
                 .eq("patient_id", session_row["patient_id"]).eq("approval_status", "approved").limit(1).execute())
        if not match.data:
            raise AppError(404, "MEMORY_NOT_FOUND", "Approved memory not found for this session.")
    res = sb.table("session_activities").insert(
        {
            "session_id": session_id,
            "patient_id": session_row["patient_id"],
            "memory_id": payload.memory_id,
            "activity_type": payload.activity_type,
            "duration_seconds": payload.duration_seconds,
            "metadata": payload.metadata,
        }
    ).execute()
    return res.data[0]


@router.get("/sessions/{session_id}/memories")
def get_patient_session_memories(
    session_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Return ONLY caregiver-approved memories & approved AI videos with short-lived signed URLs."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()

    scope = session_collection_memory_ids(sb, session_row)
    if scope == set():
        return {"memories": [], "approved_videos": []}
    query = (sb.table("memories").select("*").eq("patient_id", patient_id)
             .eq("approval_status", "approved"))
    if scope is not None:
        query = query.in_("id", sorted(scope))
    memories = query.order("event_date", desc=True).limit(50).execute().data or []
    if memories:
        mem_ids = [m["id"] for m in memories]
        media_res = (
            sb.table("memory_media")
            .select("*")
            .in_("memory_id", mem_ids)
            .eq("patient_id", patient_id)
            .eq("upload_status", "uploaded")
            .order("sort_order")
            .execute()
        )
        assets = media_res.data or []
        signed_by_path: dict[tuple[str, str], str | None] = {}
        paths_by_bucket: dict[str, list[str]] = {}
        for asset in assets:
            if asset.get("storage_bucket") and asset.get("storage_path"):
                paths_by_bucket.setdefault(asset["storage_bucket"], []).append(asset["storage_path"])
            if asset.get("thumbnail_bucket") and asset.get("thumbnail_path"):
                paths_by_bucket.setdefault(asset["thumbnail_bucket"], []).append(asset["thumbnail_path"])

        for bucket, paths in paths_by_bucket.items():
            unique_paths = list(dict.fromkeys(paths))
            try:
                batch = sb.storage.from_(bucket).create_signed_urls(unique_paths, 900)
                for item in batch or []:
                    p = item.get("path")
                    u = item.get("signedURL") or item.get("signedUrl")
                    if p and u:
                        signed_by_path[(bucket, p)] = u
            except Exception:
                pass

        media_by_mem: dict[str, list[dict[str, Any]]] = {}
        for asset in assets:
            signed_url = signed_by_path.get((asset.get("storage_bucket", ""), asset.get("storage_path", "")))
            thumb_url = (
                signed_by_path.get((asset.get("thumbnail_bucket", ""), asset.get("thumbnail_path", "")))
                if asset.get("thumbnail_path") and asset.get("thumbnail_bucket")
                else None
            )
            media_by_mem.setdefault(asset["memory_id"], []).append(
                {**asset, "signed_url": signed_url, "thumbnail_url": thumb_url}
            )
        for m in memories:
            m["media"] = media_by_mem.get(m["id"], [])

    # Fetch only caregiver-approved videos whose source photos are still approved
    vid_res = (
        sb.table("video_jobs")
        .select(
            "id, title, provider, approval_status, film_version_id, version_number, "
            "source_memory_ids, storyboard_json, output_bucket, output_path, output_duration_seconds, created_at"
        )
        .eq("patient_id", patient_id)
        .eq("status", "ready")
        .eq("approval_status", "approved")
        .order("created_at", desc=True)
        .execute()
    )
    videos = []
    for v in vid_res.data or []:
        source_mem_ids = _extract_source_memory_ids(v)
        if (not source_mem_ids or (scope is not None and not set(source_mem_ids) <= scope)
                or not are_source_memories_approved(sb, patient_id, source_mem_ids)):
            continue
        if v.get("output_bucket") and v.get("output_path"):
            try:
                s = sb.storage.from_(v["output_bucket"]).create_signed_url(v["output_path"], 900)
                v["signed_url"] = s.get("signedURL") or s.get("signedUrl")
            except Exception:
                v["signed_url"] = None
        videos.append(v)

    return {"memories": memories, "approved_videos": videos}


@router.get("/sessions/{session_id}/videos/{job_id}/playback")
def get_patient_video_playback(
    session_id: str,
    job_id: str,
    film_version_id: str | None = Query(default=None),
    token: str | None = Query(default=None),
    x_session_token: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
):
    """Issue a short-lived signed playback URL for an approved film version after rechecking source approvals."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()

    res = (
        sb.table("video_jobs")
        .select("*")
        .eq("id", job_id)
        .eq("patient_id", patient_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise AppError(404, "VIDEO_JOB_NOT_FOUND", "Video job not found for this patient.")
    job = res.data[0]

    if film_version_id and str(job.get("film_version_id")) != str(film_version_id):
        raise AppError(409, "FILM_VERSION_MISMATCH", "Requested film version does not match the job.")
    if job.get("status") != "ready" or job.get("approval_status") != "approved":
        raise AppError(403, "VIDEO_NOT_APPROVED", "This film version has not been approved for patient playback.")

    source_mem_ids = _extract_source_memory_ids(job)
    scope = session_collection_memory_ids(sb, session_row)
    if (not source_mem_ids or (scope is not None and not set(source_mem_ids) <= scope)
            or not are_source_memories_approved(sb, patient_id, source_mem_ids)):
        raise AppError(
            403,
            "SOURCE_MEDIA_WITHDRAWN",
            "Playback blocked because one or more source photos or recordings were withdrawn.",
        )

    if not job.get("output_bucket") or not job.get("output_path"):
        raise AppError(404, "VIDEO_OUTPUT_MISSING", "Approved video file is missing from storage.")

    signed = sb.storage.from_(job["output_bucket"]).create_signed_url(job["output_path"], 900)
    signed_url = signed.get("signedURL") or signed.get("signedUrl")
    if not signed_url:
        raise AppError(502, "SIGNED_URL_FAILED", "Could not generate a playback URL.")

    return {
        "job_id": job["id"],
        "film_version_id": job.get("film_version_id"),
        "version_number": job.get("version_number", 1),
        "title": job.get("title"),
        "duration_seconds": job.get("output_duration_seconds"),
        "expires_in_seconds": 900,
        "signed_url": signed_url,
    }


@router.get("/patients/{patient_id}/observations")
def list_observations(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    res = (
        sb.table("caregiver_observations")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    return res.data or []


@router.post("/patients/{patient_id}/observations", status_code=status.HTTP_201_CREATED)
def create_observation(
    patient_id: str,
    payload: ObservationCreate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    res = sb.table("caregiver_observations").insert(
        {
            "patient_id": patient_id,
            "session_id": payload.session_id,
            "author_id": current_user.id,
            "note": payload.note.strip(),
        }
    ).execute()
    return res.data[0]


@router.get("/sessions/{session_id}/memory-explorer")
def get_patient_memory_explorer(
    session_id: str,
    token: str | None = Query(default=None),
    x_session_token: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
):
    """Patient-friendly, verified-only memory explorer powered by the Knowledge Graph."""
    session_row = authorize_session_access(
        session_id=session_id,
        token_query=token,
        x_session_token=x_session_token,
        authorization=authorization,
    )
    patient_id = session_row["patient_id"]
    from app.services.memory_graph_service import MemoryGraphService

    try:
        nodes, edges = MemoryGraphService().patient_evidence_graph(
            patient_id,
            collection_id=session_row.get("collection_id"),
        )
    except Exception:
        nodes = []
        edges = []
    node_by_id = {n["id"]: n for n in nodes}

    def _compact(n: dict) -> dict:
        return {
            "id": n["id"],
            "entity_type": n["entity_type"],
            "name": n["name"],
            "description": n.get("description", ""),
            "media_reference_id": n.get("media_reference_id"),
        }

    family = [_compact(n) for n in nodes if n["entity_type"] == "person"][:20]
    places = [_compact(n) for n in nodes if n["entity_type"] == "place"][:20]
    life_story = [_compact(n) for n in nodes if n["entity_type"] in ("life_period", "event")][:20]
    favorites = [_compact(n) for n in nodes if n["entity_type"] in ("hobby", "music", "food", "pet")][:20]

    connections_by_memory: dict[str, list[dict]] = {}
    for n in nodes:
        if n["entity_type"] == "memory" and n.get("media_reference_id"):
            mem_id = str(n["media_reference_id"])
            related: list[dict] = []
            for e in edges:
                other_id = None
                if e["source_node_id"] == n["id"]:
                    other_id = e["target_node_id"]
                elif e["target_node_id"] == n["id"]:
                    other_id = e["source_node_id"]
                if other_id and other_id in node_by_id:
                    on = node_by_id[other_id]
                    if on["entity_type"] not in ("patient", "photograph", "video", "audio"):
                        related.append(_compact(on))
                if len(related) >= 4:
                    break
            if related:
                connections_by_memory[mem_id] = related

    return {
        "patient_id": patient_id,
        "family": family,
        "places": places,
        "life_story": life_story,
        "favorites": favorites,
        "connections_by_memory": connections_by_memory,
    }
