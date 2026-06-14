from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import settings
from routers import projects, documents, insights, integrations, tasks, reports, search

app = FastAPI(title="Education Intelligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router,      prefix="/projects",      tags=["projects"])
app.include_router(documents.router,     prefix="/documents",     tags=["documents"])
app.include_router(insights.router,      prefix="/insights",      tags=["insights"])
app.include_router(integrations.router,  prefix="/integrations",  tags=["integrations"])
app.include_router(tasks.router,         prefix="/tasks",         tags=["tasks"])
app.include_router(reports.router,       prefix="/reports",       tags=["reports"])
app.include_router(search.router,        prefix="/search",         tags=["search"])


@app.get("/health")
def health():
    return {"status": "ok"}
