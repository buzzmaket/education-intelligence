from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from database import supabase

router = APIRouter()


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


@router.get("/{project_id}")
def list_tasks(project_id: str, phase: Optional[int] = None, status: Optional[str] = None):
    q = supabase.table("tasks").select("*, team_members(name, role)").eq("project_id", project_id)
    if phase:
        q = q.eq("phase", phase)
    if status:
        q = q.eq("status", status)
    return q.order("due_date").execute().data


@router.post("/")
def create_task(body: TaskCreate):
    return supabase.table("tasks").insert(body.model_dump(exclude_none=True)).execute().data[0]


@router.patch("/{task_id}")
def update_task(task_id: str, body: TaskUpdate):
    return supabase.table("tasks").update(body.model_dump(exclude_none=True)).eq("id", task_id).execute().data[0]


@router.delete("/{task_id}")
def delete_task(task_id: str):
    supabase.table("tasks").delete().eq("id", task_id).execute()
    return {"deleted": task_id}
