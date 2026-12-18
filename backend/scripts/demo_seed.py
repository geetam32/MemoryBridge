"""Repeatable Hackathon Demo Seed & Reset Script for Memora AI.

Usage (from repo root or backend/):
  python backend/scripts/demo_seed.py seed
  python backend/scripts/demo_seed.py reset

Creates/updates:
  - Confirmed caregiver: Ananya Rao (credentials written to demo-credentials.local.json)
  - Patient: Lakshmi Rao (grandmother, linked to Ananya Rao as owner)
  - 24 distinct memories:
      * 20 approved (visible to Lakshmi)
      * 3 caregiver-only drafts (stored as 'rejected' so Pending Reviews stays 1)
      * 1 pending_review: "Sunday at the jasmine market" with 3 ordered slides
  - Local PNG illustrations saved in frontend/public/demo-images/ and uploaded to Supabase Storage.
"""

from __future__ import annotations

import argparse
import io
import json
import secrets
import sys
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings  # noqa: E402
from app.media.thumbnails import generate_webp_thumbnail  # noqa: E402
from app.providers.speech import speech_provider  # noqa: E402
from app.repositories.patient_repository import get_supabase_admin  # noqa: E402

CREDS_FILE = REPO_ROOT / "demo-credentials.local.json"
DEMO_IMAGES_DIR = REPO_ROOT / "frontend" / "public" / "demo-images"
DEMO_EMAIL = "ananya.rao.demo@memora.local"
DEMO_CAREGIVER_NAME = "Ananya Rao"
DEMO_PATIENT_NAME = "Lakshmi Rao"


def _ensure_demo_images() -> dict[str, Path]:
    """Generate warm, recognizable local PNG illustrations for the demo."""
    DEMO_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    specs = {
        "flower-stall.png": ("#FFF4DC", "#D97706", "#166534", "Sunday Flower Stall"),
        "jasmine-garland.png": ("#F5F3FF", "#6D28D9", "#D9A441", "Jasmine Garland"),
        "kitchen-window.png": ("#FEF3C7", "#92400E", "#15803D", "Kitchen Window"),
        "family.png": ("#FCE7F3", "#9D174D", "#855221", "Family Moments"),
        "celebration.png": ("#FEF9C3", "#B45309", "#991B1B", "Celebrations"),
        "places.png": ("#E0F2FE", "#0369A1", "#15803D", "Favourite Places"),
        "music.png": ("#F3E8FF", "#6B21A8", "#855221", "Music & Songs"),
        "food.png": ("#FFEDD5", "#9A3412", "#166534", "Kitchen & Recipes"),
        "routine.png": ("#ECFDF5", "#047857", "#855221", "Daily Routines"),
    }
    paths: dict[str, Path] = {}
    for fname, (bg, primary, accent, label) in specs.items():
        out = DEMO_IMAGES_DIR / fname
        if out.exists() and out.stat().st_size > 10000:
            paths[fname] = out
            continue
        img = Image.new("RGB", (800, 600), bg)
        draw = ImageDraw.Draw(img)
        # Warm framed card illustration
        draw.rounded_rectangle([36, 36, 764, 564], radius=32, outline=primary, width=6)
        if fname == "flower-stall.png":
            draw.rectangle([120, 340, 680, 480], fill="#B45309")
            for cx, col in [(220, "#FBBF24"), (340, "#FFFFFF"), (460, "#F59E0B"), (580, "#FFFFFF")]:
                draw.ellipse([cx - 55, 250, cx + 55, 355], fill=col, outline=primary, width=3)
        elif fname == "jasmine-garland.png":
            draw.ellipse([180, 140, 620, 460], outline=accent, width=10)
            for i in range(16):
                import math
                ang = (2 * math.pi * i) / 16
                bx = 400 + int(190 * math.cos(ang))
                by = 300 + int(135 * math.sin(ang))
                draw.ellipse([bx - 18, by - 18, bx + 18, by + 18], fill="#FFFFFF", outline=primary, width=2)
        elif fname == "kitchen-window.png":
            draw.rectangle([220, 110, 580, 430], fill="#BAE6FD", outline=primary, width=8)
            draw.line([400, 110, 400, 430], fill=primary, width=6)
            draw.line([220, 270, 580, 270], fill=primary, width=6)
            for x in range(250, 560, 45):
                draw.ellipse([x - 10, 130, x + 10, 155], fill="#FFFFFF", outline=accent, width=2)
        else:
            draw.ellipse([270, 150, 530, 410], fill=primary)
            draw.ellipse([320, 200, 480, 360], fill=accent)
        draw.text((290, 505), label, fill="#382C20")
        img.save(out, format="PNG")
        paths[fname] = out
    for fname in paths.copy():
        pass
    for p in DEMO_IMAGES_DIR.glob("*.png"):
        paths[p.name] = p
    return paths


def _load_or_create_credentials() -> tuple[str, str]:
    if CREDS_FILE.exists():
        data = json.loads(CREDS_FILE.read_text(encoding="utf-8"))
        if str(data.get("email") or "").strip().lower() == DEMO_EMAIL.lower() and data.get("password"):
            return DEMO_EMAIL, data["password"]
    password = f"MemoraDemo!{secrets.token_urlsafe(8)}"
    CREDS_FILE.write_text(
        json.dumps(
            {
                "caregiver_name": DEMO_CAREGIVER_NAME,
                "patient_name": DEMO_PATIENT_NAME,
                "email": DEMO_EMAIL,
                "password": password,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return DEMO_EMAIL, password


def _build_demo_memories() -> list[dict]:
    """24 distinct fictional memories: 20 approved, 3 caregiver-only drafts, 1 pending_review."""
    approved = [
        ("Morning Filter Coffee on the Verandah", "Family", "1988-06-14", "Every morning at 7 AM, Suresh and Lakshmi shared steel-tumbler coffee while listening to the radio.", "m01-coffee.png", "Vijayawada", "Suresh Rao"),
        ("Ananya's First Day at School", "Family", "2004-06-10", "Ananya held Lakshmi's hand all the way to the school gate with a shiny blue tiffin box.", "m02-school.png", "Vijayawada", "Ananya Rao"),
        ("Meera's Wedding Morning", "Celebration", "1996-05-18", "The courtyard smelled of mango leaves and fresh turmeric as relatives gathered early.", "m03-wedding.png", "Vijayawada", "Meera Rao, Suresh Rao"),
        ("Evening Veena Practice", "Daily life", "1992-08-20", "Lakshmi played Carnatic ragas by the window whenever the monsoon rain began.", "m04-veena.png", "Home", "Lakshmi Rao"),
        ("Train Journey to Tirupati", "Travel", "1999-11-05", "Arjun counted every bridge from the window seat while eating spiced tamarind rice.", "m05-train.png", "Tirupati", "Arjun, Meera Rao"),
        ("Mango Pickle Summer", "Daily life", "2001-05-03", "Large ceramic jars of avakaya lined the terrace drying under the bright May sun.", "m06-pickle.png", "Terrace", "Lakshmi Rao, Meera Rao"),
        ("Suresh's Retirement Tea", "Celebration", "2006-03-31", "Colleagues brought a brass lamp and a framed group photograph from the railway office.", "m07-retirement.png", "Secunderabad", "Suresh Rao"),
        ("Botanical Garden Walk", "Travel", "2008-01-19", "Cool shade under the banyan trees and fresh coconut water by the stone bench.", "m08-garden.png", "Hyderabad", "Lakshmi Rao, Ananya Rao"),
        ("Diwali Rangoli at the Gate", "Celebration", "2010-11-05", "Ananya and Lakshmi drew lotus patterns with rice flour and lit clay diyas along the steps.", "m09-diwali.png", "Home", "Ananya Rao"),
        ("Sunday Radio Classics", "Daily life", "1994-09-12", "Old Telugu film melodies played softly in the living room while folding laundry.", "m10-radio.png", "Living Room", "Lakshmi Rao"),
        ("Arjun's Science Fair Medal", "Family", "2012-02-14", "Arjun ran straight to Lakshmi's chair to show her his cardboard solar-system project.", "m11-science.png", "Hyderabad", "Arjun"),
        ("Godavari River Ferry", "Travel", "1997-12-22", "Gentle breeze on the boat deck watching fishing boats glide past Rajahmundry.", "m12-ferry.png", "Rajahmundry", "Suresh Rao, Lakshmi Rao"),
        ("Homemade Pesarattu Breakfast", "Daily life", "2014-07-08", "Crisp green-gram dosas with ginger chutney whenever Ananya visited on weekends.", "m13-dosa.png", "Kitchen", "Ananya Rao"),
        ("Sankranti Kite Afternoon", "Celebration", "2015-01-15", "The whole family gathered on the roof with sesame ladoos and bright paper kites.", "m14-kites.png", "Terrace", "Ananya Rao, Arjun"),
        ("Terrace Jasmine & Hibiscus", "Daily life", "2016-04-02", "Watering the clay pots each evening and checking for the first white buds.", "m15-hibiscus.png", "Terrace", "Lakshmi Rao"),
        ("Ananya's College Graduation", "Celebration", "2018-06-21", "Lakshmi pinned a small silk brooch on Ananya's sari before the ceremony.", "m16-graduation.png", "Hyderabad", "Ananya Rao, Meera Rao"),
        ("Monsoon Bhajji Evening", "Daily life", "2019-07-28", "Hot onion pakoras and cardamom tea while thunder rolled across the street.", "m17-bhajji.png", "Kitchen", "Meera Rao, Ananya Rao"),
        ("Family Temple Visit", "Travel", "2020-02-09", "Quiet morning bells and warm prasad shared on the stone steps.", "m18-temple.png", "Kanaka Durga Temple", "Lakshmi Rao, Ananya Rao"),
        ("Grandmother's Recipe Notebook", "Family", "2021-10-11", "Ananya copied Lakshmi's handwritten tamarind-rasam measurements into a new diary.", "m19-notebook.png", "Home", "Ananya Rao"),
        ("Evening Walk by the Park", "Daily life", "2023-03-17", "A slow 5 PM stroll past the gulmohar trees with Ananya.", "m20-park.png", "Neighbourhood Park", "Ananya Rao"),
    ]

    drafts = [
        ("Draft: Old Photo Box from Guntur", "Family", None, "Caregiver draft: scan remaining black-and-white prints from 1978.", "d01-album.png", "Guntur", "Suresh Rao"),
        ("Draft: Meera's School Choir", "Daily life", None, "Caregiver draft: confirm year and accompanist name before publishing.", "d02-choir.png", "Vijayawada", "Meera Rao"),
        ("Draft: Winter Train to Visakhapatnam", "Travel", None, "Caregiver draft: add beach photo once scanned.", "d03-beach.png", "Visakhapatnam", "Family"),
    ]

    # The 10 best memories receive 3 distinct, ordered photos + captions each
    extra_slides: dict[str, list[tuple[str, str]]] = {
        "Morning Filter Coffee on the Verandah": [
            ("m01-coffee.png", "Every morning at 7 AM, Suresh and Lakshmi shared steel-tumbler coffee while listening to the radio."),
            ("m01c-filter-coffee.png", "Hot, frothy brass-filter kaapi poured into steel tumbler and davara."),
            ("m01b-verandah.png", "Quiet morning breeze out on the sunlit front verandah."),
        ],
        "Meera's Wedding Morning": [
            ("m03-wedding.png", "The courtyard smelled of mango leaves and fresh turmeric as relatives gathered early."),
            ("m03b-marigold.png", "Fresh yellow marigold garlands woven for the courtyard entrance."),
            ("m03c-turmeric.png", "Turmeric and vermilion bowls prepared by the elders for morning blessings."),
        ],
        "Evening Veena Practice": [
            ("m04-veena.png", "Lakshmi played Carnatic ragas by the window whenever the monsoon rain began."),
            ("m04b-tanpura.png", "Warm evening shruti resonance while tuning strings indoors."),
            ("m04c-rain-window.png", "Steady monsoon raindrops drumming outside while the music played on."),
        ],
        "Botanical Garden Walk": [
            ("m08-garden.png", "Cool shade under the banyan trees and fresh coconut water by the stone bench."),
            ("m08c-banyan.png", "Centuries-old spreading banyan canopy shading the afternoon garden path."),
            ("m08b-coconut.png", "Refreshing tender coconut water after walking the flower beds."),
        ],
        "Diwali Rangoli at the Gate": [
            ("m09-diwali.png", "Ananya and Lakshmi drew lotus patterns with rice flour and lit clay diyas along the steps."),
            ("m09c-rangoli.png", "Colorful festival kolam bordered with evening lamps at the threshold."),
            ("m09b-diyas.png", "Warm earthen diyas glowing softly across the courtyard steps."),
        ],
        "Godavari River Ferry": [
            ("m12-ferry.png", "Gentle breeze on the boat deck watching fishing boats glide past Rajahmundry."),
            ("m12b-fishing-boat.png", "Small wooden boat drifting peacefully beneath the wide river spans."),
            ("m12c-river-dawn.png", "Golden sunset reflection shimmering across the Godavari near the bridge."),
        ],
        "Sankranti Kite Afternoon": [
            ("m14-kites.png", "The whole family gathered on the roof with sesame ladoos and bright paper kites."),
            ("m14b-ladoo.png", "Homemade crunchy sesame and jaggery til ladoos passed around the terrace."),
            ("m14c-kites-sky.png", "Bright kites soaring high against the crisp January blue sky."),
        ],
        "Terrace Jasmine & Hibiscus": [
            ("m15-hibiscus.png", "Watering the clay pots each evening and checking for the first white buds."),
            ("m15b-jasmine-buds.png", "Fragrant white malle flowers opening right as dusk settled over the terrace."),
            ("m15c-terrace-pots.png", "Weathered terracotta planters lined along the sunny parapet wall."),
        ],
        "Ananya's College Graduation": [
            ("m16-graduation.png", "Lakshmi pinned a small silk brooch on Ananya's sari before the ceremony."),
            ("m16b-silk-saree.png", "Traditional Kanchipuram zari-border silk chosen specially for convocation morning."),
            ("m16c-convocation.png", "Proud smiles outside the university brick hall after receiving the degree."),
        ],
        "Family Temple Visit": [
            ("m18-temple.png", "Quiet morning bells and warm prasad shared on the stone steps."),
            ("m18b-bells.png", "Carved brass temple bells ringing softly in the cool dawn courtyard."),
            ("m18c-prasad.png", "Sweet prasad offerings shared together after morning darshan."),
        ],
    }

    records: list[dict] = []
    for title, cat, dt, cap, img_name, loc, people in approved:
        records.append(
            {
                "title": title,
                "category": cat,
                "event_date": dt,
                "caption": cap,
                "story_text": cap,
                "location_text": loc,
                "people_notes": people,
                "language": "en",
                "approval_status": "approved",
                "slides": extra_slides.get(title, [(img_name, cap)]),
            }
        )
    for title, cat, dt, cap, img_name, loc, people in drafts:
        records.append(
            {
                "title": title,
                "category": cat,
                "event_date": dt,
                "caption": cap,
                "story_text": cap,
                "location_text": loc,
                "people_notes": people,
                "language": "en",
                "approval_status": "rejected",
                "slides": [(img_name, cap)],
            }
        )

    # The 1 pending_review featured story (3 ordered slides)
    records.append(
        {
            "title": "Sunday at the jasmine market",
            "category": "Family",
            "event_date": "2026-12-15",
            "caption": "Every Sunday, Lakshmi and Ananya chose a small string of jasmine for the kitchen window.",
            "story_text": "Every Sunday, Lakshmi and Ananya chose a small string of jasmine for the kitchen window.",
            "location_text": "Besant Road Flower Market",
            "people_notes": "Lakshmi Rao, Ananya Rao",
            "language": "en",
            "approval_status": "pending_review",
            "slides": [
                ("flower-stall.png", "Slide 1: Morning baskets of jasmine and marigold at the Sunday flower stall."),
                ("jasmine-garland.png", "Slide 2: Choosing a fresh hand-tied jasmine garland together."),
                ("kitchen-window.png", "Slide 3: Hanging the jasmine string by the sunny kitchen window."),
            ],
        }
    )
    return records


def _build_voice_greeting_wav(text: str, language: str = "en") -> tuple[bytes, str]:
    """Synthesize warm spoken family greeting audio with deterministic WAV tone fallback."""
    try:
        audio_bytes, mime, _model, _lat = speech_provider.synthesize(text=text, language=language)
        if audio_bytes:
            return audio_bytes, mime
    except Exception:
        pass
    import math
    import struct
    import wave

    buf = io.BytesIO()
    sample_rate = 16000
    duration_sec = 1.2
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(int(sample_rate * duration_sec)):
            freq = 440.0 if i < sample_rate * 0.6 else 523.25
            env = math.sin(math.pi * min(1.0, i / (sample_rate * duration_sec)))
            val = int(9000 * env * math.sin(2.0 * math.pi * freq * (i / sample_rate)))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return buf.getvalue(), "audio/wav"


def ensure_demo_family_members(sb, *, patient_id: str, user_id: str, image_paths: dict[str, Path]) -> int:
    """Idempotently populate Lakshmi Rao's visible family album profiles & voice greetings without deleting memories."""
    existing = (
        sb.table("family_members")
        .select("*")
        .eq("patient_id", patient_id)
        .execute()
        .data
        or []
    )
    existing_by_name = {str(r.get("preferred_name") or "").strip().lower(): r for r in existing}

    family_specs = [
        (
            "Meera Rao",
            "Daughter",
            "Your elder daughter. We walked together at Besant Road market and celebrated her wedding in Vijayawada.",
            "m03-wedding.png",
            "Namaskaram Amma, this is Meera. Seeing our wedding courtyard photos always makes me smile.",
            1,
        ),
        (
            "Karthik Rao",
            "Son",
            "Your loving son who checks in from Hyderabad and visits every Sunday evening.",
            "m01-coffee.png",
            "Hello Amma, this is Karthik. I hope you are enjoying your evening tea and looking forward to Sunday.",
            2,
        ),
        (
            "Ananya Rao",
            "Granddaughter",
            "Your granddaughter who looks after your memory album and brings fresh jasmine strings each week.",
            "m16-graduation.png",
            "Hi Nayanamma, it is Ananya. Remember hanging white jasmine flowers by the kitchen window together.",
            3,
        ),
        (
            "Arjun",
            "Grandson",
            "Your grandson who loved train journeys to Tirupati and showed you his science fair solar-system medal.",
            "m11-science.png",
            "Hello Nayanamma, it is Arjun. I still remember our train journey and showing you my school medal.",
            4,
        ),
        (
            "Suresh Rao",
            "Husband",
            "Your husband. You shared morning filter coffee on the verandah and river ferry trips on the Godavari.",
            "m07-retirement.png",
            None,
            5,
        ),
    ]

    added = 0
    for name, rel, intro, img_name, voice_script, order_idx in family_specs:
        key = name.lower()
        existing_row = existing_by_name.get(key)
        if existing_row and existing_row.get("voice_path"):
            continue

        photo_path = existing_row.get("photo_path") if existing_row else None
        if not photo_path and img_name in image_paths:
            img_bytes = image_paths[img_name].read_bytes()
            photo_path = f"{patient_id}/family/{key.replace(' ', '-')}-{uuid4()}.png"
            sb.storage.from_("memory-originals").upload(
                photo_path, img_bytes, {"content-type": "image/png", "upsert": "true"}
            )

        voice_bucket = existing_row.get("voice_bucket") if existing_row else None
        voice_path = existing_row.get("voice_path") if existing_row else None
        if voice_script and not voice_path:
            wav_bytes, voice_mime = _build_voice_greeting_wav(voice_script, language="en")
            ext = "mp3" if "mpeg" in voice_mime else "wav"
            voice_bucket = "voice-recordings"
            voice_path = f"patient/{patient_id}/family/{key.replace(' ', '-')}-greeting.{ext}"
            sb.storage.from_(voice_bucket).upload(
                voice_path, wav_bytes, {"content-type": voice_mime, "upsert": "true"}
            )

        if existing_row:
            sb.table("family_members").update(
                {
                    "photo_bucket": "memory-originals" if photo_path else None,
                    "photo_path": photo_path,
                    "voice_bucket": voice_bucket,
                    "voice_path": voice_path,
                    "is_visible": True,
                }
            ).eq("id", existing_row["id"]).execute()
        else:
            sb.table("family_members").insert(
                {
                    "patient_id": patient_id,
                    "preferred_name": name,
                    "relationship": rel,
                    "introduction": intro,
                    "photo_bucket": "memory-originals" if photo_path else None,
                    "photo_path": photo_path,
                    "voice_bucket": voice_bucket,
                    "voice_path": voice_path,
                    "is_visible": True,
                    "sort_order": order_idx,
                    "created_by": user_id,
                }
            ).execute()
            added += 1
    return added


def seed_or_reset(mode: str) -> None:
    sb = get_supabase_admin()
    image_paths = _ensure_demo_images()
    email, password = _load_or_create_credentials()

    # 1. Ensure confirmed caregiver Ananya Rao
    user_id: str | None = None
    users_page = sb.auth.admin.list_users(per_page=200)
    users_list = users_page if isinstance(users_page, list) else (getattr(users_page, "users", []) or [])
    for u in users_list:
        if (getattr(u, "email", "") or "").lower() == email.lower():
            user_id = u.id
            break

    if not user_id:
        created = sb.auth.admin.create_user(
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"display_name": DEMO_CAREGIVER_NAME},
            }
        )
        user_id = created.user.id
    else:
        sb.auth.admin.update_user_by_id(
            user_id,
            {"password": password, "email_confirm": True, "user_metadata": {"display_name": DEMO_CAREGIVER_NAME}},
        )

    sb.table("caregiver_profiles").upsert(
        {"id": user_id, "display_name": DEMO_CAREGIVER_NAME},
        on_conflict="id",
    ).execute()

    # 2. Ensure patient Lakshmi Rao linked to Ananya Rao
    existing_pats = (
        sb.table("patients")
        .select("*")
        .eq("created_by", user_id)
        .eq("display_name", DEMO_PATIENT_NAME)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing_pats:
        patient_id = existing_pats[0]["id"]
        prefs = dict(existing_pats[0].get("accessibility_preferences") or {})
        prefs.setdefault("enable_family_album", True)
        prefs.setdefault("enable_guided_journey", True)
        prefs["allow_cloud_voice"] = True
        prefs["consent_by"] = "caregiver"
        sb.table("patients").update({"accessibility_preferences": prefs}).eq("id", patient_id).execute()
    else:
        pat_res = (
            sb.table("patients")
            .insert(
                {
                    "display_name": DEMO_PATIENT_NAME,
                    "preferred_language": "en",
                    "accessibility_preferences": {
                        "notes": "Grandmother of Ananya Rao",
                        "caregiver_contact_name": DEMO_CAREGIVER_NAME,
                        "interface_mode": "independent",
                        "enable_family_album": True,
                        "enable_guided_journey": True,
                        "allow_cloud_voice": True,
                        "consent_by": "caregiver",
                    },
                    "created_by": user_id,
                }
            )
            .execute()
        )
        patient_id = pat_res.data[0]["id"]

    # Ensure active owner link
    sb.table("caregiver_patient_access").upsert(
        {"caregiver_id": user_id, "patient_id": patient_id, "role": "owner", "status": "active"},
        on_conflict="caregiver_id,patient_id",
    ).execute()

    fam_added = ensure_demo_family_members(sb, patient_id=patient_id, user_id=user_id, image_paths=image_paths)
    if mode == "family":
        print(f"[FAMILY] Ensured family profiles for {DEMO_PATIENT_NAME} (added={fam_added}) without altering memories or videos.")
        return

    # 3. Reset ONLY Lakshmi Rao's demo memories (delete existing and re-seed cleanly)
    sb.table("video_jobs").delete().eq("patient_id", patient_id).execute()
    sb.table("memories").delete().eq("patient_id", patient_id).execute()

    for rec in _build_demo_memories():
        mem_res = (
            sb.table("memories")
            .insert(
                {
                    "patient_id": patient_id,
                    "title": rec["title"],
                    "caption": rec["caption"],
                    "story_text": rec["story_text"],
                    "category": rec["category"],
                    "event_date": rec["event_date"],
                    "people_notes": rec["people_notes"],
                    "language": rec["language"],
                    "approval_status": rec["approval_status"],
                    "approved_by": user_id if rec["approval_status"] == "approved" else None,
                    "created_by": user_id,
                }
            )
            .execute()
        )
        mem_id = mem_res.data[0]["id"]

        for idx, (fname, slide_caption) in enumerate(rec["slides"]):
            raw_bytes = image_paths[fname].read_bytes()
            orig_path = f"{patient_id}/{mem_id}/{uuid4()}-{fname}"
            sb.storage.from_("memory-originals").upload(
                orig_path,
                raw_bytes,
                {"content-type": "image/png", "upsert": "true"},
            )
            thumb_bytes = generate_webp_thumbnail(raw_bytes, media_type="image", mime_type="image/png")
            thumb_path = f"{patient_id}/{mem_id}/{uuid4()}.webp"
            sb.storage.from_("memory-thumbnails").upload(
                thumb_path,
                thumb_bytes,
                {"content-type": "image/webp", "upsert": "true"},
            )
            sb.table("memory_media").insert(
                {
                    "memory_id": mem_id,
                    "patient_id": patient_id,
                    "media_type": "image",
                    "storage_bucket": "memory-originals",
                    "storage_path": orig_path,
                    "thumbnail_status": "ready",
                    "thumbnail_bucket": "memory-thumbnails",
                    "thumbnail_path": thumb_path,
                    "original_filename": fname,
                    "mime_type": "image/png",
                    "file_size_bytes": len(raw_bytes),
                    "upload_status": "uploaded",
                    "alt_text": slide_caption,
                    "sort_order": idx,
                    "created_by": user_id,
                }
            ).execute()

    print(f"[{mode.upper()}] Seeded {DEMO_CAREGIVER_NAME} + {DEMO_PATIENT_NAME} (patient_id={patient_id}) with 24 memories.")
    print(f"Credentials file: {CREDS_FILE}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed or reset the Memora AI hackathon demo.")
    parser.add_argument("action", choices=["seed", "reset", "family"], default="seed", nargs="?")
    args = parser.parse_args()
    seed_or_reset(args.action)


if __name__ == "__main__":
    main()
