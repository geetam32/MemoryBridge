from datetime import date
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.agents.orchestrator import orchestrator
from app.api.v1 import calls as calls_mod
from app.api.v1 import celebrations as celebrations_mod
from app.api.v1.celebrations import compute_occurrence
from app.main import app


def test_compute_occurrence_annual_and_leap_day():
    # Exact match today
    occ, days, is_today = compute_occurrence("1995-12-18", True, date(2026, 12, 18))
    assert occ == date(2026, 12, 18)
    assert days == 0
    assert is_today is True

    # Already passed this year -> wraps to next year
    occ2, days2, is_today2 = compute_occurrence("1995-01-10", True, date(2026, 12, 18))
    assert occ2 == date(2027, 1, 10)
    assert days2 == 23
    assert is_today2 is False

    # Feb 29 on non-leap year maps to Feb 28
    occ3, days3, _ = compute_occurrence("2000-02-29", True, date(2026, 2, 20))
    assert occ3 == date(2026, 2, 28)
    assert days3 == 8


def test_orchestrator_celebration_announcement_multilingual():
    cel = {
        "event_type": "birthday",
        "person_name": "Anu",
        "relationship": "daughter",
    }
    en = orchestrator.build_celebration_announcement(
        celebration=cel, language="en", is_today=True, days_until=0
    )
    assert en == "Today is your daughter Anu's birthday!"

    te = orchestrator.build_celebration_announcement(
        celebration=cel, language="te", is_today=True, days_until=0
    )
    assert "Anu" in te and "పుట్టినరోజు" in te

    mixed = orchestrator.build_celebration_announcement(
        celebration=cel, language="mixed", is_today=True, days_until=0
    )
    assert mixed == "Eeroju mee daughter Anu birthday!"


def test_celebrations_and_calls_require_auth():
    client = TestClient(app)
    assert client.get("/api/v1/sessions/s1/celebrations").status_code == 401
    assert (
        client.post(
            "/api/v1/sessions/s1/calls",
            json={"family_member_id": "f1"},
        ).status_code
        == 401
    )
    assert client.get("/api/v1/patients/p1/celebrations").status_code == 401


def test_session_celebrations_only_returns_approved_and_non_muted(monkeypatch):
    monkeypatch.setattr(
        celebrations_mod,
        "authorize_session_access",
        lambda **_kw: {"id": "s1", "patient_id": "p1", "language": "en"},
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

        def limit(self, *_args):
            return self

        def execute(self):
            if self.name == "patients":
                return _FakeExec([{"preferred_language": "en"}])
            rows = [
                {
                    "id": "c1",
                    "patient_id": "p1",
                    "event_type": "birthday",
                    "person_name": "Anu",
                    "relationship": "daughter",
                    "event_date": "1995-12-18",
                    "is_recurring_annual": True,
                    "reminder_preference": "on_day_with_voice",
                    "notes": "Happy birthday!",
                    "is_approved": True,
                },
                {
                    "id": "c2",
                    "patient_id": "p1",
                    "event_type": "anniversary",
                    "person_name": "Ravi",
                    "relationship": "son",
                    "event_date": "2020-12-25",
                    "is_recurring_annual": True,
                    "reminder_preference": "muted",
                    "notes": "",
                    "is_approved": True,
                },
                {
                    "id": "c3",
                    "patient_id": "p1",
                    "event_type": "birthday",
                    "person_name": "Hidden",
                    "relationship": "friend",
                    "event_date": "1990-12-18",
                    "is_recurring_annual": True,
                    "reminder_preference": "on_day_banner",
                    "notes": "",
                    "is_approved": False,
                },
            ]
            if self._filters.get("is_approved") is True:
                rows = [r for r in rows if r["is_approved"]]
            return _FakeExec(rows)

    monkeypatch.setattr(
        celebrations_mod,
        "get_supabase_admin",
        lambda: SimpleNamespace(table=lambda name: _FakeTable(name)),
    )

    client = TestClient(app)
    res = client.get("/api/v1/sessions/s1/celebrations?today=2026-12-18")
    assert res.status_code == 200
    body = res.json()
    assert len(body["today"]) == 1
    assert body["today"][0]["person_name"] == "Anu"
    assert body["today"][0]["announcement_text"] == "Today is your daughter Anu's birthday!"
    assert body["upcoming"] == []


def test_call_authorization_blocks_unpermitted_or_unverified_contacts(monkeypatch):
    monkeypatch.setattr(
        calls_mod,
        "authorize_session_access",
        lambda **_kw: {"id": "s1", "patient_id": "p1"},
    )

    class _FakeExec:
        def __init__(self, data):
            self.data = data

    class _FakeTable:
        def __init__(self, member_row):
            self._member_row = member_row

        def select(self, *_args):
            return self

        def eq(self, *_args):
            return self

        def limit(self, *_args):
            return self

        def execute(self):
            return _FakeExec([self._member_row])

    # Case 1: allow_video_call is False -> 403
    monkeypatch.setattr(
        calls_mod,
        "get_supabase_admin",
        lambda: SimpleNamespace(
            table=lambda _n: _FakeTable(
                {"id": "f1", "patient_id": "p1", "is_visible": True, "allow_video_call": False, "contact_verified": True}
            )
        ),
    )
    client = TestClient(app)
    res = client.post("/api/v1/sessions/s1/calls", json={"family_member_id": "f1"})
    assert res.status_code == 403

    # Case 2: contact_verified is False -> 409
    monkeypatch.setattr(
        calls_mod,
        "get_supabase_admin",
        lambda: SimpleNamespace(
            table=lambda _n: _FakeTable(
                {"id": "f1", "patient_id": "p1", "is_visible": True, "allow_video_call": True, "contact_verified": False}
            )
        ),
    )
    res2 = client.post("/api/v1/sessions/s1/calls", json={"family_member_id": "f1"})
    assert res2.status_code == 409
