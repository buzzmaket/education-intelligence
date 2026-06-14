"""
Fetch Israeli education data from data.gov.il (Ministry of Education / ראמ"ה).
Auto-triggered when a project is created with a municipality.
"""
import httpx
import json
import logging
from database import supabase

log = logging.getLogger(__name__)

HEADERS = {"User-Agent": "BuzzMarket-EduIntelligence/1.0 (info@buzzmarket.co.il)"}
CKAN_BASE = "https://data.gov.il/api/3/action"

# All known datastore resources filterable by municipality
MOE_RESOURCES = [
    {
        "id": "5548fd63-5868-4053-ad81-98caddc5e232",
        "title": "מוסדות חינוך",
        "filter_field": "שם רשות",
        "formatter": "_format_schools",
        "source_note": "משרד החינוך – מאפייני מוסדות",
    },
    {
        "id": "72e9f439-2b86-44d6-831b-bfbc68c19c4c",
        "title": 'מיצ"ב – הישגים רשותיים',
        "filter_field": "rashut_teur",
        "formatter": "_format_mitzav",
        "source_note": "ראמ\"ה – ציוני מיצ\"ב לכיתות ה ו-ח",
    },
    {
        "id": "9dad1b97-2cc0-486f-b8c7-5883f97fd88d",
        "title": 'מיצ"ב – משתנים רשותיים',
        "filter_field": "rashut_teur",
        "formatter": "_format_mitzav_vars",
        "source_note": "ראמ\"ה – מדדים נרמלים ומשתנים נוספים",
    },
    {
        "id": "b04578f3-2ece-47ce-a457-66a00a9d1eac",
        "title": "תוכניות חינוכיות",
        "filter_field": None,
        "formatter": "_format_programs",
        "source_note": "משרד החינוך – תוכניות לימוד פעילות",
    },
]

SUBJECT_MAP = {
    "E": "אנגלית", "M": "מתמטיקה", "H": "עברית",
    "A": "ערבית", "S": "מדע וטכנולוגיה",
}
GRADE_MAP = {5: "כיתה ה", 8: "כיתה ח"}


async def fetch_all(project_id: str, municipality: str) -> dict:
    """Fetch all available open data for the municipality and save as documents."""
    log.info(f"[gov_data] fetch_all: municipality={municipality!r} project={project_id}")
    saved = 0

    async with httpx.AsyncClient(headers=HEADERS, timeout=30) as client:
        for resource in MOE_RESOURCES:
            try:
                records = await _ckan_fetch(client, resource["id"], resource["filter_field"], municipality)
                log.info(f"[gov_data] {resource['title']}: {len(records)} records")
                if not records:
                    continue
                formatter = globals().get(resource["formatter"], _format_generic)
                content = formatter(records, municipality)
                if not content.strip():
                    continue
                _upsert_document(
                    project_id,
                    f"{resource['title']} – {municipality}",
                    content,
                    {
                        "source": "data.gov.il",
                        "source_note": resource.get("source_note", ""),
                        "resource_id": resource["id"],
                        "municipality": municipality,
                        "row_count": len(records),
                    },
                )
                saved += 1
            except Exception as e:
                log.error(f"[gov_data] {resource['title']} error: {e}")

    log.info(f"[gov_data] Done. saved={saved}")
    return {"saved": saved, "municipality": municipality}


def _upsert_document(project_id: str, title: str, content: str, metadata: dict):
    existing = supabase.table("documents") \
        .select("id") \
        .eq("project_id", project_id) \
        .eq("title", title) \
        .execute().data
    if existing:
        supabase.table("documents").update({
            "content": content,
            "metadata": metadata,
            "processing_status": "ready",
        }).eq("id", existing[0]["id"]).execute()
    else:
        supabase.table("documents").insert({
            "project_id": project_id,
            "title": title,
            "content": content,
            "source_type": "api_data",
            "processing_status": "ready",
            "metadata": metadata,
        }).execute()


async def _ckan_fetch(
    client: httpx.AsyncClient,
    resource_id: str,
    filter_field: str | None,
    municipality: str,
) -> list[dict]:
    if filter_field:
        r = await client.get(f"{CKAN_BASE}/datastore_search", params={
            "resource_id": resource_id,
            "filters": json.dumps({filter_field: municipality}),
            "limit": 500,
        })
    else:
        r = await client.get(f"{CKAN_BASE}/datastore_search", params={
            "resource_id": resource_id,
            "q": municipality,
            "limit": 50,
        })
    if r.status_code != 200:
        return []
    return r.json().get("result", {}).get("records", [])


# ── Formatters ────────────────────────────────────────────────────────

def _format_schools(records: list[dict], municipality: str) -> str:
    latest: dict[str, dict] = {}
    for rec in records:
        key = str(rec.get("סמל מוסד", rec.get("_id")))
        year = rec.get("שנה", 0) or 0
        if key not in latest or year > (latest[key].get("שנה") or 0):
            latest[key] = rec

    schools = [r for r in latest.values()
                if r.get("סוג מסגרת אירגונ", "") not in ("גן ילדים",)
                and r.get("סהכ תלמידים במוסד")]
    kindergartens = [r for r in latest.values()
                     if r.get("סוג מסגרת אירגונ", "") == "גן ילדים"]

    lines = [f"מוסדות חינוך ברשות {municipality} (מקור: משרד החינוך)\n"]
    if schools:
        lines.append("בתי ספר:")
        for rec in sorted(schools, key=lambda r: r.get("שם מוסד", "")):
            name = rec.get("שם מוסד", "").replace('"', "").strip()
            students = rec.get("סהכ תלמידים במוסד", "—")
            supervision = rec.get("פיקוח", "").replace('"', "").strip()
            edu_type = rec.get("סוג חינוך מוסד", "")
            sector = rec.get("מגזר", "")
            year = rec.get("שנה", "")
            lines.append(f"  • {name}: {students} תלמידים | {supervision} | {edu_type} | {sector} ({year})")

    if kindergartens:
        lines.append(f"\nגני ילדים: {len(kindergartens)} גנים")

    total_students = sum(
        int(r.get("סהכ תלמידים במוסד") or 0)
        for r in latest.values()
        if r.get("סהכ תלמידים במוסד")
    )
    if total_students:
        lines.append(f"\nסה\"כ תלמידים בנתונים: {total_students:,}")
    return "\n".join(lines)


def _format_mitzav(records: list[dict], municipality: str) -> str:
    lines = [f"נתוני מיצ\"ב לרשות {municipality} (מקור: ראמ\"ה)\n"]
    for rec in sorted(records, key=lambda r: (r.get("year", 0), r.get("shichva", 0))):
        year = rec.get("year", "?")
        grade = GRADE_MAP.get(rec.get("shichva"), f"שכבה {rec.get('shichva', '?')}")
        subject = SUBJECT_MAP.get(rec.get("subject_id", ""), rec.get("subject_id", "?"))
        score = rec.get("score", "—")
        n_students = rec.get("n_students_tested", "—")
        rank = rec.get("rank")
        rank_str = f" | דירוג ארצי: {float(rank)*100:.1f}%" if rank else ""
        lines.append(f"  • {year} | {grade} | {subject}: ציון {score} ({n_students} נבחנים){rank_str}")
    return "\n".join(lines)


def _format_mitzav_vars(records: list[dict], municipality: str) -> str:
    lines = [f'משתני מיצ"ב לרשות {municipality} (מקור: ראמ"ה)\n']
    by_year: dict = {}
    for rec in records:
        year = rec.get("year", "?")
        if year not in by_year:
            by_year[year] = []
        by_year[year].append(rec)
    for year in sorted(by_year.keys(), reverse=True)[:3]:
        lines.append(f"\nשנת {year}:")
        for rec in by_year[year]:
            grade = GRADE_MAP.get(rec.get("shichva"), f"שכבה {rec.get('shichva', '?')}")
            var_name = rec.get("var_name", rec.get("var_id", "?"))
            value = rec.get("value", "—")
            lines.append(f"  • {grade} | {var_name}: {value}")
    return "\n".join(lines)


def _format_programs(records: list[dict], municipality: str) -> str:
    lines = [f"תוכניות חינוכיות הקשורות ל{municipality}\n"]
    for rec in records:
        name = rec.get("shemTochnit", "—")
        status = rec.get("statusTochnit", "")
        scope = rec.get("tchumMerkazi", "")
        summary = (rec.get("taktsirTochnit") or "")[:300]
        lines.append(f"  • {name} ({status}) | תחום: {scope}")
        if summary:
            lines.append(f"    {summary}")
    return "\n".join(lines)


def _format_generic(records: list[dict], municipality: str) -> str:
    return json.dumps(records[:30], ensure_ascii=False, indent=2)
