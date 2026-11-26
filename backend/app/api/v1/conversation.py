from __future__ import annotations

import base64
from typing import Literal

from fastapi import APIRouter, File, Form, Header, Query, UploadFile
from pydantic import BaseModel

from app.agents.orchestrator import orchestrator
from app.api.v1.sessions import authorize_session_access
from app.core.errors import AppError
from app.providers.speech import speech_provider
from app.repositories.patient_repository import get_supabase_admin

router = APIRouter(tags=["conversation"])


class SynthesizeRequest(BaseModel):
    text: str
    language: Literal["en", "te", "mixed"] = "en"


@router.post("/conversation/turn")
async def conversation_turn(
    session_id: str = Form(...),
    language: Literal["en", "te", "mixed"] = Form("en"),
    text: str | None = Form(default=None),
    synthesize_speech: bool = Form(default=True),
    audio: UploadFile | None = File(default=None),
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
    token: str | None = Query(default=None),
):
    """Process one deliberate patient conversation turn (voice or text), strictly grounded in approved memories."""
    session_row = authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
    patient_id = session_row["patient_id"]

    transcript = (text or "").strip()
    stt_info = None
    if audio is not None:
        audio_bytes = await audio.read()
        mime_type = audio.content_type or "audio/webm"
        transcript, stt_provider, stt_model, stt_latency = speech_provider.transcribe(
            audio_bytes=audio_bytes,
            mime_type=mime_type,
            language_hint=language,
        )
        stt_info = {"provider": stt_provider, "model": stt_model, "latency_ms": stt_latency}

    if not transcript:
        raise AppError(400, "EMPTY_INPUT", "Please speak or type a message.")

    sb = get_supabase_admin()

    # Retrieve ONLY caregiver-approved memories for this patient
    mem_res = (
        sb.table("memories")
        .select("id, title, caption, story_text, category, event_date, people_notes")
        .eq("patient_id", patient_id)
        .eq("approval_status", "approved")
        .order("event_date", desc=True)
        .limit(8)
        .execute()
    )
    approved_memories = mem_res.data or []

    turns_res = (
        sb.table("conversation_turns")
        .select("role, transcript_text, response_text")
        .eq("session_id", session_id)
        .order("created_at", desc=False)
        .limit(12)
        .execute()
    )
    recent_turns = turns_res.data or []

    reply = orchestrator.run_conversation_turn(
        participant_message=transcript,
        language=language,
        approved_memories=approved_memories,
        recent_turns=recent_turns,
    )

    # Save patient & companion turns
    sb.table("conversation_turns").insert(
        [
            {
                "session_id": session_id,
                "patient_id": patient_id,
                "role": "patient",
                "language": language,
                "transcript_text": transcript,
                "response_text": "",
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
            "memory_id": reply.referenced_memory_ids[0] if reply.referenced_memory_ids else None,
            "activity_type": "voice_turn",
            "duration_seconds": 0,
            "metadata": {"language": language, "is_uncertain": reply.is_uncertain},
        }
    ).execute()

    audio_b64 = None
    audio_mime = None
    tts_info = None
    if synthesize_speech:
        try:
            tts_bytes, tts_mime, tts_model, tts_latency = speech_provider.synthesize(
                text=reply.response_text,
                language=language,
            )
            audio_b64 = base64.b64encode(tts_bytes).decode("ascii")
            audio_mime = tts_mime
            tts_info = {"model": tts_model, "latency_ms": tts_latency}
        except Exception as exc:
            # Text response still succeeds even if TTS is temporarily rate-limited
            tts_info = {"error": str(exc)}

    return {
        "transcript": transcript,
        "response_text": reply.response_text,
        "referenced_memory_ids": reply.referenced_memory_ids,
        "is_uncertain": reply.is_uncertain,
        "language": language,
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
    authorize_session_access(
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
    authorize_session_access(
        session_id=session_id,
        authorization=authorization,
        x_session_token=x_session_token,
        token_query=token,
    )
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
