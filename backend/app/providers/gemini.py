from __future__ import annotations

import json
import logging
import time
from typing import Any

from google import genai
from google.genai import types
from groq import Groq

from app.core.config import settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)


class GeminiProvider:
    """Adapter for Google Gemini (primary) with optional Groq fallback for text/JSON."""

    def __init__(self) -> None:
        self._client: genai.Client | None = None
        self._groq_client: Groq | None = None
        self._gemini_cooldown_until: float = 0.0

    @property
    def client(self) -> genai.Client:
        if not settings.GEMINI_API_KEY:
            raise AppError(
                status_code=503,
                code="AI_PROVIDER_NOT_CONFIGURED",
                message="GEMINI_API_KEY is not configured on the backend.",
            )
        if self._client is None:
            self._client = genai.Client(
                api_key=settings.GEMINI_API_KEY,
                http_options=types.HttpOptions(api_version="v1beta"),
            )
        return self._client

    @property
    def groq_client(self) -> Groq | None:
        if not settings.GROQ_API_KEY:
            return None
        if self._groq_client is None:
            self._groq_client = Groq(api_key=settings.GROQ_API_KEY)
        return self._groq_client

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        image_bytes: bytes | None = None,
        mime_type: str | None = None,
        model: str | None = None,
    ) -> tuple[dict[str, Any], str, int]:
        """Call Gemini to produce a strict JSON object. Returns (data, model_used, latency_ms)."""
        target_model = model or settings.GEMINI_MODEL
        start = time.perf_counter()

        # Skip Gemini during temporary 503/429 cooldown for text-only requests
        if image_bytes is None and time.monotonic() < self._gemini_cooldown_until and self.groq_client is not None:
            return self._groq_generate_json(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                start=start,
            )

        contents: list[Any] = []
        if image_bytes and mime_type:
            contents.append(types.Part.from_bytes(data=image_bytes, mime_type=mime_type))
        contents.append(user_prompt)

        try:
            response = self.client.models.generate_content(
                model=target_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            raw_text = (response.text or "").strip()
            parsed = json.loads(raw_text)
            if not isinstance(parsed, dict):
                raise ValueError("Expected JSON object from Gemini")
            latency_ms = int((time.perf_counter() - start) * 1000)
            return parsed, target_model, latency_ms
        except Exception as exc:
            logger.warning("Gemini generate_json failed (%s): %s", target_model, exc)
            if "503" in str(exc) or "429" in str(exc) or "UNAVAILABLE" in str(exc):
                self._gemini_cooldown_until = time.monotonic() + 60.0
            # Only fall back to Groq for text-only requests
            if image_bytes is None and self.groq_client is not None:
                return self._groq_generate_json(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    start=start,
                )
            raise AppError(
                status_code=502,
                code="AI_PROVIDER_ERROR",
                message=f"AI generation failed: {type(exc).__name__}",
            ) from exc

    def _groq_generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        start: float,
    ) -> tuple[dict[str, Any], str, int]:
        assert self.groq_client is not None
        try:
            completion = self.groq_client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.2,
            )
            raw = (completion.choices[0].message.content or "").strip()
            parsed = json.loads(raw)
            latency_ms = int((time.perf_counter() - start) * 1000)
            return parsed, settings.GROQ_MODEL, latency_ms
        except Exception as exc:
            raise AppError(
                status_code=502,
                code="AI_PROVIDER_ERROR",
                message=f"Fallback AI generation failed: {type(exc).__name__}",
            ) from exc

    def _groq_generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        start: float,
    ) -> tuple[str, str, str, int]:
        assert self.groq_client is not None
        completion = self.groq_client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=temperature,
        )
        text = (completion.choices[0].message.content or "").strip()
        latency_ms = int((time.perf_counter() - start) * 1000)
        return text, "groq", settings.GROQ_MODEL, latency_ms

    def generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
        temperature: float = 0.4,
    ) -> tuple[str, str, str, int]:
        """Generate natural text. Returns (text, provider, model_used, latency_ms)."""
        target_model = model or settings.GEMINI_MODEL
        start = time.perf_counter()

        # Skip Gemini during temporary 503/429 cooldown
        if time.monotonic() < self._gemini_cooldown_until and self.groq_client is not None:
            return self._groq_generate_text(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=temperature,
                start=start,
            )

        try:
            response = self.client.models.generate_content(
                model=target_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=temperature,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise ValueError("Empty response from Gemini")
            latency_ms = int((time.perf_counter() - start) * 1000)
            return text, "gemini", target_model, latency_ms
        except Exception as exc:
            logger.warning("Gemini generate_text failed (%s): %s", target_model, exc)
            if "503" in str(exc) or "429" in str(exc) or "UNAVAILABLE" in str(exc):
                self._gemini_cooldown_until = time.monotonic() + 60.0
            if self.groq_client is not None:
                try:
                    return self._groq_generate_text(
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        temperature=temperature,
                        start=start,
                    )
                except Exception as groq_exc:
                    logger.warning("Groq fallback failed: %s", groq_exc)
            raise AppError(
                status_code=502,
                code="AI_PROVIDER_ERROR",
                message=f"AI text generation failed: {type(exc).__name__}",
            ) from exc

    def embed_text(
        self,
        text: str,
        *,
        dimensions: int = 768,
        model: str = "text-embedding-004",
    ) -> tuple[list[float], str]:
        """Generate a normalized embedding vector using Gemini, with deterministic local fallback."""
        cleaned = (text or "").strip()
        if not cleaned:
            return [0.0] * dimensions, "empty"

        if settings.GEMINI_API_KEY and time.monotonic() >= self._gemini_cooldown_until:
            try:
                res = self.client.models.embed_content(
                    model=model,
                    contents=cleaned[:8000],
                    config=types.EmbedContentConfig(output_dimensionality=dimensions),
                )
                embeddings = getattr(res, "embeddings", None) or []
                if embeddings and getattr(embeddings[0], "values", None):
                    vals = [float(v) for v in embeddings[0].values[:dimensions]]
                    if len(vals) == dimensions:
                        return vals, model
            except Exception as exc:
                logger.warning("Gemini embed_text failed (%s): %s", model, exc)

        # Deterministic token-ngram hash embedding fallback (768-d unit vector)
        import hashlib
        import math

        vec = [0.0] * dimensions
        tokens = cleaned.lower().split()
        for tok in tokens:
            h = int(hashlib.sha256(tok.encode("utf-8")).hexdigest(), 16)
            vec[h % dimensions] += 1.0
        for i in range(len(tokens) - 1):
            bg = f"{tokens[i]} {tokens[i + 1]}"
            h = int(hashlib.sha256(bg.encode("utf-8")).hexdigest(), 16)
            vec[h % dimensions] += 0.7
        norm = math.sqrt(sum(x * x for x in vec)) or 1.0
        return [round(x / norm, 6) for x in vec], "local-hash-768"


gemini_provider = GeminiProvider()
