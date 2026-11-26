from __future__ import annotations

import logging
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)


class MagicHourProvider:
    """Real Magic Hour v1 Image-to-Video API adapter."""

    BASE_URL = "https://api.magichour.ai/v1"

    def _headers(self) -> dict[str, str]:
        if not settings.MAGIC_HOUR_API_KEY:
            raise AppError(
                status_code=503,
                code="VIDEO_PROVIDER_NOT_CONFIGURED",
                message="MAGIC_HOUR_API_KEY is not configured.",
            )
        return {"Authorization": f"Bearer {settings.MAGIC_HOUR_API_KEY}"}

    def upload_image(self, image_bytes: bytes, extension: str = "jpg") -> str:
        ext = extension.lstrip(".").lower()
        if ext not in {"jpg", "jpeg", "png", "webp"}:
            ext = "jpg"
        with httpx.Client(timeout=30) as client:
            r = client.post(
                f"{self.BASE_URL}/files/upload-urls",
                headers=self._headers(),
                json={"items": [{"type": "image", "extension": ext}]},
            )
            if r.status_code >= 400:
                raise AppError(
                    status_code=502,
                    code="MAGIC_HOUR_UPLOAD_FAILED",
                    message=f"Magic Hour upload URL request failed ({r.status_code}).",
                )
            item = r.json()["items"][0]
            upload_url = item["upload_url"]
            file_path = item["file_path"]

            put_resp = client.put(
                upload_url,
                content=image_bytes,
                headers={"Content-Type": f"image/{'jpeg' if ext == 'jpg' else ext}"},
            )
            if put_resp.status_code >= 400:
                raise AppError(
                    status_code=502,
                    code="MAGIC_HOUR_UPLOAD_FAILED",
                    message=f"Magic Hour image upload failed ({put_resp.status_code}).",
                )
            return file_path

    def submit_clip(
        self,
        *,
        image_bytes: bytes,
        extension: str,
        prompt: str,
        name: str,
        duration: float = 5.0,
        resolution: str = "480p",
    ) -> str:
        file_path = self.upload_image(image_bytes, extension)
        with httpx.Client(timeout=30) as client:
            r = client.post(
                f"{self.BASE_URL}/image-to-video",
                headers=self._headers(),
                json={
                    "name": name[:120],
                    "model": "ltx-2.5",
                    "resolution": resolution,
                    "end_seconds": float(duration),
                    "audio": False,
                    "assets": {"image_file_path": file_path},
                    "style": {"prompt": prompt[:500]},
                },
            )
            if r.status_code >= 400:
                raise AppError(
                    status_code=502,
                    code="MAGIC_HOUR_SUBMIT_FAILED",
                    message=f"Magic Hour job submission failed ({r.status_code}): {r.text[:200]}",
                )
            return r.json()["id"]

    def get_status(self, provider_job_id: str) -> dict[str, Any]:
        with httpx.Client(timeout=20) as client:
            r = client.get(
                f"{self.BASE_URL}/video-projects/{provider_job_id}",
                headers=self._headers(),
            )
            if r.status_code >= 400:
                return {"status": "failed", "error": f"HTTP {r.status_code}"}
            data = r.json()
            raw_status = str(data.get("status", "")).lower()
            if raw_status in {"complete", "completed", "succeeded"}:
                downloads = data.get("downloads") or []
                url = downloads[0].get("url") if downloads else data.get("output_url")
                return {"status": "completed", "download_url": url}
            if raw_status in {"error", "failed", "canceled"}:
                return {"status": "failed", "error": data.get("error", {}).get("message") or raw_status}
            return {"status": "processing"}


class ReplicateProvider:
    """Real Replicate v1 Image-to-Video API adapter (Wan / Kling / MiniMax)."""

    BASE_URL = "https://api.replicate.com/v1"

    def _headers(self) -> dict[str, str]:
        if not settings.REPLICATE_API_TOKEN:
            raise AppError(
                status_code=503,
                code="VIDEO_PROVIDER_NOT_CONFIGURED",
                message="REPLICATE_API_TOKEN is not configured.",
            )
        return {"Authorization": f"Bearer {settings.REPLICATE_API_TOKEN}"}

    def submit_clip(
        self,
        *,
        image_url: str,
        prompt: str,
    ) -> str:
        owner, model_name = settings.REPLICATE_I2V_MODEL.split("/", 1)
        with httpx.Client(timeout=30) as client:
            r = client.post(
                f"{self.BASE_URL}/models/{owner}/{model_name}/predictions",
                headers=self._headers(),
                json={
                    "input": {
                        "image": image_url,
                        "prompt": prompt[:500],
                    }
                },
            )
            if r.status_code >= 400:
                raise AppError(
                    status_code=502,
                    code="REPLICATE_SUBMIT_FAILED",
                    message=f"Replicate job submission failed ({r.status_code}): {r.text[:200]}",
                )
            return r.json()["id"]

    def get_status(self, prediction_id: str) -> dict[str, Any]:
        with httpx.Client(timeout=20) as client:
            r = client.get(
                f"{self.BASE_URL}/predictions/{prediction_id}",
                headers=self._headers(),
            )
            if r.status_code >= 400:
                return {"status": "failed", "error": f"HTTP {r.status_code}"}
            data = r.json()
            raw_status = str(data.get("status", "")).lower()
            if raw_status == "succeeded":
                output = data.get("output")
                url = output[0] if isinstance(output, list) and output else output
                return {"status": "completed", "download_url": url}
            if raw_status in {"failed", "canceled"}:
                return {"status": "failed", "error": str(data.get("error") or raw_status)}
            return {"status": "processing"}


magic_hour_provider = MagicHourProvider()
replicate_provider = ReplicateProvider()
