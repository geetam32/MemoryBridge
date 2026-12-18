from __future__ import annotations

import logging
import re
from datetime import date, datetime, timezone
from typing import Any, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field

from app.agents.orchestrator import orchestrator
from app.api.deps import get_current_user, require_patient_access
from app.api.v1.sessions import authorize_session_access
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)

router = APIRouter(tags=["celebrations"])

EventType = Literal["birthday", "anniversary", "other"]
ReminderPreference = Literal["on_day_banner", "on_day_with_voice", "week_before_and_day", "muted"]

ALLOWED_PHOTO_MIMES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_AUDIO_MIMES = {"audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav"}
ALLOWED_BUCKETS = {"memory-originals", "memory-thumbnails", "voice-recordings"}


class CelebrationCreate(BaseModel):
    event_type: EventType
    custom_event_label: str | None = Field(default=None, max_length=120)
    person_name: str = Field(min_length=1, max_length=120)
    relationship: str = Field(min_length=1, max_length=120)
    event_date: date
    is_recurring_annual: bool = True
    photo_bucket: str | None = None
    photo_path: str | None = None
    voice_bucket: str | None = None
    voice_path: str | None = None
    reminder_preference: ReminderPreference = "on_day_with_voice"
    notes: str = Field(default="", max_length=500)
    is_approved: bool = True


class CelebrationUpdate(BaseModel):
    event_type: EventType | None = None
    custom_event_label: str | None = Field(default=None, max_length=120)
    person_name: str | None = Field(default=None, min_length=1, max_length=120)
    relationship: str | None = Field(default=None, min_length=1, max_length=120)
    event_date: date | None = None
    is_recurring_annual: bool | None = None
    photo_bucket: str | None = None
    photo_path: str | None = None
    voice_bucket: str | None = None
    voice_path: str | None = None
    reminder_preference: ReminderPreference | None = None
    notes: str | None = Field(default=None, max_length=500)
    is_approved: bool | None = None


class MediaUploadIntentRequest(BaseModel):
    media_kind: Literal["photo", "voice"]
    filename: str = Field(min_length=1, max_length=180)
    mime_type: str = Field(min_length=3, max_length=120)


def _sign_celebration_asset(sb: Any, patient_id: str, bucket: str | None, path: str | None) -> str | None:
    if bucket not in ALLOWED_BUCKETS or not path:
        return None
    parts = path.split("/")
    if (
        len(parts) < 4
        or parts[0] != "patient"
        or parts[1] != patient_id
        or parts[2] not in {"celebrations", "family"}
        or any(part in {"", ".", ".."} for part in parts)
        or any(c in path for c in ("\\", "%", "?", "#"))
    ):
        return None
    try:
        res = sb.storage.from_(bucket).create_signed_url(path, 900)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None


def _safe_date_for_year(year: int, month: int, day: int) -> date:
    """Handle Feb 29 gracefully on non-leap years by mapping to Feb 28."""
    try:
        return date(year, month, day)
    except ValueError:
        if month == 2 and day == 29:
            return date(year, 2, 28)
        raise


def compute_occurrence(event_date_val: str | date, is_recurring_annual: bool, today: date) -> tuple[date, int, bool]:
    """Return (next_occurrence_date, days_until, is_today)."""
    if isinstance(event_date_val, str):
        parsed = date.fromisoformat(event_date_val[:10])
    else:
        parsed = event_date_val

    if not is_recurring_annual:
        days = (parsed - today).days
        return parsed, days, days == 0

    candidate = _safe_date_for_year(today.year, parsed.month, parsed.day)
    if candidate < today:
        candidate = _safe_date_for_year(today.year + 1, parsed.month, parsed.day)
    days = (candidate - today).days
    return candidate, days, days == 0


def _enrich_celebration(
    sb: Any,
    patient_id: str,
    row: dict[str, Any],
    *,
    today: date,
    language: str = "en",
) -> dict[str, Any]:
    next_occ, days_until, is_today = compute_occurrence(
        row["event_date"], bool(row.get("is_recurring_annual", True)), today
    )
    announcement_text = orchestrator.build_celebration_announcement(
        celebration=row,
        language=language,
        is_today=is_today,
        days_until=days_until,
    )
    return {
        **row,
        "next_occurrence": next_occ.isoformat(),
        "days_until": days_until,
        "is_today": is_today,
        "announcement_text": announcement_text,
        "photo_url": _sign_celebration_asset(sb, patient_id, row.get("photo_bucket"), row.get("photo_path")),
        "voice_url": _sign_celebration_asset(sb, patient_id, row.get("voice_bucket"), row.get("voice_path")),
    }


def _parse_client_today(today_param: str | None) -> date:
    if today_param:
        try:
            return date.fromisoformat(today_param[:10])
        except ValueError:
            pass
    return datetime.now(timezone.utc).date()


@router.post("/patients/{patient_id}/celebrations/upload-intent")
def create_celebration_upload_intent(
    patient_id: str,
    payload: MediaUploadIntentRequest,
    _access: dict = Depends(require_patient_access),
):
    mime = payload.mime_type.split(";")[0].strip().lower()
    if payload.media_kind == "photo":
        if mime not in ALLOWED_PHOTO_MIMES:
            raise AppError(400, "UNSUPPORTED_MEDIA_TYPE", "Photo must be JPEG, PNG, or WebP.")
        bucket = "memory-originals"
    else:
        if mime not in ALLOWED_AUDIO_MIMES:
            raise AppError(400, "UNSUPPORTED_MEDIA_TYPE", "Audio must be WebM, MP4, MP3, OGG, or WAV.")
        bucket = "voice-recordings"

    safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "-", payload.filename.strip())[:80] or "upload"
    storage_path = f"patient/{patient_id}/celebrations/{uuid4()}-{safe_name}"

    sb = get_supabase_admin()
    try:
        signed = sb.storage.from_(bucket).create_signed_upload_url(storage_path)
    except Exception as exc:
        logger.warning("celebration signed upload failed: %s", type(exc).__name__)
        raise AppError(500, "UPLOAD_INTENT_FAILED", "Could not prepare media upload.") from exc

    upload_url = signed.get("signedURL") or signed.get("signedUrl") or signed.get("signed_url")
    if not upload_url:
        raise AppError(500, "UPLOAD_INTENT_FAILED", "Storage did not return an upload URL.")

    return {
        "bucket": bucket,
        "path": storage_path,
        "upload_url": upload_url,
        "token": signed.get("token"),
    }


@router.get("/patients/{patient_id}/celebrations")
def list_celebrations_caregiver(
    patient_id: str,
    today: str | None = Query(default=None),
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    ref_today = _parse_client_today(today)
    try:
        res = (
            sb.table("family_celebrations")
            .select("*")
            .eq("patient_id", patient_id)
            .order("event_date")
            .execute()
        )
        rows = res.data or []
    except Exception as exc:
        if "PGRST205" in str(exc) or "family_celebrations" in str(exc):
            return []
        logger.warning("family_celebrations query failed: %s", type(exc).__name__)
        return []

    enriched = [_enrich_celebration(sb, patient_id, row, today=ref_today) for row in rows]
    enriched.sort(key=lambda item: (item["days_until"] < 0, abs(item["days_until"])))
    return enriched


@router.post("/patients/{patient_id}/celebrations", status_code=status.HTTP_201_CREATED)
def create_celebration(
    patient_id: str,
    payload: CelebrationCreate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    row = {
        "patient_id": patient_id,
        "event_type": payload.event_type,
        "custom_event_label": payload.custom_event_label.strip() if payload.custom_event_label else None,
        "person_name": payload.person_name.strip(),
        "relationship": payload.relationship.strip(),
        "event_date": payload.event_date.isoformat(),
        "is_recurring_annual": payload.is_recurring_annual,
        "photo_bucket": payload.photo_bucket,
        "photo_path": payload.photo_path,
        "voice_bucket": payload.voice_bucket,
        "voice_path": payload.voice_path,
        "reminder_preference": payload.reminder_preference,
        "notes": payload.notes.strip(),
        "is_approved": payload.is_approved,
        "created_by": current_user.id,
    }
    res = sb.table("family_celebrations").insert(row).execute()
    if not res.data:
        raise AppError(500, "CELEBRATION_CREATE_FAILED", "Could not save celebration.")
    return _enrich_celebration(sb, patient_id, res.data[0], today=datetime.now(timezone.utc).date())


@router.patch("/patients/{patient_id}/celebrations/{celebration_id}")
def update_celebration(
    patient_id: str,
    celebration_id: str,
    payload: CelebrationUpdate,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    updates = payload.model_dump(exclude_unset=True)
    if "event_date" in updates and updates["event_date"] is not None:
        updates["event_date"] = updates["event_date"].isoformat()
    for key in ("person_name", "relationship", "custom_event_label", "notes"):
        if key in updates and isinstance(updates[key], str):
            updates[key] = updates[key].strip()
    if not updates:
        raise AppError(400, "NO_UPDATES", "No fields provided to update.")

    res = (
        sb.table("family_celebrations")
        .update(updates)
        .eq("id", celebration_id)
        .eq("patient_id", patient_id)
        .execute()
    )
    if not res.data:
        raise AppError(404, "CELEBRATION_NOT_FOUND", "Celebration not found.")
    return _enrich_celebration(sb, patient_id, res.data[0], today=datetime.now(timezone.utc).date())


@router.delete("/patients/{patient_id}/celebrations/{celebration_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_celebration(
    patient_id: str,
    celebration_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    sb.table("family_celebrations").delete().eq("id", celebration_id).eq("patient_id", patient_id).execute()


def _build_patient_celebrations_payload(
    sb: Any,
    patient_id: str,
    *,
    language: str,
    today: date,
    upcoming_window_days: int = 30,
) -> dict[str, Any]:
    try:
        res = (
            sb.table("family_celebrations")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("is_approved", True)
            .execute()
        )
        rows = res.data or []
    except Exception as exc:
        logger.warning("patient celebrations query failed: %s", type(exc).__name__)
        rows = []

    today_items: list[dict[str, Any]] = []
    upcoming_items: list[dict[str, Any]] = []

    for row in rows:
        pref = row.get("reminder_preference", "on_day_with_voice")
        if pref == "muted":
            continue
        item = _enrich_celebration(sb, patient_id, row, today=today, language=language)
        days = item["days_until"]
        if item["is_today"]:
            today_items.append(item)
        elif 0 < days <= upcoming_window_days:
            upcoming_items.append(item)

    upcoming_items.sort(key=lambda x: x["days_until"])
    return {
        "today": today_items,
        "upcoming": upcoming_items,
        "reference_date": today.isoformat(),
    }


@router.get("/sessions/{session_id}/celebrations")
def get_patient_session_celebrations(
    session_id: str,
    today: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Return ONLY caregiver-approved celebrations for the session's patient."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()
    pat = sb.table("patients").select("preferred_language").eq("id", patient_id).limit(1).execute().data
    language = (pat[0].get("preferred_language") if pat else None) or session_row.get("language") or "en"
    return _build_patient_celebrations_payload(
        sb, patient_id, language=language, today=_parse_client_today(today)
    )


@router.get("/patients/{patient_id}/celebrations/patient-view")
def get_patient_dashboard_celebrations(
    patient_id: str,
    today: str | None = Query(default=None),
    _access: dict = Depends(require_patient_access),
):
    """Return caregiver-approved celebrations for the authenticated /patient dashboard."""
    sb = get_supabase_admin()
    pat = sb.table("patients").select("preferred_language").eq("id", patient_id).limit(1).execute().data
    language = (pat[0].get("preferred_language") if pat else None) or "en"
    return _build_patient_celebrations_payload(
        sb, patient_id, language=language, today=_parse_client_today(today)
    )


@router.post("/sessions/{session_id}/celebrations/{celebration_id}/delivered")
def mark_session_celebration_delivered(
    session_id: str,
    celebration_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Record delivery timestamp ONLY after the celebration card was actually displayed."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    now_iso = datetime.now(timezone.utc).isoformat()
    res = (
        sb.table("family_celebrations")
        .update({"last_delivered_at": now_iso})
        .eq("id", celebration_id)
        .eq("patient_id", session_row["patient_id"])
        .eq("is_approved", True)
        .execute()
    )
    return {"recorded": bool(res.data), "delivered_at": now_iso if res.data else None}


@router.post("/patients/{patient_id}/celebrations/{celebration_id}/delivered")
def mark_patient_celebration_delivered(
    patient_id: str,
    celebration_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    now_iso = datetime.now(timezone.utc).isoformat()
    res = (
        sb.table("family_celebrations")
        .update({"last_delivered_at": now_iso})
        .eq("id", celebration_id)
        .eq("patient_id", patient_id)
        .eq("is_approved", True)
        .execute()
    )
    return {"recorded": bool(res.data), "delivered_at": now_iso if res.data else None}
