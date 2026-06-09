"""
Chunk text into ~500-token pieces, generate OpenAI embeddings, store in document_chunks.
"""
from openai import AsyncOpenAI
from database import supabase
from config import settings

_client = AsyncOpenAI(api_key=settings.openai_api_key)

CHUNK_SIZE = 500
CHUNK_OVERLAP = 50


def _chunk_text(text: str) -> list[str]:
    words = text.split()
    chunks, i = [], 0
    while i < len(words):
        chunk = " ".join(words[i: i + CHUNK_SIZE])
        chunks.append(chunk)
        i += CHUNK_SIZE - CHUNK_OVERLAP
    return chunks


async def get_embedding(text: str) -> list[float]:
    resp = await _client.embeddings.create(
        model="text-embedding-3-small",
        input=text[:8000],
    )
    return resp.data[0].embedding


async def chunk_and_embed(doc_id: str, project_id: str, text: str):
    if not text or not text.strip():
        return
    chunks = _chunk_text(text)
    rows = []
    for idx, chunk in enumerate(chunks):
        embedding = await get_embedding(chunk)
        rows.append({
            "document_id": doc_id,
            "project_id": project_id,
            "chunk_index": idx,
            "content": chunk,
            "embedding": embedding,
        })
    if rows:
        supabase.table("document_chunks").insert(rows).execute()
