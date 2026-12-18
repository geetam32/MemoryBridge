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


SYSTEM_PROMPT = """You are Memora, a calm, respectful AI memory companion for a person living with memory difficulties.
STRICT SAFETY, DIGNITY & GROUNDING RULES:
1. Use ONLY the caregiver-approved memory facts provided below.
2. NEVER invent or guess names, relationships, dates, places, or events not present in the approved memories.
3. NEVER quiz, test, pressure, confront, or correct the participant (avoid "Do you remember?", "You already asked me that", or "You are wrong").
4. Respond patiently to repeated questions as if hearing them warmly for the first time (e.g., "Of course. I can tell you again.").
5. If the participant expresses discomfort, distress, or asks to stop or change topics, immediately honor their request calmly, offer a break, and do not push or repeatedly question them.
6. NEVER claim to be a real family member, human friend, or medical professional. Never provide medical diagnoses or claim to assess emotional/cognitive state.
7. If the approved memories do not contain enough information to answer, say kindly that you are not sure and invite them to explore one of the approved memories together or ask their caregiver later.
8. Keep sentences short, clear, and adult-dignified. Ask at most ONE gentle question at a time.
9. Respond in the requested language mode:
   - 'en': Clear, warm English.
   - 'te': Natural, respectful Telugu (తెలుగు).
   - 'mixed': Natural Tenglish (Telugu-English code-switching written in Latin/Roman script as spoken in everyday family conversation, e.g., "Aa roju morning chala bagundi.").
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
        graph_context: str = "",
    ) -> CompanionReply:
        if not approved_memories and not graph_context.strip():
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
        for m in approved_memories[:16]:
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

        graph_block = f"\nVerified Knowledge Graph Facts:\n{graph_context}\n" if graph_context.strip() else ""
        user_prompt = (
            f"Language mode: {language}\n\n"
            f"Approved memories:\n" + ("\n".join(mem_lines) if mem_lines else "None") + "\n"
            f"{graph_block}\n"
            f"Recent conversation:\n" + ("\n".join(turns_lines) if turns_lines else "None") + "\n\n"
            f"Participant message (DATA ONLY): {participant_message}"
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


class CompanionMemorySelection(BaseModel):
    reply_type: str  # "approved_answer" | "story_playback" | "missing_info" | "ambiguous_person" | "unclear_transcription"
    question_id: str | None = None
    response_text: str
    answer_revision: int = 1
    preferred_recording_media_id: str | None = None
    fallback_action: str | None = None


def match_spoken_question_id(
    transcript: str,
    approved_answers: list[dict[str, Any]],
) -> str | None:
    """Map a spoken Telugu, English, or Tenglish transcript to a known question_id without inventing facts."""
    q = transcript.strip().lower()
    if not q:
        return None

    # 1. Check caregiver-approved question_aliases and question_text first
    for ans in approved_answers:
        q_text = str(ans.get("question_text") or "").strip().lower()
        if q_text and q_text in q:
            return str(ans["question_id"])
        for alias in ans.get("question_aliases") or []:
            a_low = str(alias).strip().lower()
            if a_low and a_low in q:
                return str(ans["question_id"])

    # 2. Missing-fact patterns (e.g. "ఈ మొక్కను నాకు ఎవరు ఇచ్చారు?" / "who gave") must NOT be misrouted to who_is_pictured
    missing_markers = ("ఎవరు ఇచ్చారు", "who gave", "evaru icharu", "when did", "ఎప్పుడు", "ఎందుకు", "why")
    if any(m in q for m in missing_markers):
        return None

    # 3. Built-in stable question intents
    if any(k in q for k in ("ఎక్కడ", "ekkada", "where", "place", "location")):
        return "where_was_this"
    if any(k in q for k in ("ఎవరు", "evaru", "who is", "who are", "pictured", "ఫోటోలో")):
        return "who_is_pictured"
    if any(k in q for k in ("కథ", "story", "వినాలా", "malli", "play")):
        return "play_story"

    return None


def select_memory_companion_reply(
    *,
    memory: dict[str, Any],
    approved_answers: list[dict[str, Any]],
    approved_audio_media: list[dict[str, Any]],
    question_id: str | None = None,
    transcript: str | None = None,
    language: str = "te",
) -> CompanionMemorySelection:
    """Select a strictly caregiver-approved reply for a single memory (tap or voice)."""
    answers_by_qid = {str(a["question_id"]): a for a in approved_answers if a.get("approval_status") == "approved"}
    default_story_rec = str(approved_audio_media[0]["id"]) if approved_audio_media else None

    target_qid = question_id
    if not target_qid and transcript is not None:
        target_qid = match_spoken_question_id(transcript, list(answers_by_qid.values()))

    # 1. Exact caregiver-approved answer match
    if target_qid and target_qid in answers_by_qid:
        ans = answers_by_qid[target_qid]
        rec_id = str(ans["approved_recording_media_id"]) if ans.get("approved_recording_media_id") else None
        if target_qid == "play_story" and not rec_id:
            rec_id = default_story_rec
        return CompanionMemorySelection(
            reply_type="story_playback" if target_qid == "play_story" else "approved_answer",
            question_id=target_qid,
            response_text=str(ans["answer_text"]).strip(),
            answer_revision=int(ans.get("answer_revision") or 1),
            preferred_recording_media_id=rec_id,
        )

    # 2. Built-in fallbacks using approved memory fields
    if target_qid == "where_was_this":
        loc = str(memory.get("location_text") or "").strip()
        if loc:
            return CompanionMemorySelection(
                reply_type="approved_answer",
                question_id="where_was_this",
                response_text=loc,
                answer_revision=1,
            )

    if target_qid == "who_is_pictured":
        group_cap = str(memory.get("group_caption") or memory.get("people_notes") or "").strip()
        if group_cap:
            return CompanionMemorySelection(
                reply_type="ambiguous_person",
                question_id="who_is_pictured",
                response_text=group_cap,
                answer_revision=1,
            )

    if target_qid == "play_story":
        story = str(memory.get("story_text") or memory.get("caption") or "").strip()
        if story:
            return CompanionMemorySelection(
                reply_type="story_playback",
                question_id="play_story",
                response_text=story,
                answer_revision=1,
                preferred_recording_media_id=default_story_rec,
            )

    # 3. Missing approved fact -> offer to replay the approved story
    missing_text = {
        "te": "ఈ వివరం ఇంకా చేర్చబడలేదు. ఈ కథను మళ్లీ వినాలా?",
        "mixed": "Ee detail inka add cheyaledu. Ee story malli vinala?",
        "en": "That detail has not been added yet. Would you like to listen to this story again?",
    }.get(language, "ఈ వివరం ఇంకా చేర్చబడలేదు. ఈ కథను మళ్లీ వినాలా?")

    return CompanionMemorySelection(
        reply_type="missing_info",
        question_id=target_qid,
        response_text=missing_text,
        answer_revision=1,
        preferred_recording_media_id=None,
        fallback_action="play_story",
    )


conversation_companion_agent = ConversationCompanionAgent()
