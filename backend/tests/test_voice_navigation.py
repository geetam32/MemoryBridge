from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.agents.voice_navigator import classify_voice_navigation_intent
from app.main import app
from app.schemas.voice_navigation import VoiceNavigationContext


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
            return SimpleNamespace(data=inserted)
        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            return SimpleNamespace(data=updated)
        matched = [dict(r) for r in rows if self._matches(r)]
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeStorageBucket:
    def __init__(self, bucket: str):
        self.bucket = bucket

    def create_signed_urls(self, paths: list[str], expires_in: int = 900):
        return [
            {"path": p, "signedURL": f"https://storage.local/{self.bucket}/{p}?exp={expires_in}"}
            for p in paths
        ]

    def create_signed_url(self, path: str, expires_in: int = 900):
        return {"signedURL": f"https://storage.local/{self.bucket}/{path}?exp={expires_in}"}


class _FakeSupabase:
    def __init__(self, db: dict[str, list[dict]]):
        self.db = db
        self.storage = self

    def table(self, name: str):
        return _FakeQuery(self.db, name)

    def from_(self, bucket: str):
        return _FakeStorageBucket(bucket)


def _seed_voice_nav_fixture():
    session_id = "33333333-3333-4333-8333-333333333333"
    patient_id = "patient-lakshmi"
    now_iso = datetime.now(timezone.utc).isoformat()
    db: dict[str, list[dict]] = {
        "patients": [
            {
                "id": patient_id,
                "display_name": "Lakshmi Rao",
                "preferred_language": "en",
                "speech_cloud_consent": True,
                "speech_consent_updated_at": now_iso,
                "accessibility_preferences": {"allow_cloud_voice": True},
            }
        ],
        "caregiver_patient_access": [
            {
                "id": "access-1",
                "patient_id": patient_id,
                "caregiver_id": "caregiver-1",
                "role": "owner",
                "status": "active",
            }
        ],
        "reminiscence_sessions": [
            {
                "id": session_id,
                "patient_id": patient_id,
                "status": "active",
                "created_by": "caregiver-1",
                "started_at": now_iso,
                "access_token_hash": "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918",  # sha256("admin")
            }
        ],
        "family_members": [
            {
                "id": "fam-meera",
                "patient_id": patient_id,
                "preferred_name": "Meera Rao",
                "relationship": "Daughter",
                "introduction": "Your elder daughter living in Vijayawada.",
                "photo_bucket": "memory-originals",
                "photo_path": "family/meera.png",
                "voice_bucket": "voice-recordings",
                "voice_path": "family/meera_msg.wav",
                "is_visible": True,
                "sort_order": 1,
            },
            {
                "id": "fam-karthik",
                "patient_id": patient_id,
                "preferred_name": "Karthik Rao",
                "relationship": "Son",
                "introduction": "Your son who visits every Sunday.",
                "photo_bucket": "memory-originals",
                "photo_path": "family/karthik.png",
                "voice_bucket": "voice-recordings",
                "voice_path": "family/karthik_msg.wav",
                "is_visible": True,
                "sort_order": 2,
            },
            {
                "id": "fam-hidden",
                "patient_id": patient_id,
                "preferred_name": "Hidden Aunt",
                "relationship": "Aunt",
                "introduction": "Not visible yet",
                "is_visible": False,
                "sort_order": 3,
            },
        ],
        "memories": [
            {
                "id": "mem-coffee",
                "patient_id": patient_id,
                "title": "Morning Filter Coffee",
                "caption": "Coffee on the verandah with Suresh Rao.",
                "story_text": "Warm morning filter coffee together.",
                "category": "Family",
                "event_date": "1988-06-14",
                "people_notes": "Suresh Rao, Lakshmi Rao",
                "approval_status": "approved",
            },
            {
                "id": "mem-wedding",
                "patient_id": patient_id,
                "title": "Meera's Wedding Morning",
                "caption": "Marigold garlands and wedding blessings with Meera Rao.",
                "story_text": "The courtyard smelled of jasmine and fresh turmeric.",
                "category": "Celebration",
                "event_date": "1996-05-18",
                "people_notes": "Meera Rao, Suresh Rao",
                "approval_status": "approved",
            },
            {
                "id": "mem-pending-jasmine",
                "patient_id": patient_id,
                "title": "Sunday at the jasmine market",
                "caption": "Pending story with Meera Rao.",
                "story_text": "Unapproved pending draft.",
                "category": "Family",
                "event_date": "2026-12-15",
                "people_notes": "Meera Rao",
                "approval_status": "pending_review",
            },
            {
                "id": "mem-other-patient",
                "patient_id": "patient-stranger",
                "title": "Stranger Wedding",
                "caption": "Belongs to another patient.",
                "category": "Celebration",
                "event_date": "1996-01-01",
                "people_notes": "Stranger",
                "approval_status": "approved",
            },
        ],
        "memory_media": [
            {
                "id": "media-1",
                "memory_id": "mem-wedding",
                "patient_id": patient_id,
                "media_type": "image",
                "storage_bucket": "memory-originals",
                "storage_path": "p/wedding.png",
                "upload_status": "uploaded",
                "sort_order": 0,
            }
        ],
        "video_jobs": [
            {
                "id": "vid-golden",
                "patient_id": patient_id,
                "title": "Lakshmi's 10 Golden Memories",
                "status": "ready",
                "approval_status": "approved",
                "source_memory_ids": ["mem-coffee", "mem-wedding"],
                "output_bucket": "generated-video",
                "output_path": "patient/lakshmi/golden.mp4",
            },
            {
                "id": "vid-unapproved",
                "patient_id": patient_id,
                "title": "Pending Film",
                "status": "ready",
                "approval_status": "pending_review",
                "source_memory_ids": ["mem-coffee"],
                "output_bucket": "generated-video",
                "output_path": "patient/lakshmi/pending.mp4",
            },
        ],
        "memory_graph_nodes": [],
        "memory_graph_edges": [],
        "conversation_turns": [],
        "session_activities": [],
        "voice_navigation_events": [],
    }
    return session_id, db


def test_multilingual_voice_intents_and_grounding():
    session_id, db = _seed_voice_nav_fixture()
    fake_sb = _FakeSupabase(db)

    with (
        patch("app.api.v1.conversation.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.videos.are_source_memories_approved", return_value=True),
        patch("app.providers.speech.SpeechProvider.synthesize", return_value=(b"RIFFfakewav", "audio/wav", "gemini-tts", 40)),
    ):
        client = TestClient(app)

        # 1. English: Show my family photos (must exclude pending_review & other patient)
        r_fam = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Show my family photos", "language": "en"},
        )
        assert r_fam.status_code == 200
        d_fam = r_fam.json()
        assert d_fam["intent"] == "SHOW_CATEGORY_PHOTOS"
        assert d_fam["status"] == "executed"
        assert d_fam["action"]["action_type"] == "open_gallery"
        assert d_fam["action"]["memory_ids"] == ["mem-coffee"]
        assert "mem-pending-jasmine" not in d_fam["action"]["memory_ids"]
        assert "mem-other-patient" not in d_fam["action"]["memory_ids"]
        assert f"/experience/{session_id}/memory?category=Family" == d_fam["action"]["route"]
        assert d_fam["audio_status"] == "ready"

        # 2. Telugu: Show photos with my daughter -> matches Meera Rao (not pending mem)
        r_daughter_te = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "నా కూతురి ఫోటోలు చూపించు", "language": "te"},
        )
        assert r_daughter_te.status_code == 200
        d_dau = r_daughter_te.json()
        assert d_dau["intent"] == "SHOW_PERSON_PHOTOS"
        assert d_dau["status"] == "executed"
        assert d_dau["action"]["person"] == "Meera Rao"
        assert d_dau["action"]["memory_ids"] == ["mem-wedding"]

        # 3. English: Play my son's message -> Karthik Rao signed voice URL
        r_son = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Play my son's message", "language": "en"},
        )
        assert r_son.status_code == 200
        d_son = r_son.json()
        assert d_son["intent"] == "PLAY_FAMILY_MESSAGE"
        assert d_son["status"] == "executed"
        assert d_son["action"]["action_type"] == "play_audio"
        assert d_son["action"]["family_member_id"] == "fam-karthik"
        assert "karthik_msg.wav" in d_son["action"]["audio_url"]

        # 4. Mixed Tenglish: Wedding memories
        r_wed = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Na pelli photos chupinchu", "language": "mixed"},
        )
        assert r_wed.status_code == 200
        d_wed = r_wed.json()
        assert d_wed["intent"] == "SHOW_CATEGORY_PHOTOS"
        assert d_wed["action"]["memory_ids"] == ["mem-wedding"]
        assert d_wed["language"] == "mixed"

        # 5. Play approved video (must ignore unapproved video_jobs)
        r_vid = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Play the memory video", "language": "en"},
        )
        assert r_vid.status_code == 200
        d_vid = r_vid.json()
        assert d_vid["intent"] == "PLAY_MEMORY_VIDEO"
        assert d_vid["status"] == "executed"
        assert d_vid["action"]["action_type"] == "play_video"
        assert d_vid["action"]["video_id"] == "vid-golden"

        # 6. Immediate playback/navigation verbs in Telugu & English
        for cmd, expected_intent in [
            ("Next photo", "NEXT_PHOTO"),
            ("తరువాతి ఫోటో", "NEXT_PHOTO"),
            ("Previous photo", "PREVIOUS_PHOTO"),
            ("ముందటి ఫోటో", "PREVIOUS_PHOTO"),
            ("Stop", "STOP_PLAYBACK"),
            ("ఆపు", "STOP_PLAYBACK"),
            ("Go back", "GO_BACK"),
            ("వెనక్కి వెళ్ళు", "GO_BACK"),
        ]:
            resp = client.post(
                f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
                json={"text": cmd, "language": "en"},
            )
            assert resp.status_code == 200
            assert resp.json()["intent"] == expected_intent
            assert resp.json()["status"] == "executed"

        # 7. Contextual "play this" inside family vs gallery
        r_play_fam = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={
                "text": "play this",
                "language": "en",
                "context": {"current_route": "family", "active_family_member_id": "fam-meera"},
            },
        )
        assert r_play_fam.status_code == 200
        assert r_play_fam.json()["intent"] == "PLAY_FAMILY_MESSAGE"
        assert r_play_fam.json()["action"]["family_member_id"] == "fam-meera"


def test_ambiguity_missing_safety_and_auth_guards():
    session_id, db = _seed_voice_nav_fixture()
    # Add a second daughter to test disambiguation
    db["family_members"].append(
        {
            "id": "fam-kavya",
            "patient_id": "patient-lakshmi",
            "preferred_name": "Kavya Rao",
            "relationship": "Daughter",
            "introduction": "Younger daughter.",
            "is_visible": True,
            "sort_order": 3,
        }
    )
    fake_sb = _FakeSupabase(db)

    with (
        patch("app.api.v1.conversation.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.videos.are_source_memories_approved", return_value=True),
    ):
        client = TestClient(app)

        # 1. Ambiguous relationship ("my daughter") must ask calmly and list both candidates
        r_amb = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Show photos with my daughter", "language": "en", "synthesize_speech": False},
        )
        assert r_amb.status_code == 200
        d_amb = r_amb.json()
        assert d_amb["status"] == "ambiguous"
        assert d_amb["clarification_needed"] is True
        assert d_amb["action"]["action_type"] == "clarify"
        assert {c["label"] for c in d_amb["candidates"]} == {"Meera Rao", "Kavya Rao"}

        # 2. Missing memories / non-existent family role -> gentle not_found, never invents
        r_miss = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Show photos with my brother", "language": "en", "synthesize_speech": False},
        )
        assert r_miss.status_code == 200
        assert r_miss.json()["status"] == "not_found"

        # 3. Sensitive action ("Call my daughter") blocked with confirmation_required
        r_sens = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            json={"text": "Call my daughter now", "language": "en", "synthesize_speech": False},
        )
        assert r_sens.status_code == 200
        assert r_sens.json()["status"] == "confirmation_required"
        assert r_sens.json()["action"]["action_type"] == "none"

        # 4. Unauthorized session token rejected
        r_unauth = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=badtoken",
            json={"text": "Show my family photos", "language": "en"},
        )
        assert r_unauth.status_code == 401

        # 5. Audio upload without caregiver speech consent rejected (403)
        db["patients"][0]["speech_cloud_consent"] = False
        r_consent = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            data={"language": "en"},
            files={"audio": ("cmd.webm", b"OggSfakeaudio", "audio/webm")},
        )
        assert r_consent.status_code == 403
        assert r_consent.json()["error"]["code"] == "SPEECH_CONSENT_REQUIRED"

        # 6. /conversation/turn returns integrated navigation action cleanly
        r_turn = client.post(
            f"/api/v1/conversation/turn?token=admin",
            data={"session_id": session_id, "language": "en", "text": "Show my family photos", "synthesize_speech": "false"},
        )
        assert r_turn.status_code == 200
        turn_json = r_turn.json()
        assert turn_json["navigation"] is not None
        assert turn_json["navigation"]["intent"] == "SHOW_CATEGORY_PHOTOS"
        assert turn_json["navigation"]["action"]["memory_ids"] == ["mem-coffee"]


def test_llm_structured_intent_classification_fallback():
    with patch(
        "app.agents.voice_navigator.gemini_provider.generate_json",
        return_value=(
            {
                "intent": "SHOW_CATEGORY_PHOTOS",
                "confidence": 0.91,
                "params": {
                    "person": None,
                    "relationship": None,
                    "category": "Travel",
                    "topic": "temple",
                    "approximate_date": "2020",
                    "media_preference": "photo",
                    "play_current": False,
                },
            },
            "gemini-2.5-flash",
            25,
        ),
    ):
        res = classify_voice_navigation_intent(
            utterance="Remember when we visited the quiet morning bells place in 2020",
            language="en",
            context=VoiceNavigationContext(),
            use_llm=True,
        )
        assert res.intent == "SHOW_CATEGORY_PHOTOS"
        assert res.params.topic == "temple"
        assert res.params.approximate_date == "2020"
        assert res.provider == "gemini"


def test_voice_navigate_multipart_audio_and_unclear_speech():
    session_id, db = _seed_voice_nav_fixture()
    fake_sb = _FakeSupabase(db)

    with (
        patch("app.api.v1.conversation.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
        patch("app.providers.speech.SpeechProvider.transcribe", return_value=("Show photos with my daughter", "groq", "whisper-large-v3-turbo", 120)),
        patch("app.providers.speech.SpeechProvider.synthesize", return_value=(b"RIFFfakewav", "audio/wav", "gemini-tts", 40)),
    ):
        client = TestClient(app)
        resp = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            data={"language": "en", "synthesize_speech": "true"},
            files={"audio": ("voice.webm", b"OggSfakewebm", "audio/webm")},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["intent"] == "SHOW_PERSON_PHOTOS"
        assert body["action"]["person"] == "Meera Rao"
        assert body["audio_status"] == "ready"

    with (
        patch("app.api.v1.conversation.get_supabase_admin", return_value=fake_sb),
        patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
        patch("app.providers.speech.SpeechProvider.transcribe", return_value=("", "groq", "whisper-large-v3-turbo", 80)),
    ):
        client = TestClient(app)
        resp_blank = client.post(
            f"/api/v1/sessions/{session_id}/voice-navigate?token=admin",
            data={"language": "te", "synthesize_speech": "false"},
            files={"audio": ("blank.webm", b"OggSfakewebm", "audio/webm")},
        )
        assert resp_blank.status_code == 200
        assert resp_blank.json()["status"] == "unsupported"

