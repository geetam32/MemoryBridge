from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field

from app.api.deps import get_current_user, require_patient_access
from app.api.v1.sessions import authorize_session_access, session_collection_memory_ids
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)

router = APIRouter(tags=["family"])


class FamilyMemberCreate(BaseModel):
    preferred_name: str = Field(min_length=1, max_length=120)
    relationship: str = Field(min_length=1, max_length=120)
    introduction: str = Field(default="", max_length=1000)
    photo_bucket: str | None = None
    photo_path: str | None = None
    voice_bucket: str | None = None
    voice_path: str | None = None
    contact_phone: str | None = Field(default=None, max_length=40)
    contact_label: str | None = Field(default=None, max_length=120)
    is_visible: bool = True
    sort_order: int = 0


class FamilyMemberUpdate(BaseModel):
    preferred_name: str | None = Field(default=None, min_length=1, max_length=120)
    relationship: str | None = Field(default=None, min_length=1, max_length=120)
    introduction: str | None = Field(default=None, max_length=1000)
    photo_bucket: str | None = None
    photo_path: str | None = None
    voice_bucket: str | None = None
    voice_path: str | None = None
    contact_phone: str | None = Field(default=None, max_length=40)
    contact_label: str | None = Field(default=None, max_length=120)
    is_visible: bool | None = None
    sort_order: int | None = None


class HelpRequestCreate(BaseModel):
    note: str = Field(default="", max_length=500)


class HelpRequestUpdate(BaseModel):
    status: str = Field(pattern="^(open|acknowledged|resolved)$")


def _sign_asset(sb: Any, patient_id: str, bucket: str | None, path: str | None) -> str | None:
    if bucket not in {"memory-originals", "memory-thumbnails", "voice-recordings"} or not path:
        return None
    parts = path.split("/")
    if (len(parts) < 4 or parts[:3] != ["patient", patient_id, "family"]
            or any(part in {"", ".", ".."} for part in parts) or any(c in path for c in ("\\", "%", "?", "#"))):
        return None
    try:
        res = sb.storage.from_(bucket).create_signed_url(path, 900)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None


@router.get("/patients/{patient_id}/family")
def list_family_members_caregiver(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    try:
        res = (
            sb.table("family_members")
            .select("*")
            .eq("patient_id", patient_id)
            .order("sort_order")
            .order("created_at")
            .execute()
        )
        rows = res.data or []
    except Exception as exc:
        logger.warning("family_members query failed: %s", type(exc).__name__)
        return []

    return [
        {
            **row,
            "photo_url": _sign_asset(sb, patient_id, row.get("photo_bucket"), row.get("photo_path")),
            "voice_url": _sign_asset(sb, patient_id, row.get("voice_bucket"), row.get("voice_path")),
        }
        for row in rows
    ]


@router.post("/patients/{patient_id}/family", status_code=status.HTTP_201_CREATED)
def create_family_member(
    patient_id: str,
    payload: FamilyMemberCreate,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    row = {
        "patient_id": patient_id,
        "preferred_name": payload.preferred_name.strip(),
        "relationship": payload.relationship.strip(),
        "introduction": payload.introduction.strip(),
        "photo_bucket": payload.photo_bucket,
        "photo_path": payload.photo_path,
        "voice_bucket": payload.voice_bucket,
        "voice_path": payload.voice_path,
        "contact_phone": payload.contact_phone.strip() if payload.contact_phone else None,
        "contact_label": payload.contact_label.strip() if payload.contact_label else None,
        "is_visible": payload.is_visible,
        "sort_order": payload.sort_order,
        "created_by": current_user.id,
    }
    res = sb.table("family_members").insert(row).execute()
    if not res.data:
        raise AppError(500, "FAMILY_CREATE_FAILED", "Could not save family profile.")
    created = res.data[0]
    return {
        **created,
        "photo_url": _sign_asset(sb, patient_id, created.get("photo_bucket"), created.get("photo_path")),
        "voice_url": _sign_asset(sb, patient_id, created.get("voice_bucket"), created.get("voice_path")),
    }


@router.patch("/patients/{patient_id}/family/{member_id}")
def update_family_member(
    patient_id: str,
    member_id: str,
    payload: FamilyMemberUpdate,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items()}
    if not updates:
        raise AppError(400, "NO_UPDATES", "No fields provided to update.")
    res = (
        sb.table("family_members")
        .update(updates)
        .eq("id", member_id)
        .eq("patient_id", patient_id)
        .execute()
    )
    if not res.data:
        raise AppError(404, "FAMILY_MEMBER_NOT_FOUND", "Family member not found.")
    updated = res.data[0]
    return {
        **updated,
        "photo_url": _sign_asset(sb, patient_id, updated.get("photo_bucket"), updated.get("photo_path")),
        "voice_url": _sign_asset(sb, patient_id, updated.get("voice_bucket"), updated.get("voice_path")),
    }


@router.delete("/patients/{patient_id}/family/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_family_member(
    patient_id: str,
    member_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    sb.table("family_members").delete().eq("id", member_id).eq("patient_id", patient_id).execute()


@router.get("/sessions/{session_id}/family")
def get_patient_session_family(
    session_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Return ONLY caregiver-approved visible family profiles for the session's patient."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()

    try:
        fam_res = (
            sb.table("family_members")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("is_visible", True)
            .order("sort_order")
            .order("created_at")
            .execute()
        )
        rows = fam_res.data or []
    except Exception as exc:
        logger.warning("session family_members query failed: %s", type(exc).__name__)
        rows = []

    scope = session_collection_memory_ids(sb, session_row)
    approved_memories = []
    if scope != set():
        query = (sb.table("memories").select("id,title,people_notes,caption,story_text")
                 .eq("patient_id", patient_id).eq("approval_status", "approved"))
        if scope is not None:
            query = query.in_("id", sorted(scope))
        approved_memories = query.limit(50).execute().data or []

    members = []
    for row in rows:
        name_lower = str(row.get("preferred_name") or "").strip().lower()
        related = []
        if name_lower:
            for m in approved_memories:
                haystack = " ".join(
                    [
                        str(m.get("title") or ""),
                        str(m.get("people_notes") or ""),
                        str(m.get("caption") or ""),
                        str(m.get("story_text") or ""),
                    ]
                ).lower()
                if name_lower in haystack:
                    related.append({"id": m["id"], "title": m["title"]})

        members.append(
            {
                "id": row["id"],
                "preferred_name": row["preferred_name"],
                "relationship": row["relationship"],
                "introduction": row.get("introduction") or "",
                "photo_url": _sign_asset(sb, patient_id, row.get("photo_bucket"), row.get("photo_path")),
                "voice_url": _sign_asset(sb, patient_id, row.get("voice_bucket"), row.get("voice_path")),
                "contact_phone": row.get("contact_phone"),
                "contact_label": row.get("contact_label"),
                "related_memories": related[:5],
            }
        )

    return {"members": members}


@router.post("/sessions/{session_id}/help")
def request_caregiver_help(
    session_id: str,
    payload: HelpRequestCreate,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Honestly record a patient assistance request and return configured caregiver contact info."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()

    pat_res = (
        sb.table("patients")
        .select("id, display_name, accessibility_preferences")
        .eq("id", patient_id)
        .limit(1)
        .execute()
    )
    patient_row = pat_res.data[0] if pat_res.data else {}
    prefs = patient_row.get("accessibility_preferences") or {}
    contact_name = str(prefs.get("caregiver_contact_name") or "").strip() or None
    contact_phone = str(prefs.get("caregiver_contact_phone") or "").strip() or None

    recorded = False
    try:
        sb.table("caregiver_assistance_requests").insert(
            {
                "patient_id": patient_id,
                "session_id": session_id,
                "status": "open",
                "note": payload.note.strip(),
            }
        ).execute()
        recorded = True
    except Exception as exc:
        logger.warning("caregiver_assistance_requests insert failed: %s", type(exc).__name__)
        recorded = False

    return {
        "recorded": recorded,
        "caregiver_contact_name": contact_name,
        "caregiver_contact_phone": contact_phone,
    }


@router.get("/patients/{patient_id}/help-requests")
def list_caregiver_help_requests(
    patient_id: str,
    status_filter: str | None = Query(default=None, alias="status"),
    _access: dict = Depends(require_patient_access),
):
    """List patient assistance requests for authorized caregivers."""
    sb = get_supabase_admin()
    try:
        query = (
            sb.table("caregiver_assistance_requests")
            .select("*")
            .eq("patient_id", patient_id)
            .order("created_at", desc=True)
            .limit(50)
        )
        if status_filter in {"open", "acknowledged", "resolved"}:
            query = query.eq("status", status_filter)
        res = query.execute()
        return res.data or []
    except Exception as exc:
        logger.warning("help-requests query failed: %s", type(exc).__name__)
        return []


@router.patch("/patients/{patient_id}/help-requests/{request_id}")
def update_caregiver_help_request(
    patient_id: str,
    request_id: str,
    payload: HelpRequestUpdate,
    _access: dict = Depends(require_patient_access),
):
    """Acknowledge or resolve a patient assistance request."""
    sb = get_supabase_admin()
    res = (
        sb.table("caregiver_assistance_requests")
        .update({"status": payload.status})
        .eq("id", request_id)
        .eq("patient_id", patient_id)
        .execute()
    )
    if not res.data:
        raise AppError(404, "HELP_REQUEST_NOT_FOUND", "Assistance request not found.")
    return res.data[0]
