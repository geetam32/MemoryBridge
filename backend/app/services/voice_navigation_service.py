from __future__ import annotations

import logging
import re
import uuid
from typing import Any
from urllib.parse import quote_plus

from app.agents.voice_navigator import (
    RELATIONSHIP_ALIASES,
    TOPIC_KEYWORD_CANONICAL,
    VoiceIntentClassification,
    classify_voice_navigation_intent,
)
from app.api.v1.videos import _extract_source_memory_ids, are_source_memories_approved
from app.core.config import settings
from app.providers.speech import speech_provider
from app.schemas.voice_navigation import (
    VoiceNavigationAction,
    VoiceNavigationCandidate,
    VoiceNavigationContext,
    VoiceNavigationResult,
)

logger = logging.getLogger(__name__)


def _msg(language: str, *, en: str, te: str, mixed: str) -> str:
    return {"en": en, "te": te, "mixed": mixed}.get(language, en)


def _sign_asset(sb: Any, bucket: str | None, path: str | None, expires_in: int = 900) -> str | None:
    if not bucket or not path:
        return None
    try:
        res = sb.storage.from_(bucket).create_signed_url(path, expires_in)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None


def _batch_sign_paths(
    sb: Any,
    bucket_paths: list[tuple[str | None, str | None]],
    expires_in: int = 900,
) -> dict[tuple[str, str], str | None]:
    """Batch-sign storage paths grouped by bucket with single-URL fallback."""
    paths_by_bucket: dict[str, list[str]] = {}
    for bucket, path in bucket_paths:
        if bucket and path:
            paths_by_bucket.setdefault(bucket, []).append(path)

    signed_by_path: dict[tuple[str, str], str | None] = {}
    for bucket, paths in paths_by_bucket.items():
        unique_paths = list(dict.fromkeys(paths))
        try:
            batch = sb.storage.from_(bucket).create_signed_urls(unique_paths, expires_in)
            for item in batch or []:
                p = item.get("path")
                u = item.get("signedURL") or item.get("signedUrl")
                if p and u:
                    signed_by_path[(bucket, p)] = u
        except Exception:
            for p in unique_paths:
                signed_by_path[(bucket, p)] = _sign_asset(sb, bucket, p, expires_in)
    return signed_by_path


def _relationship_matches(member_rel: str, canonical_rel: str) -> bool:
    rel_low = (member_rel or "").strip().lower()
    if not rel_low or not canonical_rel:
        return False
    aliases = RELATIONSHIP_ALIASES.get(canonical_rel, (canonical_rel,))
    for alias in aliases:
        al = alias.lower()
        if al.isascii():
            if re.search(r"(?<![a-z0-9])" + re.escape(al) + r"(?![a-z0-9])", rel_low):
                return True
        elif al in rel_low:
            return True
    return False


def _name_matches_memory(name: str, memory: dict[str, Any]) -> bool:
    target = (name or "").strip().lower()
    if not target:
        return False
    haystack = " ".join(
        str(memory.get(k) or "")
        for k in ("people_notes", "group_caption", "title", "caption", "story_text")
    ).lower()
    if target in haystack:
        return True
    first = target.split()[0]
    if len(first) >= 3:
        return bool(re.search(r"(?<![a-z0-9])" + re.escape(first) + r"(?![a-z0-9])", haystack))
    return False


def _memory_matches_topic(memory: dict[str, Any], topic: str) -> bool:
    t_low = (topic or "").strip().lower()
    if not t_low:
        return True
    aliases = TOPIC_KEYWORD_CANONICAL.get(t_low, (t_low,))
    haystack = " ".join(
        str(memory.get(k) or "")
        for k in ("title", "caption", "story_text", "category", "location_text", "people_notes", "group_caption")
    ).lower()
    return any(a.lower() in haystack for a in aliases)


def _memory_matches_date(memory: dict[str, Any], approx_date: str) -> bool:
    d = (approx_date or "").strip().lower()
    if not d:
        return True
    ev_date = str(memory.get("event_date") or "").lower()
    if re.fullmatch(r"\d{4}", d):
        return ev_date.startswith(d)
    if re.fullmatch(r"\d{4}s", d):
        return ev_date.startswith(d[:3])
    hay = " ".join(str(memory.get(k) or "") for k in ("title", "caption", "story_text", "event_date")).lower()
    return d in hay


class VoiceNavigationService:
    """Resolve classified patient voice intents against strictly caregiver-approved Supabase records."""

    def execute_navigation(
        self,
        *,
        sb: Any,
        session_row: dict[str, Any],
        patient_row: dict[str, Any],
        transcript: str,
        language: str,
        context: VoiceNavigationContext | None = None,
        synthesize_speech: bool = True,
        request_id: str | None = None,
        use_llm: bool = True,
    ) -> VoiceNavigationResult:
        req_id = request_id or str(uuid.uuid4())
        session_id = str(session_row["id"])
        patient_id = str(session_row["patient_id"])
        ctx = context or VoiceNavigationContext()

        # 1. Fast-path immediate playback / screen navigation controls without heavy DB media lookups
        quick_class = classify_voice_navigation_intent(
            utterance=transcript,
            language=language,
            context=ctx,
            known_people=[],
            use_llm=False,
        )
        if quick_class.sensitive_action or (
            quick_class.intent in ("NEXT_PHOTO", "PREVIOUS_PHOTO", "STOP_PLAYBACK", "GO_BACK")
            and quick_class.confidence >= 0.9
        ):
            approved_memories, media_by_mem = [], {}
            visible_family, known_people, approved_videos, verified_people_mem_ids = [], [], [], {}
            classification = quick_class
        else:
            # 2. Load patient-scoped caregiver-approved data only when needed
            approved_memories, media_by_mem = self._load_approved_memories(sb, session_row)
            visible_family = self._load_visible_family(sb, patient_id)
            approved_videos = self._load_approved_videos(sb, patient_id)
            verified_people_mem_ids, verified_person_nodes = self._load_verified_graph_people(sb, patient_id)

            known_people = list(visible_family)
            seen_names = {str(p.get("preferred_name") or "").strip().lower() for p in known_people}
            for gp in verified_person_nodes:
                gname = str(gp.get("name") or "").strip()
                if gname and gname.lower() not in seen_names:
                    known_people.append(
                        {
                            "id": gp["id"],
                            "preferred_name": gname,
                            "relationship": str((gp.get("attributes_json") or {}).get("relationship") or gp.get("description") or "Family"),
                            "photo_url": None,
                            "voice_url": None,
                            "_graph_only": True,
                        }
                    )
                    seen_names.add(gname.lower())

            # 3. Classify intent with patient-scoped family context
            classification = classify_voice_navigation_intent(
                utterance=transcript,
                language=language,
                context=ctx,
                known_people=known_people,
                use_llm=use_llm,
            )

        # 4. Resolve strictly against approved records
        result = self._resolve_intent(
            req_id=req_id,
            session_id=session_id,
            transcript=transcript,
            language=language,
            classification=classification,
            ctx=ctx,
            approved_memories=approved_memories,
            media_by_mem=media_by_mem,
            visible_family=visible_family,
            known_people=known_people,
            approved_videos=approved_videos,
            verified_people_mem_ids=verified_people_mem_ids,
        )

        # 4. Respect speech consent for optional confirmation narration
        speech_consent = bool(patient_row.get("speech_cloud_consent", False))
        if synthesize_speech and result.confirmation_text.strip():
            if not speech_consent:
                result.audio_status = "consent_required"
            else:
                try:
                    tts_bytes, tts_mime, _model, _lat = speech_provider.synthesize(
                        text=result.confirmation_text,
                        language=language,
                    )
                    import base64

                    result.audio_status = "ready"
                    result.audio_source = "synthesized_tts"
                    result.audio_base64 = base64.b64encode(tts_bytes).decode("ascii")
                    result.audio_mime_type = tts_mime
                except Exception:
                    result.audio_status = "unavailable"

        # 5. Best-effort audit logging (never fails the navigation response)
        self._log_navigation_event(sb, session_id=session_id, patient_id=patient_id, result=result)
        return result

    def _load_approved_memories(
        self, sb: Any, session_row: dict[str, Any]
    ) -> tuple[list[dict[str, Any]], dict[str, list[dict[str, Any]]]]:
        patient_id = str(session_row["patient_id"])
        memories = (
            sb.table("memories")
            .select("*")
            .eq("patient_id", patient_id)
            .eq("approval_status", "approved")
            .order("event_date", desc=True)
            .limit(100)
            .execute()
            .data
            or []
        )
        col_id = session_row.get("collection_id")
        if col_id and memories:
            try:
                col_rows = (
                    sb.table("collection_items")
                    .select("memory_id")
                    .eq("patient_id", patient_id)
                    .eq("collection_id", col_id)
                    .execute()
                    .data
                    or []
                )
                allowed_ids = {str(r["memory_id"]) for r in col_rows}
                memories = [m for m in memories if str(m["id"]) in allowed_ids]
            except Exception:
                pass

        media_by_mem: dict[str, list[dict[str, Any]]] = {}
        if memories:
            mem_ids = [m["id"] for m in memories]
            try:
                assets = (
                    sb.table("memory_media")
                    .select("*")
                    .in_("memory_id", mem_ids)
                    .eq("upload_status", "uploaded")
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                )
            except Exception:
                assets = []

            # Only resolve signed URLs for playable audio/video assets; image URLs are signed by the gallery viewer
            av_assets = [a for a in assets if a.get("media_type") in ("audio", "video")]
            signed_by_path = _batch_sign_paths(
                sb, [(a.get("storage_bucket"), a.get("storage_path")) for a in av_assets]
            )
            for asset in av_assets:
                s_url = signed_by_path.get((asset.get("storage_bucket", ""), asset.get("storage_path", "")))
                media_by_mem.setdefault(str(asset["memory_id"]), []).append(
                    {**asset, "signed_url": s_url, "thumbnail_url": None}
                )

        return memories, media_by_mem

    def _load_visible_family(self, sb: Any, patient_id: str) -> list[dict[str, Any]]:
        try:
            rows = (
                sb.table("family_members")
                .select("*")
                .eq("patient_id", patient_id)
                .eq("is_visible", True)
                .order("sort_order")
                .order("created_at")
                .execute()
                .data
                or []
            )
        except Exception:
            rows = []
        signed = _batch_sign_paths(
            sb,
            [
                *((r.get("photo_bucket"), r.get("photo_path")) for r in rows if not r.get("photo_url")),
                *((r.get("voice_bucket"), r.get("voice_path")) for r in rows if not r.get("voice_url")),
            ],
        )
        return [
            {
                **row,
                "photo_url": row.get("photo_url") or signed.get((row.get("photo_bucket") or "", row.get("photo_path") or "")),
                "voice_url": row.get("voice_url") or signed.get((row.get("voice_bucket") or "", row.get("voice_path") or "")),
            }
            for row in rows
        ]

    def _load_approved_videos(self, sb: Any, patient_id: str) -> list[dict[str, Any]]:
        try:
            rows = (
                sb.table("video_jobs")
                .select(
                    "id, title, provider, approval_status, status, film_version_id, version_number, "
                    "source_memory_ids, output_bucket, output_path, output_duration_seconds, created_at"
                )
                .eq("patient_id", patient_id)
                .eq("status", "ready")
                .eq("approval_status", "approved")
                .order("created_at", desc=True)
                .execute()
                .data
                or []
            )
        except Exception:
            return []

        videos: list[dict[str, Any]] = []
        for v in rows:
            src_ids = _extract_source_memory_ids(v)
            if not are_source_memories_approved(sb, patient_id, src_ids):
                continue
            signed = v.get("signed_url") or _sign_asset(sb, v.get("output_bucket"), v.get("output_path"))
            if signed:
                videos.append({**v, "signed_url": signed, "source_memory_ids": src_ids})
        return videos

    def _load_verified_graph_people(self, sb: Any, patient_id: str) -> tuple[dict[str, set[str]], list[dict[str, Any]]]:
        """Return (memory_ids_by_person_name_lower, verified_person_nodes) without breaking if graph unavailable."""
        try:
            nodes = (
                sb.table("memory_graph_nodes")
                .select("*")
                .eq("patient_id", patient_id)
                .eq("verification_status", "verified")
                .limit(400)
                .execute()
                .data
                or []
            )
            edges = (
                sb.table("memory_graph_edges")
                .select("*")
                .eq("patient_id", patient_id)
                .eq("verification_status", "verified")
                .limit(800)
                .execute()
                .data
                or []
            )
        except Exception:
            return {}, []

        node_by_id = {str(n["id"]): n for n in nodes}
        person_nodes = [n for n in nodes if n.get("entity_type") == "person"]
        mem_ids_by_person: dict[str, set[str]] = {}
        for pn in person_nodes:
            pname = str(pn.get("name") or "").strip().lower()
            if not pname:
                continue
            pid = str(pn["id"])
            linked_mids: set[str] = set()
            for e in edges:
                other_id = None
                if str(e.get("source_node_id")) == pid:
                    other_id = str(e.get("target_node_id"))
                elif str(e.get("target_node_id")) == pid:
                    other_id = str(e.get("source_node_id"))
                if other_id and other_id in node_by_id:
                    other = node_by_id[other_id]
                    if other.get("entity_type") == "memory" and other.get("media_reference_id"):
                        linked_mids.add(str(other["media_reference_id"]))
            mem_ids_by_person[pname] = linked_mids
        return mem_ids_by_person, person_nodes

    def _find_matching_people(
        self,
        *,
        person_query: str | None,
        relationship_query: str | None,
        people_pool: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        matches: list[dict[str, Any]] = []
        seen_ids: set[str] = set()

        if person_query:
            pq = person_query.strip().lower()
            for p in people_pool:
                pname = str(p.get("preferred_name") or "").strip().lower()
                if pq == pname or pq in pname or (len(pq) >= 3 and re.search(r"(?<![a-z0-9])" + re.escape(pq) + r"(?![a-z0-9])", pname)):
                    pid = str(p["id"])
                    if pid not in seen_ids:
                        matches.append(p)
                        seen_ids.add(pid)
            if matches:
                return matches

        if relationship_query:
            for p in people_pool:
                if _relationship_matches(str(p.get("relationship") or ""), relationship_query):
                    pid = str(p["id"])
                    if pid not in seen_ids:
                        matches.append(p)
                        seen_ids.add(pid)
        return matches

    def _first_thumbnail(self, memory_id: str, media_by_mem: dict[str, list[dict[str, Any]]]) -> str | None:
        for asset in media_by_mem.get(memory_id, []):
            if asset.get("media_type") == "image":
                return asset.get("thumbnail_url") or asset.get("signed_url")
        return None

    def _resolve_intent(
        self,
        *,
        req_id: str,
        session_id: str,
        transcript: str,
        language: str,
        classification: VoiceIntentClassification,
        ctx: VoiceNavigationContext,
        approved_memories: list[dict[str, Any]],
        media_by_mem: dict[str, list[dict[str, Any]]],
        visible_family: list[dict[str, Any]],
        known_people: list[dict[str, Any]],
        approved_videos: list[dict[str, Any]],
        verified_people_mem_ids: dict[str, set[str]],
    ) -> VoiceNavigationResult:
        intent = classification.intent
        params = classification.params
        base_kw = {
            "request_id": req_id,
            "session_id": session_id,
            "transcript": transcript,
            "language": language,  # type: ignore[arg-type]
            "intent": intent,
            "params": params,
            "confidence": classification.confidence,
            "provider": classification.provider,
            "model": classification.model,
        }

        # Sensitive action safeguard
        if classification.sensitive_action:
            return VoiceNavigationResult(
                **base_kw,
                status="confirmation_required",
                confirmation_text=_msg(
                    language,
                    en="For your safety, I won't place phone calls or change records automatically. Please tap 'I Need Help' or use a family contact card if you want to make a call.",
                    te="మీ భద్రత కోసం నేను స్వయంగా ఫోన్ కాల్స్ చేయను లేదా వివరాలు మార్చను. కాల్ చేయాలంటే 'నాకు సహాయం కావాలి' నొక్కండి లేదా కుటుంబ కార్డులోని నంబర్ ఉపయోగించండి.",
                    mixed="Mee safety kosam nenu automatic ga calls cheyanu leda records marchanu. Call cheyali ante 'I Need Help' button leda family card tap cheyandi.",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        # Follow-up immediate controls
        if intent == "NEXT_PHOTO":
            return VoiceNavigationResult(
                **base_kw,
                status="executed",
                confirmation_text=_msg(
                    language,
                    en="Moving to the next photo.",
                    te="తరువాతి ఫోటో చూపిస్తున్నాను.",
                    mixed="Next photo chupistunnanu.",
                ),
                action=VoiceNavigationAction(action_type="next"),
            )

        if intent == "PREVIOUS_PHOTO":
            return VoiceNavigationResult(
                **base_kw,
                status="executed",
                confirmation_text=_msg(
                    language,
                    en="Going to the previous photo.",
                    te="ముందటి ఫోటో చూపిస్తున్నాను.",
                    mixed="Previous photo chupistunnanu.",
                ),
                action=VoiceNavigationAction(action_type="previous"),
            )

        if intent == "STOP_PLAYBACK":
            return VoiceNavigationResult(
                **base_kw,
                status="executed",
                confirmation_text=_msg(
                    language,
                    en="Playback stopped.",
                    te="ఆపివేసాను.",
                    mixed="Playback aapeshanu.",
                ),
                action=VoiceNavigationAction(action_type="stop"),
            )

        if intent == "GO_BACK":
            return VoiceNavigationResult(
                **base_kw,
                status="executed",
                confirmation_text=_msg(
                    language,
                    en="Going back.",
                    te="వెనక్కి వెళ్తున్నాము.",
                    mixed="Venakki veltunnamu.",
                ),
                action=VoiceNavigationAction(action_type="go_back"),
            )

        # Play approved memory video
        if intent == "PLAY_MEMORY_VIDEO":
            return self._resolve_play_video(
                base_kw=base_kw,
                session_id=session_id,
                language=language,
                params=params,
                ctx=ctx,
                approved_memories=approved_memories,
                media_by_mem=media_by_mem,
                approved_videos=approved_videos,
            )

        # Play caregiver-approved family audio message
        if intent == "PLAY_FAMILY_MESSAGE":
            return self._resolve_play_family_message(
                base_kw=base_kw,
                session_id=session_id,
                language=language,
                params=params,
                ctx=ctx,
                visible_family=visible_family,
                approved_memories=approved_memories,
                media_by_mem=media_by_mem,
            )

        # Show photos featuring a person or family relationship
        if intent == "SHOW_PERSON_PHOTOS":
            return self._resolve_person_photos(
                base_kw=base_kw,
                session_id=session_id,
                language=language,
                params=params,
                approved_memories=approved_memories,
                media_by_mem=media_by_mem,
                known_people=known_people,
                verified_people_mem_ids=verified_people_mem_ids,
            )

        # Show category / event / dated memories
        if intent == "SHOW_CATEGORY_PHOTOS":
            return self._resolve_category_photos(
                base_kw=base_kw,
                session_id=session_id,
                language=language,
                params=params,
                approved_memories=approved_memories,
                visible_family=visible_family,
            )

        # Generic show memories or "play this"
        if intent == "SHOW_MEMORIES":
            if params.play_current:
                return VoiceNavigationResult(
                    **base_kw,
                    status="executed",
                    confirmation_text=_msg(
                        language,
                        en="Playing this memory now.",
                        te="ఈ జ్ఞాపకాన్ని ఇప్పుడు ప్లే చేస్తున్నాను.",
                        mixed="Ee memory ni ippudu play chestunnanu.",
                    ),
                    action=VoiceNavigationAction(
                        action_type="play_current",
                        memory_ids=[ctx.active_memory_id] if ctx.active_memory_id else [],
                    ),
                )
            if not approved_memories:
                return VoiceNavigationResult(
                    **base_kw,
                    status="not_found",
                    confirmation_text=_msg(
                        language,
                        en="There are no approved memories ready yet. Your caregiver can approve photos anytime.",
                        te="ప్రస్తుతం ఆమోదించబడిన జ్ఞాపకాలు ఇంకా లేవు. మీ సంరక్షకులు త్వరలో వాటిని చేర్చగలరు.",
                        mixed="Currently approved memories inka levu. Mee caregiver tarvata photos add cheyagaladu.",
                    ),
                    action=VoiceNavigationAction(action_type="none"),
                )
            return VoiceNavigationResult(
                **base_kw,
                status="executed",
                confirmation_text=_msg(
                    language,
                    en=f"Opening your {len(approved_memories)} approved memories.",
                    te=f"మీ {len(approved_memories)} ఆమోదించబడిన జ్ఞాపకాలను తెరుస్తున్నాను.",
                    mixed=f"Mee {len(approved_memories)} approved memories open chestunnanu.",
                ),
                action=VoiceNavigationAction(
                    action_type="open_gallery",
                    route=f"/experience/{session_id}/memory",
                    memory_ids=[str(m["id"]) for m in approved_memories],
                    matched_count=len(approved_memories),
                    filter_label=_msg(language, en="All Approved Memories", te="అన్ని జ్ఞాపకాలు", mixed="All Approved Memories"),
                ),
            )

        # Unknown / fallback intent
        return VoiceNavigationResult(
            **base_kw,
            status="unsupported",
            confirmation_text=_msg(
                language,
                en="I didn't quite catch which memory to open. Try saying 'Show my family photos', 'Show photos with my daughter', or 'Play the memory video'.",
                te="మీరు ఏ జ్ఞాపకం చూడాలనుకుంటున్నారో స్పష్టంగా అర్థం కాలేదు. 'నా కుటుంబం ఫోటోలు చూపించు', 'నా కూతురి ఫోటోలు', లేదా 'వీడియో ప్లే చేయి' అని చెప్పండి.",
                mixed="Meeru ae memory chudali anukuntunnaro sarigga ardham kaledu. 'Show my family photos', 'Play my son's message', leda 'Video play cheyi' ani cheppandi.",
            ),
            action=VoiceNavigationAction(action_type="none"),
        )

    def _resolve_person_photos(
        self,
        *,
        base_kw: dict[str, Any],
        session_id: str,
        language: str,
        params: Any,
        approved_memories: list[dict[str, Any]],
        media_by_mem: dict[str, list[dict[str, Any]]],
        known_people: list[dict[str, Any]],
        verified_people_mem_ids: dict[str, set[str]],
    ) -> VoiceNavigationResult:
        matched_people = self._find_matching_people(
            person_query=params.person,
            relationship_query=params.relationship,
            people_pool=known_people,
        )

        # Multiple people match relationship or first name -> calm disambiguation
        if len(matched_people) > 1:
            rel_label = params.relationship or params.person or "family member"
            names_list = ", ".join(p["preferred_name"] for p in matched_people[:4])
            candidates = [
                VoiceNavigationCandidate(
                    candidate_type="person",
                    id=str(p["id"]),
                    label=str(p["preferred_name"]),
                    subtitle=str(p.get("relationship") or ""),
                    thumbnail_url=p.get("photo_url"),
                    route=f"/experience/{session_id}/memory?person={quote_plus(str(p['preferred_name']))}",
                )
                for p in matched_people[:6]
            ]
            return VoiceNavigationResult(
                **base_kw,
                status="ambiguous",
                clarification_needed=True,
                confirmation_text=_msg(
                    language,
                    en=f"More than one person matches '{rel_label}': {names_list}. Whose photos would you like to see?",
                    te=f"'{rel_label}' కు ఒకరికంటే ఎక్కువ మంది ఉన్నారు: {names_list}. ఎవరి ఫోటోలు చూపించమంటారు?",
                    mixed=f"'{rel_label}' ki okarikante ekkuva mandi unnaru: {names_list}. Evari photos chupinchamantaru?",
                ),
                action=VoiceNavigationAction(action_type="clarify"),
                candidates=candidates,
            )

        target_name: str | None = None
        target_rel: str | None = params.relationship
        if len(matched_people) == 1:
            target_name = str(matched_people[0]["preferred_name"])
            target_rel = str(matched_people[0].get("relationship") or target_rel or "")
        elif params.person:
            target_name = params.person
        else:
            # Relationship was requested (e.g. "uncle") but no approved family member matches it
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en="I couldn't find an approved family member matching that description yet. Would you like to open all memories or My Family?",
                    te="ఆ వివరానికి సరిపోయే ఆమోదించబడిన కుటుంబ సభ్యులు ఇంకా లేరు. మీ మొత్తం జ్ఞాపకాలు లేదా కుటుంబ ఆల్బమ్ చూడాలా?",
                    mixed="Aa relationship ki match ayye approved family member inka leru. Mee all memories leda My Family chudala?",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        graph_mids = verified_people_mem_ids.get(target_name.strip().lower(), set())
        matched_memories = [
            m
            for m in approved_memories
            if str(m["id"]) in graph_mids or _name_matches_memory(target_name, m)
        ]

        if params.topic:
            topic_narrowed = [m for m in matched_memories if _memory_matches_topic(m, params.topic)]
            if topic_narrowed:
                matched_memories = topic_narrowed

        if params.approximate_date:
            date_narrowed = [m for m in matched_memories if _memory_matches_date(m, params.approximate_date)]
            if date_narrowed:
                matched_memories = date_narrowed

        if not matched_memories:
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en=f"I couldn't find any approved memories tagged with {target_name} yet. Let me know if you want to browse all memories instead.",
                    te=f"{target_name} తో కూడిన ఆమోదించబడిన జ్ఞాపకాలు ఇంకా లేవు. ఇతర జ్ఞాపకాలను చూడాలనుకుంటున్నారా?",
                    mixed=f"{target_name} tho unna approved memories inka levu. Migatha memories chudali ante cheppandi.",
                ),
                action=VoiceNavigationAction(action_type="none", person=target_name),
            )

        label_suffix = f" ({target_rel})" if target_rel else ""
        mem_ids = [str(m["id"]) for m in matched_memories]
        return VoiceNavigationResult(
            **base_kw,
            status="executed",
            confirmation_text=_msg(
                language,
                en=f"Showing {len(matched_memories)} approved memories with {target_name}{label_suffix}.",
                te=f"{target_name} తో ఉన్న {len(matched_memories)} జ్ఞాపకాలను చూపిస్తున్నాను.",
                mixed=f"{target_name} tho unna {len(matched_memories)} photos chupistunnanu.",
            ),
            action=VoiceNavigationAction(
                action_type="open_gallery",
                route=f"/experience/{session_id}/memory?person={quote_plus(target_name)}",
                memory_ids=mem_ids,
                matched_count=len(mem_ids),
                person=target_name,
                filter_label=f"{target_name}{label_suffix}",
            ),
        )

    def _resolve_category_photos(
        self,
        *,
        base_kw: dict[str, Any],
        session_id: str,
        language: str,
        params: Any,
        approved_memories: list[dict[str, Any]],
        visible_family: list[dict[str, Any]],
    ) -> VoiceNavigationResult:
        matched = list(approved_memories)

        if params.topic:
            topic_matches = [m for m in matched if _memory_matches_topic(m, params.topic)]
            matched = topic_matches
        elif params.category:
            cat_matches = [m for m in matched if m.get("category") == params.category]
            if not cat_matches and params.category == "Family" and visible_family:
                names = [str(f["preferred_name"]) for f in visible_family if f.get("preferred_name")]
                cat_matches = [m for m in approved_memories if any(_name_matches_memory(n, m) for n in names)]
            matched = cat_matches

        if params.approximate_date and matched:
            matched = [m for m in matched if _memory_matches_date(m, params.approximate_date)]

        if not matched:
            what = params.topic or params.category or params.approximate_date or "that theme"
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en=f"I couldn't find any approved memories for {what} right now. Would you like to see all your approved memories?",
                    te=f"'{what}' కు సంబంధించిన ఆమోదించబడిన జ్ఞాపకాలు ప్రస్తుతం లేవు. అన్ని జ్ఞాపకాలను చూపించమంటారా?",
                    mixed=f"'{what}' ki sambandhinchina approved memories ippatiki levu. Anni memories chupinchamantara?",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        qp: list[str] = []
        if params.category and not params.topic:
            qp.append(f"category={quote_plus(params.category)}")
        if params.topic:
            qp.append(f"topic={quote_plus(params.topic)}")
        if params.approximate_date:
            qp.append(f"date={quote_plus(params.approximate_date)}")
        qs = f"?{'&'.join(qp)}" if qp else ""

        label = params.topic.title() if params.topic else (params.category or params.approximate_date or "Memories")
        mem_ids = [str(m["id"]) for m in matched]
        return VoiceNavigationResult(
            **base_kw,
            status="executed",
            confirmation_text=_msg(
                language,
                en=f"Opening {len(matched)} approved {label} memories.",
                te=f"{len(matched)} {label} జ్ఞాపకాలను చూపిస్తున్నాను.",
                mixed=f"{len(matched)} {label} memories open chestunnanu.",
            ),
            action=VoiceNavigationAction(
                action_type="open_gallery",
                route=f"/experience/{session_id}/memory{qs}",
                memory_ids=mem_ids,
                matched_count=len(mem_ids),
                category=params.category,
                topic=params.topic,
                filter_label=label,
            ),
        )

    def _resolve_play_family_message(
        self,
        *,
        base_kw: dict[str, Any],
        session_id: str,
        language: str,
        params: Any,
        ctx: VoiceNavigationContext,
        visible_family: list[dict[str, Any]],
        approved_memories: list[dict[str, Any]],
        media_by_mem: dict[str, list[dict[str, Any]]],
    ) -> VoiceNavigationResult:
        if not visible_family:
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en="There are no visible family profiles added yet. Your caregiver can add family voices in Family Management.",
                    te="ఇంకా కుటుంబ సభ్యుల ప్రొఫైల్స్ చేర్చబడలేదు. మీ సంరక్షకులు వాటిని చేర్చగలరు.",
                    mixed="Inka family member profiles add cheyaledu. Mee caregiver Family section lo add cheyagaladu.",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        matched_members: list[dict[str, Any]] = []
        if params.play_current and ctx.active_family_member_id:
            matched_members = [m for m in visible_family if str(m["id"]) == ctx.active_family_member_id]
        elif params.person or params.relationship:
            matched_members = self._find_matching_people(
                person_query=params.person,
                relationship_query=params.relationship,
                people_pool=visible_family,
            )
        else:
            # No name specified -> pick members who have saved audio enabled, otherwise disambiguate
            with_voice = [
                m
                for m in visible_family
                if m.get("voice_url") and m.get("allow_voice_message") is not False
            ]
            matched_members = with_voice if len(with_voice) == 1 else visible_family

        if len(matched_members) > 1:
            candidates = [
                VoiceNavigationCandidate(
                    candidate_type="person",
                    id=str(m["id"]),
                    label=str(m["preferred_name"]),
                    subtitle=str(m.get("relationship") or ""),
                    thumbnail_url=m.get("photo_url"),
                    voice_url=m.get("voice_url"),
                    route=f"/experience/{session_id}/family?memberId={quote_plus(str(m['id']))}&autoplay=voice",
                )
                for m in matched_members[:6]
            ]
            names_str = ", ".join(m["preferred_name"] for m in matched_members[:4])
            return VoiceNavigationResult(
                **base_kw,
                status="ambiguous",
                clarification_needed=True,
                confirmation_text=_msg(
                    language,
                    en=f"Whose message would you like to hear: {names_str}?",
                    te=f"ఎవరి సందేశం వినాలనుకుంటున్నారు: {names_str}?",
                    mixed=f"Evari message vinali anukuntunnaru: {names_str}?",
                ),
                action=VoiceNavigationAction(action_type="clarify"),
                candidates=candidates,
            )

        if not matched_members:
            who = params.person or params.relationship or "that family member"
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en=f"I couldn't find an approved message from {who} yet.",
                    te=f"{who} నుండి ఆమోదించబడిన వాయిస్ మెసేజ్ ఇంకా లేదు.",
                    mixed=f"{who} nundi approved voice message inka ledu.",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        member = matched_members[0]
        m_name = str(member["preferred_name"])
        m_rel = str(member.get("relationship") or "")
        audio_url = None if member.get("allow_voice_message") is False else member.get("voice_url")

        # Also check caregiver-approved memory audio linked to this family member
        if not audio_url:
            for mem in approved_memories:
                if _name_matches_memory(m_name, mem):
                    for asset in media_by_mem.get(str(mem["id"]), []):
                        if asset.get("media_type") == "audio" and asset.get("signed_url"):
                            audio_url = asset["signed_url"]
                            break
                if audio_url:
                    break

        if not audio_url:
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en=f"{m_name} doesn't have a saved voice recording yet. Opening {m_name}'s family card so you can see their details.",
                    te=f"{m_name} వాయిస్ రికార్డింగ్ ఇంకా చేర్చబడలేదు. వారి వివరాల కోసం కుటుంబ కార్డు తెరుస్తున్నాను.",
                    mixed=f"{m_name} voice recording inka add cheyaledu. Valla family card open chestunnanu.",
                ),
                action=VoiceNavigationAction(
                    action_type="open_family",
                    route=f"/experience/{session_id}/family?memberId={quote_plus(str(member['id']))}",
                    family_member_id=str(member["id"]),
                    family_member_name=m_name,
                ),
            )

        return VoiceNavigationResult(
            **base_kw,
            status="executed",
            confirmation_text=_msg(
                language,
                en=f"Playing the message from {m_name} ({m_rel}).",
                te=f"{m_name} ({m_rel}) వాయిస్ మెసేజ్ ప్లే చేస్తున్నాను.",
                mixed=f"{m_name} ({m_rel}) voice message play chestunnanu.",
            ),
            action=VoiceNavigationAction(
                action_type="play_audio",
                route=f"/experience/{session_id}/family?memberId={quote_plus(str(member['id']))}&autoplay=voice",
                family_member_id=str(member["id"]),
                family_member_name=m_name,
                audio_url=audio_url,
            ),
        )

    def _resolve_play_video(
        self,
        *,
        base_kw: dict[str, Any],
        session_id: str,
        language: str,
        params: Any,
        ctx: VoiceNavigationContext,
        approved_memories: list[dict[str, Any]],
        media_by_mem: dict[str, list[dict[str, Any]]],
        approved_videos: list[dict[str, Any]],
    ) -> VoiceNavigationResult:
        # Pool: caregiver-approved video_jobs + approved memory videos
        video_pool: list[dict[str, Any]] = [
            {
                "id": str(v["id"]),
                "title": str(v.get("title") or "Memory Film"),
                "signed_url": v["signed_url"],
                "source_memory_ids": [str(x) for x in (v.get("source_memory_ids") or [])],
            }
            for v in approved_videos
            if v.get("signed_url")
        ]
        for mem in approved_memories:
            mid = str(mem["id"])
            for asset in media_by_mem.get(mid, []):
                if asset.get("media_type") == "video" and asset.get("signed_url"):
                    video_pool.append(
                        {
                            "id": str(asset["id"]),
                            "title": str(mem.get("title") or "Memory Video"),
                            "signed_url": asset["signed_url"],
                            "source_memory_ids": [mid],
                        }
                    )

        if not video_pool:
            return VoiceNavigationResult(
                **base_kw,
                status="not_found",
                confirmation_text=_msg(
                    language,
                    en="There are no caregiver-approved memory videos ready right now. Would you like to see your photo memories instead?",
                    te="ప్రస్తుతం ఆమోదించబడిన జ్ఞాపక వీడియోలు ఏవీ లేవు. మీ ఫోటోలను చూడాలనుకుంటున్నారా?",
                    mixed="Ippatiki approved memory videos levu. Mee photos open cheyamantara?",
                ),
                action=VoiceNavigationAction(action_type="none"),
            )

        selected: dict[str, Any] | None = None
        if ctx.active_video_id:
            selected = next((v for v in video_pool if v["id"] == ctx.active_video_id), None)

        if not selected and ctx.active_memory_id and (params.play_current or not (params.topic or params.person)):
            selected = next((v for v in video_pool if ctx.active_memory_id in v["source_memory_ids"]), None)

        if not selected and (params.topic or params.person):
            needle = (params.topic or params.person or "").strip().lower()
            narrowed = [v for v in video_pool if needle in v["title"].lower()]
            if len(narrowed) == 1:
                selected = narrowed[0]
            elif len(narrowed) > 1:
                video_pool = narrowed
            else:
                return VoiceNavigationResult(
                    **base_kw,
                    status="not_found",
                    confirmation_text=_msg(
                        language,
                        en=f"I couldn't find an approved video for '{params.topic or params.person}'. You can still watch '{video_pool[0]['title']}'.",
                        te=f"'{params.topic or params.person}' కు సంబంధించిన వీడియో దొరకలేదు. కావాలంటే '{video_pool[0]['title']}' చూడవచ్చు.",
                        mixed=f"'{params.topic or params.person}' video dorakaledu. Kavalante '{video_pool[0]['title']}' chudochu.",
                    ),
                    action=VoiceNavigationAction(action_type="none"),
                )

        if not selected and len(video_pool) == 1:
            selected = video_pool[0]

        if not selected and len(video_pool) > 1:
            candidates = [
                VoiceNavigationCandidate(
                    candidate_type="video",
                    id=v["id"],
                    label=v["title"],
                    video_url=v["signed_url"],
                    memory_ids=v["source_memory_ids"],
                    route=f"/experience/{session_id}/memory?autoplay=video&videoId={quote_plus(v['id'])}",
                )
                for v in video_pool[:5]
            ]
            return VoiceNavigationResult(
                **base_kw,
                status="ambiguous",
                clarification_needed=True,
                confirmation_text=_msg(
                    language,
                    en="Which memory video would you like to watch?",
                    te="మీరు ఏ జ్ఞాపక వీడియో చూడాలనుకుంటున్నారు?",
                    mixed="Meeru ae memory video chudali anukuntunnaru?",
                ),
                action=VoiceNavigationAction(action_type="clarify"),
                candidates=candidates,
            )

        assert selected is not None
        return VoiceNavigationResult(
            **base_kw,
            status="executed",
            confirmation_text=_msg(
                language,
                en=f"Playing your memory video: {selected['title']}.",
                te=f"మీ జ్ఞాపక వీడియో ప్లే చేస్తున్నాను: {selected['title']}.",
                mixed=f"Mee memory video play chestunnanu: {selected['title']}.",
            ),
            action=VoiceNavigationAction(
                action_type="play_video",
                route=f"/experience/{session_id}/memory?autoplay=video&videoId={quote_plus(selected['id'])}",
                video_id=selected["id"],
                video_title=selected["title"],
                video_url=selected["signed_url"],
                memory_ids=selected["source_memory_ids"],
            ),
        )

    def _log_navigation_event(self, sb: Any, *, session_id: str, patient_id: str, result: VoiceNavigationResult) -> None:
        try:
            sb.table("session_activities").insert(
                {
                    "session_id": session_id,
                    "patient_id": patient_id,
                    "memory_id": result.action.memory_ids[0] if result.action.memory_ids else None,
                    "activity_type": "voice_turn",
                    "duration_seconds": 0,
                    "metadata": {
                        "language": result.language,
                        "intent": result.intent,
                        "status": result.status,
                        "action_type": result.action.action_type,
                    },
                }
            ).execute()
        except Exception:
            pass

        try:
            sb.table("voice_navigation_events").insert(
                {
                    "session_id": session_id,
                    "patient_id": patient_id,
                    "language": result.language,
                    "transcript": result.transcript[:500],
                    "intent": result.intent,
                    "params_json": result.params.model_dump(),
                    "execution_status": result.status,
                    "matched_memory_ids": result.action.memory_ids,
                }
            ).execute()
        except Exception:
            pass


voice_navigation_service = VoiceNavigationService()
