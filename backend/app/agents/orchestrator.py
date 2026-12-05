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


orchestrator = AgentOrchestrator()
