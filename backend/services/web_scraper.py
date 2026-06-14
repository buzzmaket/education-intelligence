"""Municipality web research: DuckDuckGo broad search + targeted site scrape."""
import asyncio
import httpx
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse
from database import supabase

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; BuzzMarket-EduIntelligence/1.0)"}
MAX_PAGES = 20
EDUCATION_KEYWORDS = ["חינוך", "בית ספר", "גן", "תלמיד", "תקציב", "בגרות", "גיל הרך"]


# ── Single-site crawl ──────────────────────────────────────────────

async def scrape_site(project_id: str, base_url: str):
    """Crawl a specific domain and save education-relevant pages."""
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
                        "title": (soup.title.string if soup.title else url)[:200],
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


# ── Broad internet research ────────────────────────────────────────

def _build_queries(municipality: str) -> list[str]:
    return [
        f"מערכת חינוך {municipality}",
        f"בתי ספר {municipality} בגרות ציונים",
        f"אגף חינוך {municipality} תכנית",
        f"{municipality} תלמידים גני ילדים נתונים",
        f"חינוך מיוחד {municipality}",
        f"{municipality} השכלה תרבות נוער",
    ]


def _extract_text(html: str, max_chars: int = 12000) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header"]):
        tag.decompose()
    return soup.get_text(separator="\n", strip=True)[:max_chars]


async def _scrape_url(client: httpx.AsyncClient, url: str) -> str | None:
    try:
        r = await client.get(url, timeout=10)
        ct = r.headers.get("content-type", "")
        if "text/html" not in ct:
            return None
        return _extract_text(r.text)
    except Exception:
        return None


async def research_municipality(project_id: str, municipality: str):
    """Search DuckDuckGo for all education info about the municipality."""
    try:
        from duckduckgo_search import DDGS
    except ImportError:
        return

    queries = _build_queries(municipality)
    docs_saved = 0
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(headers=HEADERS, follow_redirects=True, timeout=15) as client:
        for query in queries:
            try:
                # DuckDuckGo search (synchronous library – run in thread)
                loop = asyncio.get_event_loop()
                results = await loop.run_in_executor(
                    None,
                    lambda q=query: list(DDGS().text(q, region="il-he", max_results=5)),
                )
            except Exception:
                continue

            for hit in results:
                url = hit.get("href", "")
                title = hit.get("title", query)[:200]
                snippet = hit.get("body", "")

                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)

                # Try to get full page content; fall back to snippet
                full_text = await _scrape_url(client, url)
                content = full_text if full_text and len(full_text) > 300 else f"{title}\n{url}\n\n{snippet}"

                if not content.strip():
                    continue

                try:
                    supabase.table("documents").insert({
                        "project_id": project_id,
                        "title": title,
                        "content": content,
                        "source_type": "web_scrape",
                        "processing_status": "ready",
                        "metadata": {"url": url, "query": query},
                    }).execute()
                    docs_saved += 1
                except Exception:
                    continue

    return {"saved": docs_saved, "municipality": municipality}
