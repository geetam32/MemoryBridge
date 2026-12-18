from __future__ import annotations

from typing import Any

from app.agents.caregiver_insights import caregiver_insights_agent, compute_deterministic_insights
from app.agents.conversation_companion import CompanionReply, conversation_companion_agent
from app.agents.memory_curator import CuratorSuggestionPayload, memory_curator_agent
from app.agents.video_director import video_director_agent


class AgentOrchestrator:
    """Central bounded backend orchestrator routing authorised requests to the four agents."""

    def run_memory_curator(
        self,
        *,
        image_bytes: bytes | None,
        mime_type: str | None,
        caregiver_context: str = "",
        existing_title: str = "",
    ) -> tuple[CuratorSuggestionPayload, str, int]:
        return memory_curator_agent.curate(
            image_bytes=image_bytes,
            mime_type=mime_type,
            caregiver_context=caregiver_context,
            existing_title=existing_title,
        )

    def run_conversation_turn(
        self,
        *,
        participant_message: str,
        language: str,
        approved_memories: list[dict[str, Any]],
        recent_turns: list[dict[str, Any]],
        graph_context: str = "",
    ) -> CompanionReply:
        return conversation_companion_agent.respond(
            participant_message=participant_message,
            language=language,
            approved_memories=approved_memories,
            recent_turns=recent_turns,
            graph_context=graph_context,
        )

    def plan_video_storyboard(self, approved_photo_memories: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return video_director_agent.build_storyboard(approved_photo_memories)

    def compute_insights(
        self,
        *,
        sessions: list[dict[str, Any]],
        activities: list[dict[str, Any]],
        memories_by_id: dict[str, dict[str, Any]],
        observations: list[dict[str, Any]],
    ) -> dict[str, Any]:
        return compute_deterministic_insights(
            sessions=sessions,
            activities=activities,
            memories_by_id=memories_by_id,
            observations=observations,
        )

    def suggest_recommendation(
        self,
        *,
        metrics: dict[str, Any],
        approved_categories: list[str],
        preferred_language: str,
    ) -> dict[str, Any]:
        return caregiver_insights_agent.generate_recommendation(
            metrics=metrics,
            approved_categories=approved_categories,
            preferred_language=preferred_language,
        )

    def build_celebration_announcement(
        self,
        *,
        celebration: dict[str, Any],
        language: str,
        is_today: bool,
        days_until: int,
    ) -> str:
        """Build a warm, strictly caregiver-grounded celebration announcement without fabricating facts."""
        person_name = str(celebration.get("person_name") or "").strip()
        relationship = str(celebration.get("relationship") or "").strip()
        event_type = str(celebration.get("event_type") or "other")
        custom_label = str(celebration.get("custom_event_label") or "").strip()

        if language == "te":
            event_word = {
                "birthday": "పుట్టినరోజు",
                "anniversary": "వార్షికోత్సవం",
            }.get(event_type, custom_label or "ప్రత్యేక దినం")
            subject = f"మీ {relationship} {person_name}".strip() if relationship else person_name
            if is_today:
                return f"ఈరోజు {subject} గారి {event_word}!"
            if days_until == 1:
                return f"రేపు {subject} గారి {event_word}."
            return f"{days_until} రోజుల్లో {subject} గారి {event_word}."

        if language == "mixed":
            event_word = {
                "birthday": "birthday",
                "anniversary": "anniversary",
            }.get(event_type, custom_label or "special day")
            subject = f"mee {relationship} {person_name}".strip() if relationship else person_name
            if is_today:
                return f"Eeroju {subject} {event_word}!"
            if days_until == 1:
                return f"Repu {subject} {event_word}."
            return f"{days_until} days lo {subject} {event_word}."

        event_word = {
            "birthday": "birthday",
            "anniversary": "anniversary",
        }.get(event_type, custom_label or "special day")
        subject = f"your {relationship} {person_name}".strip() if relationship else person_name
        if is_today:
            return f"Today is {subject}'s {event_word}!"
        if days_until == 1:
            return f"Tomorrow is {subject}'s {event_word}."
        return f"In {days_until} days: {subject}'s {event_word}."


orchestrator = AgentOrchestrator()
