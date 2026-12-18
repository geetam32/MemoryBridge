from fastapi import Depends, Header

from app.core.errors import AppError
from app.core.permissions import has_permission
from app.core.security import AuthenticatedUser, verify_supabase_token
from app.repositories.memory_repository import MemoryRepository
from app.repositories.patient_repository import PatientRepository
from app.services.memory_service import MemoryService
from app.services.patient_service import PatientService


def get_patient_repository() -> PatientRepository:
    return PatientRepository()


def get_patient_service(
    repo: PatientRepository = Depends(get_patient_repository),
) -> PatientService:
    return PatientService(repo=repo)


def get_memory_repository() -> MemoryRepository:
    return MemoryRepository()


def get_memory_service(
    memory_repo: MemoryRepository = Depends(get_memory_repository),
    patient_repo: PatientRepository = Depends(get_patient_repository),
) -> MemoryService:
    return MemoryService(memory_repo=memory_repo, patient_repo=patient_repo)


def get_current_user(
    authorization: str | None = Header(default=None),
) -> AuthenticatedUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError(401, "UNAUTHENTICATED", "Authorization Bearer token is required.")
    token = authorization.split(" ", 1)[1].strip()
    return verify_supabase_token(token)


def require_patient_access(
    patient_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    repo: PatientRepository = Depends(get_patient_repository),
) -> dict:
    access = repo.get_active_access(current_user.id, patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
    return access


def require_patient_owner(
    patient_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    repo: PatientRepository = Depends(get_patient_repository),
) -> dict:
    access = repo.get_active_access(current_user.id, patient_id)
    if not access:
        raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
    if access.get("role") != "owner":
        raise AppError(
            403,
            "FORBIDDEN_PATIENT",
            "Only a patient owner can manage caregiver access.",
        )
    return access


def require_patient_permission(permission: str):
    """Dependency factory enforcing granular role-based permissions per patient."""

    def _dependency(
        patient_id: str,
        current_user: AuthenticatedUser = Depends(get_current_user),
        repo: PatientRepository = Depends(get_patient_repository),
    ) -> dict:
        access = repo.get_active_access(current_user.id, patient_id)
        if not access:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        if not has_permission(access.get("role"), permission):
            raise AppError(
                403,
                "FORBIDDEN_PATIENT",
                f"Your role does not allow '{permission}' for this patient.",
            )
        return access

    return _dependency
