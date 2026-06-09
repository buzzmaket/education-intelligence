from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel
from services import gov_data, web_scraper

router = APIRouter()


class GovDataRequest(BaseModel):
    project_id: str
    municipality: str


class ScrapeRequest(BaseModel):
    project_id: str
    url: str


class WebResearchRequest(BaseModel):
    project_id: str
    municipality: str


@router.post("/fetch-gov-data")
async def fetch_gov_data(body: GovDataRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(gov_data.fetch_all, body.project_id, body.municipality)
    return {"status": "fetching", "municipality": body.municipality}


@router.post("/scrape-website")
async def scrape_website(body: ScrapeRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(web_scraper.scrape_site, body.project_id, body.url)
    return {"status": "scraping", "url": body.url}


@router.post("/search-web")
async def search_web(body: WebResearchRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(web_scraper.research_municipality, body.project_id, body.municipality)
    return {"status": "searching", "municipality": body.municipality}
