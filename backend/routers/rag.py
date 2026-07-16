import asyncio
import os

from fastapi import APIRouter, HTTPException
from backend.models import AskRequest
from backend.config import OPENAI_API_KEY, KNOWLEDGE_DIR, EMBEDDING_MODEL, LLM_MODEL

router = APIRouter(prefix="/api", tags=["rag"])


@router.post("/ask")
async def ask_question(body: AskRequest):
    if not body.question.strip():
        raise HTTPException(status_code=400, detail="No question provided")

    if not OPENAI_API_KEY:
        raise HTTPException(status_code=500, detail="OPENAI_API_KEY not configured")

    try:
        from backend.rag.query import ask
        # Run sync LangChain call in a thread to avoid blocking the event loop
        result = await asyncio.to_thread(ask, body.question.strip())
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/ingest")
async def ingest_knowledge():
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=500, detail="OPENAI_API_KEY not configured")

    try:
        from backend.rag.ingest import ingest
        count = await asyncio.to_thread(ingest, KNOWLEDGE_DIR)
        return {"status": "ok", "message": f"Indexed {count} chunks into pgvector"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rag/status")
async def rag_status():
    has_key = bool(OPENAI_API_KEY)
    knowledge_files = []
    if os.path.exists(KNOWLEDGE_DIR):
        knowledge_files = [f for f in os.listdir(KNOWLEDGE_DIR) if f.endswith(".txt")]

    doc_count = 0
    try:
        from backend.rag.ingest import get_vectorstore
        vs = get_vectorstore()
        result = vs.similarity_search("test", k=1)
        doc_count = -1  # Indicates collection exists but count unknown
    except Exception:
        pass

    return {
        "api_key_set": has_key,
        "knowledge_files": knowledge_files,
        "doc_count": doc_count,
        "model": LLM_MODEL,
        "embedding_model": EMBEDDING_MODEL,
    }
