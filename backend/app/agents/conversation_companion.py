from __future__ import annotations

from typing import Any

from pydantic import BaseModel



class CompanionReply(BaseModel):
    response_text: str
    referenced_memory_ids: list[str]
    is_uncertain: bool
    provider: str
    model: str
    latency_ms: int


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
        # A memory citation cannot validate generated claims. Limit replies to fixed
        # templates and an exact approved quotation for explicit story requests.
        request = participant_message.casefold().strip(" .!?")
        story_requests = {"play story", "play the story", "tell me the story", "కథ వినండి", "katha cheppu"}
        if request in story_requests and len(approved_memories) == 1:
            memory = approved_memories[0]
            excerpt = (memory.get("story_text") or memory.get("caption") or "").strip()
            if excerpt:
                prefix = {
                    "en": "From this memory: ",
                    "te": "ఈ జ్ఞాపకం నుండి: ",
                    "mixed": "Ee memory nundi: ",
                }.get(language, "From this memory: ")
                return CompanionReply(
                    response_text=prefix + excerpt,
                    referenced_memory_ids=[str(memory["id"])],
                    is_uncertain=False,
                    provider="guardrail",
                    model="approved-quotation",
                    latency_ms=0,
                )

        fallback = {
            "en": "I’m not sure about that detail. We can look at an approved memory together.",
            "te": "ఆ వివరంపై నాకు ఖచ్చితంగా తెలియదు. మనం కలిసి ఒక ఆమోదించిన జ్ఞాపకాన్ని చూడవచ్చు.",
            "mixed": "Aa detail gurinchi naaku teliyadu. Oka approved memory kalisi chuddam.",
        }.get(language, "I’m not sure about that detail.")
        if request in {"stop", "pause", "ఆపు", "aapu"}:
            fallback = {"en": "Of course. Let’s take a break.", "te": "సరే. కాసేపు విశ్రాంతి తీసుకుందాం.",
                        "mixed": "Sare. Konchem break teesukundam."}.get(language, "Let’s take a break.")
        return CompanionReply(
            response_text=fallback,
            referenced_memory_ids=[],
            is_uncertain=True,
            provider="guardrail",
            model="approved-memory-gate",
            latency_ms=0,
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
    q = transcript.casefold().strip(" .!?")
    if not q:
        return None

    matches = {
        str(answer["question_id"])
        for answer in approved_answers
        if any(
            q == str(label).casefold().strip(" .!?")
            for label in [answer.get("question_text"), *(answer.get("question_aliases") or [])]
            if label
        )
    }
    if matches:
        return next(iter(matches)) if len(matches) == 1 else None

    builtins = {
        "where_was_this": {"where was this", "where was this taken", "ఇది ఎక్కడ"},
        "who_is_pictured": {"who is pictured", "who is in this photo", "ఇందులో ఎవరు ఉన్నారు"},
        "play_story": {"play story", "play the story", "కథ వినండి"},
    }
    return next((qid for qid, phrases in builtins.items() if q in phrases), None)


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
    answers_by_qid = {}
    for answer in approved_answers:
        if answer.get("approval_status") == "approved":
            qid = str(answer["question_id"])
            if qid not in answers_by_qid or answer.get("language") == language:
                answers_by_qid[qid] = answer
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
