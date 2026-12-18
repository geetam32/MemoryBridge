from __future__ import annotations

from typing import Literal

CanonicalRole = Literal["owner", "co_admin", "care_provider", "contributor"]
RawRole = Literal["owner", "co_admin", "care_provider", "contributor", "family"]

LEGACY_ROLE_MAP: dict[str, CanonicalRole] = {
    "owner": "owner",
    "co_admin": "co_admin",
    "care_provider": "care_provider",
    "contributor": "contributor",
    "family": "contributor",
}

ROLE_PERMISSIONS: dict[CanonicalRole, frozenset[str]] = {
    "owner": frozenset(
        {
            "view_patient",
            "edit_patient_profile",
            "manage_consent",
            "delete_patient",
            "list_access",
            "manage_members",
            "manage_invitations",
            "contribute_memories",
            "publish_memories",
            "manage_sessions",
            "view_insights",
            "edit_knowledge_graph",
        }
    ),
    "co_admin": frozenset(
        {
            "view_patient",
            "edit_patient_profile",
            "list_access",
            "manage_members",
            "manage_invitations",
            "contribute_memories",
            "manage_sessions",
            "view_insights",
            "edit_knowledge_graph",
        }
    ),
    "care_provider": frozenset(
        {
            "view_patient",
            "edit_patient_profile",
            "contribute_memories",
            "manage_sessions",
            "view_insights",
            "edit_knowledge_graph",
        }
    ),
    "contributor": frozenset(
        {
            "view_patient",
            "contribute_memories",
            "edit_knowledge_graph",
        }
    ),
}


def normalize_role(role: str | None) -> CanonicalRole:
    if not role:
        return "contributor"
    return LEGACY_ROLE_MAP.get(role.strip().lower(), "contributor")


def has_permission(role: str | None, permission: str) -> bool:
    canonical = normalize_role(role)
    return permission in ROLE_PERMISSIONS[canonical]
