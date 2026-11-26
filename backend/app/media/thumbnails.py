from io import BytesIO
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from typing import Literal

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.errors import AppError
from app.media.validation import (
    MAX_IMAGE_PIXELS,
    _DEMUXER_BY_MIME,
    verify_media_bytes,
)

THUMBNAIL_MAX_SIZE_PX = (400, 400)
THUMBNAIL_WEBP_QUALITY = 82
FFMPEG_THUMB_TIMEOUT_SECONDS = 15

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS


def generate_webp_thumbnail(
    original_bytes: bytes,
    *,
    media_type: Literal["image", "video", "audio"],
    mime_type: str,
) -> bytes:
    """
    Generate a 400px-bounded WebP thumbnail from a verified original image or video,
    and verify the generated thumbnail with verify_media_bytes(..., is_thumbnail=True).
    """
    if media_type == "audio":
        raise AppError(
            422,
            "THUMBNAIL_NOT_APPLICABLE",
            "Thumbnails are not applicable for audio memories.",
        )

    if media_type == "image":
        thumb_bytes = _generate_image_thumbnail(original_bytes)
    else:
        thumb_bytes = _generate_video_thumbnail(original_bytes, mime_type=mime_type)

    # Verify generated thumbnail before returning for storage upload
    verify_media_bytes(thumb_bytes, declared_media_type="image", is_thumbnail=True)
    return thumb_bytes


def _generate_image_thumbnail(original_bytes: bytes) -> bytes:
    try:
        with Image.open(BytesIO(original_bytes)) as img:
            oriented = ImageOps.exif_transpose(img)
            if oriented.mode not in ("RGB", "RGBA"):
                oriented = oriented.convert("RGBA" if "A" in oriented.getbands() else "RGB")
            oriented.thumbnail(THUMBNAIL_MAX_SIZE_PX, Image.Resampling.LANCZOS)
            out = BytesIO()
            oriented.save(out, format="WEBP", quality=THUMBNAIL_WEBP_QUALITY, method=4)
            return out.getvalue()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise AppError(
            422,
            "THUMBNAIL_GENERATION_FAILED",
            "Could not generate thumbnail from source image.",
        ) from exc


def _generate_video_thumbnail(original_bytes: bytes, *, mime_type: str) -> bytes:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise AppError(
            500,
            "MEDIA_VERIFIER_UNAVAILABLE",
            "Video thumbnail generator is temporarily unavailable.",
        )

    demuxer_spec = _DEMUXER_BY_MIME.get(mime_type)
    if not demuxer_spec:
        raise AppError(
            422,
            "THUMBNAIL_GENERATION_FAILED",
            "Unsupported video format for thumbnail extraction.",
        )
    demuxer, is_isobmff = demuxer_spec

    temp_dir = tempfile.mkdtemp(prefix="mb_thumb_")
    in_path = Path(temp_dir) / "source.bin"
    out_path = Path(temp_dir) / "thumb.webp"
    try:
        in_path.write_bytes(original_bytes)
        try:
            os.chmod(in_path, 0o600)
        except OSError:
            pass

        for seek_ts in ("00:00:01", "00:00:00"):
            cmd = [
                ffmpeg_bin,
                "-y",
                "-v",
                "error",
                "-protocol_whitelist",
                "file",
                "-f",
                demuxer,
            ]
            if is_isobmff:
                cmd.extend(["-enable_drefs", "0"])
            cmd.extend([
                "-ss",
                seek_ts,
                "-i",
                str(in_path),
                "-frames:v",
                "1",
                "-vf",
                "scale=400:-2:force_original_aspect_ratio=decrease",
                "-c:v",
                "libwebp",
                "-quality",
                str(THUMBNAIL_WEBP_QUALITY),
                str(out_path),
            ])
            try:
                proc = subprocess.run(
                    cmd,
                    shell=False,
                    capture_output=True,
                    text=True,
                    timeout=FFMPEG_THUMB_TIMEOUT_SECONDS,
                    cwd=temp_dir,
                )
            except subprocess.TimeoutExpired as exc:
                raise AppError(
                    422,
                    "THUMBNAIL_GENERATION_FAILED",
                    "Video thumbnail extraction timed out.",
                ) from exc
            except OSError as exc:
                raise AppError(
                    500,
                    "MEDIA_VERIFIER_UNAVAILABLE",
                    "Video thumbnail extraction failed to execute.",
                ) from exc

            if proc.returncode == 0 and out_path.exists() and out_path.stat().st_size > 0:
                return out_path.read_bytes()

        raise AppError(
            422,
            "THUMBNAIL_GENERATION_FAILED",
            "Could not extract a thumbnail frame from video.",
        )
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
