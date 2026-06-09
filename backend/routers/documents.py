from fastapi import APIRouter, UploadFile, File, Form, BackgroundTasks, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from database import supabase
from services import file_processor

router = APIRouter()


class DocumentCreate(BaseModel):
    project_id: str
    title: str
    content: str
    source_type: str
    tags: Optional[List[str]] = []
    phase: Optional[int] = None


@router.get("/{project_id}")
def list_documents(project_id: str, source_type: Optional[str] = None, phase: Optional[int] = None):
    q = supabase.table("documents").select("*").eq("project_id", project_id)
    if source_type:
        q = q.eq("source_type", source_type)
    if phase:
        q = q.eq("phase", phase)
    return q.order("created_at", desc=True).execute().data


@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    project_id: str = Form(...),
    title: str = Form(...),
    source_type: str = Form(...),
    phase: Optional[int] = Form(None),
    tags: Optional[str] = Form(""),
    file: UploadFile = File(...),
):
    file_bytes = await file.read()
    ext = file.filename.split(".")[-1].lower()

    storage_path = f"{project_id}/{file.filename}"
    supabase.storage.from_("raw-files").upload(storage_path, file_bytes, {"content-type": file.content_type})
    file_url = supabase.storage.from_("raw-files").get_public_url(storage_path)

    tag_list = [t.strip() for t in tags.split(",") if t.strip()] if tags else []

    doc = supabase.table("documents").insert({
        "project_id": project_id,
        "title": title,
        "source_type": source_type,
        "phase": phase,
        "tags": tag_list,
        "original_file_url": file_url,
        "processing_status": "pending",
    }).execute().data[0]

    background_tasks.add_task(file_processor.process, doc["id"], file_bytes, ext, project_id)
    return {"id": doc["id"], "status": "pending"}


@router.post("/text")
def create_text_document(body: DocumentCreate):
    doc = supabase.table("documents").insert({
        **body.model_dump(exclude_none=True),
        "processing_status": "ready",
    }).execute().data[0]
    return doc


@router.get("/detail/{doc_id}")
def get_document(doc_id: str):
    res = supabase.table("documents").select("*, document_annotations(*)").eq("id", doc_id).single().execute()
    if not res.data:
        raise HTTPException(404, "Document not found")
    return res.data


@router.delete("/{doc_id}")
def delete_document(doc_id: str):
    supabase.table("documents").delete().eq("id", doc_id).execute()
    return {"deleted": doc_id}
