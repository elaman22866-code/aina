"""Серверный OCR через Google Cloud Vision.

On-device ML Kit Text Recognition v2 не поддерживает кириллицу, поэтому русские и казахские
составы распознаются здесь. Ключ API хранится только на сервере; фото этикетки не содержит
персональных данных и в Google уходит без идентификатора пользователя.
"""

import base64
import logging
from dataclasses import dataclass

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)

VISION_URL = "https://vision.googleapis.com/v1/images:annotate"
LANGUAGE_HINTS = ["ru", "kk", "en"]


class OcrUnavailable(Exception):
    pass


@dataclass
class OcrResult:
    text: str
    confidence: float | None
    engine: str = "gcv"


def _average_confidence(response: dict) -> float | None:
    pages = response.get("fullTextAnnotation", {}).get("pages", [])
    values = [block["confidence"] for page in pages for block in page.get("blocks", []) if "confidence" in block]
    return round(sum(values) / len(values), 3) if values else None


async def recognize_text(image: bytes, client: httpx.AsyncClient | None = None) -> OcrResult:
    settings = get_settings()
    if not settings.google_vision_api_key:
        raise OcrUnavailable("Серверное распознавание не настроено (SOSTAV_GOOGLE_VISION_API_KEY)")

    payload = {
        "requests": [
            {
                "image": {"content": base64.b64encode(image).decode("ascii")},
                "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                "imageContext": {"languageHints": LANGUAGE_HINTS},
            }
        ]
    }
    owns_client = client is None
    client = client or httpx.AsyncClient(timeout=settings.ocr_timeout_seconds)
    try:
        resp = await client.post(
            VISION_URL,
            params={"key": settings.google_vision_api_key},
            json=payload,
        )
    except httpx.HTTPError as exc:
        log.warning("Cloud Vision недоступен: %s", exc)
        raise OcrUnavailable("Сервис распознавания временно недоступен") from exc
    finally:
        if owns_client:
            await client.aclose()

    if resp.status_code != 200:
        log.warning("Cloud Vision вернул %s: %s", resp.status_code, resp.text[:300])
        raise OcrUnavailable("Сервис распознавания вернул ошибку")

    response = resp.json()["responses"][0]
    if "error" in response:
        log.warning("Cloud Vision: %s", response["error"])
        raise OcrUnavailable("Не удалось распознать изображение")
    text = response.get("fullTextAnnotation", {}).get("text", "")
    return OcrResult(text=text.strip(), confidence=_average_confidence(response))
