from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from typing import Literal

from PIL import Image, UnidentifiedImageError

from app.core.errors import AppError

MediaType = Literal["image", "video", "audio"]

MAX_ORIGINAL_BYTES = 52_428_800  # 50 MB
MAX_THUMBNAIL_BYTES = 2_097_152  # 2 MB
MAX_IMAGE_PIXELS = 25_000_000
MAX_IMAGE_DIMENSION = 10_000
FFPROBE_TIMEOUT_SECONDS = 12

# Enforce Pillow decompression bomb protection globally when module loads
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

ALLOWED_IMAGE_MIMES = frozenset({"image/jpeg", "image/png", "image/webp"})
ALLOWED_VIDEO_MIMES = frozenset({"video/mp4", "video/webm", "video/quicktime"})
ALLOWED_AUDIO_MIMES = frozenset({"audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "audio/webm"})

_MP4_VIDEO_BRANDS = frozenset({
    b"isom", b"iso2", b"iso3", b"iso4", b"iso5", b"iso6",
    b"mp41", b"mp42", b"avc1", b"M4V ", b"3gp4", b"3gp5",
})
_MP4_AUDIO_BRANDS = frozenset({b"M4A ", b"M4B "})
_QUICKTIME_BRANDS = frozenset({b"qt  "})


@dataclass(frozen=True)
class VerifiedMediaResult:
    media_type: MediaType
    mime_type: str
    file_size_bytes: int
    metadata: dict = field(default_factory=dict)


def detect_signature(header: bytes, declared_media_type: MediaType) -> str:
    """
    Detect true media MIME type from leading file signature bytes.
    Never trusts browser-supplied MIME type or filename extension.
    """
    if len(header) < 4:
        raise AppError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded file is empty or too small.")

    # Images
    if header.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
        _ensure_media_type_match(mime, declared_media_type, "image")
        return mime

    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
        _ensure_media_type_match(mime, declared_media_type, "image")
        return mime

    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        mime = "image/webp"
        _ensure_media_type_match(mime, declared_media_type, "image")
        return mime

    # Audio-only signatures
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WAVE":
        mime = "audio/wav"
        _ensure_media_type_match(mime, declared_media_type, "audio")
        return mime

    if header.startswith(b"OggS"):
        mime = "audio/ogg"
        _ensure_media_type_match(mime, declared_media_type, "audio")
        return mime

    if header.startswith(b"ID3") or _is_mp3_frame_sync(header):
        mime = "audio/mpeg"
        _ensure_media_type_match(mime, declared_media_type, "audio")
        return mime

    # WebM / Matroska (EBML container)
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        if declared_media_type == "video":
            return "video/webm"
        if declared_media_type == "audio":
            return "audio/webm"
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Uploaded WebM file does not match declared media type.",
        )

    # ISO Base Media File Format (MP4, QuickTime, M4A)
    if len(header) >= 12 and header[4:8] == b"ftyp":
        brand = header[8:12]
        if brand in _QUICKTIME_BRANDS:
            mime = "video/quicktime"
            _ensure_media_type_match(mime, declared_media_type, "video")
            return mime
        if brand in _MP4_AUDIO_BRANDS:
            mime = "audio/mp4"
            _ensure_media_type_match(mime, declared_media_type, "audio")
            return mime
        if brand in _MP4_VIDEO_BRANDS or declared_media_type in ("video", "audio"):
            if declared_media_type == "audio":
                return "audio/mp4"
            if declared_media_type == "video":
                return "video/mp4"
            raise AppError(
                422,
                "UPLOAD_VERIFICATION_FAILED",
                "Uploaded MP4/M4A file does not match declared media type.",
            )

    raise AppError(
        422,
        "UPLOAD_VERIFICATION_FAILED",
        "Unsupported or unrecognized file signature.",
    )


def _is_mp3_frame_sync(header: bytes) -> bool:
    if len(header) < 2:
        return False
    # 11-bit frame sync (0xFFE0), layer != 00 (reserved)
    return header[0] == 0xFF and (header[1] & 0xE0) == 0xE0 and (header[1] & 0x06) != 0x00


def _ensure_media_type_match(detected_mime: str, declared: MediaType, expected: MediaType) -> None:
    if declared != expected:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            f"Detected {detected_mime} does not match declared media_type '{declared}'.",
        )


def validate_image_file(file_path: Path, *, expected_webp_only: bool = False) -> dict:
    """
    Verify image structural integrity and enforce dimension/pixel limits via Pillow.
    Returns authoritative width, height, and format metadata.
    """
    try:
        with Image.open(file_path) as img:
            img_format = (img.format or "").upper()
            width, height = img.size
            img.verify()

        # Re-open to decode pixel data cleanly after verify()
        with Image.open(file_path) as img:
            img.load()
    except Image.DecompressionBombError as exc:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Image exceeds maximum allowed pixel dimensions.",
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Image file is corrupt or unreadable.",
        ) from exc

    if width <= 0 or height <= 0:
        raise AppError(422, "UPLOAD_VERIFICATION_FAILED", "Image dimensions must be positive.")
    if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            f"Image dimensions exceed maximum {MAX_IMAGE_DIMENSION}px limit.",
        )
    if width * height > MAX_IMAGE_PIXELS:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Image exceeds maximum allowed pixel count.",
        )

    if expected_webp_only and img_format != "WEBP":
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Thumbnail must be a valid WebP image.",
        )
    if img_format not in ("JPEG", "PNG", "WEBP"):
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Unsupported image format.",
        )

    return {"width": width, "height": height, "format": img_format.lower()}


_DEMUXER_BY_MIME: dict[str, tuple[str, bool]] = {
    "video/mp4": ("mov,mp4,m4a,3gp,3g2,mj2", True),
    "audio/mp4": ("mov,mp4,m4a,3gp,3g2,mj2", True),
    "video/quicktime": ("mov,mp4,m4a,3gp,3g2,mj2", True),
    "video/webm": ("matroska,webm", False),
    "audio/webm": ("matroska,webm", False),
    "audio/mpeg": ("mp3", False),
    "audio/wav": ("wav", False),
    "audio/ogg": ("ogg", False),
}


def validate_av_file_with_ffprobe(
    file_path: Path,
    declared_media_type: Literal["video", "audio"],
    detected_mime: str,
) -> dict:
    """
    Verify audio/video container, streams, and positive duration using FFprobe.
    Derives an explicit -f demuxer from the Python-detected signature (never from
    user input) and disables MOV/MP4 external data references (-enable_drefs 0).
    Note: These flags harden container parsing but do not replace OS-level sandboxing.
    """
    demuxer_spec = _DEMUXER_BY_MIME.get(detected_mime)
    if not demuxer_spec:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Unsupported or ambiguous audio/video container.",
        )
    demuxer, is_isobmff = demuxer_spec

    ffprobe_bin = shutil.which("ffprobe")
    if not ffprobe_bin:
        raise AppError(
            500,
            "MEDIA_VERIFIER_UNAVAILABLE",
            "Media verification service is temporarily unavailable.",
        )

    cmd = [
        ffprobe_bin,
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
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        str(file_path),
    ])

    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            capture_output=True,
            text=True,
            timeout=FFPROBE_TIMEOUT_SECONDS,
            cwd=str(file_path.parent),
        )
    except subprocess.TimeoutExpired as exc:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Media verification timed out; file may be malformed.",
        ) from exc
    except OSError as exc:
        raise AppError(
            500,
            "MEDIA_VERIFIER_UNAVAILABLE",
            "Media verification failed to execute.",
        ) from exc

    if proc.returncode != 0:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Audio/video file failed container verification.",
        )

    try:
        probe_data = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Unable to parse media stream metadata.",
        ) from exc

    streams = probe_data.get("streams") or []
    fmt = probe_data.get("format") or {}

    matching_streams = [s for s in streams if s.get("codec_type") == declared_media_type]
    if not matching_streams:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            f"No valid {declared_media_type} stream found in uploaded file.",
        )

    duration_raw = fmt.get("duration") or matching_streams[0].get("duration")
    try:
        duration_seconds = float(duration_raw) if duration_raw is not None else 0.0
    except (TypeError, ValueError):
        duration_seconds = 0.0

    if duration_seconds <= 0.0:
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Media duration must be greater than zero.",
        )

    primary = matching_streams[0]
    metadata: dict = {
        "duration_seconds": round(duration_seconds, 3),
        "codec": primary.get("codec_name"),
    }
    if declared_media_type == "video":
        metadata["width"] = primary.get("width")
        metadata["height"] = primary.get("height")

    return metadata


def verify_media_bytes(
    data: bytes,
    *,
    declared_media_type: MediaType,
    is_thumbnail: bool = False,
) -> VerifiedMediaResult:
    """
    Zero-trust 3-layer media verification:
    1. Enforce size bounds (50 MB originals, 2 MB thumbnails).
    2. Validate Python header-byte signature against declared_media_type.
    3. Verify structure via Pillow (images) or FFprobe (audio/video) in an
       isolated temp directory that is always cleaned up in finally.
    """
    actual_size = len(data)
    max_size = MAX_THUMBNAIL_BYTES if is_thumbnail else MAX_ORIGINAL_BYTES

    if actual_size <= 0:
        raise AppError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded file is empty.")
    if actual_size > max_size:
        limit_mb = max_size // (1024 * 1024)
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            f"File exceeds maximum allowed size of {limit_mb} MB.",
        )

    detected_mime = detect_signature(data[:64], declared_media_type)
    if is_thumbnail and detected_mime != "image/webp":
        raise AppError(
            422,
            "UPLOAD_VERIFICATION_FAILED",
            "Thumbnail must be a valid WebP image.",
        )

    temp_dir = tempfile.mkdtemp(prefix="mb_verify_")
    temp_file = Path(temp_dir) / "upload.bin"
    try:
        temp_file.write_bytes(data)
        try:
            os.chmod(temp_file, 0o600)
        except OSError:
            pass

        if declared_media_type == "image":
            metadata = validate_image_file(temp_file, expected_webp_only=is_thumbnail)
        else:
            metadata = validate_av_file_with_ffprobe(
                temp_file, declared_media_type, detected_mime
            )

        return VerifiedMediaResult(
            media_type=declared_media_type,
            mime_type=detected_mime,
            file_size_bytes=actual_size,
            metadata=metadata,
        )
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
