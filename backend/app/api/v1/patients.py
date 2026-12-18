from fastapi import APIRouter, Depends, status

from app.api.deps import (
    get_current_user,
    get_patient_service,
    require_patient_access,
    require_patient_permission,
)
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin
from app.schemas.patient import (
    PatientAccessCreate,
    PatientAccessRead,
    PatientAccessUpdate,
    PatientCreate,
    PatientInvitationCreate,
    PatientInvitationRead,
    PatientRead,
    PatientUpdate,
)
from app.services.patient_service import PatientService

router = APIRouter(prefix="/patients", tags=["patients"])


@router.post("", response_model=PatientRead, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.create_patient(user_id=current_user.id, payload=payload)


@router.get("", response_model=list[PatientRead])
def list_patients(
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.list_patients(user_id=current_user.id)


@router.get("/{patient_id}", response_model=PatientRead)
def get_patient(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
    service: PatientService = Depends(get_patient_service),
):
    return service.get_patient(patient_id=patient_id)


@router.patch("/{patient_id}", response_model=PatientRead)
def update_patient(
    patient_id: str,
    payload: PatientUpdate,
    access: dict = Depends(require_patient_permission("edit_patient_profile")),
    service: PatientService = Depends(get_patient_service),
):
    return service.update_patient(
        patient_id=patient_id,
        payload=payload,
        actor_role=access.get("role", "contributor"),
    )


@router.get("/{patient_id}/access", response_model=list[PatientAccessRead])
def list_patient_access(
    patient_id: str,
    _access: dict = Depends(require_patient_permission("list_access")),
):
    sb = get_supabase_admin()
    res = (
        sb.table("caregiver_patient_access")
        .select("*")
        .eq("patient_id", patient_id)
        .order("created_at")
        .execute()
    )
    return res.data or []


@router.post("/{patient_id}/access", response_model=PatientAccessRead, status_code=status.HTTP_201_CREATED)
def grant_patient_access(
    patient_id: str,
    payload: PatientAccessCreate,
    access: dict = Depends(require_patient_permission("manage_members")),
    service: PatientService = Depends(get_patient_service),
):
    return service.grant_access(
        patient_id=patient_id,
        payload=payload,
        actor_role=access.get("role", "contributor"),
    )


@router.patch("/{patient_id}/access/{access_id}", response_model=PatientAccessRead)
def update_patient_access(
    patient_id: str,
    access_id: str,
    payload: PatientAccessUpdate,
    access: dict = Depends(require_patient_permission("manage_members")),
    service: PatientService = Depends(get_patient_service),
):
    return service.update_access(
        patient_id=patient_id,
        access_id=access_id,
        payload=payload,
        actor_role=access.get("role", "contributor"),
    )


@router.get("/{patient_id}/invitations", response_model=list[PatientInvitationRead])
def list_patient_invitations(
    patient_id: str,
    _access: dict = Depends(require_patient_permission("manage_invitations")),
    service: PatientService = Depends(get_patient_service),
):
    return service.list_invitations(patient_id=patient_id)


@router.post("/{patient_id}/invitations", response_model=PatientInvitationRead, status_code=status.HTTP_201_CREATED)
def create_patient_invitation(
    patient_id: str,
    payload: PatientInvitationCreate,
    _access: dict = Depends(require_patient_permission("manage_invitations")),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.create_invitation(
        patient_id=patient_id,
        invited_by=current_user.id,
        payload=payload,
    )


@router.post("/{patient_id}/invitations/{invitation_id}/cancel", response_model=PatientInvitationRead)
def cancel_patient_invitation(
    patient_id: str,
    invitation_id: str,
    _access: dict = Depends(require_patient_permission("manage_invitations")),
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.cancel_invitation(
        patient_id=patient_id,
        invitation_id=invitation_id,
        actor_id=current_user.id,
    )
