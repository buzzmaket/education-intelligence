"""Whisper transcription via OpenAI API."""
import io
from openai import AsyncOpenAI
from config import settings

_client = AsyncOpenAI(api_key=settings.openai_api_key)


async def transcribe_bytes(file_bytes: bytes, ext: str) -> str:
    audio_file = io.BytesIO(file_bytes)
    audio_file.name = f"audio.{ext}"
    transcript = await _client.audio.transcriptions.create(
        model="whisper-1",
        file=audio_file,
        language="he",
        response_format="text",
    )
    return transcript
