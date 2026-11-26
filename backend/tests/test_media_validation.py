from io import BytesIO
import json
from pathlib import Path
import subprocess
import tempfile
from PIL import Image
import pytest

from app.core.errors import AppError
from app.media import validation


def _make_image_bytes(fmt: str, size: tuple[int, int] = (32, 24)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", size, color=(120, 180, 210)).save(buf, format=fmt)
    return buf.getvalue()


def test_supported_image_signatures_and_pillow_verification():
    for fmt, expected_mime in [("JPEG", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")]:
        raw = _make_image_bytes(fmt)
        res = validation.verify_media_bytes(raw, declared_media_type="image")
        assert res.mime_type == expected_mime
        assert res.file_size_bytes == len(raw)
        assert res.metadata["width"] == 32
        assert res.metadata["height"] == 24


def test_supported_av_signatures_detected_accurately():
    # WAV: RIFF....WAVE
    assert validation.detect_signature(b"RIFF\x24\x00\x00\x00WAVEfmt ", "audio") == "audio/wav"
    # OGG: OggS
    assert validation.detect_signature(b"OggS\x00\x02\x00\x00\x00\x00\x00\x00", "audio") == "audio/ogg"
    # MP3: ID3
    assert validation.detect_signature(b"ID3\x03\x00\x00\x00\x00\x00\x10", "audio") == "audio/mpeg"
    # MP4: ftyp isom
    assert validation.detect_signature(b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00", "video") == "video/mp4"
    # QuickTime: ftyp qt
    assert validation.detect_signature(b"\x00\x00\x00\x14ftypqt  \x00\x00\x02\x00", "video") == "video/quicktime"
    # M4A: ftyp M4A
    assert validation.detect_signature(b"\x00\x00\x00\x18ftypM4A \x00\x00\x00\x00", "audio") == "audio/mp4"
    # WebM: EBML
    assert validation.detect_signature(b"\x1a\x45\xdf\xa3\x9f\x42\x86\x81\x01", "video") == "video/webm"


def test_unsupported_signature_and_mismatched_media_type_rejected():
    with pytest.raises(AppError) as exc_info:
        validation.verify_media_bytes(b"plain text file pretending to be image", declared_media_type="image")
    assert exc_info.value.code == "UPLOAD_VERIFICATION_FAILED"

    png_bytes = _make_image_bytes("PNG")
    with pytest.raises(AppError) as mismatch_exc:
        validation.verify_media_bytes(png_bytes, declared_media_type="video")
    assert mismatch_exc.value.code == "UPLOAD_VERIFICATION_FAILED"


def test_file_size_limits_enforced():
    with pytest.raises(AppError) as empty_exc:
        validation.verify_media_bytes(b"", declared_media_type="image")
    assert empty_exc.value.code == "UPLOAD_VERIFICATION_FAILED"

    oversized_original = b"\xff\xd8\xff" + b"\x00" * validation.MAX_ORIGINAL_BYTES
    with pytest.raises(AppError) as big_exc:
        validation.verify_media_bytes(oversized_original, declared_media_type="image")
    assert "50 MB" in big_exc.value.message

    oversized_thumb = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * validation.MAX_THUMBNAIL_BYTES
    with pytest.raises(AppError) as thumb_exc:
        validation.verify_media_bytes(oversized_thumb, declared_media_type="image", is_thumbnail=True)
    assert "2 MB" in thumb_exc.value.message


def test_invalid_or_oversized_dimension_images_rejected(monkeypatch: pytest.MonkeyPatch):
    # Corrupt PNG header
    with pytest.raises(AppError) as corrupt_exc:
        validation.verify_media_bytes(b"\x89PNG\r\n\x1a\ncorrupt-data", declared_media_type="image")
    assert corrupt_exc.value.code == "UPLOAD_VERIFICATION_FAILED"

    # Dimension limit exceeded
    monkeypatch.setattr(validation, "MAX_IMAGE_DIMENSION", 16)
    too_wide = _make_image_bytes("PNG", size=(32, 8))
    with pytest.raises(AppError) as dim_exc:
        validation.verify_media_bytes(too_wide, declared_media_type="image")
    assert "dimensions exceed" in dim_exc.value.message

    # Thumbnail must strictly be WebP
    jpeg_bytes = _make_image_bytes("JPEG")
    with pytest.raises(AppError) as non_webp_exc:
        validation.verify_media_bytes(jpeg_bytes, declared_media_type="image", is_thumbnail=True)
    assert "WebP" in non_webp_exc.value.message


def test_ffprobe_demuxer_selection_drefs_and_error_paths(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(validation.shutil, "which", lambda _name: "ffprobe")
    recorded_cmds: list[list[str]] = []

    def _ok_run(cmd, **_kwargs):
        recorded_cmds.append(cmd)
        return subprocess.CompletedProcess(
            args=cmd,
            returncode=0,
            stdout=json.dumps({
                "format": {"duration": "4.5"},
                "streams": [
                    {"codec_type": "video", "codec_name": "h264", "width": 1280, "height": 720},
                    {"codec_type": "audio", "codec_name": "aac"},
                ],
            }),
            stderr="",
        )

    monkeypatch.setattr(validation.subprocess, "run", _ok_run)

    cases = [
        (b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00", "video", "mov,mp4,m4a,3gp,3g2,mj2", True),
        (b"\x00\x00\x00\x14ftypqt  \x00\x00\x02\x00", "video", "mov,mp4,m4a,3gp,3g2,mj2", True),
        (b"\x00\x00\x00\x18ftypM4A \x00\x00\x00\x00", "audio", "mov,mp4,m4a,3gp,3g2,mj2", True),
        (b"\x1a\x45\xdf\xa3\x9f\x42\x86\x81\x01", "video", "matroska,webm", False),
        (b"ID3\x03\x00\x00\x00\x00\x00\x10", "audio", "mp3", False),
        (b"RIFF\x24\x00\x00\x00WAVEfmt ", "audio", "wav", False),
        (b"OggS\x00\x02\x00\x00\x00\x00\x00\x00", "audio", "ogg", False),
    ]
    for payload, media_type, expected_demuxer, expect_drefs in cases:
        recorded_cmds.clear()
        validation.verify_media_bytes(payload, declared_media_type=media_type)
        cmd = recorded_cmds[0]
        assert "-f" in cmd
        assert cmd[cmd.index("-f") + 1] == expected_demuxer
        if expect_drefs:
            assert "-enable_drefs" in cmd
            assert cmd[cmd.index("-enable_drefs") + 1] == "0"
        else:
            assert "-enable_drefs" not in cmd

    # Non-zero FFprobe exit code
    mp4_stub = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00"
    monkeypatch.setattr(
        validation.subprocess,
        "run",
        lambda *_a, **_kw: subprocess.CompletedProcess(args=["ffprobe"], returncode=1, stdout="", stderr="bad"),
    )
    with pytest.raises(AppError) as nonzero_exc:
        validation.verify_media_bytes(mp4_stub, declared_media_type="video")
    assert nonzero_exc.value.code == "UPLOAD_VERIFICATION_FAILED"

    # Malformed JSON output from FFprobe
    monkeypatch.setattr(
        validation.subprocess,
        "run",
        lambda *_a, **_kw: subprocess.CompletedProcess(args=["ffprobe"], returncode=0, stdout="{not-json", stderr=""),
    )
    with pytest.raises(AppError) as json_exc:
        validation.verify_media_bytes(mp4_stub, declared_media_type="video")
    assert json_exc.value.code == "UPLOAD_VERIFICATION_FAILED"

    # Zero duration rejected
    def _zero_duration(*_args, **_kwargs):
        return subprocess.CompletedProcess(
            args=["ffprobe"],
            returncode=0,
            stdout=json.dumps({
                "format": {"duration": "0"},
                "streams": [{"codec_type": "video", "codec_name": "h264"}],
            }),
            stderr="",
        )

    monkeypatch.setattr(validation.subprocess, "run", _zero_duration)
    with pytest.raises(AppError) as dur_exc:
        validation.verify_media_bytes(mp4_stub, declared_media_type="video")
    assert "duration" in dur_exc.value.message.lower()

    # FFprobe timeout
    def _timeout_run(*_args, **_kwargs):
        raise subprocess.TimeoutExpired(cmd="ffprobe", timeout=12)

    monkeypatch.setattr(validation.subprocess, "run", _timeout_run)
    with pytest.raises(AppError) as timeout_exc:
        validation.verify_media_bytes(mp4_stub, declared_media_type="video")
    assert "timed out" in timeout_exc.value.message.lower()


def test_temp_directory_always_cleaned_on_failure(monkeypatch: pytest.MonkeyPatch):
    created_dirs: list[Path] = []
    real_mkdtemp = tempfile.mkdtemp

    def _tracking_mkdtemp(*args, **kwargs):
        d = real_mkdtemp(*args, **kwargs)
        created_dirs.append(Path(d))
        return d

    monkeypatch.setattr(validation.tempfile, "mkdtemp", _tracking_mkdtemp)

    with pytest.raises(AppError):
        validation.verify_media_bytes(b"\x89PNG\r\n\x1a\nbad-image", declared_media_type="image")

    assert len(created_dirs) == 1
    assert not created_dirs[0].exists()
