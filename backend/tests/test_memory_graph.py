from __future__ import annotations

from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user, get_patient_repository
from app.api.v1.memory_graph import get_memory_graph_service
from app.core.security import AuthenticatedUser
from app.main import app
from app.schemas.memory_graph import (
    GraphEdgeCreate,
    GraphNodeCreate,
    GraphNodeMergeRequest,
    GraphSearchRequest,
)
from app.services.memory_graph_service import MemoryGraphService


class FakePatientRepo:
    def __init__(self, access_map: dict[tuple[str, str], dict[str, Any]]) -> None:
        self.access_map = access_map

    def get_active_access(self, user_id: str, patient_id: str) -> dict[str, Any] | None:
        return self.access_map.get((user_id, patient_id))


class InMemoryGraphRepo:
    def __init__(self) -> None:
        self.nodes: dict[str, dict[str, Any]] = {}
        self.edges: dict[str, dict[str, Any]] = {}
        self.sources: list[dict[str, Any]] = []
        self.suggestions: dict[str, dict[str, Any]] = {}
        self.embeddings: list[dict[str, Any]] = []
        self.audit_logs: list[dict[str, Any]] = []
        self.patients: dict[str, dict[str, Any]] = {
            "patient-1": {"id": "patient-1", "display_name": "Lakshmi", "preferred_language": "te"},
            "patient-2": {"id": "patient-2", "display_name": "Ramesh", "preferred_language": "en"},
        }
        self.memories: list[dict[str, Any]] = [
            {
                "id": "mem-1",
                "patient_id": "patient-1",
                "title": "Our Wedding Day",
                "caption": "Wedding in Vijayawada",
                "story_text": "We got married in Vijayawada with family.",
                "category": "Celebration",
                "event_date": "1985-05-12",
                "location_text": "Vijayawada",
                "people_notes": "Suresh",
                "language": "en",
                "approval_status": "approved",
            },
            {
                "id": "mem-2",
                "patient_id": "patient-1",
                "title": "Garden Tea",
                "caption": "Morning tea",
                "story_text": "",
                "category": "Daily life",
                "event_date": None,
                "location_text": None,
                "people_notes": None,
                "language": "en",
                "approval_status": "pending_review",
            },
        ]
        self.family_members: list[dict[str, Any]] = [
            {
                "id": "fam-1",
                "patient_id": "patient-1",
                "preferred_name": "Suresh",
                "relationship": "Spouse",
                "introduction": "Husband of Lakshmi",
            }
        ]

    def list_nodes(self, patient_id: str, *, entity_types=None, verification_status=None, limit=500):
        out = [n for n in self.nodes.values() if n["patient_id"] == patient_id]
        if entity_types:
            out = [n for n in out if n["entity_type"] in entity_types]
        if verification_status:
            out = [n for n in out if n["verification_status"] == verification_status]
        return [dict(n) for n in out[:limit]]

    def get_node(self, node_id: str, patient_id: str | None = None):
        n = self.nodes.get(node_id)
        if not n or (patient_id and n["patient_id"] != patient_id):
            return None
        return dict(n)

    def find_node_by_media_ref(self, patient_id: str, media_reference_id: str, entity_type=None):
        for n in self.nodes.values():
            if n["patient_id"] == patient_id and n.get("media_reference_id") == media_reference_id:
                if not entity_type or n["entity_type"] == entity_type:
                    return dict(n)
        return None

    def find_node_by_name(self, patient_id: str, name: str, entity_type=None):
        for n in self.nodes.values():
            if n["patient_id"] == patient_id and n["name"].strip().lower() == name.strip().lower():
                if not entity_type or n["entity_type"] == entity_type:
                    return dict(n)
        return None

    def create_node(self, payload: dict[str, Any]):
        nid = str(uuid4())
        row = {"id": nid, "alternative_names": [], "attributes_json": {}, **payload}
        self.nodes[nid] = row
        return dict(row)

    def update_node(self, node_id: str, patient_id: str, updates: dict[str, Any]):
        n = self.nodes.get(node_id)
        if not n or n["patient_id"] != patient_id:
            return None
        n.update(updates)
        return dict(n)

    def delete_node(self, node_id: str, patient_id: str):
        n = self.nodes.get(node_id)
        if n and n["patient_id"] == patient_id:
            del self.nodes[node_id]
            self.edges = {
                eid: e for eid, e in self.edges.items()
                if e["source_node_id"] != node_id and e["target_node_id"] != node_id
            }

    def list_edges(self, patient_id: str, *, verification_status=None, limit=1000):
        out = [e for e in self.edges.values() if e["patient_id"] == patient_id]
        if verification_status:
            out = [e for e in out if e["verification_status"] == verification_status]
        return [dict(e) for e in out[:limit]]

    def get_edge(self, edge_id: str, patient_id: str | None = None):
        e = self.edges.get(edge_id)
        if not e or (patient_id and e["patient_id"] != patient_id):
            return None
        return dict(e)

    def find_edge(self, patient_id: str, source_node_id: str, target_node_id: str, relationship_type: str):
        for e in self.edges.values():
            if (
                e["patient_id"] == patient_id
                and e["source_node_id"] == source_node_id
                and e["target_node_id"] == target_node_id
                and e["relationship_type"] == relationship_type
            ):
                return dict(e)
        return None

    def create_edge(self, payload: dict[str, Any]):
        eid = str(uuid4())
        row = {"id": eid, "metadata_json": {}, **payload}
        self.edges[eid] = row
        return dict(row)

    def update_edge(self, edge_id: str, patient_id: str, updates: dict[str, Any]):
        e = self.edges.get(edge_id)
        if not e or e["patient_id"] != patient_id:
            return None
        e.update(updates)
        return dict(e)

    def delete_edge(self, edge_id: str, patient_id: str):
        e = self.edges.get(edge_id)
        if e and e["patient_id"] == patient_id:
            del self.edges[edge_id]

    def list_edges_for_node(self, patient_id: str, node_id: str):
        return [
            dict(e) for e in self.edges.values()
            if e["patient_id"] == patient_id and (e["source_node_id"] == node_id or e["target_node_id"] == node_id)
        ]

    def add_source(self, payload: dict[str, Any]):
        row = {"id": str(uuid4()), **payload}
        self.sources.append(row)
        return row

    def list_sources_for_node(self, patient_id: str, node_id: str):
        return [s for s in self.sources if s["patient_id"] == patient_id and s.get("node_id") == node_id]

    def list_patient_memory_sources(self, patient_id: str):
        return [s for s in self.sources if s["patient_id"] == patient_id]

    def delete_sources_for_memory(self, patient_id: str, memory_id: str):
        self.sources = [
            s for s in self.sources
            if not (s["patient_id"] == patient_id and s.get("source_memory_id") == memory_id)
        ]

    def list_suggestions(self, patient_id: str, *, status=None, suggestion_type=None, limit=100):
        out = [s for s in self.suggestions.values() if s["patient_id"] == patient_id]
        if status:
            out = [s for s in out if s["status"] == status]
        if suggestion_type:
            out = [s for s in out if s["suggestion_type"] == suggestion_type]
        return [dict(s) for s in out[:limit]]

    def get_suggestion(self, suggestion_id: str):
        s = self.suggestions.get(suggestion_id)
        return dict(s) if s else None

    def create_suggestion(self, payload: dict[str, Any]):
        sid = str(uuid4())
        row = {"id": sid, **payload}
        self.suggestions[sid] = row
        return dict(row)

    def update_suggestion(self, suggestion_id: str, updates: dict[str, Any]):
        s = self.suggestions.get(suggestion_id)
        if not s:
            return None
        s.update(updates)
        return dict(s)

    def delete_pending_suggestions_for_memory(self, patient_id: str, memory_id: str):
        self.suggestions = {
            sid: s for sid, s in self.suggestions.items()
            if not (s["patient_id"] == patient_id and s.get("source_memory_id") == memory_id and s["status"] == "pending")
        }

    def upsert_embedding(self, **kwargs):
        self.embeddings.append(kwargs)

    def match_embeddings(self, patient_id: str, query_embedding: list[float], match_count: int = 12):
        return []

    def delete_embeddings_for_memory(self, patient_id: str, memory_id: str):
        self.embeddings = [
            e for e in self.embeddings
            if not (e["patient_id"] == patient_id and e.get("memory_id") == memory_id)
        ]

    def add_audit_log(self, **kwargs):
        self.audit_logs.append(kwargs)

    def get_patient(self, patient_id: str):
        return self.patients.get(patient_id)

    def list_memories(self, patient_id: str, *, approved_only=False):
        out = [m for m in self.memories if m["patient_id"] == patient_id]
        if approved_only:
            out = [m for m in out if m["approval_status"] == "approved"]
        return out

    def get_memory(self, patient_id: str, memory_id: str):
        return next((m for m in self.memories if m["patient_id"] == patient_id and m["id"] == memory_id), None)

    def list_memory_media(self, patient_id: str, memory_ids=None):
        return []

    def list_family_members(self, patient_id: str):
        return [f for f in self.family_members if f["patient_id"] == patient_id]


def _make_service() -> tuple[MemoryGraphService, InMemoryGraphRepo]:
    repo = InMemoryGraphRepo()
    patient_repo = FakePatientRepo({("user-1", "patient-1"): {"role": "owner", "status": "active"}})
    return MemoryGraphService(graph_repo=repo, patient_repo=patient_repo), repo


def test_authorization_blocks_unauthorised_patient_graph():
    svc, _ = _make_service()
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id="user-1", email="u@test.com")
    app.dependency_overrides[get_patient_repository] = lambda: FakePatientRepo({("user-1", "patient-1"): {"role": "owner"}})
    app.dependency_overrides[get_memory_graph_service] = lambda: svc
    try:
        client = TestClient(app)
        res = client.get("/api/v1/memory-graph/patient-2")
        assert res.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_backfill_and_timeline_separates_undated_memories():
    svc, _ = _make_service()
    bf = svc.backfill_patient_graph(user_id="user-1", patient_id="patient-1")
    assert bf["created_nodes"] >= 3
    tl = svc.get_life_timeline(user_id="user-1", patient_id="patient-1")
    assert len(tl["periods"]) >= 1
    assert len(tl["undated_memories"]) == 1
    assert tl["undated_memories"][0]["title"] == "Garden Tea"


def test_unverified_entities_excluded_from_voice_context():
    svc, _ = _make_service()
    svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(
            patient_id="patient-1",
            entity_type="person",
            name="Verified Daughter Priya",
            description="Eldest daughter",
            verification_status="verified",
        ),
    )
    svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(
            patient_id="patient-1",
            entity_type="person",
            name="Unverified Stranger",
            description="Should not appear",
            verification_status="pending",
        ),
    )
    ctx = svc.retrieve_verified_context(patient_id="patient-1", query="Daughter Priya Stranger")
    names = [e["name"] for e in ctx["entities"]]
    assert "Verified Daughter Priya" not in names
    assert "Unverified Stranger" not in names


def test_duplicate_detection_and_reversible_merge():
    svc, repo = _make_service()
    n1 = svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(patient_id="patient-1", entity_type="person", name="Rajesh Kumar"),
    )
    n2 = svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(patient_id="patient-1", entity_type="person", name="Rajesh"),
    )
    dup_res = svc.detect_duplicates(user_id="user-1", patient_id="patient-1")
    assert dup_res["duplicate_candidates_found"] >= 1

    merged = svc.merge_nodes(
        user_id="user-1",
        payload=GraphNodeMergeRequest(
            patient_id="patient-1",
            primary_node_id=n1["id"],
            duplicate_node_id=n2["id"],
            note="Same person",
        ),
    )
    assert "Rajesh" in merged["alternative_names"]
    assert repo.get_node(n2["id"])["verification_status"] == "archived"
    assert any(a["action"] == "merge_nodes" for a in repo.audit_logs)


def test_ai_suggestions_approve_reject_and_delete_sync():
    svc, repo = _make_service()
    svc.backfill_patient_graph(user_id="user-1", patient_id="patient-1")
    res = svc.analyse_memory(user_id="user-1", patient_id="patient-1", memory_id="mem-1")
    assert res["suggestions_created"] >= 1
    pending = svc.list_suggestions(user_id="user-1", patient_id="patient-1", status="pending")
    assert len(pending) >= 1

    first_id = pending[0]["id"]
    approved = svc.approve_suggestion(user_id="user-1", suggestion_id=first_id, patient_id="patient-1")
    assert approved["status"] == "verified"

    if len(pending) > 1:
        rejected = svc.reject_suggestion(user_id="user-1", suggestion_id=pending[1]["id"], patient_id="patient-1")
        assert rejected["status"] == "rejected"

    # Deleting memory cleans up dependent node & pending suggestions
    svc.on_memory_deleted(user_id="user-1", patient_id="patient-1", memory_id="mem-1")
    assert repo.find_node_by_media_ref("patient-1", "mem-1", "memory") is None


def test_edges_inverse_and_export_formats():
    svc, _ = _make_service()
    p = svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(patient_id="patient-1", entity_type="person", name="Anita"),
    )
    c = svc.create_node(
        user_id="user-1",
        payload=GraphNodeCreate(patient_id="patient-1", entity_type="person", name="Kiran"),
    )
    svc.create_edge(
        user_id="user-1",
        payload=GraphEdgeCreate(
            patient_id="patient-1",
            source_node_id=p["id"],
            target_node_id=c["id"],
            relationship_type="IS_PARENT_OF",
            create_inverse=True,
        ),
    )
    graph = svc.get_graph(user_id="user-1", patient_id="patient-1")
    rel_types = {e["relationship_type"] for e in graph["edges"]}
    assert "IS_PARENT_OF" in rel_types
    assert "IS_CHILD_OF" in rel_types

    search_res = svc.search_graph(
        user_id="user-1",
        req=GraphSearchRequest(patient_id="patient-1", query="Anita"),
    )
    assert any(n["name"] == "Anita" for n in search_res["nodes"])

    csv_text, _, _ = svc.export_graph(user_id="user-1", patient_id="patient-1", fmt="csv")
    assert "Anita" in csv_text
    gml_text, _, _ = svc.export_graph(user_id="user-1", patient_id="patient-1", fmt="graphml")
    assert "<graphml" in gml_text

def test_patient_graph_requires_current_independent_evidence():
    svc, repo = _make_service()
    patient = "patient-1"
    n = repo.create_node({
        "patient_id": patient, "entity_type": "person", "name": "Suresh",
        "description": "Your uncle", "verification_status": "verified",
    })
    def add_evidence(memory_id, excerpt):
        repo.add_source({"patient_id": patient, "node_id": n["id"],
                         "source_memory_id": memory_id, "evidence_text": excerpt})

    assert svc.patient_evidence_graph(patient)[0] == []
    add_evidence("mem-1", "Suresh")
    nodes, _ = svc.patient_evidence_graph(patient)
    assert nodes[0]["name"] == "Suresh"
    assert nodes[0]["description"] == ""
    assert svc.patient_evidence_graph("patient-2")[0] == []

    second = repo.memories[1]
    second.update(people_notes="Suresh", approval_status="approved")
    add_evidence("mem-2", "Suresh")
    repo.memories[0]["approval_status"] = "pending_review"
    assert svc.patient_evidence_graph(patient)[0][0]["name"] == "Suresh"
    second["approval_status"] = "rejected"
    assert svc.patient_evidence_graph(patient)[0] == []
    second.update(approval_status="approved", people_notes="Anand")
    assert svc.patient_evidence_graph(patient)[0] == []
    second.update(patient_id="patient-2", people_notes="Suresh")
    assert svc.patient_evidence_graph(patient)[0] == []

def test_patient_graph_hides_an_edge_without_current_evidence_for_the_relationship():
    svc, repo = _make_service()
    patient = "patient-1"
    memory = repo.memories[0]
    memory["story_text"] = "Suresh VISITED Vijayawada"
    node_ids = []
    for name, entity in (("Suresh", "person"), ("Vijayawada", "place")):
        node = repo.create_node({"patient_id": patient, "entity_type": entity,
                                 "name": name, "verification_status": "verified"})
        node_ids.append(node["id"])
        repo.add_source({"patient_id": patient, "node_id": node["id"],
                         "source_memory_id": memory["id"], "evidence_text": name})
    edge = repo.create_edge({"patient_id": patient, "source_node_id": node_ids[0], "target_node_id": node_ids[1],
                             "verification_status": "verified", "relationship_type": "VISITED"})
    repo.add_source({"patient_id": patient, "edge_id": edge["id"],
                     "source_memory_id": memory["id"], "evidence_text": memory["story_text"]})
    assert len(svc.patient_evidence_graph(patient)[1]) == 1
    repo.edges[edge["id"]]["verification_status"] = "conflicting"
    assert svc.patient_evidence_graph(patient)[1] == []
    repo.edges[edge["id"]]["verification_status"] = "verified"
    memory["story_text"] = "Suresh did not visit Vijayawada"
    assert svc.patient_evidence_graph(patient)[1] == []
