from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from app.agents.orchestrator import orchestrator
from app.api.deps import get_current_user, get_patient_repository, require_patient_access
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import PatientRepository, get_supabase_admin

router = APIRouter(tags=["insights"])


class RecommendationFeedback(BaseModel):
    action: Literal["accepted", "dismissed", "edited"]
    edited_text: str | None = Field(default=None, max_length=2000)


@router.get("/insights/{patient_id}")
def get_insights(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    sessions = (
        sb.table("reminiscence_sessions")
        .select("*")
        .eq("patient_id", patient_id)
        .order("started_at", desc=True)
        .limit(100)
        .execute()
    ).data or []

    activities = (
        sb.table("session_activities")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at", desc=True)
        .limit(500)
        .execute()
    ).data or []

    memories = (
        sb.table("memories")
        .select("id, category, approval_status")
        .eq("patient_id", patient_id)
        .execute()
    ).data or []
    memories_by_id = {str(m["id"]): m for m in memories}

    observations = (
        sb.table("caregiver_observations")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at", desc=True)
        .limit(20)
        .execute()
    ).data or []

    metrics = orchestrator.compute_insights(
        sessions=sessions,
        activities=activities,
        memories_by_id=memories_by_id,
        observations=observations,
    )
    return {"metrics": metrics, "observations": observations}


@router.get("/recommendations/{patient_id}")
def list_recommendations(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    res = (
        sb.table("recommendations")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at", desc=True)
        .limit(30)
        .execute()
    )
    return res.data or []


@router.post("/recommendations/{patient_id}/generate", status_code=status.HTTP_201_CREATED)
def generate_recommendation(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    patient_res = sb.table("patients").select("preferred_language").eq("id", patient_id).limit(1).execute()
    pref_lang = patient_res.data[0]["preferred_language"] if patient_res.data else "en"

    sessions = sb.table("reminiscence_sessions").select("*").eq("patient_id", patient_id).execute().data or []
    activities = sb.table("session_activities").select("*").eq("patient_id", patient_id).execute().data or []
    memories = sb.table("memories").select("id, category, approval_status").eq("patient_id", patient_id).execute().data or []
    memories_by_id = {str(m["id"]): m for m in memories}
    approved_cats = sorted({m["category"] for m in memories if m.get("approval_status") == "approved"})

    metrics = orchestrator.compute_insights(
        sessions=sessions,
        activities=activities,
        memories_by_id=memories_by_id,
        observations=[],
    )
    rec = orchestrator.suggest_recommendation(
        metrics=metrics,
        approved_categories=approved_cats,
        preferred_language=pref_lang,
    )
    inserted = sb.table("recommendations").insert(
        {
            "patient_id": patient_id,
            "title": rec["title"],
            "recommendation_text": rec["recommendation_text"],
            "basis_json": rec["basis_json"],
            "status": "pending",
            "created_by": current_user.id,
        }
    ).execute()
    return inserted.data[0]


@router.post("/recommendations/{recommendation_id}/feedback")
def submit_recommendation_feedback(
    recommendation_id: str,
    payload: RecommendationFeedback,
    current_user: AuthenticatedUser = Depends(get_current_user),
    patient_repo: PatientRepository = Depends(get_patient_repository),
):
    sb = get_supabase_admin()
    res = sb.table("recommendations").select("*").eq("id", recommendation_id).limit(1).execute()
    if not res.data:
        raise AppError(404, "RECOMMENDATION_NOT_FOUND", "Recommendation not found.")
    rec = res.data[0]
    if not patient_repo.get_active_access(current_user.id, rec["patient_id"]):
        raise AppError(404, "RECOMMENDATION_NOT_FOUND", "Recommendation not found.")

    upd = (
        sb.table("recommendations")
        .update(
            {
                "status": payload.action,
                "edited_text": payload.edited_text.strip() if payload.edited_text else rec.get("edited_text"),
                "acted_by": current_user.id,
                "acted_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .eq("id", recommendation_id)
        .execute()
    )
    return upd.data[0]


@router.get("/notifications")
def list_notifications(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    res = (
        sb.table("notifications")
        .select("*")
        .eq("caregiver_id", current_user.id)
        .order("created_at", desc=True)
        .limit(30)
        .execute()
    )
    return res.data or []


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    upd = (
        sb.table("notifications")
        .update({"is_read": True})
        .eq("id", notification_id)
        .eq("caregiver_id", current_user.id)
        .execute()
    )
    return upd.data[0] if upd.data else {"id": notification_id, "is_read": True}
