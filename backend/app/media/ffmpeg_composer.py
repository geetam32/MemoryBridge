from __future__ import annotations

import json
import os
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

from app.core.errors import AppError


@dataclass
class ClipSpec:
    path: Path
    caption: str = ""
    duration_seconds: float = 5.0


@dataclass
class SlideSpec:
    path: Path
    caption: str = ""
    duration_seconds: float = 5.0
    narration_path: Path | None = None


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


def probe_duration_seconds(file_path: Path) -> float:
    """Return media duration in seconds using ffprobe."""
    data = probe_media(file_path)
    fmt = data.get("format") or {}
    raw_dur = fmt.get("duration")
    if raw_dur is not None:
        try:
            return max(0.0, float(raw_dur))
        except (TypeError, ValueError):
            pass
    for stream in data.get("streams") or []:
        if stream.get("duration") is not None:
            try:
                return max(0.0, float(stream["duration"]))
            except (TypeError, ValueError):
                pass
    return 0.0


def validate_rendered_film(
    output_path: Path,
    *,
    expected_width: int = 1280,
    expected_height: int = 720,
    expect_audio: bool = False,
    min_duration_seconds: float = 0.5,
) -> dict[str, Any]:
    """Validate the final MP4 with ffprobe: duration, H.264 codec, dimensions, and AAC audio when expected."""
    if not output_path.exists() or output_path.stat().st_size == 0:
        raise AppError(
            status_code=500,
            code="OUTPUT_FILE_MISSING",
            message="Rendered MP4 file is missing or empty.",
        )

    probe = probe_media(output_path)
    streams = probe.get("streams") or []
    fmt = probe.get("format") or {}

    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    if not video_stream:
        raise AppError(
            status_code=500,
            code="OUTPUT_MISSING_VIDEO",
            message="Rendered MP4 does not contain a video stream.",
        )
    if video_stream.get("codec_name") != "h264":
        raise AppError(
            status_code=500,
            code="OUTPUT_INVALID_CODEC",
            message=f"Expected H.264 video codec, got '{video_stream.get('codec_name')}'.",
        )
    if int(video_stream.get("width") or 0) != expected_width or int(video_stream.get("height") or 0) != expected_height:
        raise AppError(
            status_code=500,
            code="OUTPUT_INVALID_DIMENSIONS",
            message=(
                f"Expected {expected_width}x{expected_height}, "
                f"got {video_stream.get('width')}x{video_stream.get('height')}."
            ),
        )

    duration = float(fmt.get("duration") or video_stream.get("duration") or 0.0)
    if duration < min_duration_seconds:
        raise AppError(
            status_code=500,
            code="OUTPUT_DURATION_TOO_SHORT",
            message=f"Rendered MP4 duration ({duration:.2f}s) is shorter than expected ({min_duration_seconds:.2f}s).",
        )

    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if expect_audio:
        if not audio_stream:
            raise AppError(
                status_code=500,
                code="OUTPUT_MISSING_AUDIO",
                message="Expected AAC audio stream in rendered MP4, but none was found.",
            )
        if audio_stream.get("codec_name") != "aac":
            raise AppError(
                status_code=500,
                code="OUTPUT_INVALID_AUDIO_CODEC",
                message=f"Expected AAC audio codec, got '{audio_stream.get('codec_name')}'.",
            )

    return {
        "duration_seconds": round(duration, 3),
        "width": expected_width,
        "height": expected_height,
        "video_codec": video_stream.get("codec_name"),
        "audio_codec": audio_stream.get("codec_name") if audio_stream else None,
        "has_audio": audio_stream is not None,
        "size_bytes": output_path.stat().st_size,
    }


def _escape_drawtext(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def resolve_telugu_font_path() -> Path | None:
    """Locate a Telugu-capable font for FFmpeg text shaping."""
    configured = os.environ.get("TELUGU_FONT_PATH", "").strip()
    candidates: list[Path] = []
    if configured:
        candidates.append(Path(configured))

    bundled = Path(__file__).resolve().parent.parent / "assets" / "fonts" / "NotoSansTelugu-Regular.ttf"
    candidates.extend(
        [
            bundled,
            # Windows built-in Telugu-capable UI font
            Path("C:/Windows/Fonts/Nirmala.ttc"),
            Path("C:/Windows/Fonts/NirmalaS.ttf"),
            Path("C:/Windows/Fonts/gautami.ttf"),
            # Linux / Render / Debian / Ubuntu Noto Telugu fonts
            Path("/usr/share/fonts/truetype/noto/NotoSansTelugu-Regular.ttf"),
            Path("/usr/share/fonts/truetype/noto/NotoSansTeluguUI-Regular.ttf"),
            Path("/usr/share/fonts/opentype/noto/NotoSansTelugu-Regular.otf"),
            Path("/usr/share/fonts/truetype/lohit-telugu/Lohit-Telugu.ttf"),
            # Fallback Latin-only fonts if no Telugu font is present
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("C:/Windows/Fonts/segoeui.ttf"),
            Path("C:/Windows/Fonts/arial.ttf"),
        ]
    )
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return None


def _resolve_font_arg() -> str:
    font_path = resolve_telugu_font_path()
    if not font_path:
        return ""
    escaped = font_path.as_posix().replace(":", "\\:")
    return f"fontfile='{escaped}':"


def _prepare_oriented_image(src: Path, dest: Path) -> None:
    """Apply EXIF orientation and save a clean RGB PNG so FFmpeg preserves portrait/landscape orientation."""
    try:
        with Image.open(src) as img:
            oriented = ImageOps.exif_transpose(img).convert("RGB")
            oriented.save(dest, format="PNG")
    except Exception as exc:
        raise AppError(
            status_code=422,
            code="INVALID_SOURCE_IMAGE",
            message=f"Could not read source photo '{src.name}': {exc}",
        ) from exc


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
    font_arg = _resolve_font_arg()
    safe_disclosure = _escape_drawtext(disclosure_text)

    for idx, clip in enumerate(clips):
        probe_media(clip.path)
        norm_path = work_dir / f"norm_{idx:03d}.mp4"
        vf_parts = [
            f"scale={width}:{height}:force_original_aspect_ratio=decrease",
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#111827",
            "fps=24",
            "format=yuv420p",
            f"drawtext={font_arg}text='{safe_disclosure}':text_shaping=1:x=20:y=20:fontsize=18:fontcolor=white@0.9:box=1:boxcolor=black@0.45:boxborderw=6",
        ]
        if clip.caption.strip():
            safe_cap = _escape_drawtext(clip.caption.strip()[:120])
            vf_parts.append(
                f"drawtext={font_arg}text='{safe_cap}':text_shaping=1:x=(w-text_w)/2:y=h-56:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=8"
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


def _write_ass_caption(
    ass_path: Path,
    *,
    caption_text: str,
    width: int,
    height: int,
    duration: float,
    font_name: str,
) -> None:
    """Write an ASS subtitle file so libass + HarfBuzz renders Telugu conjuncts and vowel signs cleanly."""
    clean = caption_text.strip().replace("\r", " ").replace("\n", " ")[:140]
    safe = clean.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
    total_cs = max(100, int(round(duration * 100)))
    hh = total_cs // 360000
    mm = (total_cs % 360000) // 6000
    ss = (total_cs % 6000) // 100
    cs = total_cs % 100
    end_ts = f"{hh}:{mm:02d}:{ss:02d}.{cs:02d}"
    ass_path.write_text(
        "[Script Info]\n"
        "ScriptType: v4.00+\n"
        f"PlayResX: {width}\n"
        f"PlayResY: {height}\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: Default,{font_name},38,&H00FFFFFF,&H000000FF,&HB0000000,&HB0000000,"
        "0,0,0,0,100,100,0,0,3,12,0,2,40,40,36,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
        f"Dialogue: 0,0:00:00.00,{end_ts},Default,,0,0,0,,{safe}\n",
        encoding="utf-8",
    )


def _resolve_ass_font_info() -> tuple[str, str]:
    """Return (font_name, fontsdir_arg) for libass Telugu shaping."""
    font_path = resolve_telugu_font_path()
    if not font_path:
        return ("Noto Sans Telugu", "")
    fname = font_path.name.lower()
    if "nirmala" in fname:
        font_name = "Nirmala UI"
    elif "gautami" in fname:
        font_name = "Gautami"
    elif "lohit" in fname:
        font_name = "Lohit Telugu"
    elif "noto" in fname:
        font_name = "Noto Sans Telugu"
    else:
        font_name = "DejaVu Sans"
    escaped_dir = font_path.parent.as_posix().replace(":", "\\:")
    return (font_name, f":fontsdir='{escaped_dir}'")


def compose_slideshow_film(
    *,
    slides: list[SlideSpec],
    output_path: Path,
    narration_path: Path | None = None,
    music_path: Path | None = None,
    aspect_ratio: str = "16:9",
    crossfade_seconds: float = 0.5,
) -> dict[str, Any]:
    """
    Render a 1280x720 (or 720x1280) H.264 MP4 slideshow from still photos with:
    - EXIF orientation preservation & aspect-ratio-safe framing
    - Soft crossfades between multiple slides
    - Telugu-capable caption rendering with libass + HarfBuzz text shaping
    - Per-slide or film-wide narration (never truncated)
    - Background music ducked beneath speech
    - Fast-start MP4 + ffprobe validation
    """
    if not slides:
        raise AppError(status_code=400, code="NO_SLIDES", message="At least one approved photo is required.")

    width, height = (1280, 720) if aspect_ratio == "16:9" else (720, 1280)
    xfade_dur = max(0.0, min(crossfade_seconds, 1.0)) if len(slides) > 1 else 0.0
    ass_font_name, fontsdir_arg = _resolve_ass_font_info()

    with tempfile.TemporaryDirectory(prefix="mb_slideshow_") as stage_dir_str:
        stage_dir = Path(stage_dir_str)

        # 1. Measure per-slide narration durations so each narrated photo holds until speech finishes
        slide_durations: list[float] = []
        per_slide_audio_paths: list[Path | None] = []
        for idx, slide in enumerate(slides):
            base_dur = max(2.5, float(slide.duration_seconds or 5.0))
            if slide.narration_path and slide.narration_path.exists():
                nar_dur = probe_duration_seconds(slide.narration_path)
                base_dur = max(base_dur, nar_dur + 0.6)
                per_slide_audio_paths.append(slide.narration_path)
            else:
                per_slide_audio_paths.append(None)
            slide_durations.append(base_dur)

        # 2. If a single film-wide narration track is provided, ensure total timeline >= narration + 0.8s
        film_narration_dur = 0.0
        if narration_path and narration_path.exists():
            film_narration_dur = probe_duration_seconds(narration_path)
            total_xfade_overlap = xfade_dur * max(0, len(slides) - 1)
            current_total = sum(slide_durations) - total_xfade_overlap
            required_total = film_narration_dur + 0.8
            if required_total > current_total:
                extra = (required_total - current_total) / len(slides)
                slide_durations = [d + extra for d in slide_durations]

        # 3. Render each still photo into a normalized 24fps H.264 segment with Telugu caption overlay
        segment_paths: list[Path] = []
        for idx, (slide, dur) in enumerate(zip(slides, slide_durations)):
            oriented_png = stage_dir / f"oriented_{idx:03d}.png"
            _prepare_oriented_image(slide.path, oriented_png)

            seg_path = stage_dir / f"seg_{idx:03d}.mp4"
            vf_parts = [
                f"scale={width}:{height}:force_original_aspect_ratio=decrease",
                f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#141824",
                "fps=24",
                "format=yuv420p",
            ]
            caption_clean = slide.caption.strip()
            if caption_clean:
                ass_file = stage_dir / f"caption_{idx:03d}.ass"
                _write_ass_caption(
                    ass_file,
                    caption_text=caption_clean,
                    width=width,
                    height=height,
                    duration=dur,
                    font_name=ass_font_name,
                )
                escaped_ass = ass_file.as_posix().replace(":", "\\:")
                vf_parts.append(f"ass='{escaped_ass}'{fontsdir_arg}")

            seg_cmd = [
                "ffmpeg",
                "-y",
                "-loop",
                "1",
                "-t",
                f"{dur:.3f}",
                "-i",
                str(oriented_png),
                "-vf",
                ",".join(vf_parts),
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "22",
                "-pix_fmt",
                "yuv420p",
                str(seg_path),
            ]
            res_seg = subprocess.run(seg_cmd, capture_output=True, text=True, timeout=120)
            if res_seg.returncode != 0:
                raise AppError(
                    status_code=500,
                    code="FFMPEG_SLIDE_RENDER_FAILED",
                    message=f"FFmpeg failed rendering slide {idx}: {res_seg.stderr[-250:]}",
                )
            segment_paths.append(seg_path)

        # 4. Join segments with optional soft crossfade (xfade)
        video_only_path = stage_dir / "video_only.mp4"
        if len(segment_paths) == 1:
            video_only_path = segment_paths[0]
        else:
            cmd = ["ffmpeg", "-y"]
            for p in segment_paths:
                cmd.extend(["-i", str(p)])

            filter_parts: list[str] = []
            prev_label = "[0:v]"
            offset = slide_durations[0] - xfade_dur
            for idx in range(1, len(segment_paths)):
                out_label = f"[v{idx}]" if idx < len(segment_paths) - 1 else "[vout]"
                filter_parts.append(
                    f"{prev_label}[{idx}:v]xfade=transition=fade:duration={xfade_dur:.3f}:offset={max(0.0, offset):.3f}{out_label}"
                )
                prev_label = out_label
                offset += slide_durations[idx] - xfade_dur

            cmd.extend(
                [
                    "-filter_complex",
                    ";".join(filter_parts),
                    "-map",
                    "[vout]",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-crf",
                    "22",
                    "-pix_fmt",
                    "yuv420p",
                    str(video_only_path),
                ]
            )
            res_xfade = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
            if res_xfade.returncode != 0:
                raise AppError(
                    status_code=500,
                    code="FFMPEG_XFADE_FAILED",
                    message=f"FFmpeg crossfade failed: {res_xfade.stderr[-250:]}",
                )

        total_video_dur = probe_duration_seconds(video_only_path)

        # 5. Build speech track (either film-wide narration or per-slide narrations aligned to slide start times)
        speech_track: Path | None = None
        if narration_path and narration_path.exists():
            speech_track = narration_path
        elif any(p is not None for p in per_slide_audio_paths):
            speech_inputs: list[str] = []
            speech_filters: list[str] = []
            mix_labels: list[str] = []
            cursor_ms = 0
            in_idx = 0
            for idx, (ap, dur) in enumerate(zip(per_slide_audio_paths, slide_durations)):
                if ap is not None:
                    speech_inputs.extend(["-i", str(ap)])
                    lbl = f"[s{in_idx}]"
                    speech_filters.append(f"[{in_idx}:a]adelay={cursor_ms}|{cursor_ms}{lbl}")
                    mix_labels.append(lbl)
                    in_idx += 1
                cursor_ms += int(max(0.0, (dur - xfade_dur) * 1000))

            combined_speech = stage_dir / "combined_speech.wav"
            if len(mix_labels) == 1:
                speech_cmd = [
                    "ffmpeg",
                    "-y",
                    *speech_inputs,
                    "-filter_complex",
                    f"{speech_filters[0]};" + f"{mix_labels[0]}apad=whole_dur={total_video_dur:.3f}[aout]",
                    "-map",
                    "[aout]",
                    str(combined_speech),
                ]
            else:
                speech_cmd = [
                    "ffmpeg",
                    "-y",
                    *speech_inputs,
                    "-filter_complex",
                    f"{';'.join(speech_filters)};{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:normalize=0,apad=whole_dur={total_video_dur:.3f}[aout]",
                    "-map",
                    "[aout]",
                    str(combined_speech),
                ]
            res_sp = subprocess.run(speech_cmd, capture_output=True, text=True, timeout=120)
            if res_sp.returncode != 0:
                raise AppError(
                    status_code=500,
                    code="FFMPEG_SPEECH_ALIGN_FAILED",
                    message=f"FFmpeg speech alignment failed: {res_sp.stderr[-250:]}",
                )
            speech_track = combined_speech

        has_speech = speech_track is not None and speech_track.exists()
        has_music = music_path is not None and music_path.exists()
        expect_audio = has_speech or has_music

        # 6. Mux video + optional speech + optional ducked background music into fast-start MP4
        if has_speech and has_music:
            fade_start = max(0.0, total_video_dur - 1.2)
            mux_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(video_only_path),
                "-i",
                str(speech_track),
                "-stream_loop",
                "-1",
                "-i",
                str(music_path),
                "-filter_complex",
                (
                    f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur={total_video_dur:.3f},asplit=2[sp_sc][sp_mix];"
                    f"[2:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:{total_video_dur:.3f},"
                    f"volume=0.28,afade=t=out:st={fade_start:.3f}:d=1.2[mus];"
                    f"[mus][sp_sc]sidechaincompress=threshold=0.015:ratio=8:attack=40:release=450[mus_ducked];"
                    f"[sp_mix][mus_ducked]amix=inputs=2:duration=first:normalize=0[aout]"
                ),
                "-map",
                "0:v",
                "-map",
                "[aout]",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        elif has_speech:
            mux_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(video_only_path),
                "-i",
                str(speech_track),
                "-filter_complex",
                f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur={total_video_dur:.3f}[aout]",
                "-map",
                "0:v",
                "-map",
                "[aout]",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        elif has_music:
            fade_start = max(0.0, total_video_dur - 1.2)
            mux_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(video_only_path),
                "-stream_loop",
                "-1",
                "-i",
                str(music_path),
                "-filter_complex",
                (
                    f"[1:a]aresample=44100,aformat=channel_layouts=stereo,"
                    f"atrim=0:{total_video_dur:.3f},volume=0.35,afade=t=out:st={fade_start:.3f}:d=1.2[aout]"
                ),
                "-map",
                "0:v",
                "-map",
                "[aout]",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        else:
            mux_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(video_only_path),
                "-c:v",
                "copy",
                "-an",
                "-movflags",
                "+faststart",
                str(output_path),
            ]

        res_mux = subprocess.run(mux_cmd, capture_output=True, text=True, timeout=180)
        if res_mux.returncode != 0:
            raise AppError(
                status_code=500,
                code="FFMPEG_FINAL_MUX_FAILED",
                message=f"FFmpeg final mux failed: {res_mux.stderr[-250:]}",
            )

        min_dur = max(0.5, film_narration_dur) if film_narration_dur > 0 else 0.5
        return validate_rendered_film(
            output_path,
            expected_width=width,
            expected_height=height,
            expect_audio=expect_audio,
            min_duration_seconds=min_dur,
        )
