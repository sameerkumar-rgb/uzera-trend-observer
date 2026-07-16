from fastapi import APIRouter, HTTPException
from backend.database import get_supabase

router = APIRouter(prefix="/api/communities", tags=["communities"])


@router.get("")
async def get_communities():
    db = get_supabase()
    result = db.table("communities").select("*").order("score", desc=True).execute()
    return result.data


@router.get("/{community_id}")
async def get_community(community_id: str):
    db = get_supabase()
    result = db.table("communities").select("*").eq("id", community_id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Community not found")
    return result.data[0]
