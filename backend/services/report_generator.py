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
    project = supabase.table("projects").select("*, municipality_kpis(*)").eq("id", project_id).single().execute().data

    doc_summaries = "\n\n".join(
        f"### {d['title']} ({d['source_type']})\n{(d['content'] or '')[:1500]}"
        for d in docs
    )
    kpi_text = str(kpis[0]) if kpis else "טרם הוזנו"

    mu_type_map = {"city": "עיר", "local_council": "מועצה מקומית", "regional_council": "מועצה אזורית"}
    profile_lines = [f"רשות מקומית: {project['municipality']} ({mu_type_map.get(project.get('municipality_type',''), '')})"]
    if project.get("mayor_name"):
        profile_lines.append(f"ראש הרשות: {project['mayor_name']}")
    if project.get("education_director"):
        profile_lines.append(f"מנהל/ת אגף חינוך: {project['education_director']}")
    if project.get("population"):
        profile_lines.append(f"אוכלוסייה: {project['population']:,}")
    profile_text = "\n".join(profile_lines)

    prompt = f"""
אתה מנתח חינוכי מומחה. צור דוח מקצועי ומפורט בעברית עבור שלב {phase} ({PHASE_NAMES.get(phase, '')}) של הפרויקט.
{profile_text}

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
    """Generate PDF using fpdf2 (pure Python, no system deps)."""
    try:
        from fpdf import FPDF
    except ImportError:
        raise RuntimeError("fpdf2 not installed. Run: pip install fpdf2")

    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)

    # Title
    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 12, title.encode("latin-1", "replace").decode("latin-1"), ln=True)
    pdf.ln(4)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(150, 150, 150)
    pdf.cell(0, 6, "BuzzMarket x CPR", ln=True)
    pdf.set_text_color(0, 0, 0)
    pdf.ln(6)

    # Body – strip markdown markers, write line by line
    import re
    for line in content_md.splitlines():
        line = line.strip()
        if not line:
            pdf.ln(3)
            continue
        if line.startswith("### "):
            pdf.set_font("Helvetica", "B", 12)
            line = line[4:]
        elif line.startswith("## "):
            pdf.set_font("Helvetica", "B", 14)
            line = line[3:]
        elif line.startswith("# "):
            pdf.set_font("Helvetica", "B", 16)
            line = line[2:]
        else:
            pdf.set_font("Helvetica", "", 11)
        safe = line.encode("latin-1", "replace").decode("latin-1")
        pdf.multi_cell(0, 7, safe)

    return pdf.output()


def _md_to_html(md: str) -> str:
    import re
    md = re.sub(r"^### (.+)$", r"<h3>\1</h3>", md, flags=re.MULTILINE)
    md = re.sub(r"^## (.+)$",  r"<h2>\1</h2>", md, flags=re.MULTILINE)
    md = re.sub(r"^# (.+)$",   r"<h1>\1</h1>", md, flags=re.MULTILINE)
    md = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", md)
    md = re.sub(r"^- (.+)$", r"<li>\1</li>", md, flags=re.MULTILINE)
    md = md.replace("\n", "<br>")
    return md
