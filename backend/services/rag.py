"""
RAG pipeline: embed question → semantic search → Claude answer.
"""
import anthropic
from database import supabase
from services.embeddings import get_embedding
from config import settings

_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

SYSTEM_PROMPT = """אתה מנתח חינוכי מומחה שעוזר לצוות של חברת BuzzMarket לנתח את מערכת החינוך ברשות מקומית.
אתה מקבל קטעי מידע שנאספו מראיונות, סקרים, מסמכים ונתונים רשמיים.
ענה בעברית. היה מדויק, ממוקד, ומצטט מקורות רלוונטיים.
אם המידע אינו מספיק לתשובה מלאה – ציין זאת בפירוש."""


async def ask(project_id: str, question: str, user_id: str | None = None) -> dict:
    q_embedding = await get_embedding(question)

    chunks = supabase.rpc("match_chunks", {
        "query_embedding": q_embedding,
        "p_project_id": project_id,
        "match_count": 12,
        "min_similarity": 0.45,
    }).execute().data

    if not chunks:
        context = "לא נמצא מידע רלוונטי במאגר הפרויקט."
    else:
        context = "\n\n---\n\n".join(c["content"] for c in chunks)

    msg = await _client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=2048,
        system=SYSTEM_PROMPT,
        messages=[{
            "role": "user",
            "content": f"מידע רלוונטי:\n{context}\n\n---\n\nשאלה: {question}",
        }],
    )

    answer = msg.content[0].text
    source_doc_ids = list({c["document_id"] for c in chunks})
    tokens_used = msg.usage.input_tokens + msg.usage.output_tokens

    insight = supabase.table("insights").insert({
        "project_id": project_id,
        "question": question,
        "answer": answer,
        "source_document_ids": source_doc_ids,
        "model_used": "claude-sonnet-4-20250514",
        "tokens_used": tokens_used,
        "created_by": user_id,
    }).execute().data[0]

    return {
        "id": insight["id"],
        "question": question,
        "answer": answer,
        "source_document_ids": source_doc_ids,
        "tokens_used": tokens_used,
    }
