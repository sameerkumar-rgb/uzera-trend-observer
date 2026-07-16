import os

from fastapi import FastAPI, Request, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles

import backend.config as config
import backend.database as database
from backend.routers import communities, state, external, rag

# Project root for static files — use CWD as fallback for --reload compatibility
_file_based_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_ROOT = _file_based_root if os.path.isfile(os.path.join(_file_based_root, "index.html")) else os.getcwd()

# Admin API key for protected endpoints (set via ADMIN_API_KEY env var)
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")

app = FastAPI(title="Uzera Trend Observer API", version="1.0.0")

# CORS: allow all origins for public API, but do NOT allow credentials with wildcard
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(communities.router)
app.include_router(state.router)
app.include_router(external.router)
app.include_router(rag.router)


def _require_admin(api_key: str | None):
    """Verify the admin API key for protected endpoints."""
    if not ADMIN_API_KEY:
        raise HTTPException(status_code=503, detail="ADMIN_API_KEY not configured on server")
    if api_key != ADMIN_API_KEY:
        raise HTTPException(status_code=403, detail="Invalid or missing API key")


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "uzera-trend-observer",
    }


# --- Runtime config endpoint (protected — requires ADMIN_API_KEY) ---

class ConfigUpdate(BaseModel):
    supabase_url: str = ""
    supabase_service_key: str = ""
    supabase_anon_key: str = ""
    supabase_db_url: str = ""
    openai_api_key: str = ""


@app.post("/api/config")
async def update_config(body: ConfigUpdate, x_api_key: str | None = Header(None)):
    _require_admin(x_api_key)
    updated = []

    if body.supabase_url:
        config.SUPABASE_URL = body.supabase_url
        os.environ["SUPABASE_URL"] = body.supabase_url
        updated.append("SUPABASE_URL")

    if body.supabase_service_key:
        config.SUPABASE_SERVICE_KEY = body.supabase_service_key
        os.environ["SUPABASE_SERVICE_KEY"] = body.supabase_service_key
        updated.append("SUPABASE_SERVICE_KEY")

    if body.supabase_anon_key:
        config.SUPABASE_ANON_KEY = body.supabase_anon_key
        os.environ["SUPABASE_ANON_KEY"] = body.supabase_anon_key
        updated.append("SUPABASE_ANON_KEY")

    if body.supabase_db_url:
        os.environ["SUPABASE_DB_URL"] = body.supabase_db_url
        updated.append("SUPABASE_DB_URL")

    if body.openai_api_key:
        config.OPENAI_API_KEY = body.openai_api_key
        os.environ["OPENAI_API_KEY"] = body.openai_api_key
        updated.append("OPENAI_API_KEY")

    # Reset Supabase client so it reconnects with new credentials
    if body.supabase_url or body.supabase_service_key:
        database._client = None

    return {"status": "ok", "updated": updated}


@app.get("/api/config/status")
async def config_status():
    return {
        "supabase_url": bool(config.SUPABASE_URL),
        "supabase_service_key": bool(config.SUPABASE_SERVICE_KEY),
        "supabase_anon_key": bool(config.SUPABASE_ANON_KEY),
        "supabase_db_url": bool(os.environ.get("SUPABASE_DB_URL")),
        "openai_api_key": bool(config.OPENAI_API_KEY),
    }


@app.post("/api/seed")
async def seed_database(x_api_key: str | None = Header(None)):
    _require_admin(x_api_key)
    try:
        from backend.seed import seed
        seed()
        return {"status": "ok", "message": "Seeded 47 communities + 4 KPIs"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/schema")
async def run_schema(x_api_key: str | None = Header(None)):
    """Execute the schema.sql against the Supabase database."""
    _require_admin(x_api_key)
    try:
        db = database.get_supabase()
        schema_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "schema.sql"
        )
        with open(schema_path, "r") as f:
            sql = f.read()

        # Execute each statement separately
        statements = [s.strip() for s in sql.split(";") if s.strip() and not s.strip().startswith("--")]
        executed = 0
        errors = []
        for stmt in statements:
            try:
                db.postgrest.session.headers.update({"Content-Type": "application/json"})
                db.rpc("exec_sql", {"query": stmt + ";"}).execute()
                executed += 1
            except Exception as e:
                errors.append(f"{stmt[:50]}...: {str(e)[:100]}")

        if errors:
            return {
                "status": "partial",
                "message": f"Executed {executed}/{len(statements)} statements",
                "errors": errors,
                "hint": "Run schema.sql directly in Supabase SQL Editor for best results"
            }
        return {"status": "ok", "message": f"Executed {executed} statements"}
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"{str(e)} — Hint: Copy schema.sql content and run it in Supabase SQL Editor instead",
        )


# --- Static file serving (for local dev) ---

@app.get("/", include_in_schema=False)
async def serve_index():
    return FileResponse(os.path.join(PROJECT_ROOT, "index.html"))


@app.get("/index.html", include_in_schema=False)
async def serve_index_html():
    return FileResponse(os.path.join(PROJECT_ROOT, "index.html"))


@app.get("/styles.css", include_in_schema=False)
async def serve_css():
    return FileResponse(os.path.join(PROJECT_ROOT, "styles.css"), media_type="text/css")


@app.get("/app.js", include_in_schema=False)
async def serve_js():
    return FileResponse(os.path.join(PROJECT_ROOT, "app.js"), media_type="application/javascript")
