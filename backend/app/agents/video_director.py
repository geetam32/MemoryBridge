from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.providers.gemini import gemini_provider


class StoryboardScene(BaseModel):
    memory_id: str
    title: str
    caption: str
    storage_bucket: str
    storage_path: str
    motion_prompt: str
    duration_seconds: float = 5.0


SYSTEM_PROMPT = """You are the Memory Video Director planning subtle, respectful image-to-video motion prompts for family photographs.
STRICT RULES:
- Use ONLY subtle camera/environmental motion (slow zoom, gentle pan, soft light/breeze).
- NEVER fabricate actions, conversations, walking, hugging, or events that are not in the still photo.
- Keep every motion_prompt calm, realistic, and under 25 words.
Return ONLY a JSON object: {"scenes": [{"memory_id": "...", "motion_prompt": "..."}]}."""


class VideoDirectorAgent:
    """Agent 3: Plans a conservative, caregiver-reviewed storyboard from approved photo memories."""

    def build_storyboard(self, approved_photo_memories: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not approved_photo_memories:
            return []

        inputs = [
            {
                "memory_id": str(m["id"]),
                "title": m.get("title", ""),
                "caption": m.get("caption") or "",
            }
            for m in approved_photo_memories[:5]
        ]

        prompts_by_id: dict[str, str] = {}
        try:
            data, _, _ = gemini_provider.generate_json(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=f"Create subtle motion prompts for these approved memories:\n{inputs}",
            )
            for item in data.get("scenes") or []:
                if isinstance(item, dict) and item.get("memory_id") and item.get("motion_prompt"):
                    prompts_by_id[str(item["memory_id"])] = str(item["motion_prompt"])
        except Exception:
            # Deterministic safe fallback prompt if LLM planner is temporarily unavailable
            pass

        scenes: list[dict[str, Any]] = []
        for m in approved_photo_memories[:5]:
            mid = str(m["id"])
            media_list = m.get("media") or []
            images = [a for a in media_list if a.get("media_type") == "image"]
            for img in images:
                if len(scenes) >= 5:
                    break
                scenes.append(
                    StoryboardScene(
                        memory_id=mid,
                        title=m.get("title", "Memory"),
                        caption=m.get("caption") or m.get("title", ""),
                        storage_bucket=img.get("storage_bucket", "memory-originals"),
                        storage_path=img["storage_path"],
                        motion_prompt=prompts_by_id.get(
                            mid,
                            "Subtle slow camera zoom-in with gentle natural lighting and calm atmosphere",
                        ),
                        duration_seconds=5.0,
                    ).model_dump()
                )
            if len(scenes) >= 5:
                break
        return scenes


video_director_agent = VideoDirectorAgent()
