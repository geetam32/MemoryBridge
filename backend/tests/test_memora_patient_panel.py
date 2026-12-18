from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.agents.conversation_companion import conversation_companion_agent
from app.main import app
from app.schemas.patient import AccessibilityPreferences


def test_accessibility_preferences_defaults_and_extended_fields():
    prefs = AccessibilityPreferences()
    assert prefs.interface_mode == "independent"
    assert prefs.text_scale == "normal"
    assert prefs.speech_speed == "normal"
    assert prefs.show_orientation is True
    assert prefs.enable_family_album is True
    assert prefs.enable_guided_journey is True
    assert prefs.assisted_activity == "memories"

    custom = AccessibilityPreferences(
        interface_mode="simplified",
        text_scale="extra_large",
        speech_speed="slow",
        show_orientation=False,
        caregiver_contact_name="Anitha",
        caregiver_contact_phone="+91-9876543210",
    )
    assert custom.interface_mode == "simplified"
    assert custom.caregiver_contact_name == "Anitha"


def test_companion_honors_stop_even_with_approved_memories():
    reply = conversation_companion_agent.respond(
        participant_message="Stop", language="en",
        approved_memories=[{"id": "m1", "caption": "An approved story"}], recent_turns=[],
    )
    assert "take a break" in reply.response_text
    assert reply.referenced_memory_ids == []


def test_companion_no_memories_returns_guarded_reply():
    for lang in ("en", "te", "mixed"):
        reply = conversation_companion_agent.respond(
            participant_message="Who is in this photo?",
            language=lang,
            approved_memories=[],
            recent_turns=[],
        )
        assert reply.is_uncertain is True
        assert reply.referenced_memory_ids == []
        assert reply.provider == "guardrail"


def test_session_family_and_help_require_auth():
    client = TestClient(app)
    fam_res = client.get("/api/v1/sessions/00000000-0000-0000-0000-000000000001/family")
    assert fam_res.status_code == 401

    help_res = client.post(
        "/api/v1/sessions/00000000-0000-0000-0000-000000000001/help",
        json={"note": "Need caregiver"},
    )
    assert help_res.status_code == 401


def test_session_family_returns_only_visible_members(monkeypatch):
    from app.api.v1 import family as family_mod

    monkeypatch.setattr(
        family_mod,
        "authorize_session_access",
        lambda **_kw: {"id": "s1", "patient_id": "p1"},
    )

    class _FakeExec:
        def __init__(self, data):
            self.data = data

    class _FakeTable:
        def __init__(self, name):
            self.name = name
            self._filters = {}

        def select(self, *_args):
            return self

        def eq(self, col, val):
            self._filters[col] = val
            return self

        def order(self, *_args, **_kwargs):
            return self

        def limit(self, *_args):
            return self

        def execute(self):
            if self.name == "family_members":
                rows = [
                    {
                        "id": "f1",
                        "patient_id": "p1",
                        "preferred_name": "Ravi",
                        "relationship": "Your son",
                        "introduction": "Lives in Hyderabad.",
                        "is_visible": True,
                    },
                    {
                        "id": "f2",
                        "patient_id": "p1",
                        "preferred_name": "Hidden",
                        "relationship": "Relative",
                        "introduction": "",
                        "is_visible": False,
                    },
                ]
                if "is_visible" in self._filters:
                    rows = [r for r in rows if r["is_visible"] == self._filters["is_visible"]]
                return _FakeExec(rows)
            if self.name == "memories":
                return _FakeExec(
                    [
                        {
                            "id": "m1",
                            "title": "Garden morning with Ravi",
                            "people_notes": "Ravi",
                            "caption": "",
                            "story_text": "",
                        }
                    ]
                )
            return _FakeExec([])

    fake_sb = SimpleNamespace(table=lambda name: _FakeTable(name))
    monkeypatch.setattr(family_mod, "get_supabase_admin", lambda: fake_sb)

    client = TestClient(app)
    res = client.get("/api/v1/sessions/s1/family?token=ok")
    assert res.status_code == 200
    data = res.json()
    assert len(data["members"]) == 1
    assert data["members"][0]["preferred_name"] == "Ravi"
    assert data["members"][0]["related_memories"] == [{"id": "m1", "title": "Garden morning with Ravi"}]
