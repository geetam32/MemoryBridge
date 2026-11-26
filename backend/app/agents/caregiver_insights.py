from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime
from typing import Any

from app.providers.gemini import gemini_provider


def compute_deterministic_insights(
    *,
    sessions: list[dict[str, Any]],
    activities: list[dict[str, Any]],
    memories_by_id: dict[str, dict[str, Any]],
    observations: list[dict[str, Any]],
) -> dict[str, Any]:
    """Deterministic SQL/Python factual metrics. Never infers clinical/cognitive/emotional state."""
    total_sessions = len(sessions)
    completed_sessions = sum(1 for s in sessions if s.get("status") == "completed")

    durations: list[int] = []
    weekly_sessions: dict[str, dict[str, Any]] = defaultdict(lambda: {"sessions": 0, "durationMinutes": 0})

    for s in sessions:
        started_raw = s.get("started_at")
        ended_raw = s.get("ended_at")
        dur_sec = 0
        if started_raw and ended_raw:
            try:
                st = datetime.fromisoformat(str(started_raw).replace("Z", "+00:00"))
                en = datetime.fromisoformat(str(ended_raw).replace("Z", "+00:00"))
                dur_sec = max(0, int((en - st).total_seconds()))
            except ValueError:
                dur_sec = 0
        durations.append(dur_sec)

        label = "Recent"
        if started_raw:
            try:
                dt = datetime.fromisoformat(str(started_raw).replace("Z", "+00:00"))
                label = dt.strftime("%b %d")
            except ValueError:
                pass
        weekly_sessions[label]["sessions"] += 1
        weekly_sessions[label]["durationMinutes"] += round(dur_sec / 60, 1)

    total_duration_seconds = sum(durations)
    avg_duration_seconds = round(total_duration_seconds / len(durations)) if durations else 0

    category_counts: Counter[str] = Counter()
    viewed_memory_ids: set[str] = set()
    for act in activities:
        mid = act.get("memory_id")
        if mid:
            viewed_memory_ids.add(str(mid))
            mem = memories_by_id.get(str(mid))
            if mem and mem.get("category"):
                category_counts[str(mem["category"])] += 1

    trends = [{"period": k, **v} for k, v in list(weekly_sessions.items())[-12:]]

    return {
        "total_sessions": total_sessions,
        "completed_sessions": completed_sessions,
        "total_duration_seconds": total_duration_seconds,
        "avg_duration_seconds": avg_duration_seconds,
        "memories_viewed_count": len(viewed_memory_ids),
        "total_activities": len(activities),
        "categories_used": [{"category": k, "count": v} for k, v in category_counts.most_common()],
        "trends": trends,
        "observations_count": len(observations),
    }


SYSTEM_PROMPT = """You help caregivers plan gentle reminiscence activities based ONLY on factual usage history.
STRICT SAFETY RULES:
- Base suggestions ONLY on approved categories, session counts, and caregiver preferences.
- NEVER infer mood, emotions, cognitive ability, memory improvement, diagnosis, or disease progression.
- Keep language neutral, factual, and supportive.
Return ONLY a JSON object: {"title": "...", "recommendation_text": "..."}."""


class CaregiverInsightsAgent:
    """Agent 4: Deterministic factual metrics + optional non-clinical recommendation phrasing."""

    def generate_recommendation(
        self,
        *,
        metrics: dict[str, Any],
        approved_categories: list[str],
        preferred_language: str,
    ) -> dict[str, Any]:
        used_cats = {c["category"] for c in metrics.get("categories_used", [])}
        unused_cats = [c for c in approved_categories if c not in used_cats]

        basis = {
            "total_sessions": metrics.get("total_sessions", 0),
            "memories_viewed_count": metrics.get("memories_viewed_count", 0),
            "unused_approved_categories": unused_cats,
            "preferred_language": preferred_language,
        }

        try:
            data, model_used, _ = gemini_provider.generate_json(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=f"Factual usage summary:\n{basis}\nSuggest one optional next activity.",
            )
            title = str(data.get("title") or "Suggested next activity")[:160]
            text = str(data.get("recommendation_text") or "").strip()
            if text:
                return {"title": title, "recommendation_text": text, "basis_json": {**basis, "model": model_used}}
        except Exception:
            pass

        if unused_cats:
            cat = unused_cats[0]
            text = f"You have approved memories in the {cat} category that have not been opened in recent sessions. Would you like to include one in a future session?"
        else:
            text = "Consider starting a short guided session using your most recently approved memory collection."
        return {"title": "Activity suggestion from session history", "recommendation_text": text, "basis_json": basis}


caregiver_insights_agent = CaregiverInsightsAgent()
