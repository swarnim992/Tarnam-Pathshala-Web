import base64
import binascii
import re

import httpx

from app.core.config import get_settings


class TextExtractionError(Exception):
    pass


def extract_text_from_image(image_data_url: str) -> str:
    settings = get_settings()
    api_key = settings.ocr_ai_api_key or settings.quiz_ai_api_key
    if not api_key:
        raise TextExtractionError("Text extraction is not configured. Set OCR_AI_API_KEY on the backend.")

    match = re.fullmatch(r"data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)", image_data_url)
    if not match:
        raise TextExtractionError("Upload a valid JPEG, PNG, or WebP image.")
    try:
        image_bytes = base64.b64decode(match.group(2), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise TextExtractionError("The selected image is invalid.") from exc
    if not image_bytes or len(image_bytes) > 8_000_000:
        raise TextExtractionError("The cropped image must be smaller than 8 MB.")

    content_type = f"image/{match.group(1)}"
    response = None
    try:
        response = httpx.post(
            f"{(settings.ocr_ai_base_url or settings.quiz_ai_base_url).rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": settings.ocr_ai_model or settings.quiz_ai_model,
                "temperature": 0,
                "max_tokens": settings.ocr_ai_max_tokens,
                "messages": [
                    {"role": "system", "content": "Transcribe all visible printed text exactly as written. Support Hindi (Devanagari) and English, preserve paragraph breaks, punctuation, and numbers. Do not translate, summarize, correct, infer, or add commentary. Return only the transcription. If no text is readable, return an empty string."},
                    {"role": "user", "content": [
                        {"type": "text", "text": "Transcribe the text in this cropped textbook image."},
                        {"type": "image_url", "image_url": {"url": f"data:{content_type};base64,{match.group(2)}"}},
                    ]},
                ],
            }, timeout=60,
        )
        response.raise_for_status()
        text = response.json()["choices"][0]["message"]["content"]
        if not isinstance(text, str):
            raise ValueError("Model response was not text")
        return text.strip()
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise TextExtractionError("Text extraction failed. Check the OCR model configuration and try again.") from exc
