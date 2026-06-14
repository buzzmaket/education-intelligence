from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel
from typing import Optional
from database import supabase
from services import gov_data, web_scraper

router = APIRouter()


class ProjectCreate(BaseModel):
    name: str
    municipality: str
    municipality_type: Optional[str] = "city"
    website_url: Optional[str] = None
    mayor_name: Optional[str] = None
    education_director: Optional[str] = None
    education_director_phone: Optional[str] = None
    education_director_email: Optional[str] = None
    population: Optional[int] = None
    education_budget: Optional[int] = None
    notes: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    municipality: Optional[str] = None
    municipality_type: Optional[str] = None
    website_url: Optional[str] = None
    status: Optional[str] = None
    current_phase: Optional[int] = None
    mayor_name: Optional[str] = None
    education_director: Optional[str] = None
    education_director_phone: Optional[str] = None
    education_director_email: Optional[str] = None
    population: Optional[int] = None
    education_budget: Optional[int] = None
    notes: Optional[str] = None


@router.get("/")
def list_projects():
    return supabase.table("projects").select("*").execute().data


@router.post("/")
def create_project(body: ProjectCreate, background_tasks: BackgroundTasks):
    project = supabase.table("projects").insert(body.model_dump(exclude_none=True)).execute().data[0]
    if body.municipality:
        background_tasks.add_task(gov_data.fetch_all, project["id"], body.municipality)
        background_tasks.add_task(web_scraper.research_municipality, project["id"], body.municipality)
    return project


@router.get("/{project_id}")
def get_project(project_id: str):
    res = supabase.table("projects").select("*, municipality_kpis(*), team_members(*)").eq("id", project_id).single().execute()
    if not res.data:
        raise HTTPException(404, "Project not found")
    return res.data


@router.patch("/{project_id}")
def update_project(project_id: str, body: ProjectUpdate):
    data = body.model_dump(exclude_none=True)
    if not data:
        raise HTTPException(400, "No fields to update")
    return supabase.table("projects").update(data).eq("id", project_id).execute().data[0]
