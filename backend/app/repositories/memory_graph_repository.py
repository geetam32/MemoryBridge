from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from supabase import Client

from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class MemoryGraphRepository:
    """Data-access layer for the Memory Knowledge Graph & Intelligence Engine."""

    def __init__(self, client: Client | None = None) -> None:
        self._client = client

    @property
    def sb(self) -> Client:
        return self._client or get_supabase_admin()

    # ------------------------------------------------------------------
    # Nodes
    # ------------------------------------------------------------------

    def list_nodes(
        self,
        patient_id: str,
        *,
        entity_types: list[str] | None = None,
        verification_status: str | None = None,
        limit: int = 500,
    ) -> list[dict[str, Any]]:
        q = (
            self.sb.table("memory_graph_nodes")
            .select("*")
            .eq("patient_id", patient_id)
            .order("created_at", desc=False)
            .limit(limit)
        )
        if entity_types:
            q = q.in_("entity_type", entity_types)
        if verification_status:
            q = q.eq("verification_status", verification_status)
        return q.execute().data or []

    def get_node(self, node_id: str, patient_id: str | None = None) -> dict[str, Any] | None:
        q = self.sb.table("memory_graph_nodes").select("*").eq("id", node_id)
        if patient_id:
            q = q.eq("patient_id", patient_id)
        res = q.limit(1).execute()
        return res.data[0] if res.data else None

    def find_node_by_media_ref(
        self,
        patient_id: str,
        media_reference_id: str,
        entity_type: str | None = None,
    ) -> dict[str, Any] | None:
        q = (
            self.sb.table("memory_graph_nodes")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("media_reference_id", media_reference_id)
        )
        if entity_type:
            q = q.eq("entity_type", entity_type)
        res = q.limit(1).execute()
        return res.data[0] if res.data else None

    def find_node_by_name(
        self,
        patient_id: str,
        name: str,
        entity_type: str | None = None,
    ) -> dict[str, Any] | None:
        q = (
            self.sb.table("memory_graph_nodes")
            .select("*")
            .eq("patient_id", patient_id)
            .ilike("name", name.strip())
        )
        if entity_type:
            q = q.eq("entity_type", entity_type)
        res = q.limit(1).execute()
        return res.data[0] if res.data else None

    def create_node(self, payload: dict[str, Any]) -> dict[str, Any]:
        res = self.sb.table("memory_graph_nodes").insert(payload).execute()
        return res.data[0]

    def update_node(self, node_id: str, patient_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        res = (
            self.sb.table("memory_graph_nodes")
            .update(updates)
            .eq("id", node_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return res.data[0] if res.data else None

    def delete_node(self, node_id: str, patient_id: str) -> None:
        (
            self.sb.table("memory_graph_nodes")
            .delete()
            .eq("id", node_id)
            .eq("patient_id", patient_id)
            .execute()
        )

    # ------------------------------------------------------------------
    # Edges
    # ------------------------------------------------------------------

    def list_edges(
        self,
        patient_id: str,
        *,
        verification_status: str | None = None,
        limit: int = 1000,
    ) -> list[dict[str, Any]]:
        q = (
            self.sb.table("memory_graph_edges")
            .select("*")
            .eq("patient_id", patient_id)
            .order("created_at", desc=False)
            .limit(limit)
        )
        if verification_status:
            q = q.eq("verification_status", verification_status)
        return q.execute().data or []

    def get_edge(self, edge_id: str, patient_id: str | None = None) -> dict[str, Any] | None:
        q = self.sb.table("memory_graph_edges").select("*").eq("id", edge_id)
        if patient_id:
            q = q.eq("patient_id", patient_id)
        res = q.limit(1).execute()
        return res.data[0] if res.data else None

    def find_edge(
        self,
        patient_id: str,
        source_node_id: str,
        target_node_id: str,
        relationship_type: str,
    ) -> dict[str, Any] | None:
        res = (
            self.sb.table("memory_graph_edges")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("source_node_id", source_node_id)
            .eq("target_node_id", target_node_id)
            .eq("relationship_type", relationship_type)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None

    def create_edge(self, payload: dict[str, Any]) -> dict[str, Any]:
        res = self.sb.table("memory_graph_edges").insert(payload).execute()
        return res.data[0]

    def update_edge(self, edge_id: str, patient_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        res = (
            self.sb.table("memory_graph_edges")
            .update(updates)
            .eq("id", edge_id)
            .eq("patient_id", patient_id)
            .execute()
        )
        return res.data[0] if res.data else None

    def delete_edge(self, edge_id: str, patient_id: str) -> None:
        (
            self.sb.table("memory_graph_edges")
            .delete()
            .eq("id", edge_id)
            .eq("patient_id", patient_id)
            .execute()
        )

    def list_edges_for_node(self, patient_id: str, node_id: str) -> list[dict[str, Any]]:
        res = (
            self.sb.table("memory_graph_edges")
            .select("*")
            .eq("patient_id", patient_id)
            .or_(f"source_node_id.eq.{node_id},target_node_id.eq.{node_id}")
            .execute()
        )
        return res.data or []

    # ------------------------------------------------------------------
    # Sources & Provenance
    # ------------------------------------------------------------------

    def add_source(self, payload: dict[str, Any]) -> dict[str, Any]:
        res = self.sb.table("memory_graph_sources").insert(payload).execute()
        return res.data[0]

    def list_patient_memory_sources(self, patient_id: str) -> list[dict[str, Any]]:
        result = (self.sb.table("memory_graph_sources").select("*").eq("patient_id", patient_id)
                  .not_.is_("source_memory_id", "null").limit(1000).execute())
        return result.data or []

    def list_sources_for_node(self, patient_id: str, node_id: str) -> list[dict[str, Any]]:
        res = (
            self.sb.table("memory_graph_sources")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("node_id", node_id)
            .order("created_at", desc=True)
            .execute()
        )
        return res.data or []

    def list_sources_for_memory(self, patient_id: str, memory_id: str) -> list[dict[str, Any]]:
        res = (
            self.sb.table("memory_graph_sources")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("source_memory_id", memory_id)
            .execute()
        )
        return res.data or []

    def delete_sources_for_memory(self, patient_id: str, memory_id: str) -> None:
        (
            self.sb.table("memory_graph_sources")
            .delete()
            .eq("patient_id", patient_id)
            .eq("source_memory_id", memory_id)
            .execute()
        )

    # ------------------------------------------------------------------
    # Suggestions
    # ------------------------------------------------------------------

    def list_suggestions(
        self,
        patient_id: str,
        *,
        status: str | None = None,
        suggestion_type: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        q = (
            self.sb.table("memory_graph_suggestions")
            .select("*")
            .eq("patient_id", patient_id)
            .order("created_at", desc=True)
            .limit(limit)
        )
        if status:
            q = q.eq("status", status)
        if suggestion_type:
            q = q.eq("suggestion_type", suggestion_type)
        return q.execute().data or []

    def get_suggestion(self, suggestion_id: str) -> dict[str, Any] | None:
        res = (
            self.sb.table("memory_graph_suggestions")
            .select("*")
            .eq("id", suggestion_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None

    def create_suggestion(self, payload: dict[str, Any]) -> dict[str, Any]:
        res = self.sb.table("memory_graph_suggestions").insert(payload).execute()
        return res.data[0]

    def update_suggestion(self, suggestion_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        res = (
            self.sb.table("memory_graph_suggestions")
            .update(updates)
            .eq("id", suggestion_id)
            .execute()
        )
        return res.data[0] if res.data else None

    def delete_pending_suggestions_for_memory(self, patient_id: str, memory_id: str) -> None:
        (
            self.sb.table("memory_graph_suggestions")
            .delete()
            .eq("patient_id", patient_id)
            .eq("source_memory_id", memory_id)
            .eq("status", "pending")
            .execute()
        )

    # ------------------------------------------------------------------
    # Embeddings
    # ------------------------------------------------------------------

    def upsert_embedding(
        self,
        *,
        patient_id: str,
        node_id: str | None,
        memory_id: str | None,
        embedding: list[float],
        embedding_model: str,
        content_hash: str,
    ) -> None:
        q = self.sb.table("memory_graph_embeddings").select("id, content_hash").eq("patient_id", patient_id)
        if node_id:
            q = q.eq("node_id", node_id)
        if memory_id:
            q = q.eq("memory_id", memory_id)
        existing = q.limit(1).execute().data
        if existing:
            if existing[0].get("content_hash") == content_hash:
                return
            self.sb.table("memory_graph_embeddings").update(
                {
                    "embedding": embedding,
                    "embedding_model": embedding_model,
                    "content_hash": content_hash,
                    "updated_at": _now_iso(),
                }
            ).eq("id", existing[0]["id"]).execute()
            return

        self.sb.table("memory_graph_embeddings").insert(
            {
                "patient_id": patient_id,
                "node_id": node_id,
                "memory_id": memory_id,
                "embedding": embedding,
                "embedding_model": embedding_model,
                "content_hash": content_hash,
            }
        ).execute()

    def match_embeddings(
        self,
        patient_id: str,
        query_embedding: list[float],
        match_count: int = 12,
    ) -> list[dict[str, Any]]:
        try:
            res = self.sb.rpc(
                "match_memory_graph_embeddings",
                {
                    "p_patient_id": patient_id,
                    "p_query_embedding": query_embedding,
                    "p_match_count": match_count,
                },
            ).execute()
            return res.data or []
        except Exception as exc:
            logger.warning("match_memory_graph_embeddings RPC failed (%s)", type(exc).__name__)
            return []

    def delete_embeddings_for_memory(self, patient_id: str, memory_id: str) -> None:
        (
            self.sb.table("memory_graph_embeddings")
            .delete()
            .eq("patient_id", patient_id)
            .eq("memory_id", memory_id)
            .execute()
        )

    # ------------------------------------------------------------------
    # Audit Logs & Processing Jobs
    # ------------------------------------------------------------------

    def add_audit_log(
        self,
        *,
        patient_id: str,
        actor_id: str | None,
        action: str,
        entity_id: str | None,
        entity_type: str,
        previous_data: dict[str, Any] | None = None,
        updated_data: dict[str, Any] | None = None,
    ) -> None:
        self.sb.table("memory_graph_audit_logs").insert(
            {
                "patient_id": patient_id,
                "actor_id": actor_id,
                "action": action,
                "entity_id": entity_id,
                "entity_type": entity_type,
                "previous_data": previous_data,
                "updated_data": updated_data,
            }
        ).execute()

    def create_processing_job(
        self,
        *,
        patient_id: str,
        job_type: str,
        source_memory_id: str | None = None,
    ) -> dict[str, Any]:
        res = self.sb.table("memory_graph_processing_jobs").insert(
            {
                "patient_id": patient_id,
                "source_memory_id": source_memory_id,
                "job_type": job_type,
                "status": "queued",
                "progress": 0,
            }
        ).execute()
        return res.data[0]

    def update_processing_job(self, job_id: str, updates: dict[str, Any]) -> None:
        self.sb.table("memory_graph_processing_jobs").update(updates).eq("id", job_id).execute()

    # ------------------------------------------------------------------
    # Existing Memora Tables (read helpers)
    # ------------------------------------------------------------------

    def get_patient(self, patient_id: str) -> dict[str, Any] | None:
        res = self.sb.table("patients").select("*").eq("id", patient_id).limit(1).execute()
        return res.data[0] if res.data else None

    def list_memories(self, patient_id: str, *, approved_only: bool = False) -> list[dict[str, Any]]:
        q = self.sb.table("memories").select("*").eq("patient_id", patient_id).order("created_at", desc=True)
        if approved_only:
            q = q.eq("approval_status", "approved")
        return q.execute().data or []

    def get_memory(self, patient_id: str, memory_id: str) -> dict[str, Any] | None:
        res = (
            self.sb.table("memories")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("id", memory_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None

    def list_memory_media(self, patient_id: str, memory_ids: list[str] | None = None) -> list[dict[str, Any]]:
        q = self.sb.table("memory_media").select("*").eq("patient_id", patient_id).eq("upload_status", "uploaded")
        if memory_ids:
            q = q.in_("memory_id", memory_ids)
        return q.order("sort_order").execute().data or []

    def list_family_members(self, patient_id: str) -> list[dict[str, Any]]:
        res = (
            self.sb.table("family_members")
            .select("*")
            .eq("patient_id", patient_id)
            .order("sort_order")
            .execute()
        )
        return res.data or []
