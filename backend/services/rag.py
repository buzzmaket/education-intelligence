"""
RAG pipeline: embed question → semantic search → Claude answer.
Municipality context is injected into every prompt.
"""
import anthropic
from database import supabase
from services.embeddings import get_embedding
from config import settings

_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

MUNICIPALITY_TYPES = {
    "city": "עיר",
    "local_council": "מועצה מקומית",
    "regional_council": "מועצה אזורית",
    "other": "רשות מקומית",
}

BASE_SYSTEM = """אתה מנתח חינוכי מומחה שעוזר לצוות של חברת BuzzMarket לנתח את מערכת החינוך ברשות מקומית.
אתה מקבל קטעי מידע שנאספו מראיונות, סקרים, מסמכים ונתונים רשמיים.
ענה בעברית. היה מדויק, ממוקד, ומצטט מקורות רלוונטיים.
אם המידע אינו מספיק לתשובה מלאה – ציין זאת בפירוש."""


def _build_system_prompt(project: dict) -> str:
    mu_type = MUNICIPALITY_TYPES.get(project.get("municipality_type", ""), "רשות מקומית")
    lines = [
        BASE_SYSTEM,
        "",
        "═══ פרטי הרשות ═══",
        f"שם: {project.get('municipality', '')} ({mu_type})",
    ]
    if project.get("mayor_name"):
        lines.append(f"ראש הרשות: {project['mayor_name']}")
    if project.get("education_director"):
        lines.append(f"מנהל/ת אגף חינוך: {project['education_director']}")
    if project.get("population"):
        lines.append(f"אוכלוסייה: {project['population']:,}")
    if project.get("education_budget"):
        budget_m = project["education_budget"] / 1_000_000
        lines.append(f"תקציב חינוך משוער: {budget_m:.1f}M ₪")
    if project.get("notes"):
        lines.append(f"הערות: {project['notes']}")
    lines.append("═══════════════════")
    lines.append("")
    lines.append("השתמש בפרטי הרשות הנ\"ל כהקשר קבוע בכל תשובה.")
    return "\n".join(lines)


async def ask(project_id: str, question: str, user_id: str | None = None) -> dict:
    # Fetch full project profile for context
    project = (
        supabase.table("projects")
        .select("name, municipality, municipality_type, mayor_name, education_director, population, education_budget, notes")
        .eq("id", project_id)
        .single()
        .execute()
        .data
    ) or {}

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

    system_prompt = _build_system_prompt(project)

    msg = await _client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=2048,
        system=system_prompt,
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
