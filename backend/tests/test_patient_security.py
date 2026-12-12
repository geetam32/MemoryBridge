import logging
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.api.v1 import conversation, everyday, family, sessions
from app.core.config import settings
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.main import _AccessLogPathFilter, app
from app.providers.speech import speech_provider
from tests.test_telugu_voice_companion import _FakeSupabase, _seed_lakshmi_fixture


@pytest.fixture
def visit(monkeypatch):
    session_id, _, other_memory, tables = _seed_lakshmi_fixture()
    database = _FakeSupabase(tables, {})
    for module in (conversation, everyday, family, sessions):
        monkeypatch.setattr(module, "get_supabase_admin", lambda: database)
    monkeypatch.setattr(sessions, "verify_supabase_token", lambda token: AuthenticatedUser(id=token))
    return TestClient(app), session_id, other_memory, tables


@pytest.mark.parametrize(
    ("state", "code"),
    [
        ("expired", "SESSION_EXPIRED"),
        ("missing_age", "SESSION_EXPIRED"),
        ("paused", "SESSION_INACTIVE"),
        ("completed", "SESSION_INACTIVE"),
        ("revoked", "SESSION_REVOKED"),
    ],
)
def test_patient_credentials_fail_closed_with_caregiver_bearer(visit, state, code):
    client, session_id, _, tables = visit
    session = tables["reminiscence_sessions"][0]
    if state == "expired":
        session["started_at"] = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    elif state == "missing_age":
        session.pop("started_at")
    elif state == "revoked":
        tables["caregiver_patient_access"][0]["status"] = "revoked"
    else:
        session["status"] = state
    response = client.get(f"/api/v1/sessions/{session_id}/everyday",
                          headers={"X-Session-Token": "admin", "Authorization": "Bearer caregiver-1"})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == code


def test_session_credential_transports_and_caregiver_preview(visit):
    client, session_id, _, _ = visit
    url = f"/api/v1/sessions/{session_id}/family"
    assert client.get(url, params={"token": "admin"}).status_code == 200
    assert client.get(url, headers={"Authorization": "Bearer caregiver-1"}).status_code == 200
    assert client.get(url, params={"token": "admin"},
                      headers={"Authorization": "Bearer caregiver-1"}).status_code == 200
    assert client.get(url, headers={"Authorization": "Bearer stranger"}).status_code == 403
    assert client.get(url, params={"token": "invalid"},
                      headers={"Authorization": "Bearer caregiver-1"}).status_code == 401
    conflict = client.get(url, params={"token": "other-secret"}, headers={"X-Session-Token": "admin"})
    assert conflict.status_code == 400
    assert "other-secret" not in conflict.text
    assert client.get(url, params=[("token", "admin"), ("token", "admin")]).status_code == 400


def test_activity_rejects_cross_patient_memory(visit):
    client, session_id, other_memory, _ = visit
    result = client.post(f"/api/v1/sessions/{session_id}/activities", headers={"X-Session-Token": "admin"},
                         json={"memory_id": other_memory, "activity_type": "view_memory"})
    assert result.status_code == 404


def test_everyday_never_reads_private_records_without_schema(visit, monkeypatch):
    client, session_id, _, _ = visit
    reader = Mock(side_effect=AssertionError("Patient path must not read caregiver entries"))
    monkeypatch.setattr(everyday, "entries", reader)
    url = f"/api/v1/sessions/{session_id}/everyday"
    assert client.get(url, params={"token": "admin"}).status_code == 401
    result = client.get(url, headers={"X-Session-Token": "admin"})
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "PATIENT_EVERYDAY_UNAVAILABLE"
    assert result.headers["Cache-Control"] == "no-store"
    reader.assert_not_called()


def test_generic_tts_requires_current_patient_consent(visit, monkeypatch):
    client, session_id, _, tables = visit
    synthesize = Mock(return_value=(b"test audio", "audio/wav", "fake-model", 1))
    monkeypatch.setattr(speech_provider, "synthesize", synthesize)
    url = f"/api/v1/conversation/tts?session_id={session_id}"
    payload = {"text": "Synthetic text"}
    assert client.post(url, json=payload).status_code == 401
    patient = tables["patients"][0]
    patient.pop("speech_cloud_consent")
    headers = {"X-Session-Token": "admin"}
    assert client.post(url, json=payload, headers=headers).status_code == 403
    patient["speech_cloud_consent"] = "true"
    assert client.post(url, json=payload, headers=headers).status_code == 403
    synthesize.assert_not_called()
    patient["speech_cloud_consent"] = True
    assert client.post(url, json=payload, headers=headers).status_code == 200
    patient["speech_cloud_consent"] = False
    assert client.post(url, json=payload, headers=headers).status_code == 403
    synthesize.assert_called_once()


def test_text_only_works_when_consent_schema_is_missing(visit, monkeypatch):
    client, session_id, _, _ = visit
    db = conversation.get_supabase_admin()
    original_table = db.table

    def table(name):
        if name == "patients":
            raise APIError({"code": "42703", "message": "undefined column"})
        return original_table(name)

    monkeypatch.setattr(db, "table", table)
    synthesize = Mock(side_effect=AssertionError("Cloud speech invoked without consent"))
    monkeypatch.setattr(speech_provider, "synthesize", synthesize)
    result = client.post("/api/v1/conversation/turn", headers={"X-Session-Token": "admin"},
                         data={"session_id": session_id, "text": "Is my grandson coming tomorrow?"})
    assert result.status_code == 200
    assert result.json()["audio_status"] == "consent_required"
    assert result.json()["referenced_memory_ids"] == []
    assert result.json()["is_uncertain"]
    synthesize.assert_not_called()


@pytest.mark.parametrize(("provider", "code"), [
    ("disabled", "SPEECH_PROVIDER_DISABLED"),
    ("typo", "SPEECH_PROVIDER_INVALID"),
    ("azure", "AZURE_SPEECH_NOT_CONFIGURED"),
    ("gemini", "SPEECH_PROVIDER_NOT_CONFIGURED"),
])
def test_unavailable_speech_provider_rejected_before_processing(monkeypatch, provider, code):
    monkeypatch.setattr(settings, "SPEECH_PROVIDER", provider)
    for key in ("AZURE_SPEECH_KEY", "GEMINI_STT_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"):
        monkeypatch.setattr(settings, key, "")
    with pytest.raises(AppError, match="speech") as exc:
        speech_provider.transcribe(audio_bytes=b"not audio", mime_type="audio/wav")
    assert exc.value.code == code
    with pytest.raises(AppError) as exc:
        speech_provider.synthesize(text="Test")
    assert exc.value.code == code

def test_legacy_query_is_removed_from_uvicorn_access_log():
    record = logging.LogRecord("uvicorn.access", logging.INFO, "", 0, "%s %s %s %s %s",
                               ("client", "GET", "/api/v1/sessions/id?token=private", "1.1", 200), None)
    assert _AccessLogPathFilter().filter(record)
    assert "/api/v1/sessions/id" in record.getMessage()
    assert "private" not in record.getMessage()


def test_family_never_signs_cross_patient_or_memory_paths():
    db = Mock()
    for path in ("patient/other/family/photo.png", "patient/p1/memories/m1/a.wav",
                 "patient/p1/family/../memories/a.wav", "patient/p1/family/%2e%2e/a.wav"):
        assert family._sign_asset(db, "p1", "voice-recordings", path) is None
    db.storage.from_.assert_not_called()
    bucket = db.storage.from_.return_value
    bucket.create_signed_url.return_value = {"signedURL": "https://example.invalid/recording"}
    assert family._sign_asset(db, "p1", "voice-recordings", "patient/p1/family/hello.wav")
    bucket.create_signed_url.assert_called_once()

def test_patient_stop_completes_session_without_permitting_reopen(visit):
    client, session_id, _, tables = visit
    url = f"/api/v1/sessions/{session_id}"
    headers = {"X-Session-Token": "admin"}
    assert client.patch(url, json={"status": "paused"}, headers=headers).status_code == 403
    result = client.patch(url, json={"status": "completed"}, headers=headers)
    assert result.status_code == 200
    assert "access_token_hash" not in result.json()
    assert tables["reminiscence_sessions"][0]["ended_at"]
    assert client.get(url, headers=headers).status_code == 403
    assert client.patch(url, json={"status": "active"},
                        headers={"Authorization": "Bearer caregiver-1"}).status_code == 403
