from __future__ import annotations

from datetime import datetime, timezone

import subprocess
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app.api.deps import get_current_user, get_patient_repository
from app.core.config import settings
from app.core.security import AuthenticatedUser
from app.main import app
from app.media.ffmpeg_composer import (
    SlideSpec,
    compose_slideshow_film,
    probe_duration_seconds,
    probe_media,
)
from app.workers.video_worker import process_video_job


def _make_photo(path: Path, size: tuple[int, int], color: tuple[int, int, int]) -> Path:
    img = Image.new("RGB", size, color)
    img.save(path, format="JPEG")
    return path


def _make_speech_wav(path: Path, duration: float = 3.5) -> Path:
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
    return path


def test_slideshow_one_photo_silent_and_music_only(tmp_path: Path):
    portrait = _make_photo(tmp_path / "portrait.jpg", (600, 900), (40, 120, 180))

    silent_mp4 = tmp_path / "silent.mp4"
    meta_silent = compose_slideshow_film(
        slides=[SlideSpec(path=portrait, caption="Single portrait photo", duration_seconds=3.0)],
        output_path=silent_mp4,
    )
    assert meta_silent["width"] == 1280
    assert meta_silent["height"] == 720
    assert meta_silent["video_codec"] == "h264"
    assert meta_silent["has_audio"] is False

    music_wav = _make_speech_wav(tmp_path / "music.wav", duration=4.0)
    music_mp4 = tmp_path / "music_only.mp4"
    meta_music = compose_slideshow_film(
        slides=[SlideSpec(path=portrait, caption="Music only", duration_seconds=3.0)],
        output_path=music_mp4,
        music_path=music_wav,
    )
    assert meta_music["has_audio"] is True
    assert meta_music["audio_codec"] == "aac"


def test_slideshow_lakshmi_terrace_garden_telugu_and_narration_uncut(tmp_path: Path):
    portrait = _make_photo(tmp_path / "lakshmi_portrait.jpg", (720, 1080), (60, 140, 90))
    landscape = _make_photo(tmp_path / "terrace_landscape.jpg", (1600, 900), (180, 150, 70))
    narration = _make_speech_wav(tmp_path / "narration.wav", duration=7.5)
    music = _make_speech_wav(tmp_path / "music.wav", duration=10.0)

    out_mp4 = tmp_path / "lakshmi_film.mp4"
    telugu_caption = "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది."
    meta = compose_slideshow_film(
        slides=[
            SlideSpec(path=portrait, caption=telugu_caption, duration_seconds=3.0),
            SlideSpec(path=landscape, caption="మేడ మీద మల్లె తోట", duration_seconds=3.0),
        ],
        output_path=out_mp4,
        narration_path=narration,
        music_path=music,
    )
    assert meta["width"] == 1280
    assert meta["height"] == 720
    assert meta["video_codec"] == "h264"
    assert meta["audio_codec"] == "aac"
    # Timeline must be long enough for the complete 7.5s narration recording
    assert meta["duration_seconds"] >= 7.5
    probe = probe_media(out_mp4)
    assert len(probe["streams"]) == 2


class _FakeQuery:
    def __init__(self, db: dict[str, list[dict]], table_name: str):
        self.db = db
        self.table_name = table_name
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, str, object]] = []
        self._limit: int | None = None
        self._order_col: str | None = None
        self._order_desc = False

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

    def order(self, col, desc=False):
        self._order_col = col
        self._order_desc = desc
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
            rec = dict(self._payload)
            rec.setdefault("id", f"{self.table_name}-{len(rows) + 1}")
            rec.setdefault("attempts", 0)
            rows.append(rec)
            return type("Res", (), {"data": [dict(rec)]})()

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            return type("Res", (), {"data": updated})()

        matched = [dict(r) for r in rows if self._matches(r)]
        if self._order_col:
            matched.sort(key=lambda x: str(x.get(self._order_col) or ""), reverse=self._order_desc)
        if self._limit is not None:
            matched = matched[: self._limit]
        return type("Res", (), {"data": matched})()


class _FakeStorageBucket:
    def __init__(self, store: dict[str, bytes], bucket: str):
        self.store = store
        self.bucket = bucket

    def download(self, path: str) -> bytes:
        return self.store[f"{self.bucket}/{path}"]

    def upload(self, path: str, data: bytes, file_options=None):
        self.store[f"{self.bucket}/{path}"] = data
        return {"path": path}

    def create_signed_url(self, path: str, expires_in: int = 900):
        return {"signedURL": f"https://storage.local/{self.bucket}/{path}?exp={expires_in}"}


class _FakeSupabase:
    def __init__(self, db: dict[str, list[dict]], storage_blobs: dict[str, bytes]):
        self.db = db
        self.storage_blobs = storage_blobs
        self.storage = self

    def table(self, name: str):
        return _FakeQuery(self.db, name)

    def from_(self, bucket: str):
        return _FakeStorageBucket(self.storage_blobs, bucket)


class _FakePatientRepo:
    def get_active_access(self, user_id: str, patient_id: str):
        if user_id == "caregiver-1" and patient_id == "patient-1":
            return {"role": "owner", "status": "active"}
        return None


def test_end_to_end_api_versioning_approval_withdrawal_retry_and_claiming(tmp_path: Path, monkeypatch):
    # Ensure both external AI video provider keys are absent
    monkeypatch.setattr(settings, "MAGIC_HOUR_API_KEY", "")
    monkeypatch.setattr(settings, "REPLICATE_API_TOKEN", "")

    portrait_bytes = _make_photo(tmp_path / "p.jpg", (640, 960), (50, 120, 80)).read_bytes()
    landscape_bytes = _make_photo(tmp_path / "l.jpg", (1280, 720), (160, 130, 70)).read_bytes()
    nar_bytes = _make_speech_wav(tmp_path / "nar.wav", duration=4.0).read_bytes()

    db: dict[str, list[dict]] = {
        "memories": [
            {
                "id": "mem-1",
                "patient_id": "patient-1",
                "title": "Lakshmi's Terrace Garden",
                "caption": "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
                "approval_status": "approved",
                "approved_at": "2026-12-01T10:00:00Z",
                "updated_at": "2026-12-01T10:00:00Z",
            },
            {
                "id": "mem-unapproved",
                "patient_id": "patient-1",
                "title": "Draft Memory",
                "caption": "Pending",
                "approval_status": "pending_review",
            },
        ],
        "memory_media": [
            {
                "id": "photo-1",
                "memory_id": "mem-1",
                "patient_id": "patient-1",
                "media_type": "image",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-1/memories/mem-1/portrait.jpg",
            },
            {
                "id": "photo-2",
                "memory_id": "mem-1",
                "patient_id": "patient-1",
                "media_type": "image",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-1/memories/mem-1/landscape.jpg",
            },
            {
                "id": "nar-1",
                "memory_id": "mem-1",
                "patient_id": "patient-1",
                "media_type": "audio",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-1/memories/mem-1/narration.wav",
            },
            {
                "id": "photo-denied",
                "memory_id": "mem-unapproved",
                "patient_id": "patient-1",
                "media_type": "image",
                "upload_status": "uploaded",
                "storage_bucket": "memory-originals",
                "storage_path": "patient/patient-1/memories/mem-unapproved/x.jpg",
            },
        ],
        "permitted_music_tracks": [
            {"id": "gentle_morning", "title": "Gentle Morning Acoustic", "mood": "calm", "is_active": True}
        ],
        "video_jobs": [],
        "caregiver_patient_access": [{"patient_id": "patient-1", "caregiver_id": "caregiver-1", "status": "active"}],
        "reminiscence_sessions": [
            {
                "id": "11111111-1111-4111-8111-111111111111",
                "patient_id": "patient-1",
                "status": "active",
                "created_by": "caregiver-1",
                "started_at": datetime.now(timezone.utc).isoformat(),
                "access_token_hash": "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918",  # sha256("admin")
            }
        ],
        "notifications": [],
    }
    blobs = {
        "memory-originals/patient/patient-1/memories/mem-1/portrait.jpg": portrait_bytes,
        "memory-originals/patient/patient-1/memories/mem-1/landscape.jpg": landscape_bytes,
        "memory-originals/patient/patient-1/memories/mem-1/narration.wav": nar_bytes,
    }
    fake_sb = _FakeSupabase(db, blobs)

    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id="caregiver-1", email="c@example.com")
    app.dependency_overrides[get_patient_repository] = lambda: _FakePatientRepo()

    try:
        with (
            patch("app.api.v1.videos.get_supabase_admin", return_value=fake_sb),
            patch("app.api.v1.sessions.get_supabase_admin", return_value=fake_sb),
            patch("app.api.v1.videos.process_video_job", side_effect=lambda *a, **kw: None),
        ):
            client = TestClient(app)

            # 1. Denied media: unapproved photo rejected
            r_denied = client.post(
                "/api/v1/videos",
                json={"patient_id": "patient-1", "photo_ids": ["photo-denied"], "title": "Denied"},
            )
            assert r_denied.status_code == 403

            # 2. Happy path: create film job with default ffmpeg_slideshow provider
            r_create = client.post(
                "/api/v1/videos",
                json={
                    "patient_id": "patient-1",
                    "title": "Lakshmi's Terrace Garden",
                    "photo_ids": ["photo-1", "photo-2"],
                    "captions": [
                        "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
                        "మేడ మీద మల్లె తోట",
                    ],
                    "narration_media_id": "nar-1",
                    "music_track_id": "gentle_morning",
                },
            )
            assert r_create.status_code == 202
            job = r_create.json()
            assert job["provider"] == "ffmpeg_slideshow"
            assert job["status"] == "queued"
            assert job["version_number"] == 1
            job_id = job["id"]
            version_id = job["film_version_id"]

            # 3. Render job via worker & test concurrent claiming
            res_render = process_video_job(job_id, sb=fake_sb, worker_id="worker-1")
            assert res_render["status"] == "ready"
            assert res_render["output_path"] in {k.split("/", 1)[1] for k in blobs}

            # Second concurrent claim must NOT re-render
            res_second = process_video_job(job_id, sb=fake_sb, worker_id="worker-2")
            assert res_second.get("claimed") is False

            # 4. Caregiver preview URL is present when ready for review
            r_status = client.get(f"/api/v1/videos/{job_id}")
            assert r_status.status_code == 200
            assert r_status.json()["review_state"] == "ready_for_review"
            assert r_status.json()["signed_url"]

            # 5. Patient playback BEFORE approval must be blocked (403)
            r_play_before = client.get(f"/api/v1/sessions/11111111-1111-4111-8111-111111111111/videos/{job_id}/playback?token=admin")
            assert r_play_before.status_code == 403

            # 6. Caregiver approves exact version -> patient playback succeeds
            r_approve = client.post(f"/api/v1/videos/{job_id}/approve")
            assert r_approve.status_code == 200
            assert r_approve.json()["approval_status"] == "approved"

            r_play_ok = client.get(
                f"/api/v1/sessions/11111111-1111-4111-8111-111111111111/videos/{job_id}/playback?token=admin&film_version_id={version_id}"
            )
            assert r_play_ok.status_code == 200
            assert r_play_ok.json()["signed_url"].startswith("https://storage.local/generated-video/")

            # 7. Source withdrawal after approval blocks new patient playback URLs
            db["memories"][0]["approval_status"] = "pending_review"
            r_play_withdrawn = client.get(f"/api/v1/sessions/11111111-1111-4111-8111-111111111111/videos/{job_id}/playback?token=admin")
            assert r_play_withdrawn.status_code == 403
            assert r_play_withdrawn.json()["error"]["code"] == "SOURCE_MEDIA_WITHDRAWN"

            # 8. Retry resets status to queued
            r_retry = client.post(f"/api/v1/videos/{job_id}/retry")
            assert r_retry.status_code == 202
            assert r_retry.json()["status"] == "queued"
    finally:
        app.dependency_overrides.clear()


def test_multi_memory_up_to_ten_and_synthesized_narration(tmp_path: Path, monkeypatch):
    """Submitting 10 multi-photo memories with enable_narration=True renders H.264 + AAC narration."""
    photo_bytes = _make_photo(tmp_path / "p.jpg", (640, 480), (90, 130, 110)).read_bytes()
    tts_wav_bytes = _make_speech_wav(tmp_path / "tts.wav", duration=2.0).read_bytes()

    memories = []
    media = []
    blobs = {}
    for i in range(10):
        mid = f"mem-{i}"
        memories.append(
            {
                "id": mid,
                "patient_id": "patient-1",
                "title": f"Memory {i + 1}",
                "caption": f"Story caption {i + 1}",
                "approval_status": "approved",
                "approved_at": "2026-12-01T10:00:00Z",
                "updated_at": "2026-12-01T10:00:00Z",
            }
        )
        for j in range(3):
            pid = f"photo-{i}-{j}"
            path = f"patient/patient-1/memories/{mid}/{pid}.jpg"
            media.append(
                {
                    "id": pid,
                    "memory_id": mid,
                    "patient_id": "patient-1",
                    "media_type": "image",
                    "upload_status": "uploaded",
                    "storage_bucket": "memory-originals",
                    "storage_path": path,
                    "alt_text": f"Memory {i + 1} slide {j + 1}",
                    "sort_order": j,
                }
            )
            blobs[f"memory-originals/{path}"] = photo_bytes

    db = {
        "memories": memories,
        "memory_media": media,
        "permitted_music_tracks": [{"id": "gentle_morning", "title": "Gentle Morning", "mood": "calm", "is_active": True}],
        "video_jobs": [],
        "notifications": [],
    }
    fake_sb = _FakeSupabase(db, blobs)
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id="caregiver-1", email="c@example.com")
    app.dependency_overrides[get_patient_repository] = lambda: _FakePatientRepo()

    try:
        with (
            patch("app.api.v1.videos.get_supabase_admin", return_value=fake_sb),
            patch("app.api.v1.videos.process_video_job", side_effect=lambda *a, **kw: None),
            patch(
                "app.workers.video_worker.speech_provider.synthesize",
                return_value=(tts_wav_bytes, "audio/wav", "test-tts", 5),
            ),
        ):
            client = TestClient(app)
            r_create = client.post(
                "/api/v1/videos",
                json={
                    "patient_id": "patient-1",
                    "title": "Ten Best Memories Film",
                    "memory_ids": [f"mem-{i}" for i in range(10)],
                    "enable_narration": True,
                    "music_track_id": "gentle_morning",
                    "language": "en",
                },
            )
            assert r_create.status_code == 202
            job = r_create.json()
            assert len(job["storyboard_json"]) == 30
            assert len(job["source_memory_ids"]) == 10

            res_render = process_video_job(job["id"], sb=fake_sb, worker_id="worker-nar")
            assert res_render["status"] == "ready"
            meta = res_render["output_metadata_json"]
            assert meta["has_audio"] is True
            assert meta["audio_codec"] == "aac"
            assert meta["video_codec"] == "h264"
    finally:
        app.dependency_overrides.clear()
