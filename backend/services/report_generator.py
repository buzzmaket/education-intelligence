"""Generate phase summary reports via Claude, export to PDF via WeasyPrint."""
import anthropic
from database import supabase
from config import settings

_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

PHASE_NAMES = {
    1: "אבחון ומיפוי",
    2: "סקר ונתונים",
    3: "דוח סיכום מתכלל",
    4: "יעוץ שיווקי ושיתוף ציבור",
}


async def generate(project_id: str, phase: int, title: str = "") -> dict:
    docs = supabase.table("documents").select("title, content, source_type").eq("project_id", project_id).eq("phase", phase).eq("processing_status", "ready").execute().data
    kpis = supabase.table("municipality_kpis").select("*").eq("project_id", project_id).execute().data
    project = supabase.table("projects").select("name, municipality").eq("id", project_id).single().execute().data

    doc_summaries = "\n\n".join(
        f"### {d['title']} ({d['source_type']})\n{(d['content'] or '')[:1500]}"
        for d in docs
    )
    kpi_text = str(kpis[0]) if kpis else "טרם הוזנו"

    prompt = f"""
אתה מנתח חינוכי מומחה. צור דוח מקצועי ומפורט בעברית עבור שלב {phase} ({PHASE_NAMES.get(phase, '')}) של הפרויקט.
רשות מקומית: {project['municipality']}

**נתוני KPI:**
{kpi_text}

**מסמכים שנאספו בשלב זה:**
{doc_summaries}

**הנחיות לדוח:**
- פתח עם תקציר מנהלים (3-5 משפטים)
- סכם את הממצאים המרכזיים
- הצג ניתוח חוזקות ואתגרים
- המלץ על צעדים לשלב הבא
- סיים עם טבלת נקודות מפתח
- כתוב בסגנון מקצועי, ברור ומכובד
"""

    msg = await _client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=4096,
        messages=[{"role": "user", "content": prompt}],
    )
    content = msg.content[0].text
    doc_title = title or f"דוח שלב {phase} – {PHASE_NAMES.get(phase, '')} – {project['municipality']}"

    saved = supabase.table("documents").insert({
        "project_id": project_id,
        "title": doc_title,
        "content": content,
        "source_type": "upload",
        "phase": phase,
        "tags": ["report", f"phase-{phase}"],
        "processing_status": "ready",
    }).execute().data[0]

    return {"id": saved["id"], "title": doc_title, "content": content}


def to_pdf(title: str, content_md: str) -> bytes:
    from weasyprint import HTML
    html = f"""
    <!DOCTYPE html>
    <html dir="rtl" lang="he">
    <head>
      <meta charset="UTF-8">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Heebo:wght@400;700&display=swap');
        body {{ font-family: 'Heebo', Arial, sans-serif; direction: rtl; margin: 40px; color: #1a1a1a; }}
        h1 {{ color: #1e3a5f; border-bottom: 2px solid #1e3a5f; padding-bottom: 8px; }}
        h2 {{ color: #2c5282; margin-top: 28px; }}
        h3 {{ color: #2b6cb0; }}
        table {{ width: 100%; border-collapse: collapse; margin: 16px 0; }}
        th, td {{ border: 1px solid #cbd5e0; padding: 8px 12px; text-align: right; }}
        th {{ background: #ebf8ff; font-weight: 700; }}
        .header {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; }}
        .logo {{ font-size: 12px; color: #718096; }}
      </style>
    </head>
    <body>
      <div class="header">
        <h1>{title}</h1>
        <div class="logo">BuzzMarket × CPR</div>
      </div>
      <div>{_md_to_html(content_md)}</div>
    </body>
    </html>
    """
    return HTML(string=html).write_pdf()


def _md_to_html(md: str) -> str:
    import re
    md = re.sub(r"^### (.+)$", r"<h3>\1</h3>", md, flags=re.MULTILINE)
    md = re.sub(r"^## (.+)$",  r"<h2>\1</h2>", md, flags=re.MULTILINE)
    md = re.sub(r"^# (.+)$",   r"<h1>\1</h1>", md, flags=re.MULTILINE)
    md = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", md)
    md = re.sub(r"^- (.+)$", r"<li>\1</li>", md, flags=re.MULTILINE)
    md = md.replace("\n", "<br>")
    return md
