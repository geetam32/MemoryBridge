from fastapi import APIRouter, Depends, status

from app.api.deps import (
    get_current_user,
    get_patient_service,
    require_patient_access,
    require_patient_owner,
)
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin
from app.schemas.patient import (
    PatientAccessCreate,
    PatientAccessRead,
    PatientAccessUpdate,
    PatientCreate,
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
    _access: dict = Depends(require_patient_access),
    service: PatientService = Depends(get_patient_service),
):
    if payload.speech_cloud_consent is not None and _access.get("role") != "owner":
        raise AppError(403, "OWNER_REQUIRED", "Only the patient owner can change speech consent.")
    return service.update_patient(patient_id=patient_id, payload=payload)


@router.get("/{patient_id}/access", response_model=list[PatientAccessRead])
def list_patient_access(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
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
    _owner: dict = Depends(require_patient_owner),
    service: PatientService = Depends(get_patient_service),
):
    return service.grant_access(patient_id=patient_id, payload=payload)


@router.patch("/{patient_id}/access/{access_id}", response_model=PatientAccessRead)
def update_patient_access(
    patient_id: str,
    access_id: str,
    payload: PatientAccessUpdate,
    _owner: dict = Depends(require_patient_owner),
    service: PatientService = Depends(get_patient_service),
):
    return service.update_access(
        patient_id=patient_id,
        access_id=access_id,
        payload=payload,
    )
