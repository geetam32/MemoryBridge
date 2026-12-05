from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.main import app


def test_conversation_turn_enforces_speech_cloud_consent_for_audio(monkeypatch):
    from app.api.v1 import conversation as conv_mod

    monkeypatch.setattr(
        conv_mod,
        "authorize_session_access",
        lambda **_kw: {"id": "s1", "patient_id": "p1"},
    )

    class _FakeExec:
        def __init__(self, data):
            self.data = data

    class _FakeTable:
        def __init__(self, name):
            self.name = name

        def select(self, *_args):
            return self

        def eq(self, *_args):
            return self

        def limit(self, *_args):
            return self

        def execute(self):
            if self.name == "patients":
                return _FakeExec([{"id": "p1", "speech_cloud_consent": False}])
            return _FakeExec([])

    monkeypatch.setattr(conv_mod, "get_supabase_admin", lambda: SimpleNamespace(table=lambda n: _FakeTable(n)))

    client = TestClient(app)
    res = client.post(
        "/api/v1/conversation/turn?token=ok",
        data={"session_id": "s1", "language": "en"},
        files={"audio": ("test.webm", b"1234", "audio/webm")},
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "SPEECH_CONSENT_REQUIRED"


def test_help_requests_and_access_list_require_auth():
    client = TestClient(app)
    assert client.get("/api/v1/patients/p1/help-requests").status_code == 401
    assert client.patch("/api/v1/patients/p1/help-requests/r1", json={"status": "acknowledged"}).status_code == 401
    assert client.get("/api/v1/patients/p1/access").status_code == 401
    assert client.get("/api/v1/patients/p1/companion-answers").status_code == 401
    assert client.post("/api/v1/videos/j1/cancel").status_code == 401
    assert client.delete("/api/v1/videos/j1").status_code == 401
