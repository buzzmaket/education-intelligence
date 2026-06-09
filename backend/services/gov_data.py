"""Fetch education data from data.gov.il and CBS."""
import httpx
import json
from database import supabase

HEADERS = {"User-Agent": "BuzzMarket-EduIntelligence/1.0 (info@buzzmarket.co.il)"}
GOV_BASE = "https://data.gov.il/api/3/action"


async def fetch_all(project_id: str, municipality: str):
    async with httpx.AsyncClient(headers=HEADERS, timeout=30) as client:
        await _fetch_gov_packages(client, project_id, municipality)


async def _fetch_gov_packages(client: httpx.AsyncClient, project_id: str, municipality: str):
    try:
        r = await client.get(
            f"{GOV_BASE}/package_search",
            params={"q": f"חינוך {municipality}", "rows": 20},
        )
        if r.status_code != 200:
            return
        data = r.json()
        results = data.get("result", {}).get("results", [])
        supabase.table("data_cache").insert({
            "project_id": project_id,
            "source": "data.gov.il",
            "endpoint": f"package_search?q=חינוך+{municipality}",
            "raw_data": {"results": results},
        }).execute()

        for pkg in results[:5]:
            for resource in pkg.get("resources", [])[:2]:
                rid = resource.get("id")
                if rid:
                    await _fetch_resource(client, project_id, municipality, rid)
    except Exception:
        pass


async def _fetch_resource(client: httpx.AsyncClient, project_id: str, municipality: str, resource_id: str):
    try:
        r = await client.get(
            f"{GOV_BASE}/datastore_search",
            params={"resource_id": resource_id, "q": municipality, "limit": 100},
        )
        if r.status_code != 200:
            return
        data = r.json().get("result", {})
        records = data.get("records", [])
        if records:
            supabase.table("data_cache").insert({
                "project_id": project_id,
                "source": "data.gov.il",
                "endpoint": f"datastore_search?resource_id={resource_id}",
                "raw_data": {"records": records},
            }).execute()
            text = json.dumps(records, ensure_ascii=False, indent=2)
            supabase.table("documents").insert({
                "project_id": project_id,
                "title": f"נתוני data.gov.il – {resource_id[:8]}",
                "content": text,
                "source_type": "api_data",
                "processing_status": "ready",
            }).execute()
    except Exception:
        pass
