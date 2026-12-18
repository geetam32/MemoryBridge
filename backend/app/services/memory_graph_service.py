from __future__ import annotations

import csv
import hashlib
import io
import logging
import xml.etree.ElementTree as ET
from collections import defaultdict, deque
from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import Any

from app.agents.graph_extractor import graph_extractor_agent
from app.core.errors import AppError
from app.providers.gemini import gemini_provider
from app.repositories.memory_graph_repository import MemoryGraphRepository
from app.repositories.patient_repository import PatientRepository
from app.schemas.memory_graph import (
    INVERSE_RELATIONSHIP_MAP,
    BulkSuggestionApproveRequest,
    GraphEdgeCreate,
    GraphEdgeUpdate,
    GraphMode,
    GraphNodeCreate,
    GraphNodeMergeRequest,
    GraphNodeUpdate,
    GraphSearchRequest,
)

logger = logging.getLogger(__name__)

LIFE_PERIODS: tuple[str, ...] = (
    "Childhood",
    "Education",
    "Early adulthood",
    "Marriage",
    "Family life",
    "Professional life",
    "Retirement",
    "Recent memories",
)

FAMILY_ENTITY_TYPES = {"patient", "person"}
PLACE_ENTITY_TYPES = {"place", "event", "memory", "photograph"}
EVENT_ENTITY_TYPES = {"event", "person", "place", "memory", "photograph", "story"}
CONNECTION_ENTITY_TYPES = {"person", "memory", "photograph", "video", "audio", "story"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:32]


def _infer_life_period(event_date: str | None, category: str | None = None, title: str = "") -> str | None:
    if not event_date:
        return None
    low = f"{title} {category or ''}".lower()
    if any(w in low for w in ("wedding", "marriage", "anniversary", "bride", "groom")):
        return "Marriage"
    if any(w in low for w in ("school", "college", "university", "graduation", "degree")):
        return "Education"
    if any(w in low for w in ("childhood", "kid", "boyhood", "girlhood")):
        return "Childhood"
    if any(w in low for w in ("retire", "retirement")):
        return "Retirement"
    if any(w in low for w in ("office", "work", "career", "job")):
        return "Professional life"
    try:
        year = int(str(event_date)[:4])
        current_year = datetime.now(timezone.utc).year
        if current_year - year <= 5:
            return "Recent memories"
        if year <= 1975:
            return "Childhood"
        if year <= 1995:
            return "Early adulthood"
        return "Family life"
    except Exception:
        return "Family life"


class MemoryGraphService:
    """Central Memora Memory Intelligence Engine service."""

    def __init__(
        self,
        graph_repo: MemoryGraphRepository | None = None,
        patient_repo: PatientRepository | None = None,
    ) -> None:
        self.repo = graph_repo or MemoryGraphRepository()
        self.patient_repo = patient_repo or PatientRepository()

    # ------------------------------------------------------------------
    # Authorization
    # ------------------------------------------------------------------

    def _require_access(self, user_id: str, patient_id: str) -> dict:
        access = self.patient_repo.get_active_access(user_id, patient_id)
        if not access:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")
        return access

    def _require_owner(self, user_id: str, patient_id: str) -> dict:
        access = self._require_access(user_id, patient_id)
        if access.get("role") != "owner":
            raise AppError(403, "FORBIDDEN_PATIENT", "Only a patient owner can perform this action.")
        return access

    # ------------------------------------------------------------------
    # Graph Retrieval & Modes
    # ------------------------------------------------------------------

    def get_graph(
        self,
        *,
        user_id: str,
        patient_id: str,
        mode: GraphMode = "complete",
        verification_status: str | None = None,
        focus_node_id: str | None = None,
        depth: int = 1,
        limit: int = 300,
    ) -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        nodes = self.repo.list_nodes(patient_id, verification_status=verification_status, limit=limit)
        edges = self.repo.list_edges(patient_id, verification_status=verification_status, limit=limit * 3)

        # Compute degree per node
        degree_map: dict[str, int] = defaultdict(int)
        for e in edges:
            degree_map[e["source_node_id"]] += 1
            degree_map[e["target_node_id"]] += 1
        for n in nodes:
            n["degree"] = degree_map.get(n["id"], 0)

        node_by_id = {n["id"]: n for n in nodes}

        # Apply mode filtering
        if mode == "focus" and focus_node_id and focus_node_id in node_by_id:
            keep_ids = self._bfs_neighborhood(focus_node_id, edges, max_depth=max(1, min(depth, 3)))
            nodes = [n for n in nodes if n["id"] in keep_ids]
        elif mode == "family":
            nodes = [n for n in nodes if n["entity_type"] in FAMILY_ENTITY_TYPES]
        elif mode == "places":
            nodes = [n for n in nodes if n["entity_type"] in PLACE_ENTITY_TYPES]
        elif mode == "events":
            nodes = [n for n in nodes if n["entity_type"] in EVENT_ENTITY_TYPES]
        elif mode == "connections":
            nodes = [n for n in nodes if n["entity_type"] in CONNECTION_ENTITY_TYPES]
        elif mode == "life_journey":
            nodes = [
                n for n in nodes
                if n["entity_type"] in {"life_period", "event", "memory", "photograph", "story", "patient"}
            ]

        kept_ids = {n["id"] for n in nodes}
        filtered_edges = [
            e for e in edges
            if e["source_node_id"] in kept_ids and e["target_node_id"] in kept_ids
        ]

        return {
            "patient_id": patient_id,
            "mode": mode,
            "nodes": nodes,
            "edges": filtered_edges,
            "total_nodes": len(nodes),
            "total_edges": len(filtered_edges),
            "truncated": len(nodes) >= limit,
        }

    def _bfs_neighborhood(self, start_id: str, edges: list[dict[str, Any]], max_depth: int) -> set[str]:
        adj: dict[str, list[str]] = defaultdict(list)
        for e in edges:
            adj[e["source_node_id"]].append(e["target_node_id"])
            adj[e["target_node_id"]].append(e["source_node_id"])

        visited = {start_id}
        q = deque([(start_id, 0)])
        while q:
            curr, d = q.popleft()
            if d >= max_depth:
                continue
            for nxt in adj.get(curr, []):
                if nxt not in visited:
                    visited.add(nxt)
                    q.append((nxt, d + 1))
        return visited

    # ------------------------------------------------------------------
    # Node & Edge CRUD
    # ------------------------------------------------------------------

    def create_node(self, *, user_id: str, payload: GraphNodeCreate) -> dict[str, Any]:
        self._require_access(user_id, payload.patient_id)
        now = _now_iso()
        node_data = {
            "patient_id": payload.patient_id,
            "entity_type": payload.entity_type.strip().lower(),
            "name": payload.name.strip(),
            "description": payload.description.strip(),
            "attributes_json": payload.attributes_json,
            "alternative_names": [a.strip() for a in payload.alternative_names if a.strip()],
            "media_reference_id": payload.media_reference_id,
            "verification_status": payload.verification_status,
            "confidence_score": payload.confidence_score,
            "created_by": user_id,
            "verified_by": user_id if payload.verification_status == "verified" else None,
            "verified_at": now if payload.verification_status == "verified" else None,
        }
        node = self.repo.create_node(node_data)

        if payload.source_memory_id or payload.evidence_text:
            self.repo.add_source(
                {
                    "patient_id": payload.patient_id,
                    "node_id": node["id"],
                    "source_memory_id": payload.source_memory_id,
                    "evidence_text": payload.evidence_text or "Created by caregiver",
                    "source_type": "caregiver_input",
                }
            )

        self._index_node_embedding(node)
        self.repo.add_audit_log(
            patient_id=payload.patient_id,
            actor_id=user_id,
            action="create_node",
            entity_id=node["id"],
            entity_type="node",
            updated_data=node,
        )
        node["degree"] = 0
        return node

    def get_node_detail(self, *, user_id: str, node_id: str) -> dict[str, Any]:
        node = self.repo.get_node(node_id)
        if not node:
            raise AppError(404, "NODE_NOT_FOUND", "Graph entity not found.")
        patient_id = node["patient_id"]
        self._require_access(user_id, patient_id)

        edges = self.repo.list_edges_for_node(patient_id, node_id)
        other_ids = {
            e["target_node_id"] if e["source_node_id"] == node_id else e["source_node_id"]
            for e in edges
        }
        all_nodes = self.repo.list_nodes(patient_id, limit=500)
        connected_nodes = [n for n in all_nodes if n["id"] in other_ids]
        sources = self.repo.list_sources_for_node(patient_id, node_id)

        mem_ids = list({s["source_memory_id"] for s in sources if s.get("source_memory_id")})
        if node.get("entity_type") == "memory" and node.get("media_reference_id"):
            mem_ids.append(node["media_reference_id"])
        for cn in connected_nodes:
            if cn.get("entity_type") == "memory" and cn.get("media_reference_id"):
                mem_ids.append(cn["media_reference_id"])

        associated_memories: list[dict[str, Any]] = []
        if mem_ids:
            all_mems = self.repo.list_memories(patient_id)
            mem_set = set(mem_ids)
            associated_memories = [m for m in all_mems if m["id"] in mem_set]

        node["degree"] = len(edges)
        return {
            "node": node,
            "edges": edges,
            "connected_nodes": connected_nodes,
            "sources": sources,
            "associated_memories": associated_memories,
        }

    def update_node(self, *, user_id: str, node_id: str, payload: GraphNodeUpdate) -> dict[str, Any]:
        existing = self.repo.get_node(node_id)
        if not existing:
            raise AppError(404, "NODE_NOT_FOUND", "Graph entity not found.")
        patient_id = existing["patient_id"]
        self._require_access(user_id, patient_id)

        updates: dict[str, Any] = {}
        if payload.entity_type is not None:
            updates["entity_type"] = payload.entity_type.strip().lower()
        if payload.name is not None:
            updates["name"] = payload.name.strip()
        if payload.description is not None:
            updates["description"] = payload.description.strip()
        if payload.attributes_json is not None:
            updates["attributes_json"] = payload.attributes_json
        if payload.alternative_names is not None:
            updates["alternative_names"] = [a.strip() for a in payload.alternative_names if a.strip()]
        if payload.media_reference_id is not None:
            updates["media_reference_id"] = payload.media_reference_id
        if payload.verification_status is not None:
            updates["verification_status"] = payload.verification_status
            if payload.verification_status == "verified":
                updates["verified_by"] = user_id
                updates["verified_at"] = _now_iso()

        if not updates:
            return existing

        updated = self.repo.update_node(node_id, patient_id, updates) or existing
        self._index_node_embedding(updated)
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="update_node",
            entity_id=node_id,
            entity_type="node",
            previous_data=existing,
            updated_data=updated,
        )
        return updated

    def delete_node(self, *, user_id: str, node_id: str) -> None:
        existing = self.repo.get_node(node_id)
        if not existing:
            raise AppError(404, "NODE_NOT_FOUND", "Graph entity not found.")
        patient_id = existing["patient_id"]
        self._require_owner(user_id, patient_id)
        self.repo.delete_node(node_id, patient_id)
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="delete_node",
            entity_id=node_id,
            entity_type="node",
            previous_data=existing,
        )

    def merge_nodes(self, *, user_id: str, payload: GraphNodeMergeRequest) -> dict[str, Any]:
        self._require_access(user_id, payload.patient_id)
        if payload.primary_node_id == payload.duplicate_node_id:
            raise AppError(400, "INVALID_MERGE", "Cannot merge an entity with itself.")

        primary = self.repo.get_node(payload.primary_node_id, payload.patient_id)
        dup = self.repo.get_node(payload.duplicate_node_id, payload.patient_id)
        if not primary or not dup:
            raise AppError(404, "NODE_NOT_FOUND", "Both entities must belong to this patient.")

        dup_edges = self.repo.list_edges_for_node(payload.patient_id, dup["id"])
        dup_sources = self.repo.list_sources_for_node(payload.patient_id, dup["id"])

        # Re-point edges from duplicate to primary
        reassigned_edges: list[dict[str, Any]] = []
        for edge in dup_edges:
            src = primary["id"] if edge["source_node_id"] == dup["id"] else edge["source_node_id"]
            tgt = primary["id"] if edge["target_node_id"] == dup["id"] else edge["target_node_id"]
            if src == tgt:
                continue
            existing_edge = self.repo.find_edge(payload.patient_id, src, tgt, edge["relationship_type"])
            if not existing_edge:
                created_e = self.repo.create_edge(
                    {
                        "patient_id": payload.patient_id,
                        "source_node_id": src,
                        "target_node_id": tgt,
                        "relationship_type": edge["relationship_type"],
                        "confidence_score": edge.get("confidence_score", 1.0),
                        "verification_status": edge.get("verification_status", "verified"),
                        "metadata_json": edge.get("metadata_json") or {},
                        "created_by": user_id,
                        "verified_by": edge.get("verified_by"),
                        "verified_at": edge.get("verified_at"),
                    }
                )
                reassigned_edges.append(created_e)

        # Preserve sources
        for s in dup_sources:
            self.repo.add_source(
                {
                    "patient_id": payload.patient_id,
                    "node_id": primary["id"],
                    "source_memory_id": s.get("source_memory_id"),
                    "evidence_text": s.get("evidence_text", ""),
                    "source_type": s.get("source_type", "memory"),
                    "source_metadata": {**(s.get("source_metadata") or {}), "merged_from": dup["id"]},
                }
            )

        # Merge alternative names
        alt_names = list(primary.get("alternative_names") or [])
        if payload.merge_alternative_names:
            candidates = [dup["name"], *(dup.get("alternative_names") or [])]
            for name in candidates:
                if name and name.lower() != primary["name"].lower() and name not in alt_names:
                    alt_names.append(name)

        merged_desc = primary.get("description") or ""
        if not merged_desc and dup.get("description"):
            merged_desc = dup["description"]

        updated_primary = self.repo.update_node(
            primary["id"],
            payload.patient_id,
            {"alternative_names": alt_names, "description": merged_desc},
        ) or primary

        # Archive duplicate instead of hard delete to support reversible merge recovery
        self.repo.update_node(
            dup["id"],
            payload.patient_id,
            {
                "verification_status": "archived",
                "attributes_json": {**(dup.get("attributes_json") or {}), "merged_into": primary["id"]},
            },
        )

        self.repo.add_audit_log(
            patient_id=payload.patient_id,
            actor_id=user_id,
            action="merge_nodes",
            entity_id=primary["id"],
            entity_type="merge",
            previous_data={"primary": primary, "duplicate": dup, "duplicate_edges": dup_edges},
            updated_data={"primary": updated_primary, "reassigned_edges": reassigned_edges, "note": payload.note},
        )
        return updated_primary

    def create_edge(self, *, user_id: str, payload: GraphEdgeCreate) -> dict[str, Any]:
        self._require_access(user_id, payload.patient_id)
        if payload.source_node_id == payload.target_node_id:
            raise AppError(400, "INVALID_EDGE", "Self-loop relationships are not allowed.")

        src = self.repo.get_node(payload.source_node_id, payload.patient_id)
        tgt = self.repo.get_node(payload.target_node_id, payload.patient_id)
        if not src or not tgt:
            raise AppError(404, "NODE_NOT_FOUND", "Source and target entities must belong to the same patient.")

        rel_type = payload.relationship_type.strip().upper().replace(" ", "_")
        existing = self.repo.find_edge(payload.patient_id, src["id"], tgt["id"], rel_type)
        if existing:
            return existing

        now = _now_iso()
        edge = self.repo.create_edge(
            {
                "patient_id": payload.patient_id,
                "source_node_id": src["id"],
                "target_node_id": tgt["id"],
                "relationship_type": rel_type,
                "confidence_score": payload.confidence_score,
                "verification_status": payload.verification_status,
                "metadata_json": payload.metadata_json,
                "created_by": user_id,
                "verified_by": user_id if payload.verification_status == "verified" else None,
                "verified_at": now if payload.verification_status == "verified" else None,
            }
        )

        if payload.source_memory_id or payload.evidence_text:
            self.repo.add_source(
                {
                    "patient_id": payload.patient_id,
                    "edge_id": edge["id"],
                    "source_memory_id": payload.source_memory_id,
                    "evidence_text": payload.evidence_text or "Created by caregiver",
                    "source_type": "caregiver_input",
                }
            )

        if payload.create_inverse and rel_type in INVERSE_RELATIONSHIP_MAP:
            inv_type = INVERSE_RELATIONSHIP_MAP[rel_type]
            if not self.repo.find_edge(payload.patient_id, tgt["id"], src["id"], inv_type):
                self.repo.create_edge(
                    {
                        "patient_id": payload.patient_id,
                        "source_node_id": tgt["id"],
                        "target_node_id": src["id"],
                        "relationship_type": inv_type,
                        "confidence_score": payload.confidence_score,
                        "verification_status": payload.verification_status,
                        "metadata_json": {**payload.metadata_json, "inverse_of": edge["id"]},
                        "created_by": user_id,
                        "verified_by": user_id if payload.verification_status == "verified" else None,
                        "verified_at": now if payload.verification_status == "verified" else None,
                    }
                )

        self.repo.add_audit_log(
            patient_id=payload.patient_id,
            actor_id=user_id,
            action="create_edge",
            entity_id=edge["id"],
            entity_type="edge",
            updated_data=edge,
        )
        return edge

    def update_edge(self, *, user_id: str, edge_id: str, payload: GraphEdgeUpdate) -> dict[str, Any]:
        existing = self.repo.get_edge(edge_id)
        if not existing:
            raise AppError(404, "EDGE_NOT_FOUND", "Relationship not found.")
        patient_id = existing["patient_id"]
        self._require_access(user_id, patient_id)

        updates: dict[str, Any] = {}
        if payload.relationship_type is not None:
            updates["relationship_type"] = payload.relationship_type.strip().upper().replace(" ", "_")
        if payload.metadata_json is not None:
            updates["metadata_json"] = payload.metadata_json
        if payload.verification_status is not None:
            updates["verification_status"] = payload.verification_status
            if payload.verification_status == "verified":
                updates["verified_by"] = user_id
                updates["verified_at"] = _now_iso()

        updated = self.repo.update_edge(edge_id, patient_id, updates) or existing
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="update_edge",
            entity_id=edge_id,
            entity_type="edge",
            previous_data=existing,
            updated_data=updated,
        )
        return updated

    def delete_edge(self, *, user_id: str, edge_id: str) -> None:
        existing = self.repo.get_edge(edge_id)
        if not existing:
            raise AppError(404, "EDGE_NOT_FOUND", "Relationship not found.")
        patient_id = existing["patient_id"]
        self._require_owner(user_id, patient_id)
        self.repo.delete_edge(edge_id, patient_id)
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="delete_edge",
            entity_id=edge_id,
            entity_type="edge",
            previous_data=existing,
        )

    # ------------------------------------------------------------------
    # Backfill & Synchronization
    # ------------------------------------------------------------------

    def backfill_patient_graph(self, *, user_id: str, patient_id: str) -> dict[str, Any]:
        """Idempotent backfill of patient profile, family members, and memories into graph."""
        self._require_access(user_id, patient_id)
        patient = self.repo.get_patient(patient_id)
        if not patient:
            raise AppError(404, "PATIENT_NOT_FOUND", "Patient not found.")

        created_nodes = 0
        created_edges = 0

        # 1. Central Patient node
        patient_node = self.repo.find_node_by_media_ref(patient_id, patient_id, "patient")
        if not patient_node:
            patient_node = self.repo.create_node(
                {
                    "patient_id": patient_id,
                    "entity_type": "patient",
                    "name": patient["display_name"],
                    "description": f"Central profile for {patient['display_name']}",
                    "attributes_json": {"preferred_language": patient.get("preferred_language", "en")},
                    "media_reference_id": patient_id,
                    "verification_status": "verified",
                    "confidence_score": 1.0,
                    "created_by": user_id,
                    "verified_by": user_id,
                    "verified_at": _now_iso(),
                }
            )
            self._index_node_embedding(patient_node)
            created_nodes += 1

        # 2. Family members
        for fm in self.repo.list_family_members(patient_id):
            fm_node = self.repo.find_node_by_media_ref(patient_id, fm["id"], "person")
            if not fm_node:
                fm_node = self.repo.create_node(
                    {
                        "patient_id": patient_id,
                        "entity_type": "person",
                        "name": fm["preferred_name"],
                        "description": fm.get("introduction") or fm.get("relationship", ""),
                        "attributes_json": {"relationship_label": fm.get("relationship", "")},
                        "media_reference_id": fm["id"],
                        "verification_status": "verified",
                        "confidence_score": 1.0,
                        "created_by": user_id,
                        "verified_by": user_id,
                        "verified_at": _now_iso(),
                    }
                )
                self._index_node_embedding(fm_node)
                created_nodes += 1

            rel = self._map_relationship_label(fm.get("relationship", ""))
            if not self.repo.find_edge(patient_id, fm_node["id"], patient_node["id"], rel):
                self.repo.create_edge(
                    {
                        "patient_id": patient_id,
                        "source_node_id": fm_node["id"],
                        "target_node_id": patient_node["id"],
                        "relationship_type": rel,
                        "confidence_score": 1.0,
                        "verification_status": "verified",
                        "created_by": user_id,
                        "verified_by": user_id,
                        "verified_at": _now_iso(),
                    }
                )
                created_edges += 1

        # 3. Memories & media
        memories = self.repo.list_memories(patient_id)
        all_media = self.repo.list_memory_media(patient_id)
        media_by_mem: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for m in all_media:
            media_by_mem[m["memory_id"]].append(m)

        for mem in memories:
            n_c, e_c = self._sync_single_memory_nodes(
                user_id=user_id,
                patient_id=patient_id,
                patient_node=patient_node,
                memory=mem,
                media_list=media_by_mem.get(mem["id"], []),
            )
            created_nodes += n_c
            created_edges += e_c

        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="backfill_patient",
            entity_id=patient_id,
            entity_type="backfill",
            updated_data={"created_nodes": created_nodes, "created_edges": created_edges},
        )
        return {"created_nodes": created_nodes, "created_edges": created_edges}

    def _sync_single_memory_nodes(
        self,
        *,
        user_id: str | None,
        patient_id: str,
        patient_node: dict[str, Any],
        memory: dict[str, Any],
        media_list: list[dict[str, Any]],
    ) -> tuple[int, int]:
        created_nodes = 0
        created_edges = 0
        is_approved = memory.get("approval_status") == "approved"
        ver_status = "verified" if is_approved else "pending"
        now = _now_iso()

        mem_node = self.repo.find_node_by_media_ref(patient_id, memory["id"], "memory")
        if not mem_node:
            mem_node = self.repo.create_node(
                {
                    "patient_id": patient_id,
                    "entity_type": "memory",
                    "name": memory["title"],
                    "description": memory.get("caption") or (memory.get("story_text") or "")[:300],
                    "attributes_json": {
                        "category": memory.get("category"),
                        "event_date": memory.get("event_date"),
                        "language": memory.get("language", "en"),
                        "location_text": memory.get("location_text"),
                    },
                    "media_reference_id": memory["id"],
                    "verification_status": ver_status,
                    "confidence_score": 1.0,
                    "created_by": user_id,
                    "verified_by": user_id if is_approved else None,
                    "verified_at": now if is_approved else None,
                }
            )
            self.repo.add_source(
                {
                    "patient_id": patient_id,
                    "node_id": mem_node["id"],
                    "source_memory_id": memory["id"],
                    "evidence_text": memory.get("title", ""),
                    "source_type": "memory",
                }
            )
            self._index_node_embedding(mem_node, memory_id=memory["id"])
            created_nodes += 1

        if not self.repo.find_edge(patient_id, mem_node["id"], patient_node["id"], "BELONGS_TO"):
            self.repo.create_edge(
                {
                    "patient_id": patient_id,
                    "source_node_id": mem_node["id"],
                    "target_node_id": patient_node["id"],
                    "relationship_type": "BELONGS_TO",
                    "confidence_score": 1.0,
                    "verification_status": ver_status,
                    "created_by": user_id,
                }
            )
            created_edges += 1

        # Media assets
        type_map = {"image": "photograph", "video": "video", "audio": "audio"}
        for asset in media_list:
            etype = type_map.get(asset.get("media_type", ""), "photograph")
            m_node = self.repo.find_node_by_media_ref(patient_id, asset["id"], etype)
            if not m_node:
                m_node = self.repo.create_node(
                    {
                        "patient_id": patient_id,
                        "entity_type": etype,
                        "name": asset.get("original_filename") or f"{memory['title']} ({etype})",
                        "description": asset.get("alt_text") or memory.get("caption") or "",
                        "attributes_json": {"mime_type": asset.get("mime_type"), "memory_id": memory["id"]},
                        "media_reference_id": asset["id"],
                        "verification_status": ver_status,
                        "confidence_score": 1.0,
                        "created_by": user_id,
                    }
                )
                created_nodes += 1
            if not self.repo.find_edge(patient_id, m_node["id"], mem_node["id"], "PART_OF"):
                self.repo.create_edge(
                    {
                        "patient_id": patient_id,
                        "source_node_id": m_node["id"],
                        "target_node_id": mem_node["id"],
                        "relationship_type": "PART_OF",
                        "confidence_score": 1.0,
                        "verification_status": ver_status,
                        "created_by": user_id,
                    }
                )
                created_edges += 1

        # Explicit location_text -> Place node
        loc = (memory.get("location_text") or "").strip()
        if loc:
            loc_node = self.repo.find_node_by_name(patient_id, loc, "place")
            if not loc_node:
                loc_node = self.repo.create_node(
                    {
                        "patient_id": patient_id,
                        "entity_type": "place",
                        "name": loc,
                        "description": f"Location associated with {memory['title']}",
                        "verification_status": ver_status,
                        "confidence_score": 1.0,
                        "created_by": user_id,
                    }
                )
                self._index_node_embedding(loc_node)
                created_nodes += 1
            if not self.repo.find_edge(patient_id, mem_node["id"], loc_node["id"], "OCCURRED_AT"):
                self.repo.create_edge(
                    {
                        "patient_id": patient_id,
                        "source_node_id": mem_node["id"],
                        "target_node_id": loc_node["id"],
                        "relationship_type": "OCCURRED_AT",
                        "confidence_score": 1.0,
                        "verification_status": ver_status,
                        "created_by": user_id,
                    }
                )
                created_edges += 1

        # Explicit event_date -> Life Period node
        period = _infer_life_period(memory.get("event_date"), memory.get("category"), memory.get("title", ""))
        if period:
            p_node = self.repo.find_node_by_name(patient_id, period, "life_period")
            if not p_node:
                p_node = self.repo.create_node(
                    {
                        "patient_id": patient_id,
                        "entity_type": "life_period",
                        "name": period,
                        "description": f"Life period: {period}",
                        "verification_status": ver_status,
                        "confidence_score": 1.0,
                        "created_by": user_id,
                    }
                )
                created_nodes += 1
            if not self.repo.find_edge(patient_id, mem_node["id"], p_node["id"], "OCCURRED_DURING"):
                self.repo.create_edge(
                    {
                        "patient_id": patient_id,
                        "source_node_id": mem_node["id"],
                        "target_node_id": p_node["id"],
                        "relationship_type": "OCCURRED_DURING",
                        "confidence_score": 1.0,
                        "verification_status": ver_status,
                        "created_by": user_id,
                    }
                )
                created_edges += 1

        return created_nodes, created_edges

    def _map_relationship_label(self, label: str) -> str:
        low = label.lower()
        if any(w in low for w in ("spouse", "wife", "husband", "partner")):
            return "IS_SPOUSE_OF"
        if any(w in low for w in ("daughter", "son", "child")):
            return "IS_CHILD_OF"
        if any(w in low for w in ("mother", "father", "parent")):
            return "IS_PARENT_OF"
        if any(w in low for w in ("sister", "brother", "sibling")):
            return "IS_SIBLING_OF"
        if "friend" in low:
            return "IS_FRIEND_OF"
        if "caregiver" in low:
            return "IS_CAREGIVER_OF"
        return "RELATED_TO"

    def _index_node_embedding(self, node: dict[str, Any], memory_id: str | None = None) -> None:
        text = f"{node.get('entity_type', '')}: {node.get('name', '')}. {node.get('description', '')}"
        alts = node.get("alternative_names") or []
        if alts:
            text += f" Also known as: {', '.join(alts)}."
        vec, model = gemini_provider.embed_text(text)
        self.repo.upsert_embedding(
            patient_id=node["patient_id"],
            node_id=node["id"],
            memory_id=memory_id,
            embedding=vec,
            embedding_model=model,
            content_hash=_content_hash(text),
        )

    # ------------------------------------------------------------------
    # AI Entity Extraction, Linking & Duplicate Detection
    # ------------------------------------------------------------------

    def analyse_memory(
        self,
        *,
        user_id: str,
        patient_id: str,
        memory_id: str | None = None,
        backfill_all: bool = False,
    ) -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        if backfill_all:
            bf = self.backfill_patient_graph(user_id=user_id, patient_id=patient_id)
            memories = self.repo.list_memories(patient_id)
            total_sugg = 0
            for mem in memories[:20]:
                res = self._extract_for_single_memory(patient_id, mem)
                total_sugg += res["suggestions_created"]
            return {**bf, "suggestions_created": total_sugg}

        if not memory_id:
            raise AppError(400, "MISSING_MEMORY_ID", "Provide memory_id or backfill_all=true.")
        mem = self.repo.get_memory(patient_id, memory_id)
        if not mem:
            raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found.")
        return self._extract_for_single_memory(patient_id, mem)

    def _extract_for_single_memory(self, patient_id: str, memory: dict[str, Any]) -> dict[str, Any]:
        existing_nodes = self.repo.list_nodes(patient_id, limit=200)
        existing_names = [n["name"] for n in existing_nodes]
        extraction, model_used = graph_extractor_agent.extract(
            memory=memory,
            existing_entity_names=existing_names,
        )

        created_suggestions = 0
        for ent in extraction.entities:
            # Skip if already exists with same name & type
            if any(
                n["name"].strip().lower() == ent.name.strip().lower()
                and n["entity_type"] == ent.entity_type
                for n in existing_nodes
            ):
                continue
            self.repo.create_suggestion(
                {
                    "patient_id": patient_id,
                    "source_memory_id": memory["id"],
                    "suggestion_type": "entity",
                    "suggested_payload": ent.model_dump(),
                    "evidence_json": {
                        "memory_id": memory["id"],
                        "memory_title": memory.get("title"),
                        "evidence_text": ent.evidence_text,
                        "model": model_used,
                    },
                    "confidence_score": ent.confidence_score,
                    "status": "pending",
                }
            )
            created_suggestions += 1

        for rel in extraction.relationships:
            self.repo.create_suggestion(
                {
                    "patient_id": patient_id,
                    "source_memory_id": memory["id"],
                    "suggestion_type": "relationship",
                    "suggested_payload": rel.model_dump(),
                    "evidence_json": {
                        "memory_id": memory["id"],
                        "memory_title": memory.get("title"),
                        "evidence_text": rel.evidence_text,
                        "model": model_used,
                    },
                    "confidence_score": rel.confidence_score,
                    "status": "pending",
                }
            )
            created_suggestions += 1

        for prompt in extraction.missing_info_prompts[:2]:
            self.repo.create_suggestion(
                {
                    "patient_id": patient_id,
                    "source_memory_id": memory["id"],
                    "suggestion_type": "missing_info",
                    "suggested_payload": {"question": prompt, "memory_title": memory.get("title")},
                    "evidence_json": {"memory_id": memory["id"]},
                    "confidence_score": 0.9,
                    "status": "pending",
                }
            )
            created_suggestions += 1

        return {"memory_id": memory["id"], "suggestions_created": created_suggestions, "model": model_used}

    def suggest_connections(
        self,
        *,
        user_id: str,
        patient_id: str,
        memory_id: str | None = None,
    ) -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        nodes = self.repo.list_nodes(patient_id, limit=500)
        edges = self.repo.list_edges(patient_id, limit=1000)
        existing_pairs = {(e["source_node_id"], e["target_node_id"]) for e in edges} | {
            (e["target_node_id"], e["source_node_id"]) for e in edges
        }

        mem_nodes = [
            n for n in nodes
            if n["entity_type"] == "memory" and (not memory_id or n.get("media_reference_id") == memory_id)
        ]
        other_nodes = [n for n in nodes if n["entity_type"] in {"person", "place", "event", "hobby", "music", "food", "pet"}]

        created = 0
        for mn in mem_nodes:
            m_text = f"{mn.get('name', '')} {mn.get('description', '')}".lower()
            for on in other_nodes:
                if (mn["id"], on["id"]) in existing_pairs:
                    continue
                names_to_check = [on["name"], *(on.get("alternative_names") or [])]
                matched_name = next((nm for nm in names_to_check if nm and nm.lower() in m_text), None)
                if matched_name:
                    rel_type = "OCCURRED_AT" if on["entity_type"] == "place" else (
                        "ATTENDED_EVENT" if on["entity_type"] == "event" else "RELATED_TO"
                    )
                    self.repo.create_suggestion(
                        {
                            "patient_id": patient_id,
                            "source_memory_id": mn.get("media_reference_id"),
                            "suggestion_type": "relationship",
                            "suggested_payload": {
                                "source_node_id": mn["id"],
                                "source_name": mn["name"],
                                "target_node_id": on["id"],
                                "target_name": on["name"],
                                "relationship_type": rel_type,
                            },
                            "evidence_json": {"matched_term": matched_name, "reason": "Name match in memory text"},
                            "confidence_score": 0.78,
                            "status": "pending",
                        }
                    )
                    existing_pairs.add((mn["id"], on["id"]))
                    created += 1

        return {"connections_suggested": created}

    def detect_duplicates(self, *, user_id: str, patient_id: str) -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        nodes = [
            n for n in self.repo.list_nodes(patient_id, limit=500)
            if n.get("verification_status") not in {"rejected", "archived"}
        ]
        by_type: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for n in nodes:
            by_type[n["entity_type"]].append(n)

        created = 0
        for etype, group in by_type.items():
            if etype in {"patient", "photograph", "video", "audio"}:
                continue
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    a, b = group[i], group[j]
                    na, nb = a["name"].strip().lower(), b["name"].strip().lower()
                    ratio = SequenceMatcher(None, na, nb).ratio()
                    is_prefix = len(na) >= 3 and len(nb) >= 3 and (na.startswith(nb[:3]) or nb.startswith(na[:3]))
                    if ratio >= 0.72 or (is_prefix and ratio >= 0.5):
                        self.repo.create_suggestion(
                            {
                                "patient_id": patient_id,
                                "suggestion_type": "duplicate",
                                "suggested_payload": {
                                    "primary_node_id": a["id"],
                                    "primary_name": a["name"],
                                    "duplicate_node_id": b["id"],
                                    "duplicate_name": b["name"],
                                    "entity_type": etype,
                                },
                                "evidence_json": {"similarity": round(ratio, 3)},
                                "confidence_score": round(min(0.98, ratio), 3),
                                "status": "pending",
                            }
                        )
                        created += 1
        return {"duplicate_candidates_found": created}

    # ------------------------------------------------------------------
    # Verification Centre
    # ------------------------------------------------------------------

    def list_suggestions(
        self,
        *,
        user_id: str,
        patient_id: str,
        status: str | None = None,
        suggestion_type: str | None = None,
    ) -> list[dict[str, Any]]:
        self._require_access(user_id, patient_id)
        return self.repo.list_suggestions(patient_id, status=status, suggestion_type=suggestion_type)

    def approve_suggestion(self, *, user_id: str, suggestion_id: str, patient_id: str, note: str = "") -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        sugg = self.repo.get_suggestion(suggestion_id)
        if not sugg or sugg["patient_id"] != patient_id:
            raise AppError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found.")

        payload = sugg.get("suggested_payload") or {}
        stype = sugg["suggestion_type"]
        now = _now_iso()

        if stype == "entity" and payload.get("name"):
            existing = self.repo.find_node_by_name(patient_id, payload["name"], payload.get("entity_type"))
            if existing:
                self.repo.update_node(
                    existing["id"],
                    patient_id,
                    {"verification_status": "verified", "verified_by": user_id, "verified_at": now},
                )
            else:
                self.create_node(
                    user_id=user_id,
                    payload=GraphNodeCreate(
                        patient_id=patient_id,
                        entity_type=payload.get("entity_type", "object"),
                        name=payload["name"],
                        description=payload.get("description", ""),
                        attributes_json=payload.get("attributes_json") or {},
                        verification_status="verified",
                        confidence_score=float(sugg.get("confidence_score", 0.8)),
                        source_memory_id=sugg.get("source_memory_id"),
                        evidence_text=payload.get("evidence_text", ""),
                    ),
                )
        elif stype == "relationship":
            src_id = payload.get("source_node_id")
            tgt_id = payload.get("target_node_id")
            if not src_id and payload.get("source_name"):
                n = self.repo.find_node_by_name(patient_id, payload["source_name"])
                src_id = n["id"] if n else None
            if not tgt_id and payload.get("target_name"):
                n = self.repo.find_node_by_name(patient_id, payload["target_name"])
                tgt_id = n["id"] if n else None
            if src_id and tgt_id and src_id != tgt_id:
                self.create_edge(
                    user_id=user_id,
                    payload=GraphEdgeCreate(
                        patient_id=patient_id,
                        source_node_id=src_id,
                        target_node_id=tgt_id,
                        relationship_type=payload.get("relationship_type", "RELATED_TO"),
                        confidence_score=float(sugg.get("confidence_score", 0.8)),
                        verification_status="verified",
                        source_memory_id=sugg.get("source_memory_id"),
                    ),
                )
        elif stype == "duplicate" and payload.get("primary_node_id") and payload.get("duplicate_node_id"):
            self.merge_nodes(
                user_id=user_id,
                payload=GraphNodeMergeRequest(
                    patient_id=patient_id,
                    primary_node_id=payload["primary_node_id"],
                    duplicate_node_id=payload["duplicate_node_id"],
                    note=note or "Approved duplicate merge",
                ),
            )

        updated = self.repo.update_suggestion(
            suggestion_id,
            {"status": "verified", "reviewed_by": user_id, "reviewed_at": now},
        )
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="approve_suggestion",
            entity_id=suggestion_id,
            entity_type="suggestion",
            updated_data={"note": note},
        )
        return updated or sugg

    def edit_and_approve_suggestion(
        self,
        *,
        user_id: str,
        suggestion_id: str,
        req: Any,
    ) -> dict[str, Any]:
        self._require_access(user_id, req.patient_id)
        sugg = self.repo.get_suggestion(suggestion_id)
        if not sugg or sugg["patient_id"] != req.patient_id:
            raise AppError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found.")
        merged_payload = {**(sugg.get("suggested_payload") or {}), **(req.updated_payload or {})}
        self.repo.update_suggestion(suggestion_id, {"suggested_payload": merged_payload})
        return self.approve_suggestion(
            user_id=user_id,
            suggestion_id=suggestion_id,
            patient_id=req.patient_id,
            note=req.note,
        )

    def reject_suggestion(self, *, user_id: str, suggestion_id: str, patient_id: str, note: str = "") -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        sugg = self.repo.get_suggestion(suggestion_id)
        if not sugg or sugg["patient_id"] != patient_id:
            raise AppError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found.")
        updated = self.repo.update_suggestion(
            suggestion_id,
            {"status": "rejected", "reviewed_by": user_id, "reviewed_at": _now_iso()},
        )
        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action="reject_suggestion",
            entity_id=suggestion_id,
            entity_type="suggestion",
            updated_data={"note": note},
        )
        return updated or sugg

    def bulk_approve_suggestions(self, *, user_id: str, req: BulkSuggestionApproveRequest) -> dict[str, Any]:
        self._require_access(user_id, req.patient_id)
        approved_ids: list[str] = []
        for sid in req.suggestion_ids:
            try:
                self.approve_suggestion(user_id=user_id, suggestion_id=sid, patient_id=req.patient_id, note=req.note)
                approved_ids.append(sid)
            except Exception:
                continue
        return {"approved_count": len(approved_ids), "approved_ids": approved_ids}

    # ------------------------------------------------------------------
    # Hybrid Smart Search & Voice Context Retrieval
    # ------------------------------------------------------------------

    def search_graph(self, *, user_id: str, req: GraphSearchRequest) -> dict[str, Any]:
        self._require_access(user_id, req.patient_id)
        nodes = self.repo.list_nodes(
            req.patient_id,
            entity_types=req.entity_types or None,
            verification_status=req.verification_status,
            limit=500,
        )
        edges = self.repo.list_edges(req.patient_id, limit=1000)

        # Semantic matches
        semantic_scores: dict[str, float] = {}
        if req.query.strip():
            q_vec, _ = gemini_provider.embed_text(req.query)
            for match in self.repo.match_embeddings(req.patient_id, q_vec, match_count=25):
                if match.get("node_id"):
                    semantic_scores[str(match["node_id"])] = float(match.get("similarity", 0.0))

        # Neighborhood filter if person/place/event anchor specified
        anchor_ids = [x for x in (req.person_node_id, req.place_node_id, req.event_node_id) if x]
        allowed_by_anchor: set[str] | None = None
        if anchor_ids:
            allowed_by_anchor = set()
            for aid in anchor_ids:
                allowed_by_anchor |= self._bfs_neighborhood(aid, edges, max_depth=2)

        q_low = req.query.strip().lower()
        scored: list[tuple[float, dict[str, Any]]] = []
        for n in nodes:
            if allowed_by_anchor is not None and n["id"] not in allowed_by_anchor:
                continue
            attrs = n.get("attributes_json") or {}
            if req.language and attrs.get("language") and attrs.get("language") != req.language:
                continue
            if req.date_from and attrs.get("event_date") and str(attrs["event_date"]) < req.date_from:
                continue
            if req.date_to and attrs.get("event_date") and str(attrs["event_date"]) > req.date_to:
                continue

            kw_score = 0.0
            if q_low:
                haystack = " ".join(
                    [n.get("name", ""), n.get("description", ""), *(n.get("alternative_names") or [])]
                ).lower()
                if q_low in haystack:
                    kw_score = 1.0
                else:
                    tokens = [t for t in q_low.split() if len(t) >= 2]
                    hits = sum(1 for t in tokens if t in haystack)
                    kw_score = hits / max(1, len(tokens))
            else:
                kw_score = 0.5

            sem_score = semantic_scores.get(n["id"], 0.0)
            total = kw_score * 0.65 + sem_score * 0.35
            if not q_low or total > 0.15:
                scored.append((total, n))

        scored.sort(key=lambda x: x[0], reverse=True)
        top_nodes = [n for _, n in scored[: req.limit]]
        top_ids = {n["id"] for n in top_nodes}
        related_edges = [e for e in edges if e["source_node_id"] in top_ids or e["target_node_id"] in top_ids]

        return {
            "query": req.query,
            "nodes": top_nodes,
            "edges": related_edges[:200],
            "total": len(top_nodes),
        }

    def patient_evidence_graph(
        self, patient_id: str, *, collection_id: str | None = None,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """Project only verified facts with explicit, current, same-patient textual evidence."""
        nodes = self.repo.list_nodes(patient_id, verification_status="verified", limit=400)
        edges = self.repo.list_edges(patient_id, verification_status="verified", limit=800)
        if not nodes or collection_id:
            # Graph provenance currently has no collection-aware projection.
            return [], []
        memories = {
            m["id"]: m for m in self.repo.list_memories(patient_id, approved_only=True)
            if m.get("patient_id") == patient_id and m.get("approval_status") == "approved"
        }

        def normalize(text: str | None) -> str:
            return " ".join((text or "").casefold().split())

        node_evidence: dict[str, set[str]] = defaultdict(set)
        edge_evidence: dict[str, set[str]] = defaultdict(set)
        for source in self.repo.list_patient_memory_sources(patient_id):
            memory = memories.get(source.get("source_memory_id"))
            if not memory or source.get("patient_id") != patient_id:
                continue
            excerpt = normalize(source.get("evidence_text"))
            current_text = {
                normalize(memory.get(field))
                for field in ("title", "caption", "story_text", "people_notes", "location_text", "group_caption")
            }
            if not excerpt or excerpt not in current_text:
                continue
            if source.get("node_id") and not source.get("edge_id"):
                node_evidence[source["node_id"]].add(excerpt)
            if source.get("edge_id") and not source.get("node_id"):
                edge_evidence[source["edge_id"]].add(excerpt)

        supported_nodes = []
        for node in nodes:
            if node.get("patient_id") != patient_id or node.get("verification_status") != "verified":
                continue
            if node["entity_type"] == "memory" and node.get("media_reference_id") not in memories:
                continue
            evidence = node_evidence[node["id"]]
            name = normalize(node["name"])
            description = normalize(node.get("description"))
            if not name or name not in evidence:
                continue
            supported_nodes.append({
                "id": node["id"], "entity_type": node["entity_type"], "name": node["name"],
                "description": (node.get("description") or "") if description in evidence else "",
                "media_reference_id": node.get("media_reference_id") if node["entity_type"] == "memory" else None,
            })

        # Multiple distinct descriptions for the same label are ambiguous.
        descriptions: dict[tuple[str, str], set[str]] = defaultdict(set)
        for node in supported_nodes:
            if node["description"]:
                descriptions[(node["entity_type"], normalize(node["name"]))].add(normalize(node["description"]))
        supported_nodes = [
            n for n in supported_nodes if len(descriptions[(n["entity_type"], normalize(n["name"]))]) < 2
        ]
        by_id = {n["id"]: n for n in supported_nodes}
        supported_edges = []
        for edge in edges:
            source = by_id.get(edge["source_node_id"])
            target = by_id.get(edge["target_node_id"])
            if (not source or not target or edge.get("patient_id") != patient_id
                    or edge.get("verification_status") != "verified"):
                continue
            fact = normalize(f"{source['name']} {edge['relationship_type']} {target['name']}")
            if fact in edge_evidence[edge["id"]]:
                supported_edges.append({
                    key: edge[key] for key in ("id", "source_node_id", "target_node_id", "relationship_type")
                })
        return supported_nodes, supported_edges

    def retrieve_verified_context(
        self,
        *,
        patient_id: str,
        query: str,
        max_items: int = 8,
    ) -> dict[str, Any]:
        """Strictly retrieves ONLY caregiver-verified entities & relationships for patient-facing AI."""
        verified_nodes, verified_edges = self.patient_evidence_graph(patient_id)

        q_tokens = [token for token in query.casefold().split() if len(token) >= 2]
        scored: list[tuple[float, dict[str, Any]]] = []
        for n in verified_nodes:
            haystack = " ".join(
                [n.get("name", ""), n.get("description", ""), *(n.get("alternative_names") or [])]
            ).lower()
            kw = sum(1 for t in q_tokens if t in haystack) / max(1, len(q_tokens))
            score = kw
            if score > 0.1 or n["entity_type"] == "patient":
                scored.append((score, n))

        scored.sort(key=lambda x: x[0], reverse=True)
        selected = [n for _, n in scored[:max_items]]
        selected_ids = {n["id"] for n in selected}

        # Expand 1-hop verified relationships
        node_by_id = {n["id"]: n for n in verified_nodes}
        rel_lines: list[str] = []
        memory_ids: list[str] = []
        for n in selected:
            if n["entity_type"] == "memory" and n.get("media_reference_id"):
                memory_ids.append(n["media_reference_id"])

        selected_edges = [
            e for e in verified_edges
            if e["source_node_id"] in selected_ids or e["target_node_id"] in selected_ids
        ]
        for e in selected_edges[:16]:
            s = node_by_id.get(e["source_node_id"])
            t = node_by_id.get(e["target_node_id"])
            if s and t:
                rel_lines.append(f"{s['name']} ({s['entity_type']}) -[{e['relationship_type']}]-> {t['name']} ({t['entity_type']})")
                if s["entity_type"] == "memory" and s.get("media_reference_id"):
                    memory_ids.append(s["media_reference_id"])
                if t["entity_type"] == "memory" and t.get("media_reference_id"):
                    memory_ids.append(t["media_reference_id"])

        entity_lines = [
            f"- {n['name']} [{n['entity_type']}]: {n.get('description') or 'Verified entity'}"
            for n in selected
        ]
        context_text = "\n".join(entity_lines + (["Verified connections:"] + rel_lines if rel_lines else []))
        return {
            "entities": selected,
            "relationships": selected_edges[:16],
            "memory_ids": list(dict.fromkeys(memory_ids)),
            "context_text": context_text,
        }

    # ------------------------------------------------------------------
    # Analytics, Communities, Life Timeline & Export
    # ------------------------------------------------------------------

    def get_graph_summary(self, *, user_id: str, patient_id: str) -> dict[str, Any]:
        self._require_access(user_id, patient_id)
        nodes = self.repo.list_nodes(patient_id, limit=1000)
        edges = self.repo.list_edges(patient_id, limit=2000)
        suggestions = self.repo.list_suggestions(patient_id, status="pending", limit=200)
        memories = self.repo.list_memories(patient_id)

        degree_map: dict[str, int] = defaultdict(int)
        verified_edges = [e for e in edges if e.get("verification_status") == "verified"]
        for e in verified_edges:
            degree_map[e["source_node_id"]] += 1
            degree_map[e["target_node_id"]] += 1

        mem_nodes = [n for n in nodes if n["entity_type"] == "memory"]
        people_nodes = [n for n in nodes if n["entity_type"] == "person"]
        place_nodes = [n for n in nodes if n["entity_type"] == "place"]
        event_nodes = [n for n in nodes if n["entity_type"] == "event"]
        verified_nodes = [n for n in nodes if n.get("verification_status") == "verified"]

        # Non-clinical data organisation coverage metrics
        total_memories = len(memories) or len(mem_nodes)
        mem_with_date = sum(1 for m in memories if m.get("event_date"))

        # Check which memory nodes have >= 1 verified connection beyond just BELONGS_TO patient
        people_ids = {n["id"] for n in people_nodes}
        event_ids = {n["id"] for n in event_nodes}
        connected_mem_ids: set[str] = set()
        linked_people_mem_ids: set[str] = set()
        linked_event_mem_ids: set[str] = set()

        for e in verified_edges:
            s, t = e["source_node_id"], e["target_node_id"]
            if e["relationship_type"] != "BELONGS_TO":
                connected_mem_ids.add(s)
                connected_mem_ids.add(t)
            if s in people_ids or t in people_ids:
                linked_people_mem_ids.add(s)
                linked_people_mem_ids.add(t)
            if s in event_ids or t in event_ids:
                linked_event_mem_ids.add(s)
                linked_event_mem_ids.add(t)

        mem_node_ids = {n["id"] for n in mem_nodes}
        connected_count = len(mem_node_ids & connected_mem_ids)
        isolated_count = max(0, len(mem_node_ids) - connected_count)

        denom = max(1, len(mem_node_ids))
        top_connected = sorted(
            [
                {"id": n["id"], "name": n["name"], "entity_type": n["entity_type"], "connections": degree_map.get(n["id"], 0)}
                for n in nodes
                if n["entity_type"] != "patient"
            ],
            key=lambda x: x["connections"],
            reverse=True,
        )[:6]

        return {
            "patient_id": patient_id,
            "counts": {
                "total_memories": total_memories,
                "total_people": len(people_nodes),
                "total_relationships": len(edges),
                "total_places": len(place_nodes),
                "total_events": len(event_nodes),
                "verified_entities": len(verified_nodes),
                "pending_suggestions": len(suggestions),
                "unconnected_memories": isolated_count,
                "duplicate_candidates": sum(1 for s in suggestions if s.get("suggestion_type") == "duplicate"),
            },
            "coverage": {
                "pct_connected_memories": round((connected_count / denom) * 100, 1) if mem_node_ids else 0.0,
                "pct_with_known_date": round((mem_with_date / max(1, len(memories))) * 100, 1) if memories else 0.0,
                "pct_linked_to_people": round((len(mem_node_ids & linked_people_mem_ids) / denom) * 100, 1) if mem_node_ids else 0.0,
                "pct_linked_to_events": round((len(mem_node_ids & linked_event_mem_ids) / denom) * 100, 1) if mem_node_ids else 0.0,
                "isolated_memories": isolated_count,
            },
            "highly_connected_entities": top_connected,
            "recent_memories": memories[:5],
        }

    def get_communities(self, *, user_id: str, patient_id: str) -> dict[str, Any]:
        """Group closely related nodes into suggested clusters using connected components."""
        self._require_access(user_id, patient_id)
        nodes = [n for n in self.repo.list_nodes(patient_id, limit=500) if n["entity_type"] != "patient"]
        edges = self.repo.list_edges(patient_id, limit=1000)

        node_by_id = {n["id"]: n for n in nodes}
        adj: dict[str, list[str]] = defaultdict(list)
        for e in edges:
            if e["source_node_id"] in node_by_id and e["target_node_id"] in node_by_id:
                adj[e["source_node_id"]].append(e["target_node_id"])
                adj[e["target_node_id"]].append(e["source_node_id"])

        visited: set[str] = set()
        clusters: list[dict[str, Any]] = []
        for n in nodes:
            if n["id"] in visited:
                continue
            comp: list[dict[str, Any]] = []
            q = deque([n["id"]])
            visited.add(n["id"])
            while q:
                curr = q.popleft()
                comp.append(node_by_id[curr])
                for nxt in adj.get(curr, []):
                    if nxt not in visited:
                        visited.add(nxt)
                        q.append(nxt)

            if len(comp) >= 2:
                anchor = next((c for c in comp if c["entity_type"] in {"life_period", "event", "place", "person"}), comp[0])
                clusters.append(
                    {
                        "cluster_id": f"cluster-{anchor['id'][:8]}",
                        "suggested_name": f"{anchor['name']} Memories",
                        "is_ai_suggestion": True,
                        "node_count": len(comp),
                        "node_ids": [c["id"] for c in comp],
                        "nodes": comp[:12],
                    }
                )

        clusters.sort(key=lambda c: c["node_count"], reverse=True)
        return {"patient_id": patient_id, "communities": clusters}

    def get_life_timeline(self, *, user_id: str, patient_id: str) -> dict[str, Any]:
        """Chronological timeline from verified graph & memory data, keeping undated memories separate."""
        self._require_access(user_id, patient_id)
        memories = self.repo.list_memories(patient_id)
        nodes = self.repo.list_nodes(patient_id, verification_status="verified", limit=500)
        edges = self.repo.list_edges(patient_id, verification_status="verified", limit=1000)

        node_by_id = {n["id"]: n for n in nodes}
        mem_node_by_mem_id = {
            n["media_reference_id"]: n for n in nodes
            if n["entity_type"] == "memory" and n.get("media_reference_id")
        }

        periods: dict[str, list[dict[str, Any]]] = {p: [] for p in LIFE_PERIODS}
        undated: list[dict[str, Any]] = []

        for mem in memories:
            m_node = mem_node_by_mem_id.get(mem["id"])
            people: list[str] = []
            places: list[str] = []
            if m_node:
                for e in edges:
                    other_id = None
                    if e["source_node_id"] == m_node["id"]:
                        other_id = e["target_node_id"]
                    elif e["target_node_id"] == m_node["id"]:
                        other_id = e["source_node_id"]
                    if other_id and other_id in node_by_id:
                        on = node_by_id[other_id]
                        if on["entity_type"] == "person":
                            people.append(on["name"])
                        elif on["entity_type"] == "place":
                            places.append(on["name"])

            if mem.get("location_text") and mem["location_text"] not in places:
                places.append(mem["location_text"])

            card = {
                "memory_id": mem["id"],
                "node_id": m_node["id"] if m_node else None,
                "title": mem["title"],
                "description": mem.get("caption") or (mem.get("story_text") or "")[:240],
                "event_date": mem.get("event_date"),
                "date_precision": "exact" if mem.get("event_date") else "undated",
                "category": mem.get("category"),
                "approval_status": mem.get("approval_status"),
                "people": list(dict.fromkeys(people)),
                "places": list(dict.fromkeys(places)),
            }

            if not mem.get("event_date"):
                undated.append(card)
            else:
                period = _infer_life_period(mem.get("event_date"), mem.get("category"), mem.get("title", "")) or "Family life"
                periods.setdefault(period, []).append(card)

        for p_list in periods.values():
            p_list.sort(key=lambda x: str(x.get("event_date") or ""))

        return {
            "patient_id": patient_id,
            "periods": [{"period": k, "items": v} for k, v in periods.items() if v],
            "undated_memories": undated,
        }

    def export_graph(
        self,
        *,
        user_id: str,
        patient_id: str,
        fmt: str = "json",
    ) -> tuple[str, str, str]:
        """Export patient's knowledge graph in json, csv, graphml, or timeline format."""
        self._require_access(user_id, patient_id)
        nodes = self.repo.list_nodes(patient_id, limit=2000)
        edges = self.repo.list_edges(patient_id, limit=5000)

        self.repo.add_audit_log(
            patient_id=patient_id,
            actor_id=user_id,
            action=f"export_{fmt}",
            entity_id=patient_id,
            entity_type="export",
            updated_data={"format": fmt, "node_count": len(nodes), "edge_count": len(edges)},
        )

        if fmt == "csv":
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow(["record_kind", "id", "type", "name_or_rel", "source_id", "target_id", "verification_status", "description"])
            for n in nodes:
                writer.writerow(["node", n["id"], n["entity_type"], n["name"], "", "", n["verification_status"], n.get("description", "")])
            for e in edges:
                writer.writerow(["edge", e["id"], e["relationship_type"], e["relationship_type"], e["source_node_id"], e["target_node_id"], e["verification_status"], ""])
            return buf.getvalue(), "text/csv", f"memora-graph-{patient_id[:8]}.csv"

        if fmt == "graphml":
            root = ET.Element("graphml", xmlns="http://graphml.graphdrawing.org/xmlns")
            graph_el = ET.SubElement(root, "graph", id="MemoraMemoryGraph", edgedefault="directed")
            for n in nodes:
                n_el = ET.SubElement(graph_el, "node", id=n["id"])
                d1 = ET.SubElement(n_el, "data", key="label")
                d1.text = n["name"]
                d2 = ET.SubElement(n_el, "data", key="type")
                d2.text = n["entity_type"]
            for e in edges:
                e_el = ET.SubElement(graph_el, "edge", id=e["id"], source=e["source_node_id"], target=e["target_node_id"])
                d1 = ET.SubElement(e_el, "data", key="relationship")
                d1.text = e["relationship_type"]
            return ET.tostring(root, encoding="unicode"), "application/graphml+xml", f"memora-graph-{patient_id[:8]}.graphml"

        import json

        if fmt == "timeline":
            tl = self.get_life_timeline(user_id=user_id, patient_id=patient_id)
            return json.dumps(tl, indent=2, default=str), "application/json", f"memora-timeline-{patient_id[:8]}.json"

        return (
            json.dumps({"patient_id": patient_id, "nodes": nodes, "edges": edges}, indent=2, default=str),
            "application/json",
            f"memora-graph-{patient_id[:8]}.json",
        )

    # ------------------------------------------------------------------
    # Memory Lifecycle Sync Hooks
    # ------------------------------------------------------------------

    def on_memory_created(self, *, user_id: str, patient_id: str, memory: dict[str, Any]) -> None:
        try:
            patient = self.repo.get_patient(patient_id)
            if not patient:
                return
            patient_node = self.repo.find_node_by_media_ref(patient_id, patient_id, "patient")
            if not patient_node:
                self.backfill_patient_graph(user_id=user_id, patient_id=patient_id)
            else:
                self._sync_single_memory_nodes(
                    user_id=user_id,
                    patient_id=patient_id,
                    patient_node=patient_node,
                    memory=memory,
                    media_list=[],
                )
            self._extract_for_single_memory(patient_id, memory)
        except Exception as exc:
            logger.warning("Graph sync on_memory_created failed (%s)", type(exc).__name__)

    def on_memory_updated(self, *, user_id: str, patient_id: str, memory: dict[str, Any]) -> None:
        try:
            mem_node = self.repo.find_node_by_media_ref(patient_id, memory["id"], "memory")
            if mem_node:
                is_approved = memory.get("approval_status") == "approved"
                updated = self.repo.update_node(
                    mem_node["id"],
                    patient_id,
                    {
                        "name": memory["title"],
                        "description": memory.get("caption") or (memory.get("story_text") or "")[:300],
                        "verification_status": "verified" if is_approved else "pending",
                        "attributes_json": {
                            "category": memory.get("category"),
                            "event_date": memory.get("event_date"),
                            "language": memory.get("language", "en"),
                            "location_text": memory.get("location_text"),
                        },
                    },
                )
                if updated:
                    self._index_node_embedding(updated, memory_id=memory["id"])
        except Exception as exc:
            logger.warning("Graph sync on_memory_updated failed (%s)", type(exc).__name__)

    def on_memory_deleted(self, *, user_id: str, patient_id: str, memory_id: str) -> None:
        try:
            self.repo.delete_pending_suggestions_for_memory(patient_id, memory_id)
            self.repo.delete_embeddings_for_memory(patient_id, memory_id)
            self.repo.delete_sources_for_memory(patient_id, memory_id)
            mem_node = self.repo.find_node_by_media_ref(patient_id, memory_id, "memory")
            if mem_node:
                self.repo.delete_node(mem_node["id"], patient_id)
            self.repo.add_audit_log(
                patient_id=patient_id,
                actor_id=user_id,
                action="sync_memory_deleted",
                entity_id=memory_id,
                entity_type="sync",
            )
        except Exception as exc:
            logger.warning("Graph sync on_memory_deleted failed (%s)", type(exc).__name__)
