from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.providers.gemini import gemini_provider

ALLOWED_CATEGORIES = ("Family", "Celebration", "Travel", "Daily life")


class CuratorSuggestionPayload(BaseModel):
    title: str | None = Field(default=None, max_length=160)
    caption: str | None = Field(default=None, max_length=2000)
    category: Literal["Family", "Celebration", "Travel", "Daily life"] | None = None
    possible_event_date: str | None = None
    uncertainty_note: str | None = None


SYSTEM_PROMPT = """You help organise a family's personal memory library.
Describe only visible, non-sensitive scene details.
STRICT SAFETY RULES:
- Do NOT perform face recognition or identify any person.
- Do NOT infer people's names or family relationships from faces.
- Do NOT invent dates, locations, events, or personal history.
- If uncertain about any detail (especially dates), return null and explain uncertainty in uncertainty_note.
Return ONLY a valid JSON object with keys: title, caption, category, possible_event_date, uncertainty_note."""


class MemoryCuratorAgent:
    """Agent 1: Analyses uploaded media + optional caregiver context to propose pending-review metadata."""

    def curate(
        self,
        *,
        image_bytes: bytes | None = None,
        mime_type: str | None = None,
        caregiver_context: str = "",
        existing_title: str = "",
    ) -> tuple[CuratorSuggestionPayload, str, int]:
        user_prompt = (
            "Suggest a short neutral title, a concise warm caption, one broad category "
            f"from {list(ALLOWED_CATEGORIES)}, and possible_event_date (YYYY-MM-DD or null if uncertain).\n"
            f"Existing title hint: {existing_title or 'None'}\n"
            f"Caregiver-provided context (optional): {caregiver_context or 'None'}"
        )
        raw_dict, model_used, latency_ms = gemini_provider.generate_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
            image_bytes=image_bytes,
            mime_type=mime_type,
        )
        # Sanitize category fallback if model returned a slightly different casing
        cat = raw_dict.get("category")
        if isinstance(cat, str) and cat not in ALLOWED_CATEGORIES:
            matched = next((c for c in ALLOWED_CATEGORIES if c.lower() == cat.lower()), "Family")
            raw_dict["category"] = matched

        validated = CuratorSuggestionPayload.model_validate(raw_dict)
        return validated, model_used, latency_ms


memory_curator_agent = MemoryCuratorAgent()
