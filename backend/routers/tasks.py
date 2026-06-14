from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import supabase

router = APIRouter()

PHASE_NAMES = {1: "אבחון ומיפוי", 2: "סקר ונתונים", 3: "ניתוח נתונים", 4: "המלצות ויישום"}


class TaskCreate(BaseModel):
    project_id: str
    title: str
    description: Optional[str] = None
    assigned_to: Optional[str] = None
    due_date: Optional[str] = None
    phase: Optional[int] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    assigned_to: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[str] = None
    phase: Optional[int] = None


class CommentCreate(BaseModel):
    project_id: str
    author_name: str
    content: str
    user_id: Optional[str] = None


# ── Task CRUD ──────────────────────────────────────────────────────

@router.get("/{project_id}")
def list_tasks(project_id: str, phase: Optional[int] = None, status: Optional[str] = None):
    q = supabase.table("tasks").select("*, team_members(id, name, role)").eq("project_id", project_id)
    if phase:
        q = q.eq("phase", phase)
    if status:
        q = q.eq("status", status)
    return q.order("due_date").execute().data


@router.post("/")
def create_task(body: TaskCreate):
    return supabase.table("tasks").insert(body.model_dump(exclude_none=True)).execute().data[0]


@router.delete("/comments/{comment_id}")
def delete_comment(comment_id: str):
    supabase.table("task_comments").delete().eq("id", comment_id).execute()
    return {"deleted": comment_id}


@router.patch("/{task_id}")
def update_task(task_id: str, body: TaskUpdate):
    return supabase.table("tasks").update(body.model_dump(exclude_none=True)).eq("id", task_id).execute().data[0]


@router.delete("/{task_id}")
def delete_task(task_id: str):
    supabase.table("tasks").delete().eq("id", task_id).execute()
    return {"deleted": task_id}


# ── Task Comments ──────────────────────────────────────────────────

@router.get("/{task_id}/comments")
def list_comments(task_id: str):
    return supabase.table("task_comments").select("*").eq("task_id", task_id).order("created_at").execute().data


@router.post("/{task_id}/comments")
def add_comment(task_id: str, body: CommentCreate):
    return supabase.table("task_comments").insert({
        "task_id": task_id,
        "project_id": body.project_id,
        "author_name": body.author_name,
        "content": body.content,
        "user_id": body.user_id,
    }).execute().data[0]


# ── Task Documents ─────────────────────────────────────────────────

@router.get("/{task_id}/documents")
def list_task_documents(task_id: str):
    return supabase.table("documents").select("id, title, source_type, processing_status, created_at").eq("task_id", task_id).execute().data


@router.post("/{task_id}/documents/{doc_id}")
def attach_document(task_id: str, doc_id: str):
    supabase.table("documents").update({"task_id": task_id}).eq("id", doc_id).execute()
    return {"attached": doc_id}


@router.delete("/{task_id}/documents/{doc_id}")
def detach_document(task_id: str, doc_id: str):
    supabase.table("documents").update({"task_id": None}).eq("id", doc_id).execute()
    return {"detached": doc_id}
