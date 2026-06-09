"""Claude Vision: extract text from images/scans."""
import base64
import anthropic
from config import settings

_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)


async def extract_image_text(file_bytes: bytes) -> str:
    b64 = base64.standard_b64encode(file_bytes).decode("utf-8")
    msg = await _client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=4096,
        messages=[{
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {"type": "base64", "media_type": "image/jpeg", "data": b64},
                },
                {
                    "type": "text",
                    "text": "חלץ את כל הטקסט מהתמונה הזו. שמור על מבנה הטקסט המקורי ככל האפשר.",
                },
            ],
        }],
    )
    return msg.content[0].text
