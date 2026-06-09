"""Scrape municipality website + web research via SerpAPI."""
import httpx
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse
from database import supabase
from config import settings

HEADERS = {"User-Agent": "Mozilla/5.0 BuzzMarket-EduIntelligence/1.0"}
MAX_PAGES = 20
EDUCATION_KEYWORDS = ["חינוך", "בית ספר", "גן", "תלמיד", "תקציב", "בגרות", "גיל הרך"]


async def scrape_site(project_id: str, base_url: str):
    visited, queue = set(), [base_url]
    async with httpx.AsyncClient(headers=HEADERS, timeout=20, follow_redirects=True) as client:
        while queue and len(visited) < MAX_PAGES:
            url = queue.pop(0)
            if url in visited:
                continue
            visited.add(url)
            try:
                r = await client.get(url)
                if "text/html" not in r.headers.get("content-type", ""):
                    continue
                soup = BeautifulSoup(r.text, "html.parser")
                text = soup.get_text(separator="\n", strip=True)
                if any(kw in text for kw in EDUCATION_KEYWORDS) and len(text) > 200:
                    supabase.table("documents").insert({
                        "project_id": project_id,
                        "title": soup.title.string if soup.title else url,
                        "content": text[:20000],
                        "source_type": "web_scrape",
                        "processing_status": "ready",
                        "metadata": {"url": url},
                    }).execute()
                base = urlparse(base_url).netloc
                for a in soup.find_all("a", href=True):
                    href = urljoin(url, a["href"])
                    if urlparse(href).netloc == base and href not in visited:
                        queue.append(href)
            except Exception:
                continue


async def research_municipality(project_id: str, municipality: str):
    if not settings.serpapi_key:
        return
    queries = [
        f"מערכת חינוך {municipality} נתונים בגרות",
        f"אגף חינוך {municipality} תקציב תכנית",
        f"בתי ספר {municipality} מצטיינים פרסים",
    ]
    async with httpx.AsyncClient(timeout=20) as client:
        for q in queries:
            try:
                r = await client.get(
                    "https://serpapi.com/search",
                    params={"q": q, "hl": "iw", "gl": "il", "api_key": settings.serpapi_key, "num": 5},
                )
                results = r.json().get("organic_results", [])
                for res in results:
                    snippet = res.get("snippet", "")
                    title = res.get("title", q)
                    link = res.get("link", "")
                    if snippet:
                        supabase.table("documents").insert({
                            "project_id": project_id,
                            "title": title,
                            "content": f"{title}\n{link}\n\n{snippet}",
                            "source_type": "web_scrape",
                            "processing_status": "ready",
                            "metadata": {"url": link, "query": q},
                        }).execute()
            except Exception:
                continue
