from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import supabase

router = APIRouter()


class ProjectCreate(BaseModel):
    name: str
    municipality: str
    website_url: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    municipality: Optional[str] = None
    website_url: Optional[str] = None
    status: Optional[str] = None
    current_phase: Optional[int] = None


@router.get("/")
def list_projects():
    res = supabase.table("projects").select("*").execute()
    return res.data


@router.post("/")
def create_project(body: ProjectCreate):
    res = supabase.table("projects").insert(body.model_dump(exclude_none=True)).execute()
    return res.data[0]


@router.get("/{project_id}")
def get_project(project_id: str):
    res = supabase.table("projects").select("*, municipality_kpis(*), team_members(*)").eq("id", project_id).single().execute()
    if not res.data:
        raise HTTPException(404, "Project not found")
    return res.data


@router.patch("/{project_id}")
def update_project(project_id: str, body: ProjectUpdate):
    res = supabase.table("projects").update(body.model_dump(exclude_none=True)).eq("id", project_id).execute()
    return res.data[0]
