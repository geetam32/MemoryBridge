from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_patient_service
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.repositories.patient_repository import get_supabase_admin
from app.schemas.auth import CaregiverProfileUpdate, CaregiverRead, CaregiverRegister
from app.schemas.patient import PatientAccessRead, PatientInvitationAcceptRequest, PatientInvitationRead
from app.services.patient_service import PatientService

router = APIRouter(tags=["auth"])


@router.post("/auth/register", status_code=201)
def register_caregiver(payload: CaregiverRegister) -> dict:
    """Create a caregiver account with email pre-confirmed so no confirmation email is needed."""
    admin = get_supabase_admin()
    try:
        res = admin.auth.admin.create_user(
            {
                "email": payload.email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {"display_name": payload.display_name.strip()},
            }
        )
    except Exception as exc:
        msg = str(exc)
        if "already" in msg.lower() or "exists" in msg.lower() or "registered" in msg.lower():
            raise AppError(409, "EMAIL_EXISTS", "An account with this email already exists. Please sign in.") from exc
        raise AppError(400, "REGISTRATION_FAILED", msg or "Could not create caregiver account.") from exc

    user = getattr(res, "user", None)
    if user is None:
        raise AppError(400, "REGISTRATION_FAILED", "Could not create caregiver account.")
    return {"id": user.id, "email": user.email, "confirmed": True}


@router.get("/me", response_model=CaregiverRead)
def get_me(
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
) -> CaregiverRead:
    return service.get_me(
        user_id=current_user.id,
        email=current_user.email,
        email_verified=current_user.email_verified,
    )


@router.patch("/me", response_model=CaregiverRead)
def update_me(
    payload: CaregiverProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
) -> CaregiverRead:
    return service.update_me(
        user_id=current_user.id,
        email=current_user.email,
        email_verified=current_user.email_verified,
        payload=payload,
    )


@router.get("/invitations/mine", response_model=list[PatientInvitationRead])
def list_my_invitations(
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.list_my_invitations(
        email=current_user.email,
        email_verified=current_user.email_verified,
    )


@router.post("/invitations/accept", response_model=PatientAccessRead)
def accept_invitation(
    payload: PatientInvitationAcceptRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: PatientService = Depends(get_patient_service),
):
    return service.accept_invitation(
        user_id=current_user.id,
        email=current_user.email,
        email_verified=current_user.email_verified,
        raw_token=payload.token,
    )
