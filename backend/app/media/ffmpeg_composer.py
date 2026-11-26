from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.core.errors import AppError


@dataclass
class ClipSpec:
    path: Path
    caption: str = ""
    duration_seconds: float = 5.0


def probe_media(file_path: Path) -> dict[str, Any]:
    """Run ffprobe to verify a media file is valid and return stream/format metadata."""
    cmd = [
        "ffprobe",
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(file_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    if res.returncode != 0:
        raise AppError(
            status_code=422,
            code="INVALID_MEDIA_FILE",
            message="FFprobe could not validate the media file.",
        )
    data = json.loads(res.stdout or "{}")
    streams = data.get("streams") or []
    if not streams:
        raise AppError(
            status_code=422,
            code="EMPTY_MEDIA_STREAMS",
            message="Media file contains no valid audio or video streams.",
        )
    return data


def _escape_drawtext(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def _resolve_font_arg() -> str:
    for candidate in (
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("C:/Windows/Fonts/segoeui.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        Path("/usr/share/fonts/TTF/DejaVuSans.ttf"),
    ):
        if candidate.exists():
            escaped = candidate.as_posix().replace(":", "\\:")
            return f"fontfile='{escaped}':"
    return ""


def compose_memory_video(
    *,
    clips: list[ClipSpec],
    output_path: Path,
    disclosure_text: str = "AI-generated recreation — not authentic historical video",
    narration_path: Path | None = None,
    aspect_ratio: str = "16:9",
) -> dict[str, Any]:
    """Normalize, overlay AI-disclosure & captions, concatenate clips, mux optional narration, and validate."""
    if not clips:
        raise AppError(status_code=400, code="NO_CLIPS", message="No clips provided for video composition.")

    width, height = (1280, 720) if aspect_ratio == "16:9" else (720, 1280)
    work_dir = output_path.parent
    normalized_paths: list[Path] = []

    for idx, clip in enumerate(clips):
        probe_media(clip.path)
        norm_path = work_dir / f"norm_{idx:03d}.mp4"
        safe_disclosure = _escape_drawtext(disclosure_text)
        font_arg = _resolve_font_arg()
        vf_parts = [
            f"scale={width}:{height}:force_original_aspect_ratio=decrease",
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black",
            "fps=24",
            "format=yuv420p",
            f"drawtext={font_arg}text='{safe_disclosure}':x=20:y=20:fontsize=18:fontcolor=white@0.9:box=1:boxcolor=black@0.45:boxborderw=6",
        ]
        if clip.caption.strip():
            safe_cap = _escape_drawtext(clip.caption.strip()[:90])
            vf_parts.append(
                f"drawtext={font_arg}text='{safe_cap}':x=(w-text_w)/2:y=h-56:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8"
            )

        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(clip.path),
            "-vf",
            ",".join(vf_parts),
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            str(norm_path),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if res.returncode != 0:
            raise AppError(
                status_code=500,
                code="FFMPEG_NORMALIZE_FAILED",
                message=f"FFmpeg normalization failed on clip {idx}: {res.stderr[-250:]}",
            )
        normalized_paths.append(norm_path)

    concat_list = work_dir / "concat.txt"
    concat_list.write_text(
        "\n".join(f"file '{p.as_posix()}'" for p in normalized_paths),
        encoding="utf-8",
    )

    concat_video = work_dir / "concat_raw.mp4"
    concat_cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(concat_list),
        "-c",
        "copy",
        str(concat_video),
    ]
    res_concat = subprocess.run(concat_cmd, capture_output=True, text=True, timeout=120)
    if res_concat.returncode != 0:
        raise AppError(
            status_code=500,
            code="FFMPEG_CONCAT_FAILED",
            message=f"FFmpeg concat failed: {res_concat.stderr[-250:]}",
        )

    if narration_path and narration_path.exists():
        mux_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(concat_video),
            "-i",
            str(narration_path),
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-shortest",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
        res_mux = subprocess.run(mux_cmd, capture_output=True, text=True, timeout=120)
        if res_mux.returncode != 0:
            raise AppError(
                status_code=500,
                code="FFMPEG_MUX_FAILED",
                message=f"FFmpeg audio mux failed: {res_mux.stderr[-250:]}",
            )
    else:
        final_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(concat_video),
            "-c:v",
            "copy",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
        res_final = subprocess.run(final_cmd, capture_output=True, text=True, timeout=60)
        if res_final.returncode != 0:
            raise AppError(
                status_code=500,
                code="FFMPEG_FINALIZE_FAILED",
                message=f"FFmpeg finalize failed: {res_final.stderr[-250:]}",
            )

    return probe_media(output_path)
