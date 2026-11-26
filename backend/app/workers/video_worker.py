from __future__ import annotations

import logging
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import AppError
from app.media.ffmpeg_composer import ClipSpec, compose_memory_video
from app.providers.image_to_video import magic_hour_provider, replicate_provider
from app.repositories.patient_repository import get_supabase_admin

logger = logging.getLogger(__name__)


def _download_file(url: str, dest: Path) -> None:
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        r = client.get(url)
        r.raise_for_status()
        dest.write_bytes(r.content)


def process_video_job(job_id: str, sb: Any | None = None) -> dict[str, Any]:
    """Process a single durable video_jobs row: submit/poll clips, compose with FFmpeg, upload privately."""
    client = sb or get_supabase_admin()
    res = client.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
    if not res.data:
        raise AppError(status_code=404, code="VIDEO_JOB_NOT_FOUND", message="Video job not found.")
    job = res.data[0]

    if job["status"] == "ready":
        return job

    patient_id = job["patient_id"]
    provider_name = job.get("provider") or settings.IMAGE_TO_VIDEO_PROVIDER
    storyboard: list[dict[str, Any]] = list(job.get("storyboard_json") or [])
    clips_state: list[dict[str, Any]] = list(job.get("clips_json") or [])
    settings_json: dict[str, Any] = dict(job.get("settings_json") or {})
    aspect_ratio = settings_json.get("aspect_ratio", "16:9")

    if not storyboard:
        client.table("video_jobs").update(
            {"status": "failed", "error_code": "EMPTY_STORYBOARD", "error_message": "No storyboard scenes found."}
        ).eq("id", job_id).execute()
        return {"id": job_id, "status": "failed"}

    # Initialize clips_state idempotently so retries reuse completed clips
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

    client.table("video_jobs").update(
        {
            "status": "generating_clips",
            "progress": 15,
            "attempts": int(job.get("attempts") or 0) + 1,
            "error_code": None,
            "error_message": None,
        }
    ).eq("id", job_id).execute()

    try:
        with tempfile.TemporaryDirectory(prefix=f"mb_video_{job_id[:8]}_") as tmp_dir_str:
            tmp_dir = Path(tmp_dir_str)
            downloaded_clips: list[ClipSpec] = []

            # 1. Submit any clips not yet submitted/completed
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
                    client.table("video_jobs").update({"clips_json": clips_state}).eq("id", job_id).execute()

            # 2. Poll all clips with backoff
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
                        client.table("video_jobs").update({"clips_json": clips_state}).eq("id", job_id).execute()
                        raise AppError(
                            status_code=502,
                            code="CLIP_GENERATION_FAILED",
                            message=f"Clip {idx} failed: {cstate['error']}",
                        )

                completed_count = sum(1 for c in clips_state if c.get("status") == "completed")
                progress = 20 + int((completed_count / max(1, len(clips_state))) * 50)
                client.table("video_jobs").update({"clips_json": clips_state, "progress": progress}).eq("id", job_id).execute()

                if all_done:
                    break
                time.sleep(min(10, 2 + poll_i // 3))

            if not all(c.get("status") == "completed" for c in clips_state):
                raise AppError(status_code=504, code="VIDEO_TIMEOUT", message="Timed out waiting for image-to-video clips.")

            # 3. Download clips locally
            client.table("video_jobs").update({"status": "composing", "progress": 75}).eq("id", job_id).execute()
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

            # 4. Compose final video via FFmpeg
            final_path = tmp_dir / "final.mp4"
            compose_memory_video(
                clips=downloaded_clips,
                output_path=final_path,
                aspect_ratio=aspect_ratio,
            )

            # 5. Upload to private generated-video bucket
            storage_out_path = f"patient/{patient_id}/videos/{job_id}/final.mp4"
            client.storage.from_("generated-video").upload(
                storage_out_path,
                final_path.read_bytes(),
                file_options={"content-type": "video/mp4", "upsert": "true"},
            )

            updated = (
                client.table("video_jobs")
                .update(
                    {
                        "status": "ready",
                        "progress": 100,
                        "output_bucket": "generated-video",
                        "output_path": storage_out_path,
                    }
                )
                .eq("id", job_id)
                .execute()
            )
            _create_notification(
                client,
                caregiver_id=job["created_by"],
                patient_id=patient_id,
                kind="video_ready",
                title="Memory video ready for review",
                message=f"'{job.get('title', 'Memory Video')}' has finished generating and is ready for your preview and approval.",
                link_path="/caregiver/videos",
            )
            return updated.data[0] if updated.data else {"id": job_id, "status": "ready"}

    except Exception as exc:
        logger.exception("Video job %s failed: %s", job_id, exc)
        err_code = exc.code if isinstance(exc, AppError) else "VIDEO_WORKER_ERROR"
        err_msg = exc.message if isinstance(exc, AppError) else str(exc)[:300]
        client.table("video_jobs").update(
            {"status": "failed", "error_code": err_code, "error_message": err_msg}
        ).eq("id", job_id).execute()
        _create_notification(
            client,
            caregiver_id=job["created_by"],
            patient_id=patient_id,
            kind="video_failed",
            title="Memory video generation failed",
            message=f"'{job.get('title', 'Memory Video')}' encountered an error and can be retried.",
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


def run_worker_loop(poll_interval_seconds: int = 10) -> None:
    """Standalone durable worker loop for Render background worker deployment."""
    logger.info("Starting MemoryBridge video worker loop...")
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
                process_video_job(row["id"], sb=client)
        except Exception:
            logger.exception("Worker poll iteration failed")
        time.sleep(poll_interval_seconds)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_worker_loop()
