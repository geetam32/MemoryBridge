from __future__ import annotations

import base64
import hashlib
import json
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, Form, Header, Query, Request, UploadFile, status
from postgrest.exceptions import APIError
from postgrest.exceptions import APIError as PostgrestAPIError
from pydantic import BaseModel, Field

from app.agents.conversation_companion import (
    CompanionMemorySelection,
    select_memory_companion_reply,
)
from app.agents.orchestrator import orchestrator
from app.agents.voice_navigator import classify_voice_navigation_intent
from app.api.deps import get_current_user, require_patient_access, require_patient_owner
from app.api.v1.sessions import authorize_session_access, session_collection_memory_ids
from app.core.config import settings
from app.core.errors import AppError
from app.core.security import AuthenticatedUser
from app.providers.speech import speech_provider
from app.repositories.patient_repository import get_supabase_admin
from app.schemas.voice_navigation import VoiceNavigationContext, VoiceNavigationRequest
from app.services.voice_navigation_service import voice_navigation_service

router = APIRouter(tags=["conversation"])

BUILTIN_TAP_QUESTIONS = [
    {"question_id": "where_was_this", "label_te": "ఇది ఎక్కడ?", "label_en": "Where was this?"},
    {"question_id": "who_is_pictured", "label_te": "ఇందులో ఎవరు ఉన్నారు?", "label_en": "Who is pictured?"},
    {"question_id": "play_story", "label_te": "కథ వినండి", "label_en": "Play story"},
]


class SynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "te", "mixed"] = "en"


class TapQuestionRequest(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=80)
    language: Literal["en", "te", "mixed"] = "te"
    request_id: str | None = None


def _speech_consent(sb: Any, patient_id: str) -> dict[str, Any]:
    try:
        result = (sb.table("patients").select("speech_cloud_consent,speech_consent_updated_at")
                  .eq("id", patient_id).limit(1).execute())
    except APIError:
        return {}
    row = result.data[0] if result.data else {}
    return row if row.get("speech_cloud_consent") is True else {}


def _require_speech_consent(sb: Any, patient_id: str) -> None:
    if not _speech_consent(sb, patient_id):
        raise AppError(403, "SPEECH_CONSENT_REQUIRED", "Caregiver consent is required for cloud speech.")


def _rank_memories_for_query(memories: list[dict[str, Any]], query: str, limit: int = 16) -> list[dict[str, Any]]:
    """Prioritize memories matching participant query words while keeping recent context."""
    tokens = {tok.strip(".,!?;:\"'()[]").lower() for tok in (query or "").split() if len(tok.strip(".,!?;:\"'()[]")) >= 3}
    if not tokens or len(memories) <= limit:
        return memories[:limit]

    scored: list[tuple[int, int, dict[str, Any]]] = []
    for idx, mem in enumerate(memories):
        haystack = " ".join(
            str(mem.get(k) or "")
            for k in ("title", "caption", "story_text", "category", "people_notes", "location_text")
        ).lower()
        hits = sum(1 for tok in tokens if tok in haystack)
        scored.append((hits, -idx, mem))

    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [item[2] for item in scored[:limit]]


def _load_authorized_memory_bundle(
    sb: Any,
    *,
    session_row: dict[str, Any],
    memory_id: str,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    """Load the current approved memory, reviewed answers and uploaded recordings for the visit."""
    patient_id = session_row["patient_id"]
    mem_res = (
        sb.table("memories")
        .select("*")
        .eq("id", memory_id)
        .eq("patient_id", patient_id)
        .eq("approval_status", "approved")
        .limit(1)
        .execute()
    )
    if not mem_res.data:
        raise AppError(404, "MEMORY_NOT_FOUND", "Approved memory not found for this session.")
    memory = mem_res.data[0]

    # If session is scoped to a collection, verify memory belongs to that collection
    scope = session_collection_memory_ids(sb, session_row)
    if scope is not None and memory_id not in scope:
        raise AppError(403, "MEMORY_OUT_OF_SESSION_SCOPE", "Memory is not part of this session's collection.")

    try:
        ans_res = (
            sb.table("memory_companion_answers")
            .select("*")
            .eq("memory_id", memory_id)
            .eq("patient_id", patient_id)
            .eq("approval_status", "approved")
            .execute()
        )
        approved_answers = ans_res.data or []
    except APIError as exc:
        if exc.code not in {"PGRST205", "42P01"}:
            raise
        approved_answers = []

    audio_res = (
        sb.table("memory_media")
        .select("*")
        .eq("memory_id", memory_id)
        .eq("patient_id", patient_id)
        .eq("media_type", "audio")
        .eq("upload_status", "uploaded")
        .order("sort_order")
        .execute()
    )
    approved_audio = audio_res.data or []

    return memory, approved_answers, approved_audio


def _build_tap_questions(
    memory: dict[str, Any],
    approved_answers: list[dict[str, Any]],
    approved_audio: list[dict[str, Any]],
    language: str,
) -> list[dict[str, Any]]:
    answers_by_qid = {str(a["question_id"]): a for a in approved_answers}
    audio_ids = {str(a["id"]) for a in approved_audio}
    questions: list[dict[str, Any]] = []
    seen: set[str] = set()

    for item in BUILTIN_TAP_QUESTIONS:
        qid = item["question_id"]
        seen.add(qid)
        ans = answers_by_qid.get(qid)
        has_answer = bool(ans)
        if qid == "where_was_this" and memory.get("location_text"):
            has_answer = True
        if qid == "who_is_pictured" and (memory.get("group_caption") or memory.get("people_notes")):
            has_answer = True
        if qid == "play_story" and (memory.get("story_text") or memory.get("caption") or approved_audio):
            has_answer = True

        rec_id = ans.get("approved_recording_media_id") if ans else None
        has_saved_audio = bool(
            (rec_id and str(rec_id) in audio_ids) or (qid == "play_story" and approved_audio)
        )
        label = ans["question_text"] if ans else (item["label_en"] if language == "en" else item["label_te"])
        questions.append(
            {
                "question_id": qid,
                "label": label,
                "has_approved_answer": has_answer,
                "has_saved_audio": has_saved_audio,
            }
        )

    for qid, ans in answers_by_qid.items():
        if qid in seen:
            continue
        rec_id = ans.get("approved_recording_media_id")
        questions.append(
            {
                "question_id": qid,
                "label": ans["question_text"],
                "has_approved_answer": True,
                "has_saved_audio": bool(rec_id and str(rec_id) in audio_ids),
            }
        )
    return questions


def _create_signed_audio_url(sb: Any, bucket: str, path: str, expires_in: int = 900) -> str | None:
    try:
        res = sb.storage.from_(bucket).create_signed_url(path, expires_in)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None


def _resolve_reply_audio(
    sb: Any,
    *,
    patient_id: str,
    memory_id: str,
    selection: CompanionMemorySelection,
    approved_audio: list[dict[str, Any]],
    language: str,
) -> dict[str, Any]:
    """
    Resolve playable audio in priority order:
    1. Caregiver-approved recording attached to the answer/story
    2. Cached synthesized audio in private storage keyed to (answer_revision, locale, voice, content_hash)
    3. Synthesize via SpeechProvider (only if speech_cloud_consent is True) and cache privately
    4. Graceful unavailable status so frontend can show text or offer story playback
    """
    audio_by_id = {str(a["id"]): a for a in approved_audio}

    # 1. Caregiver-approved recording
    if selection.preferred_recording_media_id and selection.preferred_recording_media_id in audio_by_id:
        asset = audio_by_id[selection.preferred_recording_media_id]
        url = _create_signed_audio_url(
            sb, asset.get("storage_bucket", "memory-originals"), asset["storage_path"]
        )
        if url:
            return {
                "audio_status": "ready",
                "audio_source": "caregiver_recording",
                "audio_url": url,
                "audio_mime_type": asset.get("mime_type") or "audio/mpeg",
            }

    consent = _speech_consent(sb, patient_id)
    if not consent:
        return {
            "audio_status": "consent_required",
            "audio_source": None,
            "audio_url": None,
            "audio_mime_type": None,
        }

    epoch = consent.get("speech_consent_updated_at")
    if not epoch:
        return {"audio_status": "unavailable", "audio_source": None, "audio_url": None, "audio_mime_type": None}

    qid = selection.question_id or selection.reply_type
    locale = "en-IN" if language == "en" else (settings.AZURE_SPEECH_LOCALE or "te-IN")
    voice_name = (
        "en-IN-NeerjaNeural" if language == "en" else (settings.AZURE_SPEECH_VOICE or "te-IN-ShrutiNeural")
    )
    content_hash = hashlib.sha256(
        f"{patient_id}:{memory_id}:{epoch}:{qid}:{selection.answer_revision}:{locale}:{voice_name}:{selection.response_text}".encode("utf-8")
    ).hexdigest()

    try:
        cache_res = (
            sb.table("companion_audio_cache")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("memory_id", memory_id)
            .eq("question_id", qid)
            .eq("answer_revision", selection.answer_revision)
            .eq("locale", locale)
            .eq("voice_name", voice_name)
            .eq("content_hash", content_hash)
            .limit(1)
            .execute()
        )
        if cache_res.data:
            cached = cache_res.data[0]
            url = _create_signed_audio_url(sb, cached["storage_bucket"], cached["storage_path"])
            if url:
                return {
                    "audio_status": "ready",
                    "audio_source": "cached_tts",
                    "audio_url": url,
                    "audio_mime_type": cached.get("mime_type") or "audio/mpeg",
                }
    except APIError:
        pass

    try:
        tts_bytes, tts_mime, _model, _lat = speech_provider.synthesize(
            text=selection.response_text,
            language=language,
            voice_name=voice_name,
        )
        ext = "wav" if "wav" in tts_mime else "mp3"
        storage_path = (
            f"patient/{patient_id}/companion/{memory_id}/"
            f"{qid}_v{selection.answer_revision}_{content_hash[:12]}.{ext}"
        )
        sb.storage.from_("voice-recordings").upload(
            storage_path,
            tts_bytes,
            file_options={"content-type": tts_mime, "upsert": "true"},
        )
        sb.table("companion_audio_cache").insert(
            {
                "patient_id": patient_id,
                "memory_id": memory_id,
                "question_id": qid,
                "answer_revision": selection.answer_revision,
                "locale": locale,
                "voice_name": voice_name,
                "content_hash": content_hash,
                "storage_bucket": "voice-recordings",
                "storage_path": storage_path,
                "mime_type": tts_mime,
            }
        ).execute()
        url = _create_signed_audio_url(sb, "voice-recordings", storage_path)
        if url:
            return {
                "audio_status": "ready",
                "audio_source": "synthesized_tts",
                "audio_url": url,
                "audio_mime_type": tts_mime,
            }
    except Exception:
        pass

    # 4. Unavailable audio fallback (text remains intact)
    return {
        "audio_status": "unavailable",
        "audio_source": None,
        "audio_url": None,
        "audio_mime_type": None,
    }


@router.get("/sessions/{session_id}/memories/{memory_id}/companion")
def open_memory_companion(
    session_id: str,
    memory_id: str,
    language: Literal["en", "te", "mixed"] = Query(default="te"),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Open a specific approved memory for the Telugu voice companion."""
    request_id = str(uuid.uuid4())
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    memory, approved_answers, approved_audio = _load_authorized_memory_bundle(
        sb, session_row=session_row, memory_id=memory_id
    )

    recordings = []
    for asset in approved_audio:
        recordings.append(
            {
                "media_id": asset["id"],
                "signed_url": _create_signed_audio_url(
                    sb, asset.get("storage_bucket", "memory-originals"), asset["storage_path"]
                ),
                "mime_type": asset.get("mime_type") or "audio/mpeg",
            }
        )

    return {
        "request_id": request_id,
        "session_id": session_id,
        "memory_id": str(memory["id"]),
        "title": memory.get("title"),
        "approved_caption": memory.get("caption") or "",
        "story_text": memory.get("story_text") or "",
        "location_text": memory.get("location_text"),
        "group_caption": memory.get("group_caption"),
        "tap_questions": _build_tap_questions(memory, approved_answers, approved_audio, language),
        "recordings": recordings,
    }


@router.post("/sessions/{session_id}/memories/{memory_id}/companion/tap")
def ask_companion_by_tap(
    session_id: str,
    memory_id: str,
    payload: TapQuestionRequest,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Answer a tapped question for the active approved memory with saved or synthesized audio."""
    request_id = payload.request_id or str(uuid.uuid4())
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    memory, approved_answers, approved_audio = _load_authorized_memory_bundle(
        sb, session_row=session_row, memory_id=memory_id
    )

    selection = select_memory_companion_reply(
        memory=memory,
        approved_answers=approved_answers,
        approved_audio_media=approved_audio,
        question_id=payload.question_id,
        language=payload.language,
    )
    audio_meta = _resolve_reply_audio(
        sb,
        patient_id=session_row["patient_id"],
        memory_id=memory_id,
        selection=selection,
        approved_audio=approved_audio,
        language=payload.language,
    )
    fallback_action = selection.fallback_action or (
        "show_text" if audio_meta["audio_status"] != "ready" else None
    )

    return {
        "request_id": request_id,
        "session_id": session_id,
        "memory_id": memory_id,
        "reply_type": selection.reply_type,
        "question_id": selection.question_id,
        "response_text": selection.response_text,
        "answer_revision": selection.answer_revision,
        "audio_status": audio_meta["audio_status"],
        "audio_source": audio_meta["audio_source"],
        "audio_url": audio_meta["audio_url"],
        "audio_mime_type": audio_meta["audio_mime_type"],
        "fallback_action": fallback_action,
        "tap_questions": _build_tap_questions(memory, approved_answers, approved_audio, payload.language),
        "language": payload.language,
    }


@router.post("/sessions/{session_id}/memories/{memory_id}/companion/voice")
async def ask_companion_by_voice(
    session_id: str,
    memory_id: str,
    audio: UploadFile = File(...),
    language: Literal["en", "te", "mixed"] = Form("te"),
    request_id: str | None = Form(default=None),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Accept microphone audio, enforce consent, transcribe in te-IN, and return an approved reply."""
    req_id = request_id or str(uuid.uuid4())
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    memory, approved_answers, approved_audio = _load_authorized_memory_bundle(
        sb, session_row=session_row, memory_id=memory_id
    )

    audio_bytes = await audio.read()
    _require_speech_consent(sb, session_row["patient_id"])
    mime_type = audio.content_type or "audio/webm"
    tap_questions = _build_tap_questions(memory, approved_answers, approved_audio, language)

    transcript = ""
    stt_provider_used = None
    try:
        transcript, stt_provider_used, _stt_model, _stt_latency = speech_provider.transcribe(
            audio_bytes=audio_bytes,
            mime_type=mime_type,
            language_hint=language,
        )
    except AppError as exc:
        if exc.code in {"SPEECH_PROVIDER_DISABLED", "AZURE_SPEECH_NOT_CONFIGURED", "AZURE_STT_FAILED", "STT_FAILED"}:
            return {
                "request_id": req_id,
                "session_id": session_id,
                "memory_id": memory_id,
                "reply_type": "speech_unavailable",
                "question_id": None,
                "transcript": "",
                "response_text": "ఇప్పుడు వాయిస్ గుర్తింపు అందుబాటులో లేదు. దయచేసి క్రింది ప్రశ్నలలో ఒకదాన్ని నొక్కండి.",
                "audio_status": "unavailable",
                "audio_source": None,
                "audio_url": None,
                "audio_mime_type": None,
                "fallback_action": "use_tap_questions",
                "tap_questions": tap_questions,
                "language": language,
            }
        raise

    if not transcript.strip():
        return {
            "request_id": req_id,
            "session_id": session_id,
            "memory_id": memory_id,
            "reply_type": "unclear_transcription",
            "question_id": None,
            "transcript": "",
            "response_text": "మీరు చెప్పినది స్పష్టంగా వినిపించలేదు. మళ్లీ ప్రయత్నించండి లేదా క్రింది ప్రశ్నను నొక్కండి.",
            "audio_status": "unavailable",
            "audio_source": None,
            "audio_url": None,
            "audio_mime_type": None,
            "fallback_action": "use_tap_questions",
            "tap_questions": tap_questions,
            "language": language,
        }

    selection = select_memory_companion_reply(
        memory=memory,
        approved_answers=approved_answers,
        approved_audio_media=approved_audio,
        transcript=transcript,
        language=language,
    )
    audio_meta = _resolve_reply_audio(
        sb,
        patient_id=session_row["patient_id"],
        memory_id=memory_id,
        selection=selection,
        approved_audio=approved_audio,
        language=language,
    )
    fallback_action = selection.fallback_action or (
        "show_text" if audio_meta["audio_status"] != "ready" else None
    )

    return {
        "request_id": req_id,
        "session_id": session_id,
        "memory_id": memory_id,
        "reply_type": selection.reply_type,
        "question_id": selection.question_id,
        "transcript": transcript,
        "stt_provider": stt_provider_used,
        "response_text": selection.response_text,
        "answer_revision": selection.answer_revision,
        "audio_status": audio_meta["audio_status"],
        "audio_source": audio_meta["audio_source"],
        "audio_url": audio_meta["audio_url"],
        "audio_mime_type": audio_meta["audio_mime_type"],
        "fallback_action": fallback_action,
        "tap_questions": tap_questions,
        "language": language,
    }


def _parse_nav_context(context_json: str | dict[str, Any] | None) -> VoiceNavigationContext:
    if isinstance(context_json, dict):
        try:
            return VoiceNavigationContext.model_validate(context_json)
        except Exception:
            return VoiceNavigationContext()
    if isinstance(context_json, str) and context_json.strip():
        try:
            parsed = json.loads(context_json)
            if isinstance(parsed, dict):
                return VoiceNavigationContext.model_validate(parsed)
        except Exception:
            pass
    return VoiceNavigationContext()


@router.post("/sessions/{session_id}/voice-navigate")
async def voice_navigate(
    session_id: str,
    request: Request,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Classify and execute natural-language photo/memory navigation commands for a patient session."""
    request_id = str(uuid.uuid4())
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()
    speech_consent = bool(_speech_consent(sb, patient_id))
    patient_row = {
        "id": patient_id,
        "speech_cloud_consent": speech_consent,
        "preferred_language": session_row.get("language") or "en",
    }

    content_type = (request.headers.get("content-type") or "").lower()
    language: Literal["en", "te", "mixed"] = "en"
    synthesize_speech = True
    transcript = ""
    nav_ctx = VoiceNavigationContext()

    if "application/json" in content_type:
        body = await request.json()
        parsed_req = VoiceNavigationRequest.model_validate(body)
        transcript = parsed_req.text.strip()
        language = parsed_req.language
        synthesize_speech = parsed_req.synthesize_speech
        nav_ctx = parsed_req.context
    else:
        form = await request.form()
        raw_lang = str(form.get("language") or patient_row.get("preferred_language") or "en")
        language = raw_lang if raw_lang in ("en", "te", "mixed") else "en"
        synth_val = str(form.get("synthesize_speech") or "true").strip().lower()
        synthesize_speech = synth_val not in ("false", "0", "no")
        nav_ctx = _parse_nav_context(str(form.get("context_json") or ""))
        transcript = str(form.get("text") or "").strip()

        audio_file = form.get("audio")
        if audio_file is not None and hasattr(audio_file, "read"):
            if not speech_consent:
                raise AppError(
                    status_code=403,
                    code="SPEECH_CONSENT_REQUIRED",
                    message="Caregiver consent is required before sending microphone audio to cloud speech services.",
                )
            audio_bytes = await audio_file.read()
            mime_type = getattr(audio_file, "content_type", None) or "audio/webm"
            try:
                transcript, _stt_p, _stt_m, _stt_l = speech_provider.transcribe(
                    audio_bytes=audio_bytes,
                    mime_type=mime_type,
                    language_hint=language,
                )
            except AppError as exc:
                if exc.code in {"SPEECH_PROVIDER_DISABLED", "AZURE_SPEECH_NOT_CONFIGURED", "AZURE_STT_FAILED", "STT_FAILED"}:
                    transcript = ""
                else:
                    raise
            if not transcript.strip():
                fallback = voice_navigation_service.execute_navigation(
                    sb=sb,
                    session_row=session_row,
                    patient_row=patient_row,
                    transcript="",
                    language=language,
                    context=nav_ctx,
                    synthesize_speech=False,
                    request_id=request_id,
                    use_llm=False,
                )
                return fallback.model_dump()

    if not transcript.strip():
        raise AppError(400, "EMPTY_INPUT", "Please speak or type a command.")

    result = voice_navigation_service.execute_navigation(
        sb=sb,
        session_row=session_row,
        patient_row=patient_row,
        transcript=transcript,
        language=language,
        context=nav_ctx,
        synthesize_speech=synthesize_speech,
        request_id=request_id,
    )
    return result.model_dump()


@router.post("/conversation/turn")
async def conversation_turn(
    session_id: str = Form(...),
    language: Literal["en", "te", "mixed"] = Form("en"),
    text: str | None = Form(default=None),
    memory_id: str | None = Form(default=None),
    context_json: str | None = Form(default=None),
    synthesize_speech: bool = Form(default=True),
    audio: UploadFile | None = File(default=None),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Legacy compatible conversation turn endpoint with explicit request_id and audio_status."""
    request_id = str(uuid.uuid4())
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]
    sb = get_supabase_admin()

    transcript = (text or "").strip()
    stt_info = None
    if audio is not None:
        audio_bytes = await audio.read()
        _require_speech_consent(sb, patient_id)
        mime_type = audio.content_type or "audio/webm"
        transcript, stt_provider, stt_model, stt_latency = speech_provider.transcribe(
            audio_bytes=audio_bytes,
            mime_type=mime_type,
            language_hint=language,
        )
        stt_info = {"provider": stt_provider, "model": stt_model, "latency_ms": stt_latency}

    if not transcript:
        raise AppError(400, "EMPTY_INPUT", "Please speak or type a message.")

    # Check if the utterance is a direct memory/photo navigation or playback command
    nav_ctx = _parse_nav_context(context_json)
    if memory_id and not nav_ctx.active_memory_id:
        nav_ctx.active_memory_id = memory_id
    visible_family_preview: list[dict[str, Any]] = []
    try:
        visible_family_preview = (
            sb.table("family_members")
            .select("id, preferred_name, relationship")
            .eq("patient_id", patient_id)
            .eq("is_visible", True)
            .execute()
            .data
            or []
        )
    except Exception:
        visible_family_preview = []

    nav_class = classify_voice_navigation_intent(
        utterance=transcript,
        language=language,
        context=nav_ctx,
        known_people=visible_family_preview,
        use_llm=False,
    )
    if nav_class.sensitive_action or (nav_class.intent != "UNKNOWN_INTENT" and nav_class.confidence >= 0.88):
        will_navigate = nav_class.intent in (
            "SHOW_MEMORIES",
            "SHOW_PERSON_PHOTOS",
            "SHOW_CATEGORY_PHOTOS",
            "PLAY_FAMILY_MESSAGE",
            "PLAY_MEMORY_VIDEO",
            "NEXT_PHOTO",
            "PREVIOUS_PHOTO",
            "STOP_PLAYBACK",
            "GO_BACK",
        )
        nav_result = voice_navigation_service.execute_navigation(
            sb=sb,
            session_row=session_row,
            patient_row={"id": patient_id, "speech_cloud_consent": bool(_speech_consent(sb, patient_id))},
            transcript=transcript,
            language=language,
            context=nav_ctx,
            synthesize_speech=(synthesize_speech and not will_navigate),
            request_id=request_id,
            use_llm=False,
        )
        try:
            sb.table("conversation_turns").insert(
                [
                    {
                        "session_id": session_id,
                        "patient_id": patient_id,
                        "role": "patient",
                        "language": language,
                        "transcript_text": transcript,
                        "response_text": "",
                        "referenced_memory_ids": [],
                        "is_uncertain": False,
                        "provider": stt_info["provider"] if stt_info else "text",
                        "model": stt_info["model"] if stt_info else "text",
                    },
                    {
                        "session_id": session_id,
                        "patient_id": patient_id,
                        "role": "companion",
                        "language": language,
                        "transcript_text": "",
                        "response_text": nav_result.confirmation_text,
                        "referenced_memory_ids": nav_result.action.memory_ids,
                        "is_uncertain": nav_result.status in ("not_found", "ambiguous", "confirmation_required"),
                        "provider": nav_result.provider,
                        "model": nav_result.model,
                    },
                ]
            ).execute()
        except Exception:
            pass
        return {
            "request_id": request_id,
            "memory_id": memory_id or (nav_result.action.memory_ids[0] if nav_result.action.memory_ids else None),
            "reply_type": f"navigation_{nav_result.status}",
            "transcript": transcript,
            "response_text": nav_result.confirmation_text,
            "referenced_memory_ids": nav_result.action.memory_ids,
            "is_uncertain": nav_result.status in ("not_found", "ambiguous", "confirmation_required"),
            "language": language,
            "audio_status": nav_result.audio_status,
            "audio_base64": nav_result.audio_base64,
            "audio_mime_type": nav_result.audio_mime_type,
            "stt": stt_info,
            "tts": None,
            "navigation": nav_result.model_dump(exclude={"audio_base64", "audio_mime_type"}),
        }

    mem_query = (
        sb.table("memories")
        .select("id, title, caption, story_text, category, event_date, people_notes")
        .eq("patient_id", patient_id)
        .eq("approval_status", "approved")
    )
    scope = session_collection_memory_ids(sb, session_row)
    if scope:
        mem_query = mem_query.in_("id", sorted(scope))
    if memory_id:
        mem_query = mem_query.eq("id", memory_id)
    all_approved_memories = (
        [] if scope == set() else (mem_query.order("event_date", desc=True).limit(50).execute().data or [])
    )
    approved_memories = _rank_memories_for_query(all_approved_memories, transcript, limit=16)

    if memory_id and not approved_memories:
        raise AppError(404, "MEMORY_NOT_FOUND", "Approved memory not found for this session.")

    reply = orchestrator.run_conversation_turn(
        participant_message=transcript,
        language=language,
        approved_memories=approved_memories,
        recent_turns=[],
    )

    sb.table("conversation_turns").insert(
        [
            {
                "session_id": session_id,
                "patient_id": patient_id,
                "role": "patient",
                "language": language,
                "transcript_text": transcript,
                "response_text": "",
                "referenced_memory_ids": [],
                "is_uncertain": False,
                "provider": stt_info["provider"] if stt_info else "text",
                "model": stt_info["model"] if stt_info else "text",
            },
            {
                "session_id": session_id,
                "patient_id": patient_id,
                "role": "companion",
                "language": language,
                "transcript_text": "",
                "response_text": reply.response_text,
                "referenced_memory_ids": reply.referenced_memory_ids,
                "is_uncertain": reply.is_uncertain,
                "provider": reply.provider,
                "model": reply.model,
            },
        ]
    ).execute()

    sb.table("session_activities").insert(
        {
            "session_id": session_id,
            "patient_id": patient_id,
            "memory_id": reply.referenced_memory_ids[0] if reply.referenced_memory_ids else memory_id,
            "activity_type": "voice_turn",
            "duration_seconds": 0,
            "metadata": {"language": language, "is_uncertain": reply.is_uncertain},
        }
    ).execute()

    audio_b64 = None
    audio_mime = None
    audio_status = "unavailable"
    tts_info = None
    speech_consent = synthesize_speech and bool(_speech_consent(sb, patient_id))
    if speech_consent:
        try:
            tts_bytes, tts_mime, tts_model, tts_latency = speech_provider.synthesize(
                text=reply.response_text,
                language=language,
            )
            audio_b64 = base64.b64encode(tts_bytes).decode("ascii")
            audio_mime = tts_mime
            audio_status = "ready"
            tts_info = {"model": tts_model, "latency_ms": tts_latency}
        except Exception as exc:
            tts_info = {"error": exc.code if isinstance(exc, AppError) else "TTS_FAILED"}
    elif synthesize_speech and not speech_consent:
        audio_status = "consent_required"

    return {
        "request_id": request_id,
        "memory_id": memory_id or (reply.referenced_memory_ids[0] if reply.referenced_memory_ids else None),
        "reply_type": "uncertain" if reply.is_uncertain else "approved_answer",
        "transcript": transcript,
        "response_text": reply.response_text,
        "referenced_memory_ids": reply.referenced_memory_ids,
        "is_uncertain": reply.is_uncertain,
        "language": language,
        "audio_status": audio_status,
        "audio_base64": audio_b64,
        "audio_mime_type": audio_mime,
        "stt": stt_info,
        "tts": tts_info,
    }


@router.get("/sessions/{session_id}/turns")
def list_conversation_turns(
    session_id: str,
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    session = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    sb = get_supabase_admin()
    res = (
        sb.table("conversation_turns")
        .select("*")
        .eq("session_id", session_id)
        .eq("patient_id", session["patient_id"])
        .eq("role", "patient")
        .order("created_at", desc=False)
        .execute()
    )
    return res.data or []


@router.post("/conversation/tts")
def synthesize_tts(
    payload: SynthesizeRequest,
    session_id: str = Query(...),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    session = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    _require_speech_consent(get_supabase_admin(), session["patient_id"])
    tts_bytes, tts_mime, tts_model, tts_latency = speech_provider.synthesize(
        text=payload.text,
        language=payload.language,
    )
    return {
        "audio_base64": base64.b64encode(tts_bytes).decode("ascii"),
        "audio_mime_type": tts_mime,
        "model": tts_model,
        "latency_ms": tts_latency,
    }


class CompanionAnswerUpsert(BaseModel):
    question_id: str = Field(min_length=1, max_length=80)
    question_text: str = Field(min_length=1, max_length=300)
    question_aliases: list[str] = Field(default_factory=list)
    answer_text: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "te", "mixed"] = "en"
    approval_status: Literal["pending_review", "approved", "rejected"] = "approved"


@router.get("/patients/{patient_id}/companion-answers")
def list_companion_answers(
    patient_id: str,
    _access: dict = Depends(require_patient_access),
):
    sb = get_supabase_admin()
    try:
        res = (
            sb.table("memory_companion_answers")
            .select("*")
            .eq("patient_id", patient_id)
            .order("updated_at", desc=True)
            .limit(100)
            .execute()
        )
        return res.data or []
    except PostgrestAPIError as exc:
        if "PGRST205" in str(exc) or "memory_companion_answers" in str(exc):
            return []
        raise


@router.post("/patients/{patient_id}/memories/{memory_id}/companion-answers", status_code=status.HTTP_201_CREATED)
def upsert_companion_answer(
    patient_id: str,
    memory_id: str,
    payload: CompanionAnswerUpsert,
    access: dict = Depends(require_patient_access),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    sb = get_supabase_admin()
    is_owner = access.get("role") == "owner"
    memory = (sb.table("memories").select("id").eq("patient_id", patient_id)
              .eq("id", memory_id).limit(1).execute())
    if not memory.data:
        raise AppError(404, "MEMORY_NOT_FOUND", "Memory not found for this patient.")
    row = {
        "memory_id": memory_id,
        "patient_id": patient_id,
        "question_id": payload.question_id.strip(),
        "question_text": payload.question_text.strip(),
        "question_aliases": [a.strip() for a in payload.question_aliases if a.strip()],
        "answer_text": payload.answer_text.strip(),
        "language": payload.language,
        "approval_status": payload.approval_status if is_owner else "pending_review",
        "created_by": current_user.id,
    }
    table = sb.table("memory_companion_answers")
    try:
        if is_owner:
            res = table.upsert(row, on_conflict="memory_id,question_id,language").execute()
        else:
            res = table.insert(row).execute()
    except APIError as exc:
        if exc.code == "23505":
            raise AppError(409, "ANSWER_EXISTS", "Ask the patient owner to update this answer.") from exc
        raise
    return res.data[0] if res.data else row


@router.delete("/patients/{patient_id}/companion-answers/{answer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_companion_answer(
    patient_id: str,
    answer_id: str,
    _access: dict = Depends(require_patient_owner),
):
    sb = get_supabase_admin()
    sb.table("memory_companion_answers").delete().eq("id", answer_id).eq("patient_id", patient_id).execute()
