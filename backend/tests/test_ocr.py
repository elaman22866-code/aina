import json

import httpx
import pytest

from app.config import get_settings
from app.services.ocr import LANGUAGE_HINTS, OcrUnavailable, recognize_text

VISION_RESPONSE = {
    "responses": [
        {
            "fullTextAnnotation": {
                "text": "Состав: сахар, E330\n",
                "pages": [{"blocks": [{"confidence": 0.9}, {"confidence": 0.8}]}],
            }
        }
    ]
}


@pytest.fixture
def vision_key(monkeypatch):
    monkeypatch.setattr(get_settings(), "google_vision_api_key", "test-key")


async def test_recognize_text_sends_document_detection_with_kazakh_hint(vision_key):
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["key"] = request.url.params["key"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json=VISION_RESPONSE)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await recognize_text(b"\xff\xd8jpeg", client)

    assert result.text == "Состав: сахар, E330"
    assert result.confidence == 0.85
    assert seen["key"] == "test-key"
    req = seen["body"]["requests"][0]
    assert req["features"] == [{"type": "DOCUMENT_TEXT_DETECTION"}]
    assert req["imageContext"]["languageHints"] == LANGUAGE_HINTS


async def test_missing_key_is_reported(monkeypatch):
    monkeypatch.setattr(get_settings(), "google_vision_api_key", "")
    with pytest.raises(OcrUnavailable):
        await recognize_text(b"x")


async def test_vision_error_is_reported(vision_key):
    transport = httpx.MockTransport(lambda r: httpx.Response(200, json={"responses": [{"error": {"code": 3}}]}))
    async with httpx.AsyncClient(transport=transport) as client:
        with pytest.raises(OcrUnavailable):
            await recognize_text(b"x", client)
