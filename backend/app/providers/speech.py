from __future__ import annotations

import io
import logging
import struct
import time
import wave

from google import genai
from google.genai import types
from groq import Groq

from app.core.config import settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)


def _pcm_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, sample_width: int = 2) -> bytes:
    """Wrap raw 16-bit PCM bytes in a standard RIFF/WAV header for browser playback."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


class SpeechProvider:
    """Multilingual Speech-to-Text and Text-to-Speech adapter (English, Telugu, Tenglish)."""

    def __init__(self) -> None:
        self._stt_client: genai.Client | None = None
        self._tts_client: genai.Client | None = None
        self._groq_client: Groq | None = None

    @property
    def stt_client(self) -> genai.Client:
        key = settings.effective_stt_api_key
        if not key:
            raise AppError(
                status_code=503,
                code="STT_NOT_CONFIGURED",
                message="GEMINI_STT_API_KEY / GEMINI_API_KEY is not configured.",
            )
        if self._stt_client is None:
            self._stt_client = genai.Client(
                api_key=key,
                http_options=types.HttpOptions(api_version="v1beta"),
            )
        return self._stt_client

    @property
    def tts_client(self) -> genai.Client:
        if not settings.GEMINI_API_KEY:
            raise AppError(
                status_code=503,
                code="TTS_NOT_CONFIGURED",
                message="GEMINI_API_KEY is not configured for TTS.",
            )
        if self._tts_client is None:
            self._tts_client = genai.Client(
                api_key=settings.GEMINI_API_KEY,
                http_options=types.HttpOptions(api_version="v1beta"),
            )
        return self._tts_client

    @property
    def groq_client(self) -> Groq | None:
        if not settings.GROQ_API_KEY:
            return None
        if self._groq_client is None:
            self._groq_client = Groq(api_key=settings.GROQ_API_KEY)
        return self._groq_client

    def transcribe(
        self,
        *,
        audio_bytes: bytes,
        mime_type: str,
        language_hint: str = "en",
    ) -> tuple[str, str, str, int]:
        """Transcribe deliberate audio utterance. Returns (transcript, provider, model, latency_ms)."""
        if not audio_bytes:
            raise AppError(status_code=400, code="EMPTY_AUDIO", message="Audio recording is empty.")

        start = time.perf_counter()
        lang_desc = {
            "en": "English",
            "te": "Telugu (use Telugu script)",
            "mixed": "natural Tenglish (Telugu and English code-switching)",
        }.get(language_hint, "English or Telugu")

        prompt = (
            f"Transcribe the spoken audio accurately in {lang_desc}. "
            "Return ONLY the exact transcription text with no commentary or labels."
        )

        # Try configured Gemini STT model first, then fallback to Gemini 3.8 Flash or Groq Whisper
        models_to_try = [settings.GEMINI_STT_MODEL, "gemini-3.8-flash"]
        for model_name in models_to_try:
            try:
                resp = self.stt_client.models.generate_content(
                    model=model_name,
                    contents=[
                        types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
                        prompt,
                    ],
                    config=types.GenerateContentConfig(temperature=0.0),
                )
                text = (resp.text or "").strip()
                if text:
                    latency_ms = int((time.perf_counter() - start) * 1000)
                    return text, "gemini", model_name, latency_ms
            except Exception as exc:
                logger.warning("Gemini STT failed on %s: %s", model_name, exc)

        # Fallback to Groq Whisper
        if self.groq_client is not None:
            try:
                ext = "webm" if "webm" in mime_type else ("wav" if "wav" in mime_type else "mp3")
                whisper_lang = "te" if language_hint == "te" else ("en" if language_hint == "en" else None)
                kwargs: dict = {
                    "file": (f"audio.{ext}", audio_bytes),
                    "model": settings.GROQ_STT_MODEL,
                }
                if whisper_lang:
                    kwargs["language"] = whisper_lang
                transcription = self.groq_client.audio.transcriptions.create(**kwargs)
                text = (getattr(transcription, "text", "") or "").strip()
                latency_ms = int((time.perf_counter() - start) * 1000)
                return text, "groq", settings.GROQ_STT_MODEL, latency_ms
            except Exception as exc:
                logger.warning("Groq Whisper fallback failed: %s", exc)

        raise AppError(
            status_code=502,
            code="STT_FAILED",
            message="Could not transcribe audio. Please try again or type your message.",
        )

    def synthesize(
        self,
        *,
        text: str,
        language: str = "en",
        voice_name: str = "Aoede",
    ) -> tuple[bytes, str, str, int]:
        """Synthesize spoken audio using Gemini TTS. Returns (wav_bytes, mime_type, model, latency_ms)."""
        if not text.strip():
            raise AppError(status_code=400, code="EMPTY_TEXT", message="Cannot synthesize empty text.")

        start = time.perf_counter()
        models_to_try = [settings.GEMINI_TTS_MODEL, "gemini-2.5-flash-preview-tts"]
        last_exc: Exception | None = None

        for model_name in models_to_try:
            try:
                resp = self.tts_client.models.generate_content(
                    model=model_name,
                    contents=text,
                    config=types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(
                            voice_config=types.VoiceConfig(
                                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                            )
                        ),
                    ),
                )
                candidates = resp.candidates or []
                for cand in candidates:
                    for part in (cand.content.parts if cand.content and cand.content.parts else []):
                        inline = getattr(part, "inline_data", None)
                        if inline and inline.data:
                            raw = inline.data
                            mime = inline.mime_type or "audio/pcm"
                            if "pcm" in mime.lower() or "l16" in mime.lower():
                                wav_bytes = _pcm_to_wav(raw, sample_rate=24000)
                                latency_ms = int((time.perf_counter() - start) * 1000)
                                return wav_bytes, "audio/wav", model_name, latency_ms
                            latency_ms = int((time.perf_counter() - start) * 1000)
                            return raw, mime, model_name, latency_ms
            except Exception as exc:
                last_exc = exc
                logger.warning("Gemini TTS failed on %s: %s", model_name, exc)

        raise AppError(
            status_code=502,
            code="TTS_FAILED",
            message=f"Text-to-speech synthesis failed: {type(last_exc).__name__ if last_exc else 'unknown'}",
        )


speech_provider = SpeechProvider()
