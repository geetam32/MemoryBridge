# Telugu Voice-Companion Backend Handoff (Memora)

## 1. Starting the API
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Apply [006_telugu_voice_companion.sql](file:///c:/Users/TADEPALLI%20JACOBRAJU/OneDrive/Desktop/hackoverflow/memorybridge/supabase/migrations/006_telugu_voice_companion.sql) in Supabase Dashboard → SQL Editor before using the new companion endpoints.

---

## 2. Frontend API Contract & `curl` Examples

### A. Open Memory (`GET /api/v1/sessions/{session_id}/memories/{memory_id}/companion`)
```bash
curl "http://127.0.0.1:8000/api/v1/sessions/<SESSION_ID>/memories/<MEMORY_ID>/companion?token=<SESSION_TOKEN>&language=te"
```
**Sample Response (`200 OK`):**
```json
{
  "request_id": "d1a2b3c4-0000-4000-8000-000000000001",
  "session_id": "<SESSION_ID>",
  "memory_id": "<MEMORY_ID>",
  "title": "Lakshmi's Terrace Garden",
  "approved_caption": "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
  "story_text": "లక్ష్మి తన ఇంటి మేడ మీద మల్లె మొక్కను పెంచింది.",
  "tap_questions": [
    { "question_id": "where_was_this", "label": "ఇది ఎక్కడ?", "has_approved_answer": true, "has_saved_audio": true },
    { "question_id": "who_is_pictured", "label": "ఇందులో ఎవరు ఉన్నారు?", "has_approved_answer": true, "has_saved_audio": false },
    { "question_id": "play_story", "label": "కథ వినండి", "has_approved_answer": true, "has_saved_audio": true }
  ],
  "recordings": [
    { "media_id": "<MEDIA_ID>", "signed_url": "https://.../story.mp3?token=...", "mime_type": "audio/mpeg" }
  ]
}
```

### B. Ask by Tap (`POST /api/v1/sessions/{session_id}/memories/{memory_id}/companion/tap`)
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/sessions/<SESSION_ID>/memories/<MEMORY_ID>/companion/tap?token=<SESSION_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"question_id": "where_was_this", "language": "te"}'
```
**Sample Response (`200 OK`):**
```json
{
  "request_id": "e2b3c4d5-0000-4000-8000-000000000002",
  "session_id": "<SESSION_ID>",
  "memory_id": "<MEMORY_ID>",
  "reply_type": "approved_answer",
  "question_id": "where_was_this",
  "response_text": "ఇంటి మేడ మీద.",
  "answer_revision": 1,
  "audio_status": "ready",
  "audio_source": "caregiver_recording",
  "audio_url": "https://.../where_answer.mp3?token=...",
  "audio_mime_type": "audio/mpeg",
  "fallback_action": null
}
```

### C. Ask by Voice (`POST /api/v1/sessions/{session_id}/memories/{memory_id}/companion/voice`)
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/sessions/<SESSION_ID>/memories/<MEMORY_ID>/companion/voice?token=<SESSION_TOKEN>" \
  -F "language=te" \
  -F "audio=@question.webm;type=audio/webm"
```
**Sample Response (`200 OK`, Missing Info Fallback):**
```json
{
  "request_id": "f3c4d5e6-0000-4000-8000-000000000003",
  "session_id": "<SESSION_ID>",
  "memory_id": "<MEMORY_ID>",
  "reply_type": "missing_info",
  "question_id": null,
  "transcript": "ఈ మొక్కను నాకు ఎవరు ఇచ్చారు?",
  "response_text": "ఈ వివరం ఇంకా చేర్చబడలేదు. ఈ కథను మళ్లీ వినాలా?",
  "audio_status": "ready",
  "audio_source": "synthesized_tts",
  "audio_url": "https://.../missing_info.mp3?token=...",
  "fallback_action": "play_story"
}
```

### D. Speech Provider Unavailable Fallback (`SPEECH_PROVIDER=disabled`)
```json
{
  "request_id": "a4d5e6f7-0000-4000-8000-000000000004",
  "session_id": "<SESSION_ID>",
  "memory_id": "<MEMORY_ID>",
  "reply_type": "speech_unavailable",
  "question_id": null,
  "transcript": "",
  "response_text": "ఇప్పుడు వాయిస్ గుర్తింపు అందుబాటులో లేదు. దయచేసి క్రింది ప్రశ్నలలో ఒకదాన్ని నొక్కండి.",
  "audio_status": "unavailable",
  "audio_url": null,
  "fallback_action": "use_tap_questions"
}
```

---

## 3. Cost & Caching Note
- **Azure AI Speech F0 Free Tier:** Includes **500,000 neural TTS characters/month** and **5 hours/month** of real-time speech-to-text (`te-IN`, `te-IN-ShrutiNeural` / `te-IN-MohanNeural`).
- **Cached Audio Reuse:** Synthesized replies are stored once in the private `voice-recordings` bucket and indexed in `companion_audio_cache` by `(memory_id, question_id, answer_revision, locale, voice_name, content_hash)`. Repeat tap/voice questions reuse the cached MP3 with **$0 additional TTS cost**, while any edited or withdrawn answer bumps `answer_revision` / `content_hash` and never serves stale audio.
- **Storage:** Standard Supabase Storage and egress rates apply for saved caregiver recordings and cached TTS MP3s.
