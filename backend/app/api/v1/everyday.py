from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, ConfigDict, Field

from app.api.deps import get_current_user, require_patient_access
from app.api.v1.sessions import authorize_session_access
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin

router = APIRouter(tags=["everyday care"])
Kind = Literal["object", "event", "handover", "routine", "cover", "appointment", "preference"]
COLUMNS = "id,kind,title,detail,aliases,memory_id,author_name,accepted_name,created_at"


class Entry(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    kind: Kind
    title: str = Field(min_length=1, max_length=150)
    detail: str = Field(default="", max_length=1500)
    aliases: str = Field(default="", max_length=300)
    memory_id: UUID | None = None


def entries():
    return get_supabase_admin().table("everyday_entries")


@router.get("/patients/{patient_id}/everyday")
def list_entries(patient_id: str, access: dict = Depends(require_patient_access)):
    try:
        return entries().select(COLUMNS).eq("patient_id", patient_id).order("created_at", desc=True).limit(500).execute().data
    except Exception as exc:
        if "PGRST205" in str(exc) or "everyday_entries" in str(exc):
            return []
        raise


def _raise_if_table_missing(exc: Exception) -> None:
    if "PGRST205" in str(exc) or "everyday_entries" in str(exc):
        raise AppError(
            503,
            "EVERYDAY_TABLE_MISSING",
            "Everyday care table is not set up in Supabase yet. Please run supabase/migrations/005_everyday_care.sql.",
        ) from exc


@router.post("/patients/{patient_id}/everyday", status_code=201)
def add_entry(patient_id: str, payload: Entry, access: dict = Depends(require_patient_access),
              user: AuthenticatedUser = Depends(get_current_user)):
    if payload.kind == "object" and not payload.detail:
        raise AppError(422, "LOCATION_REQUIRED", "Enter the usual place.")
    if payload.memory_id:
        match = (get_supabase_admin().table("memories").select("id")
                 .eq("patient_id", patient_id).eq("id", str(payload.memory_id))
                 .eq("approval_status", "approved").execute().data)
        if not match:
            raise AppError(404, "MEMORY_UNAVAILABLE", "Choose an approved memory.")
    profile = get_supabase_admin().table("caregiver_profiles").select("display_name").eq("id", user.id).limit(1).execute().data
    name = (profile[0].get("display_name") if profile else None) or "Caregiver"
    row = dict(payload.model_dump(mode="json"), patient_id=patient_id, author_id=user.id, author_name=name)
    try:
        return entries().insert(row).execute().data[0]
    except Exception as exc:
        _raise_if_table_missing(exc)
        raise


@router.patch("/patients/{patient_id}/everyday/{entry_id}")
def correct_event(patient_id: str, entry_id: UUID, payload: Entry,
                  access: dict = Depends(require_patient_access),
                  user: AuthenticatedUser = Depends(get_current_user)):
    if payload.kind != "event":
        raise AppError(422, "EVENT_REQUIRED", "Only daily records can be corrected here.")
    query = (entries().update({"title": payload.title, "detail": payload.detail})
             .eq("id", str(entry_id)).eq("patient_id", patient_id).eq("kind", "event")
             .eq("author_id", user.id))
    try:
        result = query.execute().data
    except Exception as exc:
        _raise_if_table_missing(exc)
        raise
    if not result:
        raise AppError(404, "EVENT_UNAVAILABLE", "Only the person who recorded this event can correct it.")
    return result[0]


@router.post("/patients/{patient_id}/everyday/{entry_id}/accept")
def accept_cover(patient_id: str, entry_id: UUID, access: dict = Depends(require_patient_access),
                 user: AuthenticatedUser = Depends(get_current_user)):
    profile = get_supabase_admin().table("caregiver_profiles").select("display_name").eq("id", user.id).limit(1).execute().data
    name = (profile[0].get("display_name") if profile else None) or "Caregiver"
    try:
        result = (entries().update({"accepted_by": user.id, "accepted_name": name})
                  .eq("id", str(entry_id)).eq("patient_id", patient_id).eq("kind", "cover")
                  .is_("accepted_by", "null").execute())
    except Exception as exc:
        _raise_if_table_missing(exc)
        raise
    if not result.data:
        raise AppError(409, "COVER_UNAVAILABLE", "This request is no longer available.")
    return result.data[0]


@router.delete("/patients/{patient_id}/everyday/{entry_id}", status_code=204)
def remove_entry(patient_id: str, entry_id: UUID, access: dict = Depends(require_patient_access),
                 user: AuthenticatedUser = Depends(get_current_user)):
    query = entries().delete().eq("id", str(entry_id)).eq("patient_id", patient_id)
    if access.get("role") != "owner":
        query = query.eq("author_id", user.id)
    try:
        deleted = query.execute().data
    except Exception as exc:
        _raise_if_table_missing(exc)
        raise
    if not deleted:
        raise AppError(404, "ENTRY_UNAVAILABLE", "Entry unavailable for removal.")


@router.get("/sessions/{session_id}/everyday")
def patient_entries(session_id: str, authorization: str | None = Header(default=None),
                    x_session_token: str | None = Header(default=None)):
    session = authorize_session_access(session_id=session_id, authorization=authorization, x_session_token=x_session_token)
    if session["status"] != "active":
        raise AppError(403, "SESSION_INACTIVE", "This visit is no longer active.")
    try:
        return (entries().select(COLUMNS).eq("patient_id", session["patient_id"]).in_("kind", ["event", "object"])
                .order("created_at", desc=True).limit(500).execute().data)
    except Exception as exc:
        if "PGRST205" in str(exc) or "everyday_entries" in str(exc):
            return []
        raise

