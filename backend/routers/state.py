from fastapi import APIRouter
from backend.database import get_supabase
from backend.models import StatusUpdate, NotesUpdate, AngleUpdate, DraftUpdate, KPIUpdate, PreferencesUpdate

router = APIRouter(prefix="/api", tags=["state"])

USER_ID = "shared"


# --- State (statuses, notes, angles) ---

@router.get("/state")
async def get_state():
    db = get_supabase()
    result = db.table("user_state").select("*").eq("user_id", USER_ID).execute()
    state = {}
    for row in result.data:
        state[row["community_id"]] = {
            "status": row["status"],
            "notes": row["notes"],
            "custom_angle": row["custom_angle"],
        }
    return state


@router.put("/state/{community_id}/status")
async def update_status(community_id: str, body: StatusUpdate):
    db = get_supabase()
    db.table("user_state").upsert({
        "user_id": USER_ID,
        "community_id": community_id,
        "status": body.status,
    }, on_conflict="user_id,community_id").execute()
    return {"ok": True}


@router.put("/state/{community_id}/notes")
async def update_notes(community_id: str, body: NotesUpdate):
    db = get_supabase()
    db.table("user_state").upsert({
        "user_id": USER_ID,
        "community_id": community_id,
        "notes": body.notes,
    }, on_conflict="user_id,community_id").execute()
    return {"ok": True}


@router.put("/state/{community_id}/angle")
async def update_angle(community_id: str, body: AngleUpdate):
    db = get_supabase()
    db.table("user_state").upsert({
        "user_id": USER_ID,
        "community_id": community_id,
        "custom_angle": body.angle,
    }, on_conflict="user_id,community_id").execute()
    return {"ok": True}


@router.delete("/state/{community_id}/angle")
async def reset_angle(community_id: str):
    db = get_supabase()
    db.table("user_state").update({
        "custom_angle": None,
    }).eq("user_id", USER_ID).eq("community_id", community_id).execute()
    return {"ok": True}


@router.post("/state/reset")
async def reset_state():
    db = get_supabase()
    db.table("user_state").delete().eq("user_id", USER_ID).execute()
    db.table("drafts").delete().eq("user_id", USER_ID).execute()
    db.table("kpis").delete().eq("user_id", USER_ID).execute()
    return {"ok": True}


# --- Drafts ---

@router.get("/drafts")
async def get_drafts():
    db = get_supabase()
    result = db.table("drafts").select("*").eq("user_id", USER_ID).execute()
    drafts = {}
    for row in result.data:
        drafts[row["community_id"]] = {
            "title": row["title"],
            "body": row["body"],
        }
    return drafts


@router.put("/drafts/{community_id}")
async def update_draft(community_id: str, body: DraftUpdate):
    db = get_supabase()
    db.table("drafts").upsert({
        "user_id": USER_ID,
        "community_id": community_id,
        "title": body.title,
        "body": body.body,
    }, on_conflict="user_id,community_id").execute()
    return {"ok": True}


@router.delete("/drafts/{community_id}")
async def delete_draft(community_id: str):
    db = get_supabase()
    db.table("drafts").delete().eq("user_id", USER_ID).eq("community_id", community_id).execute()
    return {"ok": True}


# --- KPIs ---

@router.get("/kpis")
async def get_kpis():
    db = get_supabase()
    result = db.table("kpis").select("*").eq("user_id", USER_ID).execute()
    kpis = {}
    for row in result.data:
        kpis[row["metric_key"]] = {
            "value": row["value"],
            "target": row["target"],
        }
    return kpis


@router.put("/kpis/{metric_key}")
async def update_kpi(metric_key: str, body: KPIUpdate):
    db = get_supabase()
    db.table("kpis").upsert({
        "user_id": USER_ID,
        "metric_key": metric_key,
        "value": body.value,
    }, on_conflict="user_id,metric_key").execute()
    return {"ok": True}


# --- Preferences ---

@router.get("/preferences")
async def get_preferences():
    db = get_supabase()
    result = db.table("user_preferences").select("*").eq("user_id", USER_ID).execute()
    if result.data:
        return result.data[0]
    return {"theme": "dark", "sort_by": "score", "active_personas": [], "status_filter": "all"}


@router.put("/preferences")
async def update_preferences(body: PreferencesUpdate):
    db = get_supabase()
    db.table("user_preferences").upsert({
        "user_id": USER_ID,
        "theme": body.theme,
        "sort_by": body.sort_by,
        "active_personas": body.active_personas,
        "status_filter": body.status_filter,
    }, on_conflict="user_id").execute()
    return {"ok": True}
