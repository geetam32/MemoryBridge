from __future__ import annotations

import logging
import os
import subprocess
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import AppError
from app.media.ffmpeg_composer import (
    ClipSpec,
    SlideSpec,
    compose_memory_video,
    compose_slideshow_film,
    probe_duration_seconds,
)
from app.providers.image_to_video import magic_hour_provider, replicate_provider
from app.providers.speech import speech_provider
from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)


def _download_file(url: str, dest: Path) -> None:
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        r = client.get(url)
        r.raise_for_status()
        dest.write_bytes(r.content)


def _synthesize_ambient_music(track_id: str, dest: Path, duration_seconds: float = 15.0) -> Path:
    """Generate a gentle, royalty-free ambient chord WAV for built-in permitted music track IDs."""
    # Distinct warm major-7th / pentatonic frequencies per built-in mood
    freqs = {
        "gentle_morning": (261.63, 329.63, 392.00),  # C4 - E4 - G4
        "warm_evening": (220.00, 277.18, 329.63),    # A3 - C#4 - E4
        "soft_flute": (293.66, 369.99, 440.00),      # D4 - F#4 - A4
    }.get(track_id, (261.63, 329.63, 392.00))

    dur = max(5.0, duration_seconds)
    expr = (
        f"0.12*sin(2*PI*{freqs[0]}*t)+0.09*sin(2*PI*{freqs[1]}*t)+0.07*sin(2*PI*{freqs[2]}*t)"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"aevalsrc={expr}:s=44100:d={dur:.2f}",
        "-af",
        "lowpass=f=900,afade=t=in:st=0:d=1.0",
        str(dest),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if res.returncode != 0:
        raise AppError(
            status_code=500,
            code="MUSIC_SYNTH_FAILED",
            message=f"Could not prepare permitted music track '{track_id}'.",
        )
    return dest


def _claim_job(client: Any, job_id: str, worker_id: str, stale_after_seconds: int = 600) -> dict[str, Any] | None:
    """Atomically claim a queued or stale video job using Postgres RPC, with fallback for mock clients."""
    try:
        rpc_res = client.rpc(
            "claim_video_job",
            {
                "p_job_id": job_id,
                "p_worker_id": worker_id,
                "p_stale_after_seconds": stale_after_seconds,
            },
        ).execute()
        rows = rpc_res.data or []
        return rows[0] if rows else None
    except AttributeError:
        # Mock Supabase client in unit tests without .rpc()
        res = client.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
        if not res.data:
            return None
        row = res.data[0]
        if row.get("status") not in {"queued", "planning"}:
            return None
        token = str(uuid.uuid4())
        client.table("video_jobs").update(
            {
                "status": "rendering",
                "progress": max(int(row.get("progress") or 0), 10),
                "attempts": int(row.get("attempts") or 0) + 1,
                "claim_token": token,
                "claimed_by": worker_id,
                "error_code": None,
                "error_message": None,
            }
        ).eq("id", job_id).execute()
        row = dict(row)
        row["claim_token"] = token
        row["status"] = "rendering"
        return row


def _guarded_update(client: Any, job_id: str, claim_token: str | None, fields: dict[str, Any]) -> Any:
    """Update video_jobs only if claim_token still matches (prevents stale attempts overwriting newer results)."""
    q = client.table("video_jobs").update(fields).eq("id", job_id)
    if claim_token:
        q = q.eq("claim_token", claim_token)
    return q.execute()


def _download_storage_bytes(client: Any, bucket: str, path: str, attempts: int = 3) -> bytes:
    """Download an object from Supabase Storage with retry on transient HTTP/2 disconnects."""
    last_exc: Exception | None = None
    for attempt in range(attempts):
        try:
            return client.storage.from_(bucket).download(path)
        except Exception as exc:
            last_exc = exc
            if attempt < attempts - 1:
                time.sleep(0.4 * (attempt + 1))
    # Fallback via signed URL over HTTP/1.1
    try:
        signed = client.storage.from_(bucket).create_signed_url(path, 300)
        url = signed.get("signedURL") or signed.get("signedUrl")
        if url:
            with httpx.Client(timeout=60, follow_redirects=True, http2=False) as http_client:
                resp = http_client.get(url)
                resp.raise_for_status()
                return resp.content
    except Exception:
        pass
    assert last_exc is not None
    raise last_exc


def _download_storage_audio(client: Any, bucket: str, path: str, dest: Path) -> Path:
    dest.write_bytes(_download_storage_bytes(client, bucket, path))
    return dest


def _synthesize_tts_chunk(text: str, language: str, dest_base: Path) -> Path | None:
    """Synthesize spoken narration audio via SpeechProvider, with Windows SAPI fallback."""
    clean = " ".join(text.split()).strip()
    if not clean:
        return None
    try:
        audio_bytes, mime, _model, _lat = speech_provider.synthesize(text=clean, language=language)
        ext = "mp3" if "mpeg" in mime or "mp3" in mime else "wav"
        out = dest_base.with_suffix(f".{ext}")
        out.write_bytes(audio_bytes)
        return out
    except Exception as exc:
        logger.warning("Primary TTS failed for video narration (%s), trying local SAPI fallback.", type(exc).__name__)
        if os.name == "nt":
            out = dest_base.with_suffix(".wav")
            ps_script = (
                "Add-Type -AssemblyName System.Speech; "
                "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                "$s.Rate = -1; "
                "$s.SetOutputToWaveFile($env:MEMORA_TTS_OUT); "
                "$s.Speak($env:MEMORA_TTS_TEXT); "
                "$s.Dispose()"
            )
            env = dict(os.environ, MEMORA_TTS_OUT=str(out), MEMORA_TTS_TEXT=clean)
            res = subprocess.run(
                ["powershell", "-NoProfile", "-Command", ps_script],
                env=env,
                capture_output=True,
                text=True,
                timeout=45,
            )
            if res.returncode == 0 and out.exists() and out.stat().st_size > 0:
                return out
    return None


def _build_synthesized_film_narration(
    *,
    storyboard: list[dict[str, Any]],
    explicit_text: str | None,
    language: str,
    tmp_dir: Path,
) -> Path | None:
    """Build a continuous or chapter-aligned narration WAV spanning the storyboard."""
    texts_with_offsets: list[tuple[int, str]] = []
    if explicit_text and explicit_text.strip():
        texts_with_offsets.append((400, explicit_text.strip()))
    else:
        # Collect unique memory descriptions in storyboard appearance order + slide index where each memory starts
        seen_memories: set[str] = set()
        memory_entries: list[tuple[int, str]] = []
        for idx, scene in enumerate(storyboard):
            mid = str(scene.get("memory_id") or f"slide-{idx}")
            if mid in seen_memories:
                continue
            seen_memories.add(mid)
            title = (scene.get("title") or "").strip()
            body = (scene.get("memory_caption") or scene.get("caption") or "").strip()
            line = f"{title}. {body}" if title and body and title.lower() not in body.lower() else (body or title)
            if line:
                memory_entries.append((idx, line.rstrip(". ") + "."))

        if not memory_entries:
            return None

        # Group memories into at most 3 natural spoken chapters so voice & pacing stay calm across multi-memory films
        chunk_size = max(1, (len(memory_entries) + 2) // 3) if len(memory_entries) > 4 else len(memory_entries)
        for c_start in range(0, len(memory_entries), chunk_size):
            chunk = memory_entries[c_start : c_start + chunk_size]
            first_slide_idx = chunk[0][0]
            avg_slide_step = 3.5 if len(storyboard) > 10 else 4.5
            offset_ms = 400 if first_slide_idx == 0 else int(first_slide_idx * avg_slide_step * 1000)
            chapter_text = " ".join(item[1] for item in chunk)
            texts_with_offsets.append((offset_ms, chapter_text))

    rendered_parts: list[tuple[int, Path]] = []
    for i, (offset_ms, txt) in enumerate(texts_with_offsets):
        part_path = _synthesize_tts_chunk(txt, language, tmp_dir / f"tts_part_{i:02d}")
        if part_path and part_path.exists():
            rendered_parts.append((offset_ms, part_path))

    if not rendered_parts:
        return None
    if len(rendered_parts) == 1:
        return rendered_parts[0][1]

    # Sequentialize without overlap: push each subsequent chapter start at least past the prior chapter's end
    adjusted_parts: list[tuple[int, Path]] = []
    min_next_ms = 0
    for target_ms, p in rendered_parts:
        dur_ms = int(probe_duration_seconds(p) * 1000)
        start_ms = max(target_ms, min_next_ms)
        adjusted_parts.append((start_ms, p))
        min_next_ms = start_ms + dur_ms + 700

    combined_wav = tmp_dir / "combined_tts_narration.wav"
    cmd = ["ffmpeg", "-y"]
    filters: list[str] = []
    labels: list[str] = []
    for i, (ms, p) in enumerate(adjusted_parts):
        cmd.extend(["-i", str(p)])
        lbl = f"[c{i}]"
        filters.append(f"[{i}:a]aresample=24000,aformat=channel_layouts=mono,adelay={ms}|{ms}{lbl}")
        labels.append(lbl)
    cmd.extend(
        [
            "-filter_complex",
            f"{';'.join(filters)};{''.join(labels)}amix=inputs={len(labels)}:duration=longest:normalize=0[aout]",
            "-map",
            "[aout]",
            str(combined_wav),
        ]
    )
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if res.returncode != 0 or not combined_wav.exists():
        return rendered_parts[0][1]
    return combined_wav


def process_video_job(
    job_id: str,
    sb: Any | None = None,
    worker_id: str | None = None,
) -> dict[str, Any]:
    """Atomically claim and process a video_jobs row: FFmpeg slideshow (default) or AI clip providers."""
    client = sb or get_supabase_admin()
    resolved_worker = worker_id or f"worker-{os.getpid()}"

    job = _claim_job(client, job_id, resolved_worker)
    if not job:
        # Either already claimed by another worker, already ready, or not found
        existing = client.table("video_jobs").select("id, status").eq("id", job_id).limit(1).execute()
        if not existing.data:
            raise AppError(status_code=404, code="VIDEO_JOB_NOT_FOUND", message="Video job not found.")
        return {"id": job_id, "status": existing.data[0].get("status"), "claimed": False}

    claim_token: str | None = job.get("claim_token")
    patient_id = job["patient_id"]
    provider_name = job.get("provider") or "ffmpeg_slideshow"
    storyboard: list[dict[str, Any]] = list(job.get("storyboard_json") or [])
    settings_json: dict[str, Any] = dict(job.get("settings_json") or {})
    input_snapshot: dict[str, Any] = dict(job.get("input_snapshot_json") or {})
    aspect_ratio = settings_json.get("aspect_ratio", "16:9")

    if not storyboard:
        _guarded_update(
            client,
            job_id,
            claim_token,
            {"status": "failed", "error_code": "EMPTY_STORYBOARD", "error_message": "No storyboard scenes found."},
        )
        return {"id": job_id, "status": "failed"}

    try:
        with tempfile.TemporaryDirectory(prefix=f"mb_video_{job_id[:8]}_") as tmp_dir_str:
            tmp_dir = Path(tmp_dir_str)

            # Resolve optional film-wide narration (uploaded recording first, otherwise AI synthesized narration)
            narration_local: Path | None = None
            film_nar = input_snapshot.get("narration") or settings_json.get("narration")
            if isinstance(film_nar, dict) and film_nar.get("storage_path"):
                nar_bucket = film_nar.get("storage_bucket") or "memory-originals"
                nar_ext = Path(film_nar["storage_path"]).suffix or ".mp3"
                narration_local = _download_storage_audio(
                    client, nar_bucket, film_nar["storage_path"], tmp_dir / f"film_narration{nar_ext}"
                )
            elif bool(settings_json.get("enable_narration") or input_snapshot.get("enable_narration") or settings_json.get("narration_text")):
                nar_lang = str(settings_json.get("language") or input_snapshot.get("language") or "en")
                nar_txt = settings_json.get("narration_text") or input_snapshot.get("narration_text")
                narration_local = _build_synthesized_film_narration(
                    storyboard=storyboard,
                    explicit_text=nar_txt,
                    language=nar_lang,
                    tmp_dir=tmp_dir,
                )

            # Resolve optional permitted background music track
            music_local: Path | None = None
            music_info = input_snapshot.get("music") or settings_json.get("music")
            if not music_info and settings_json.get("music_track_id"):
                music_info = {"id": str(settings_json["music_track_id"])}
            if isinstance(music_info, dict):
                if music_info.get("storage_bucket") and music_info.get("storage_path"):
                    mus_ext = Path(music_info["storage_path"]).suffix or ".mp3"
                    music_local = _download_storage_audio(
                        client, music_info["storage_bucket"], music_info["storage_path"], tmp_dir / f"music{mus_ext}"
                    )
                elif music_info.get("id"):
                    music_local = _synthesize_ambient_music(str(music_info["id"]), tmp_dir / "music.wav")

            final_path = tmp_dir / "final.mp4"

            if provider_name == "ffmpeg_slideshow":
                _guarded_update(client, job_id, claim_token, {"status": "rendering", "progress": 25})
                slides: list[SlideSpec] = []
                for idx, scene in enumerate(storyboard):
                    storage_bucket = scene.get("storage_bucket", "memory-originals")
                    storage_path = scene.get("storage_path")
                    if not storage_path:
                        raise AppError(status_code=400, code="MISSING_SOURCE_PATH", message="Scene missing storage_path.")

                    img_ext = Path(storage_path).suffix or ".jpg"
                    img_local = tmp_dir / f"photo_{idx:03d}{img_ext}"
                    img_local.write_bytes(_download_storage_bytes(client, storage_bucket, storage_path))

                    slide_nar_local: Path | None = None
                    if scene.get("narration_storage_path"):
                        s_bucket = scene.get("narration_storage_bucket") or "memory-originals"
                        s_ext = Path(scene["narration_storage_path"]).suffix or ".mp3"
                        slide_nar_local = _download_storage_audio(
                            client, s_bucket, scene["narration_storage_path"], tmp_dir / f"slide_nar_{idx:03d}{s_ext}"
                        )

                    slides.append(
                        SlideSpec(
                            path=img_local,
                            caption=scene.get("caption") or scene.get("title") or "",
                            duration_seconds=float(scene.get("duration_seconds", 5.0)),
                            narration_path=slide_nar_local,
                        )
                    )

                _guarded_update(client, job_id, claim_token, {"status": "rendering", "progress": 55})
                output_meta = compose_slideshow_film(
                    slides=slides,
                    output_path=final_path,
                    narration_path=narration_local,
                    music_path=music_local,
                    aspect_ratio=aspect_ratio,
                )
            else:
                # Legacy AI image-to-video providers (Magic Hour / Replicate)
                clips_state: list[dict[str, Any]] = list(job.get("clips_json") or [])
                while len(clips_state) < len(storyboard):
                    idx = len(clips_state)
                    clips_state.append(
                        {
                            "index": idx,
                            "memory_id": storyboard[idx].get("memory_id"),
                            "provider_job_id": None,
                            "status": "pending",
                            "download_url": None,
                            "error": None,
                        }
                    )

                _guarded_update(client, job_id, claim_token, {"status": "generating_clips", "progress": 15})
                for idx, scene in enumerate(storyboard):
                    cstate = clips_state[idx]
                    if cstate.get("status") == "completed" and cstate.get("download_url"):
                        continue
                    if not cstate.get("provider_job_id"):
                        storage_bucket = scene.get("storage_bucket", "memory-originals")
                        storage_path = scene.get("storage_path")
                        if not storage_path:
                            raise AppError(status_code=400, code="MISSING_SOURCE_PATH", message="Scene missing storage_path.")

                        if provider_name == "magichour":
                            img_bytes = client.storage.from_(storage_bucket).download(storage_path)
                            ext = Path(storage_path).suffix.lstrip(".") or "jpg"
                            p_job_id = magic_hour_provider.submit_clip(
                                image_bytes=img_bytes,
                                extension=ext,
                                prompt=scene.get("motion_prompt", "Subtle gentle camera pan, calm atmosphere"),
                                name=f"mb-{job_id[:8]}-{idx}",
                                duration=float(scene.get("duration_seconds", 5.0)),
                            )
                        else:
                            signed = client.storage.from_(storage_bucket).create_signed_url(storage_path, 900)
                            signed_url = signed.get("signedURL") or signed.get("signedUrl")
                            p_job_id = replicate_provider.submit_clip(
                                image_url=signed_url,
                                prompt=scene.get("motion_prompt", "Subtle gentle camera pan, calm atmosphere"),
                            )
                        cstate["provider_job_id"] = p_job_id
                        cstate["status"] = "processing"
                        _guarded_update(client, job_id, claim_token, {"clips_json": clips_state})

                max_polls = 60
                for poll_i in range(max_polls):
                    all_done = True
                    for idx, cstate in enumerate(clips_state):
                        if cstate.get("status") == "completed":
                            continue
                        all_done = False
                        p_job_id = cstate["provider_job_id"]
                        st = (
                            magic_hour_provider.get_status(p_job_id)
                            if provider_name == "magichour"
                            else replicate_provider.get_status(p_job_id)
                        )
                        if st["status"] == "completed" and st.get("download_url"):
                            cstate["status"] = "completed"
                            cstate["download_url"] = st["download_url"]
                        elif st["status"] == "failed":
                            cstate["status"] = "failed"
                            cstate["error"] = st.get("error") or "Provider clip failed"
                            _guarded_update(client, job_id, claim_token, {"clips_json": clips_state})
                            raise AppError(
                                status_code=502,
                                code="CLIP_GENERATION_FAILED",
                                message=f"Clip {idx} failed: {cstate['error']}",
                            )

                    completed_count = sum(1 for c in clips_state if c.get("status") == "completed")
                    progress = 20 + int((completed_count / max(1, len(clips_state))) * 50)
                    _guarded_update(client, job_id, claim_token, {"clips_json": clips_state, "progress": progress})
                    if all_done:
                        break
                    time.sleep(min(10, 2 + poll_i // 3))

                if not all(c.get("status") == "completed" for c in clips_state):
                    raise AppError(status_code=504, code="VIDEO_TIMEOUT", message="Timed out waiting for image-to-video clips.")

                _guarded_update(client, job_id, claim_token, {"status": "composing", "progress": 75})
                downloaded_clips: list[ClipSpec] = []
                for idx, (scene, cstate) in enumerate(zip(storyboard, clips_state)):
                    clip_path = tmp_dir / f"clip_{idx:03d}.mp4"
                    _download_file(cstate["download_url"], clip_path)
                    downloaded_clips.append(
                        ClipSpec(
                            path=clip_path,
                            caption=scene.get("caption") or scene.get("title") or "",
                            duration_seconds=float(scene.get("duration_seconds", 5.0)),
                        )
                    )

                output_meta = compose_memory_video(
                    clips=downloaded_clips,
                    output_path=final_path,
                    narration_path=narration_local,
                    aspect_ratio=aspect_ratio,
                )

            # Upload validated MP4 to immutable versioned path in private generated-video bucket
            version_num = int(job.get("version_number") or 1)
            film_vid = str(job.get("film_version_id") or job_id)[:8]
            storage_out_path = f"patient/{patient_id}/videos/{job_id}/v{version_num}_{film_vid}.mp4"

            _guarded_update(client, job_id, claim_token, {"progress": 90})
            client.storage.from_("generated-video").upload(
                storage_out_path,
                final_path.read_bytes(),
                file_options={"content-type": "video/mp4", "upsert": "true"},
            )

            ready_fields: dict[str, Any] = {
                "status": "ready",
                "progress": 100,
                "output_bucket": "generated-video",
                "output_path": storage_out_path,
                "output_metadata_json": output_meta,
            }
            if isinstance(output_meta, dict) and output_meta.get("duration_seconds") is not None:
                ready_fields["output_duration_seconds"] = output_meta["duration_seconds"]

            updated = _guarded_update(client, job_id, claim_token, ready_fields)
            _create_notification(
                client,
                caregiver_id=job["created_by"],
                patient_id=patient_id,
                kind="video_ready",
                title="Memory film ready for review",
                message=f"'{job.get('title', 'Memory Film')}' (v{version_num}) is ready for your preview and approval.",
                link_path="/caregiver/videos",
            )
            return updated.data[0] if updated.data else {"id": job_id, "status": "ready"}

    except Exception as exc:
        logger.exception("Video job %s failed: %s", job_id, exc)
        err_code = exc.code if isinstance(exc, AppError) else "VIDEO_WORKER_ERROR"
        err_msg = exc.message if isinstance(exc, AppError) else str(exc)[:300]
        _guarded_update(
            client,
            job_id,
            claim_token,
            {"status": "failed", "error_code": err_code, "error_message": err_msg},
        )
        _create_notification(
            client,
            caregiver_id=job["created_by"],
            patient_id=patient_id,
            kind="video_failed",
            title="Memory film rendering failed",
            message=f"'{job.get('title', 'Memory Film')}' encountered an error and can be retried.",
            link_path="/caregiver/videos",
        )
        return {"id": job_id, "status": "failed", "error_code": err_code, "error_message": err_msg}


def _create_notification(
    client: Any,
    *,
    caregiver_id: str,
    patient_id: str,
    kind: str,
    title: str,
    message: str,
    link_path: str,
) -> None:
    try:
        client.table("notifications").insert(
            {
                "caregiver_id": caregiver_id,
                "patient_id": patient_id,
                "kind": kind,
                "title": title[:160],
                "message": message[:500],
                "link_path": link_path,
            }
        ).execute()
    except Exception:
        logger.warning("Could not insert notification for video job", exc_info=True)


def run_worker_loop(poll_interval_seconds: int = 5) -> None:
    """Standalone durable worker loop for Render background worker deployment."""
    worker_id = f"standalone-{os.getpid()}"
    logger.info("Starting MemoryBridge video worker loop (%s)...", worker_id)
    client = get_supabase_admin()
    while True:
        try:
            queued = (
                client.table("video_jobs")
                .select("id")
                .in_("status", ["queued", "planning"])
                .order("created_at")
                .limit(3)
                .execute()
            )
            for row in queued.data or []:
                process_video_job(row["id"], sb=client, worker_id=worker_id)
        except Exception:
            logger.exception("Worker poll iteration failed")
        time.sleep(poll_interval_seconds)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_worker_loop()
