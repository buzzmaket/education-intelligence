"""
Process uploaded files: extract text, chunk, embed, store.
Supports: PDF, DOCX, XLSX, MP3/WAV/M4A (Whisper), JPG/PNG (Claude Vision).
"""
import io
import pdfplumber
from docx import Document as DocxDocument
from openpyxl import load_workbook
from database import supabase
from services.embeddings import chunk_and_embed
from services.transcription import transcribe_bytes
from services.vision import extract_image_text


async def process(doc_id: str, file_bytes: bytes, ext: str, project_id: str):
    try:
        supabase.table("documents").update({"processing_status": "processing"}).eq("id", doc_id).execute()
        text = await _extract(file_bytes, ext)
        supabase.table("documents").update({"content": text, "processing_status": "ready"}).eq("id", doc_id).execute()
        await chunk_and_embed(doc_id, project_id, text)
    except Exception as e:
        supabase.table("documents").update({"processing_status": "error", "processing_error": str(e)}).eq("id", doc_id).execute()
        raise


async def _extract(file_bytes: bytes, ext: str) -> str:
    if ext == "pdf":
        return _extract_pdf(file_bytes)
    if ext in ("doc", "docx"):
        return _extract_docx(file_bytes)
    if ext in ("xls", "xlsx"):
        return _extract_excel(file_bytes)
    if ext in ("mp3", "wav", "m4a", "ogg"):
        return await transcribe_bytes(file_bytes, ext)
    if ext in ("jpg", "jpeg", "png", "webp"):
        return await extract_image_text(file_bytes)
    if ext in ("txt", "md"):
        return file_bytes.decode("utf-8", errors="replace")
    raise ValueError(f"Unsupported file type: .{ext}")


def _extract_pdf(file_bytes: bytes) -> str:
    parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                parts.append(text)
    return "\n\n".join(parts)


def _extract_docx(file_bytes: bytes) -> str:
    doc = DocxDocument(io.BytesIO(file_bytes))
    return "\n".join(p.text for p in doc.paragraphs if p.text.strip())


def _extract_excel(file_bytes: bytes) -> str:
    wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    rows = []
    for sheet in wb.worksheets:
        rows.append(f"## {sheet.title}")
        for row in sheet.iter_rows(values_only=True):
            cells = [str(c) if c is not None else "" for c in row]
            if any(cells):
                rows.append("\t".join(cells))
    return "\n".join(rows)
