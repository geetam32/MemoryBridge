from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.providers.gemini import gemini_provider


class CompanionReply(BaseModel):
    response_text: str
    referenced_memory_ids: list[str]
    is_uncertain: bool
    provider: str
    model: str
    latency_ms: int


SYSTEM_PROMPT = """You are a gentle, warm reminiscence companion for a person living with memory difficulties.
STRICT SAFETY & GROUNDING RULES:
1. Use ONLY the caregiver-approved memory facts provided below.
2. NEVER invent or guess names, relationships, dates, places, or events not present in the approved memories.
3. NEVER quiz, test, pressure, correct, or judge the participant (avoid "Do you remember?").
4. If the approved memories do not contain enough information to answer, say kindly that you are not sure and invite them to explore one of the approved memories together or ask their caregiver to add more details later.
5. Keep sentences short, warm, and respectful. Offer at most ONE gentle open-ended prompt.
6. Respond in the requested language mode:
   - 'en': Clear, warm English.
   - 'te': Natural, respectful Telugu (తెలుగు).
   - 'mixed': Natural Tenglish (Telugu-English code-switching as spoken in everyday family conversation).
Return ONLY a valid JSON object with keys:
- response_text (string)
- referenced_memory_ids (array of memory id strings actually used)
- is_uncertain (boolean: true if approved memories lacked the requested detail)"""


class ConversationCompanionAgent:
    """Agent 2: Multilingual, strictly memory-grounded gentle reminiscence companion."""

    def respond(
        self,
        *,
        participant_message: str,
        language: str,
        approved_memories: list[dict[str, Any]],
        recent_turns: list[dict[str, Any]],
    ) -> CompanionReply:
        if not approved_memories:
            fallback = {
                "en": "I don't have any approved memories open right now to check that detail, and I wouldn't want to guess. Your caregiver can add or approve memories anytime.",
                "te": "ప్రస్తుతం ఆ వివరాలు చూసేందుకు ఆమోదించబడిన జ్ఞాపకాలు లేవు. నేను ఊహించి చెప్పలేను, మీ సంరక్షకులు త్వరలో వాటిని చేర్చగలరు.",
                "mixed": "Currently aa details check cheyadaniki approved memories emi levu. Nenu guess cheyalenu, mee caregiver tarvata add cheyagaladu.",
            }.get(language, "I don't have approved memory details for that yet, and I wouldn't want to guess.")
            return CompanionReply(
                response_text=fallback,
                referenced_memory_ids=[],
                is_uncertain=True,
                provider="guardrail",
                model="approved-memory-gate",
                latency_ms=0,
            )

        mem_lines = []
        valid_ids = set()
        for m in approved_memories[:8]:
            mid = str(m["id"])
            valid_ids.add(mid)
            mem_lines.append(
                f"- [id={mid}] Title: {m.get('title')} | Category: {m.get('category')} | "
                f"Date: {m.get('event_date') or 'unspecified'} | Caption: {m.get('caption') or ''} | "
                f"Story: {(m.get('story_text') or '')[:300]} | People notes: {m.get('people_notes') or 'none'}"
            )

        turns_lines = []
        for t in recent_turns[-6:]:
            turns_lines.append(f"{t.get('role', 'user')}: {t.get('transcript_text') or t.get('response_text')}")

        user_prompt = (
            f"Language mode: {language}\n\n"
            f"Approved memories:\n" + "\n".join(mem_lines) + "\n\n"
            f"Recent conversation:\n" + ("\n".join(turns_lines) if turns_lines else "None") + "\n\n"
            f"Participant message: {participant_message}"
        )

        data, model_used, latency_ms = gemini_provider.generate_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )
        raw_ids = data.get("referenced_memory_ids") or []
        safe_ids = [str(x) for x in raw_ids if str(x) in valid_ids]
        return CompanionReply(
            response_text=str(data.get("response_text") or "").strip() or "Let's take a calm look at your memories together.",
            referenced_memory_ids=safe_ids,
            is_uncertain=bool(data.get("is_uncertain", False)),
            provider="gemini",
            model=model_used,
            latency_ms=latency_ms,
        )


conversation_companion_agent = ConversationCompanionAgent()
