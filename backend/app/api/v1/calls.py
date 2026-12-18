from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field

from app.api.deps import require_patient_access
from app.api.v1.sessions import authorize_session_access
from app.core.config import settings
from app.core.errors import AppError
from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)

router = APIRouter(tags=["calls"])

CallStatus = Literal["calling", "ringing", "connected", "declined", "unavailable", "ended", "failed"]
SignalType = Literal["offer", "answer", "ice_candidate", "hangup", "ringing"]
SenderRole = Literal["patient", "caregiver"]


class CallCreateRequest(BaseModel):
    family_member_id: str = Field(min_length=1)


class CallStatusUpdateRequest(BaseModel):
    status: CallStatus
    end_reason: str | None = Field(default=None, max_length=240)


class CallSignalRequest(BaseModel):
    signal_type: SignalType
    payload: dict[str, Any] = Field(default_factory=dict)


def _build_ice_servers() -> list[dict[str, Any]]:
    stun_urls = [u.strip() for u in settings.WEBRTC_STUN_URLS.split(",") if u.strip()]
    servers: list[dict[str, Any]] = []
    if stun_urls:
        servers.append({"urls": stun_urls})
    if settings.WEBRTC_TURN_URL.strip():
        turn_entry: dict[str, Any] = {"urls": settings.WEBRTC_TURN_URL.strip()}
        if settings.WEBRTC_TURN_USERNAME.strip():
            turn_entry["username"] = settings.WEBRTC_TURN_USERNAME.strip()
        if settings.WEBRTC_TURN_CREDENTIAL.strip():
            turn_entry["credential"] = settings.WEBRTC_TURN_CREDENTIAL.strip()
        servers.append(turn_entry)
    return servers


def _authorize_family_call_target(sb: Any, patient_id: str, family_member_id: str) -> dict[str, Any]:
    res = (
        sb.table("family_members")
        .select("*")
        .eq("id", family_member_id)
        .eq("patient_id", patient_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise AppError(404, "FAMILY_MEMBER_NOT_FOUND", "Family member not found.")
    member = res.data[0]
    if not member.get("is_visible", True):
        raise AppError(403, "CONTACT_HIDDEN", "This family member is not currently visible.")
    if not member.get("allow_video_call", False):
        raise AppError(403, "CALL_NOT_PERMITTED", "Video calling is not enabled for this family member.")
    if not member.get("contact_verified", False):
        raise AppError(409, "CONTACT_UNAVAILABLE", "This family contact has not been verified for video calls.")
    return member


def _get_call_or_404(sb: Any, call_id: str, patient_id: str) -> dict[str, Any]:
    res = (
        sb.table("family_call_sessions")
        .select("*")
        .eq("id", call_id)
        .eq("patient_id", patient_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise AppError(404, "CALL_NOT_FOUND", "Call session not found.")
    return res.data[0]


def _fetch_signals(sb: Any, call_id: str, after: str | None = None) -> list[dict[str, Any]]:
    query = (
        sb.table("family_call_signals")
        .select("*")
        .eq("call_id", call_id)
        .order("created_at", desc=False)
    )
    if after:
        query = query.gt("created_at", after)
    return query.limit(200).execute().data or []


def _update_call_row(sb: Any, call_id: str, patient_id: str, payload: CallStatusUpdateRequest) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    updates: dict[str, Any] = {"status": payload.status}
    if payload.end_reason is not None:
        updates["end_reason"] = payload.end_reason.strip()
    if payload.status == "connected":
        updates["answered_at"] = now_iso
    if payload.status in {"declined", "unavailable", "ended", "failed"}:
        updates["ended_at"] = now_iso

    res = (
        sb.table("family_call_sessions")
        .update(updates)
        .eq("id", call_id)
        .eq("patient_id", patient_id)
        .execute()
    )
    if not res.data:
        raise AppError(404, "CALL_NOT_FOUND", "Call session not found.")
    return res.data[0]


# ---------------------------------------------------------------------------
# Patient Session Call Endpoints
# ---------------------------------------------------------------------------


@router.get("/sessions/{session_id}/calls/ice-config")
def get_session_ice_config(
    session_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    return {"iceServers": _build_ice_servers()}


@router.post("/sessions/{session_id}/calls", status_code=status.HTTP_201_CREATED)
def start_patient_call(
    session_id: str,
    payload: CallCreateRequest,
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
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()
    member = _authorize_family_call_target(sb, patient_id, payload.family_member_id)

    res = (
        sb.table("family_call_sessions")
        .insert(
            {
                "patient_id": patient_id,
                "family_member_id": member["id"],
                "session_id": session_id,
                "initiated_by": "patient",
                "status": "calling",
            }
        )
        .execute()
    )
    if not res.data:
        raise AppError(500, "CALL_CREATE_FAILED", "Could not start call session.")
    return {"call": res.data[0], "iceServers": _build_ice_servers()}


@router.get("/sessions/{session_id}/calls/{call_id}")
def get_patient_call(
    session_id: str,
    call_id: str,
    after: str | None = Query(default=None),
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
    call = _get_call_or_404(sb, call_id, session_row["patient_id"])
    signals = _fetch_signals(sb, call_id, after=after)
    return {"call": call, "signals": signals}


@router.patch("/sessions/{session_id}/calls/{call_id}")
def update_patient_call(
    session_id: str,
    call_id: str,
    payload: CallStatusUpdateRequest,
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
    return _update_call_row(sb, call_id, session_row["patient_id"], payload)


@router.post("/sessions/{session_id}/calls/{call_id}/signal", status_code=status.HTTP_201_CREATED)
def post_patient_call_signal(
    session_id: str,
    call_id: str,
    payload: CallSignalRequest,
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
    _get_call_or_404(sb, call_id, session_row["patient_id"])
    res = (
        sb.table("family_call_signals")
        .insert(
            {
                "call_id": call_id,
                "sender_role": "patient",
                "signal_type": payload.signal_type,
                "payload": payload.payload,
            }
        )
        .execute()
    )
    if not res.data:
        raise AppError(500, "SIGNAL_FAILED", "Could not send call signal.")
    return res.data[0]


# ---------------------------------------------------------------------------
# Caregiver / Patient-Dashboard Call Endpoints
# ---------------------------------------------------------------------------


@router.get("/patients/{patient_id}/calls/ice-config")
def get_caregiver_ice_config(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    return {"iceServers": _build_ice_servers()}


@router.post("/patients/{patient_id}/calls", status_code=status.HTTP_201_CREATED)
def start_patient_dashboard_call(
    patient_id: str,
    payload: CallCreateRequest,
    initiated_by: SenderRole = Query(default="patient"),
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    member = _authorize_family_call_target(sb, patient_id, payload.family_member_id)
    res = (
        sb.table("family_call_sessions")
        .insert(
            {
                "patient_id": patient_id,
                "family_member_id": member["id"],
                "initiated_by": initiated_by,
                "status": "calling",
            }
        )
        .execute()
    )
    if not res.data:
        raise AppError(500, "CALL_CREATE_FAILED", "Could not start call session.")
    return {"call": res.data[0], "iceServers": _build_ice_servers()}


@router.get("/patients/{patient_id}/calls/incoming")
def list_incoming_calls_caregiver(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    """Return active incoming calls (calling/ringing) for the patient so caregiver can Accept or Decline."""
    sb = get_supabase_admin()
    try:
        res = (
            sb.table("family_call_sessions")
            .select("*")
            .eq("patient_id", patient_id)
            .in_("status", ["calling", "ringing"])
            .order("created_at", desc=True)
            .limit(5)
            .execute()
        )
        calls = res.data or []
    except Exception as exc:
        if "PGRST205" in str(exc) or "family_call_sessions" in str(exc):
            return []
        logger.warning("incoming calls query failed: %s", type(exc).__name__)
        return []

    if not calls:
        return []

    member_ids = list({c["family_member_id"] for c in calls})
    members_res = (
        sb.table("family_members")
        .select("id, preferred_name, relationship")
        .in_("id", member_ids)
        .execute()
    )
    by_id = {m["id"]: m for m in (members_res.data or [])}
    return [
        {
            **c,
            "family_member_name": by_id.get(c["family_member_id"], {}).get("preferred_name", "Family Member"),
            "family_member_relationship": by_id.get(c["family_member_id"], {}).get("relationship", ""),
        }
        for c in calls
    ]


@router.get("/patients/{patient_id}/calls/{call_id}")
def get_caregiver_call(
    patient_id: str,
    call_id: str,
    after: str | None = Query(default=None),
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    call = _get_call_or_404(sb, call_id, patient_id)
    signals = _fetch_signals(sb, call_id, after=after)
    return {"call": call, "signals": signals}


@router.patch("/patients/{patient_id}/calls/{call_id}")
def update_caregiver_call(
    patient_id: str,
    call_id: str,
    payload: CallStatusUpdateRequest,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    return _update_call_row(sb, call_id, patient_id, payload)


@router.post("/patients/{patient_id}/calls/{call_id}/signal", status_code=status.HTTP_201_CREATED)
def post_caregiver_call_signal(
    patient_id: str,
    call_id: str,
    payload: CallSignalRequest,
    sender_role: SenderRole = Query(default="caregiver"),
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    _get_call_or_404(sb, call_id, patient_id)
    res = (
        sb.table("family_call_signals")
        .insert(
            {
                "call_id": call_id,
                "sender_role": sender_role,
                "signal_type": payload.signal_type,
                "payload": payload.payload,
            }
        )
        .execute()
    )
    if not res.data:
        raise AppError(500, "SIGNAL_FAILED", "Could not send call signal.")
    return res.data[0]
