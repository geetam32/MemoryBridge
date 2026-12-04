# FFmpeg Family Memory-Film Backend Handoff

## 1. System & Deployment Requirements
- **FFmpeg & ffprobe** in `PATH` with `libx264`, `aac`, and `libass` (for HarfBuzz Telugu text shaping).
- **Telugu-capable font:**
  - **Windows:** `C:/Windows/Fonts/Nirmala.ttc` (built-in)
  - **Linux / Render:** Install `fonts-noto-core` (or `NotoSansTelugu-Regular.ttf`), or set `TELUGU_FONT_PATH`.
- **Database Migration:** Apply `supabase/migrations/005_ffmpeg_memory_films.sql` in Supabase SQL Editor.

## 2. Exact Commands to Start API & Standalone Worker

### Start FastAPI Backend
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Start Standalone Video Worker
```powershell
cd backend
python -m app.workers.video_worker
```

---

## 3. API Integration Examples (`curl`)

### A. Create a Memory Film (`POST /api/v1/videos`)
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/videos" \
  -H "Authorization: Bearer <CAREGIVER_JWT>" \
  -H "Content-Type: application/json" \
  -d '{
    "patient_id": "<PATIENT_UUID>",
    "title": "Lakshmi'\''s Terrace Garden",
    "provider": "ffmpeg_slideshow",
    "aspect_ratio": "16:9",
    "photo_ids": ["<PORTRAIT_PHOTO_UUID>", "<LANDSCAPE_PHOTO_UUID>"],
    "captions": [
      "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
      "మేడ మీద మల్లె తోట"
    ],
    "narration_media_id": "<APPROVED_AUDIO_UUID>",
    "music_track_id": "gentle_morning"
  }'
```
**Sample Response (`202 Accepted`):**
```json
{
  "id": "b1f2c3d4-0000-4000-8000-000000000001",
  "patient_id": "<PATIENT_UUID>",
  "title": "Lakshmi's Terrace Garden",
  "provider": "ffmpeg_slideshow",
  "status": "queued",
  "review_state": "queued",
  "approval_status": "pending_review",
  "film_version_id": "a9e8d7c6-0000-4000-8000-000000000002",
  "version_number": 1,
  "signed_url": null
}
```

### B. Poll Status & Get Caregiver Preview (`GET /api/v1/videos/{job_id}`)
```bash
curl "http://127.0.0.1:8000/api/v1/videos/<JOB_ID>" \
  -H "Authorization: Bearer <CAREGIVER_JWT>"
```
**Sample Response (`200 OK`, Ready for Review):**
```json
{
  "id": "<JOB_ID>",
  "status": "ready",
  "review_state": "ready_for_review",
  "approval_status": "pending_review",
  "film_version_id": "<FILM_VERSION_ID>",
  "version_number": 1,
  "output_duration_seconds": 10.6,
  "signed_url": "https://<SUPABASE_PROJECT>.supabase.co/storage/v1/object/sign/generated-video/..."
}
```

### C. Retry a Failed Job (`POST /api/v1/videos/{job_id}/retry`)
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/videos/<JOB_ID>/retry" \
  -H "Authorization: Bearer <CAREGIVER_JWT>"
```
**Sample Response (`202 Accepted`):**
```json
{
  "id": "<JOB_ID>",
  "status": "queued",
  "progress": 5,
  "error_code": null,
  "error_message": null
}
```

### D. Approve Exact Film Version (`POST /api/v1/videos/{job_id}/approve`)
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/videos/<JOB_ID>/approve" \
  -H "Authorization: Bearer <CAREGIVER_JWT>"
```
**Sample Response (`200 OK`):**
```json
{
  "id": "<JOB_ID>",
  "status": "ready",
  "approval_status": "approved",
  "film_version_id": "<FILM_VERSION_ID>",
  "version_number": 1,
  "approved_at": "2026-12-02T18:30:00Z"
}
```

### E. Request Patient Playback URL (`GET /api/v1/sessions/{session_id}/videos/{job_id}/playback`)
```bash
curl "http://127.0.0.1:8000/api/v1/sessions/<SESSION_ID>/videos/<JOB_ID>/playback?token=<SESSION_TOKEN>&film_version_id=<FILM_VERSION_ID>"
```
**Sample Response (`200 OK`):**
```json
{
  "job_id": "<JOB_ID>",
  "film_version_id": "<FILM_VERSION_ID>",
  "version_number": 1,
  "title": "Lakshmi's Terrace Garden",
  "duration_seconds": 10.6,
  "expires_in_seconds": 900,
  "signed_url": "https://<SUPABASE_PROJECT>.supabase.co/storage/v1/object/sign/generated-video/..."
}
```

---

## 4. Cost Note
- **FFmpeg rendering (`ffmpeg_slideshow`):** **$0 external video API fee** — all rendering, Telugu captioning, audio ducking, and MP4 composition run locally on the backend/worker host.
- **Infrastructure:** Standard server hosting (Render/Compute) and private object storage/egress (Supabase Storage) costs still apply.
