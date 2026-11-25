from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_patient_service
from app.core.security import AuthenticatedUser
from app.schemas.auth import CaregiverRead
from app.services.patient_service import PatientService

router = APIRouter(tags=["auth"])


@router.get("/me", response_model=CaregiverRead)
def get_me(
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
) -> CaregiverRead:
    return service.get_me(user_id=current_user.id, email=current_user.email)
