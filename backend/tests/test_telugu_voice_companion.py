from __future__ import annotations

from datetime import datetime, timezone

import subprocess
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


def _make_wav(path: Path, duration: float = 0.8) -> bytes:
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:duration={duration:.2f}",
        "-ar",
        "44100",
        "-ac",
        "1",
        str(path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return path.read_bytes()


def _make_webm_opus(path: Path, duration: float = 0.8) -> bytes:
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:duration={duration:.2f}",
        "-c:a",
        "libopus",
        str(path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return path.read_bytes()


class _FakeQuery:
    def __init__(self, db: dict[str, list[dict]], table_name: str):
        self.db = db
        self.table_name = table_name
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, str, object]] = []
        self._limit: int | None = None

    def select(self, *_args, **_kwargs):
        self._op = "select"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def eq(self, col, val):
        self._filters.append(("eq", col, val))
        return self

    def is_(self, column, value):
        assert value == "null"
        return self.eq(column, None)

    def in_(self, col, vals):
        self._filters.append(("in", col, set(vals)))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, n):
        self._limit = n
        return self

    def _matches(self, row: dict) -> bool:
        for kind, col, val in self._filters:
            if kind == "eq" and row.get(col) != val:
                return False
            if kind == "in" and row.get(col) not in val:
                return False
        return True

    def execute(self):
        rows = self.db.setdefault(self.table_name, [])
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = dict(item)
                rec.setdefault("id", f"{self.table_name}-{len(rows) + 1}")
                rows.append(rec)
                inserted.append(dict(rec))
            return type("Res", (), {"data": inserted})()

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            return type("Res", (), {"data": updated})()

        matched = [dict(r) for r in rows if self._matches(r)]
        if self._limit is not None:
            matched = matched[: self._limit]
        return type("Res", (), {"data": matched})()


class _FakeStorageBucket:
    def __init__(self, blobs: dict[str, bytes], bucket: str):
        self.blobs = blobs
        self.bucket = bucket

    def upload(self, path: str, data: bytes, file_options=None):
        self.blobs[f"{self.bucket}/{path}"] = data
        return {"path": path}

    def create_signed_url(self, path: str, expires_in: int = 900):
        return {"signedURL": f"https://storage.local/{self.bucket}/{path}?exp={expires_in}"}


class _FakeSupabase:
    def __init__(self, db: dict[str, list[dict]], blobs: dict[str, bytes]):
        self.db = db
        self.blobs = blobs
        self.storage = self

    def table(self, name: str):
        return _FakeQuery(self.db, name)

    def from_(self, bucket: str):
        return _FakeStorageBucket(self.blobs, bucket)


def _seed_lakshmi_fixture():
    session_id = "22222222-2222-4222-8222-222222222222"
    patient_id = "patient-lakshmi"
    memory_id = "mem-terrace"
    other_memory_id = "mem-other-patient"

    db: dict[str, list[dict]] = {
        "patients": [
            {
                "id": patient_id,
                "display_name": "Lakshmi",
                "preferred_language": "te",
                "speech_cloud_consent": True,
                "speech_consent_updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ],
        "caregiver_patient_access": [{"patient_id": patient_id, "caregiver_id": "caregiver-1", "status": "active"}],
        "reminiscence_sessions": [
            {
                "id": session_id,
                "patient_id": patient_id,
                "status": "active",
                "created_by": "caregiver-1",
                "started_at": datetime.now(timezone.utc).isoformat(),
                "access_token_hash": "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918",  # sha256("admin")
            }
        ],
        "memories": [
            {
                "id": memory_id,
                "patient_id": patient_id,
                "title": "Lakshmi's Terrace Garden",
                "caption": "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
                "story_text": "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
                "location_text": "ఇంటి మేడ మీద.",
                "group_caption": "ఈ ఫోటోలో లక్ష్మి, రవి మరియు సీత మేడ మీద ఉన్నారు.",
                "approval_status": "approved",
            },
            {
                "id": other_memory_id,
                "patient_id": "patient-someone-else",
                "title": "Other",
                "approval_status": "approved",
            },
        ],
        "memory_companion_answers": [
            {
                "id": "ans-where",
                "memory_id": memory_id,
                "patient_id": patient_id,
                "question_id": "where_was_this",
                "question_text": "ఇది ఎక్కడ?",
                "question_aliases": ["ఇది ఎక్కడ?", "ee jasmine plant ekkada undi"],
                "answer_text": "ఇంటి మేడ మీద.",
                "language": "te",
                "approved_recording_media_id": "rec-where",
                "approval_status": "approved",
                "answer_revision": 1,
            },
            {
                "id": "ans-who",
                "memory_id": memory_id,
                "patient_id": patient_id,
                "question_id": "who_is_pictured",
                "question_text": "ఇందులో ఎవరు ఉన్నారు?",
                "question_aliases": ["who is that", "who is pictured"],
                "answer_text": "ఈ ఫోటోలో లక్ష్మి, రవి మరియు సీత మేడ మీద ఉన్నారు.",
                "language": "te",
                "approved_recording_media_id": None,
                "approval_status": "approved",
                "answer_revision": 1,
            },
        ],
        "memory_media": [
            {
                "id": "rec-story",
                "memory_id": memory_id,
                "patient_id": patient_id,
                "media_type": "audio",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-lakshmi/memories/mem-terrace/story.mp3",
                "mime_type": "audio/mpeg",
                "sort_order": 0,
            },
            {
                "id": "rec-where",
                "memory_id": memory_id,
                "patient_id": patient_id,
                "media_type": "audio",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-lakshmi/memories/mem-terrace/where_answer.mp3",
                "mime_type": "audio/mpeg",
                "sort_order": 1,
            },
        ],
        "companion_audio_cache": [],
    }
    return session_id, memory_id, other_memory_id, db


def test_telugu_voice_companion_full_flows(tmp_path: Path, monkeypatch):
    session_id, memory_id, other_memory_id, db = _seed_lakshmi_fixture()
    blobs: dict[str, bytes] = {}
    fake_sb = _FakeSupabase(db, blobs)

    webm_bytes = _make_webm_opus(tmp_path / "q.webm", duration=0.8)
    wav_bytes = _make_wav(tmp_path / "q.wav", duration=0.8)

    monkeypatch.setattr(settings, "SPEECH_PROVIDER", "azure")
    monkeypatch.setattr(settings, "AZURE_SPEECH_KEY", "fake-azure-key")
    monkeypatch.setattr(settings, "AZURE_SPEECH_REGION", "eastus")

    with (
        patch("app.api.v1.conversation.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
    ):
        client = TestClient(app)

        # 1. Open memory -> approved caption, tap questions, story recording
        r_open = client.get(f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion?token=admin")
        assert r_open.status_code == 200
        open_data = r_open.json()
        assert open_data["memory_id"] == memory_id
        assert open_data["approved_caption"] == "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది."
        qids = [q["question_id"] for q in open_data["tap_questions"]]
        assert qids[:3] == ["where_was_this", "who_is_pictured", "play_story"]
        assert len(open_data["recordings"]) >= 1

        # 2. Recorded Telugu question ("ఇది ఎక్కడ?") -> caregiver recording returned
        with patch("app.providers.speech.SpeechProvider._transcribe_azure", return_value=("ఇది ఎక్కడ?", "azure", "azure-stt-te-IN", 45)):
            r_te = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
                data={"language": "te", "request_id": "req-te-1"},
                files={"audio": ("q.webm", webm_bytes, "audio/webm")},
            )
        assert r_te.status_code == 200
        te_data = r_te.json()
        assert te_data["request_id"] == "req-te-1"
        assert te_data["memory_id"] == memory_id
        assert te_data["reply_type"] == "approved_answer"
        assert te_data["response_text"] == "ఇంటి మేడ మీద."
        assert te_data["audio_status"] == "ready"
        assert te_data["audio_source"] == "caregiver_recording"
        assert "where_answer.mp3" in te_data["audio_url"]

        # 3. Mixed Telugu-English recording ("ee jasmine plant ekkada undi?")
        with patch("app.providers.speech.SpeechProvider._transcribe_azure", return_value=("ee jasmine plant ekkada undi?", "azure", "azure-stt-te-IN", 50)):
            r_mix = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
                data={"language": "mixed"},
                files={"audio": ("q.wav", wav_bytes, "audio/wav")},
            )
        assert r_mix.status_code == 200
        assert r_mix.json()["response_text"] == "ఇంటి మేడ మీద."

        # 4. Missing answer ("ఈ మొక్కను నాకు ఎవరు ఇచ్చారు?") -> offers story playback
        with (
            patch("app.providers.speech.SpeechProvider._transcribe_azure", return_value=("ఈ మొక్కను నాకు ఎవరు ఇచ్చారు?", "azure", "azure-stt-te-IN", 40)),
            patch("app.providers.speech.SpeechProvider._synthesize_azure", return_value=(b"ID3fakemp3", "audio/mpeg", "te-IN-ShrutiNeural", 60)),
        ):
            r_miss = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
                data={"language": "te"},
                files={"audio": ("q.wav", wav_bytes, "audio/wav")},
            )
        assert r_miss.status_code == 200
        miss_data = r_miss.json()
        assert miss_data["reply_type"] == "missing_info"
        assert "ఈ కథను మళ్లీ వినాలా?" in miss_data["response_text"]
        assert miss_data["fallback_action"] == "play_story"
        assert miss_data["audio_status"] == "ready"
        assert miss_data["audio_source"] == "synthesized_tts"

        # 5. Approved person reply is synthesized and cached
        with (
            patch("app.providers.speech.SpeechProvider._transcribe_azure", return_value=("Who is pictured?", "azure", "azure-stt-te-IN", 40)),
            patch("app.providers.speech.SpeechProvider._synthesize_azure", return_value=(b"ID3groupmp3", "audio/mpeg", "te-IN-ShrutiNeural", 55)),
        ):
            r_amb = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
                data={"language": "te"},
                files={"audio": ("q.wav", wav_bytes, "audio/wav")},
            )
        assert r_amb.status_code == 200
        assert "లక్ష్మి, రవి మరియు సీత" in r_amb.json()["response_text"]
        assert r_amb.json()["audio_status"] == "ready"

        # 6. Disable speech provider -> tapped question still returns playable saved/cached audio!
        monkeypatch.setattr(settings, "SPEECH_PROVIDER", "disabled")
        r_tap_cached = client.post(
            f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/tap?token=admin",
            json={"question_id": "who_is_pictured", "language": "te"},
        )
        assert r_tap_cached.status_code == 200
        assert r_tap_cached.json()["audio_status"] == "ready"
        assert r_tap_cached.json()["audio_source"] == "cached_tts"

        # 7a. Unclear transcription -> returns tap questions fallback
        monkeypatch.setattr(settings, "SPEECH_PROVIDER", "azure")
        with patch("app.providers.speech.SpeechProvider._transcribe_azure", return_value=("", "azure", "azure-stt-te-IN", 30)):
            r_unclear = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
                data={"language": "te"},
                files={"audio": ("q.wav", wav_bytes, "audio/wav")},
            )
        assert r_unclear.status_code == 200
        assert r_unclear.json()["reply_type"] == "unclear_transcription"
        assert r_unclear.json()["fallback_action"] == "use_tap_questions"
        assert len(r_unclear.json()["tap_questions"]) >= 3

        # 7b. Synthesis failure with NO saved/cached audio -> returns text + audio_status="unavailable"
        db["memory_companion_answers"][1]["answer_revision"] = 2
        db["memory_companion_answers"][1]["answer_text"] = "కొత్త సమాధానం"
        with patch("app.providers.speech.SpeechProvider._synthesize_azure", side_effect=Exception("TTS down")):
            r_tts_fail = client.post(
                f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/tap?token=admin",
                json={"question_id": "who_is_pictured", "language": "te"},
            )
        assert r_tts_fail.status_code == 200
        assert r_tts_fail.json()["response_text"] == "కొత్త సమాధానం"
        assert r_tts_fail.json()["audio_status"] == "unavailable"
        assert r_tts_fail.json()["audio_url"] is None
        assert r_tts_fail.json()["fallback_action"] == "show_text"

        # 8a. Unauthorized session / out-of-scope memory / invalid audio rejected
        assert client.get(f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion?token=wrong").status_code == 401
        assert client.get(f"/api/v1/sessions/{session_id}/memories/{other_memory_id}/companion?token=admin").status_code == 404
        assert client.post(
            f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
            data={"language": "te"},
            files={"audio": ("bad.txt", b"not-an-audio-file-at-all", "text/plain")},
        ).status_code == 422

        # 8b. Consent denial prevents cloud speech call
        db["patients"][0]["speech_cloud_consent"] = False
        r_no_consent = client.post(
            f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice?token=admin",
            data={"language": "te"},
            files={"audio": ("q.wav", wav_bytes, "audio/wav")},
        )
        assert r_no_consent.status_code == 403
        assert r_no_consent.json()["error"]["code"] == "SPEECH_CONSENT_REQUIRED"


        tap_url = f"/api/v1/sessions/{session_id}/memories/{memory_id}/companion/tap?token=admin"
        with patch("app.providers.speech.speech_provider.synthesize") as synthesize:
            withdrawn = client.post(tap_url, json={"question_id": "who_is_pictured", "language": "te"})
            assert withdrawn.json()["audio_status"] == "consent_required"
            db["memories"][0]["approval_status"] = "rejected"
            assert client.post(tap_url, json={"question_id": "who_is_pictured"}).status_code == 404
            synthesize.assert_not_called()
