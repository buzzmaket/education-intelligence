from fastapi import APIRouter
from database import supabase

router = APIRouter()


@router.get("/")
def search(project_id: str, q: str):
    if not q or len(q.strip()) < 2:
        return {"tasks": [], "documents": [], "insights": []}

    like = f"%{q}%"

    tasks = (
        supabase.table("tasks")
        .select("id, title, status, phase")
        .eq("project_id", project_id)
        .ilike("title", like)
        .limit(8)
        .execute()
        .data
    )

    docs = (
        supabase.table("documents")
        .select("id, title, source_type, processing_status")
        .eq("project_id", project_id)
        .ilike("title", like)
        .limit(8)
        .execute()
        .data
    )

    insights = (
        supabase.table("insights")
        .select("id, question")
        .eq("project_id", project_id)
        .ilike("question", like)
        .limit(4)
        .execute()
        .data
    )

    return {"tasks": tasks, "documents": docs, "insights": insights}
