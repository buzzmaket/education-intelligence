from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from database import supabase
from services import report_generator
import io

router = APIRouter()


class ReportRequest(BaseModel):
    project_id: str
    phase: int
    title: str = ""


@router.post("/generate")
async def generate_report(body: ReportRequest):
    report = await report_generator.generate(body.project_id, body.phase, body.title)
    return report


@router.get("/{project_id}")
def list_reports(project_id: str):
    return supabase.table("documents").select("*").eq("project_id", project_id).eq("source_type", "upload").ilike("tags", "%report%").order("created_at", desc=True).execute().data


@router.get("/{doc_id}/export-pdf")
async def export_pdf(doc_id: str):
    doc = supabase.table("documents").select("title, content").eq("id", doc_id).single().execute().data
    if not doc:
        raise HTTPException(404, "Document not found")
    pdf_bytes = report_generator.to_pdf(doc["title"], doc["content"])
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="report.pdf"'},
    )
