from __future__ import annotations

import io
import json
import logging
import subprocess
import tempfile
import time
import wave
from html import escape as xml_escape
from pathlib import Path

import httpx
from google import genai
from google.genai import types
from groq import Groq

from app.core.config import settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)

MAX_MIC_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB
MIN_AUDIO_DURATION_SECONDS = 0.2
MAX_AUDIO_DURATION_SECONDS = 60.0


def _pcm_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, sample_width: int = 2) -> bytes:
    """Wrap raw 16-bit PCM bytes in a standard RIFF/WAV header for browser playback."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


def _detect_audio_extension(audio_bytes: bytes, mime_type: str) -> str | None:
    """Validate audio magic bytes / container header and return a safe file extension."""
    if len(audio_bytes) < 12:
        return None
    head = audio_bytes[:12]
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "wav"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    if head[:4] == b"OggS":
        return "ogg"
    if head[4:8] == b"ftyp":
        return "m4a"
    if head[:3] == b"ID3" or (head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return "mp3"
    _ = mime_type
    return None


def validate_and_normalize_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> tuple[bytes, float]:
    """
    Validate microphone audio size, container format, and duration with ffprobe,
    then convert to 16kHz mono PCM WAV via FFmpeg inside a temporary directory.
    Temporary files are always cleaned up on success or failure.
    """
    if not audio_bytes:
        raise AppError(status_code=400, code="EMPTY_AUDIO", message="Audio recording is empty.")
    if len(audio_bytes) > MAX_MIC_AUDIO_BYTES:
        raise AppError(
            status_code=413,
            code="AUDIO_TOO_LARGE",
            message=f"Audio recording exceeds {MAX_MIC_AUDIO_BYTES // (1024 * 1024)} MB limit.",
        )

    ext = _detect_audio_extension(audio_bytes, mime_type)
    if not ext:
        raise AppError(
            status_code=422,
            code="UNSUPPORTED_AUDIO_FORMAT",
            message="Unsupported or invalid audio file format. Expected WebM/Opus, MP4/AAC, WAV, OGG, or MP3.",
        )

    with tempfile.TemporaryDirectory(prefix="mb_mic_") as tmp_dir:
        src_path = Path(tmp_dir) / f"input.{ext}"
        wav_path = Path(tmp_dir) / "normalized_16k.wav"
        src_path.write_bytes(audio_bytes)

        probe_cmd = [
            "ffprobe",
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(src_path),
        ]
        probe_res = subprocess.run(probe_cmd, capture_output=True, text=True, timeout=15)
        if probe_res.returncode != 0:
            raise AppError(
                status_code=422,
                code="INVALID_AUDIO_FILE",
                message="Could not inspect audio recording with ffprobe.",
            )
        probe_data = json.loads(probe_res.stdout or "{}")
        streams = probe_data.get("streams") or []
        audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
        if not audio_stream:
            raise AppError(
                status_code=422,
                code="MISSING_AUDIO_STREAM",
                message="Uploaded file does not contain a valid audio stream.",
            )

        fmt = probe_data.get("format") or {}
        try:
            duration = float(fmt.get("duration") or audio_stream.get("duration") or 0.0)
        except (TypeError, ValueError):
            duration = 0.0

        if duration < MIN_AUDIO_DURATION_SECONDS:
            raise AppError(
                status_code=422,
                code="AUDIO_TOO_SHORT",
                message="Recording was too short. Please hold the microphone button and speak clearly.",
            )
        if duration > MAX_AUDIO_DURATION_SECONDS:
            raise AppError(
                status_code=422,
                code="AUDIO_TOO_LONG",
                message=f"Recording exceeds {int(MAX_AUDIO_DURATION_SECONDS)} seconds.",
            )

        conv_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(src_path),
            "-vn",
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(wav_path),
        ]
        conv_res = subprocess.run(conv_cmd, capture_output=True, text=True, timeout=20)
        if conv_res.returncode != 0 or not wav_path.exists():
            raise AppError(
                status_code=422,
                code="AUDIO_CONVERSION_FAILED",
                message="Could not convert audio recording to 16kHz WAV.",
            )
        return wav_path.read_bytes(), duration


class SpeechProvider:
    """Multilingual Speech-to-Text and Text-to-Speech adapter (Azure AI Speech F0 primary, Gemini/Groq fallback)."""

    def __init__(self) -> None:
        self._stt_client: genai.Client | None = None
        self._tts_client: genai.Client | None = None
        self._groq_client: Groq | None = None
        self._working_tts_model: str | None = None

    @property
    def stt_client(self) -> genai.Client:
        key = settings.effective_stt_api_key
        if not key:
            raise AppError(
                status_code=503,
                code="STT_NOT_CONFIGURED",
                message="Speech recognition credentials are not configured.",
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
                message="Text-to-speech credentials are not configured.",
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

    def _azure_configured(self) -> bool:
        return bool(
            settings.AZURE_SPEECH_KEY
            and settings.AZURE_SPEECH_REGION
            and "your-" not in settings.AZURE_SPEECH_KEY
        )

    def _transcribe_azure(self, wav_bytes: bytes, locale: str) -> tuple[str, str, str, int]:
        start = time.perf_counter()
        url = (
            f"https://{settings.AZURE_SPEECH_REGION}.stt.speech.microsoft.com"
            f"/speech/recognition/conversation/cognitiveservices/v1"
        )
        headers = {
            "Ocp-Apim-Subscription-Key": settings.AZURE_SPEECH_KEY,
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            "Accept": "application/json",
        }
        with httpx.Client(timeout=20) as client:
            resp = client.post(url, params={"language": locale}, headers=headers, content=wav_bytes)
        if resp.status_code >= 400:
            raise AppError(
                status_code=502,
                code="AZURE_STT_FAILED",
                message=f"Azure Speech STT returned HTTP {resp.status_code}.",
            )
        data = resp.json()
        status = data.get("RecognitionStatus")
        text = (data.get("DisplayText") or "").strip()
        if status != "Success" or not text:
            return "", "azure", f"azure-stt-{locale}", int((time.perf_counter() - start) * 1000)
        return text, "azure", f"azure-stt-{locale}", int((time.perf_counter() - start) * 1000)

    def _synthesize_azure(self, text: str, locale: str, voice_name: str) -> tuple[bytes, str, str, int]:
        start = time.perf_counter()
        url = f"https://{settings.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1"
        headers = {
            "Ocp-Apim-Subscription-Key": settings.AZURE_SPEECH_KEY,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
            "User-Agent": "MemoraVoiceCompanion/1.0",
        }
        ssml = (
            f"<speak version='1.0' xml:lang='{xml_escape(locale)}'>"
            f"<voice xml:lang='{xml_escape(locale)}' name='{xml_escape(voice_name)}'>"
            f"{xml_escape(text)}</voice></speak>"
        )
        with httpx.Client(timeout=20) as client:
            resp = client.post(url, headers=headers, content=ssml.encode("utf-8"))
        if resp.status_code >= 400 or not resp.content:
            raise AppError(
                status_code=502,
                code="AZURE_TTS_FAILED",
                message=f"Azure Speech TTS returned HTTP {resp.status_code}.",
            )
        return resp.content, "audio/mpeg", voice_name, int((time.perf_counter() - start) * 1000)

    def transcribe(
        self,
        *,
        audio_bytes: bytes,
        mime_type: str,
        language_hint: str = "te",
    ) -> tuple[str, str, str, int]:
        """Validate, normalize, and transcribe microphone audio. Never logs raw audio or transcript."""
        if settings.SPEECH_PROVIDER == "disabled":
            raise AppError(
                status_code=503,
                code="SPEECH_PROVIDER_DISABLED",
                message="Speech recognition is currently disabled.",
            )

        wav_bytes, _duration = validate_and_normalize_audio(audio_bytes, mime_type)
        start = time.perf_counter()
        locale = "en-IN" if language_hint == "en" else (settings.AZURE_SPEECH_LOCALE or "te-IN")

        if settings.SPEECH_PROVIDER == "azure" and self._azure_configured():
            return self._transcribe_azure(wav_bytes, locale)
        if settings.SPEECH_PROVIDER == "azure" and not self._azure_configured():
            if not settings.effective_stt_api_key and not settings.GROQ_API_KEY:
                raise AppError(
                    status_code=503,
                    code="AZURE_SPEECH_NOT_CONFIGURED",
                    message="AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are not configured.",
                )

        # Fast path: Groq Whisper (~300ms) when Azure is not configured
        if self.groq_client is not None:
            try:
                whisper_lang = "te" if language_hint == "te" else ("en" if language_hint == "en" else None)
                kwargs: dict = {
                    "file": ("audio.wav", wav_bytes),
                    "model": settings.GROQ_STT_MODEL,
                }
                if whisper_lang:
                    kwargs["language"] = whisper_lang
                transcription = self.groq_client.audio.transcriptions.create(**kwargs)
                text = (getattr(transcription, "text", "") or "").strip()
                if text:
                    latency_ms = int((time.perf_counter() - start) * 1000)
                    return text, "groq", settings.GROQ_STT_MODEL, latency_ms
            except Exception as exc:
                logger.warning("Groq Whisper failed: %s", type(exc).__name__)

        lang_desc = {
            "en": "English",
            "te": "Telugu (use Telugu script)",
            "mixed": "natural Tenglish (Telugu and English code-switching)",
        }.get(language_hint, "Telugu or English")

        prompt = (
            f"Transcribe the spoken audio accurately in {lang_desc}. "
            "Return ONLY the exact transcription text with no commentary or labels."
        )

        for model_name in (settings.GEMINI_STT_MODEL, "gemini-3.8-flash"):
            try:
                resp = self.stt_client.models.generate_content(
                    model=model_name,
                    contents=[
                        types.Part.from_bytes(data=wav_bytes, mime_type="audio/wav"),
                        prompt,
                    ],
                    config=types.GenerateContentConfig(temperature=0.0),
                )
                text = (resp.text or "").strip()
                if text:
                    latency_ms = int((time.perf_counter() - start) * 1000)
                    return text, "gemini", model_name, latency_ms
            except Exception as exc:
                logger.warning("Gemini STT failed on %s: %s", model_name, type(exc).__name__)

        raise AppError(
            status_code=502,
            code="STT_FAILED",
            message="Could not transcribe audio. Please try again or tap a question.",
        )

    def synthesize(
        self,
        *,
        text: str,
        language: str = "te",
        voice_name: str | None = None,
    ) -> tuple[bytes, str, str, int]:
        """Synthesize spoken audio using Azure Neural TTS (primary) or Gemini TTS."""
        if not text.strip():
            raise AppError(status_code=400, code="EMPTY_TEXT", message="Cannot synthesize empty text.")
        if settings.SPEECH_PROVIDER == "disabled":
            raise AppError(
                status_code=503,
                code="SPEECH_PROVIDER_DISABLED",
                message="Speech synthesis is currently disabled.",
            )

        locale = "en-IN" if language == "en" else (settings.AZURE_SPEECH_LOCALE or "te-IN")
        selected_voice = voice_name or (
            "en-IN-NeerjaNeural" if language == "en" else (settings.AZURE_SPEECH_VOICE or "te-IN-ShrutiNeural")
        )

        if settings.SPEECH_PROVIDER == "azure" and self._azure_configured():
            return self._synthesize_azure(text, locale, selected_voice)
        if settings.SPEECH_PROVIDER == "azure" and not self._azure_configured():
            if not settings.GEMINI_API_KEY:
                raise AppError(
                    status_code=503,
                    code="AZURE_SPEECH_NOT_CONFIGURED",
                    message="AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are not configured.",
                )

        start = time.perf_counter()
        last_exc: Exception | None = None
        candidates_models = (
            [self._working_tts_model]
            if self._working_tts_model
            else [settings.GEMINI_TTS_MODEL, "gemini-2.5-flash-preview-tts"]
        )
        for model_name in candidates_models:
            try:
                resp = self.tts_client.models.generate_content(
                    model=model_name,
                    contents=text,
                    config=types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(
                            voice_config=types.VoiceConfig(
                                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Aoede")
                            )
                        ),
                    ),
                )
                candidates = resp.candidates or []
                for cand in candidates:
                    for part in (cand.content.parts if cand.content and cand.content.parts else []):
                        inline = getattr(part, "inline_data", None)
                        if inline and inline.data:
                            self._working_tts_model = model_name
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
                logger.warning("Gemini TTS failed on %s: %s", model_name, type(exc).__name__)

        raise AppError(
            status_code=502,
            code="TTS_FAILED",
            message=f"Text-to-speech synthesis failed: {type(last_exc).__name__ if last_exc else 'unknown'}",
        )


speech_provider = SpeechProvider()
