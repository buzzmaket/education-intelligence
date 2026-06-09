from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import supabase
from services import rag

router = APIRouter()


class AskRequest(BaseModel):
    project_id: str
    question: str
    user_id: Optional[str] = None


@router.post("/ask")
async def ask(body: AskRequest):
    result = await rag.ask(body.project_id, body.question, body.user_id)
    return result


@router.get("/{project_id}")
def list_insights(project_id: str):
    return supabase.table("insights").select("*").eq("project_id", project_id).order("created_at", desc=True).execute().data


@router.delete("/{insight_id}")
def delete_insight(insight_id: str):
    supabase.table("insights").delete().eq("id", insight_id).execute()
    return {"deleted": insight_id}
