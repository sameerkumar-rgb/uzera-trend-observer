import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Query

from backend.database import get_supabase

router = APIRouter(prefix="/api/external", tags=["external"])

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
}

CACHE_TTL_MINUTES = 30


async def _get_cached(cache_key: str) -> dict | None:
    try:
        db = get_supabase()
        result = db.table("external_cache").select("data,expires_at").eq("cache_key", cache_key).execute()
        if result.data:
            row = result.data[0]
            if datetime.fromisoformat(row["expires_at"].replace("Z", "+00:00")) > datetime.now(timezone.utc):
                return row["data"]
    except Exception:
        pass
    return None


async def _set_cached(cache_key: str, data: dict):
    try:
        db = get_supabase()
        db.table("external_cache").upsert({
            "cache_key": cache_key,
            "data": data,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=CACHE_TTL_MINUTES)).isoformat(),
        }, on_conflict="cache_key").execute()
    except Exception:
        pass


@router.get("/reddit")
async def get_reddit(sub: str = Query("programming"), q: str = Query("AI coding agent")):
    cache_key = f"reddit:{sub}:{q}"
    cached = await _get_cached(cache_key)
    if cached:
        return cached

    url = f"https://www.reddit.com/r/{quote(sub, safe='')}/search.rss?q={quote(q, safe='')}&sort=hot&t=week&limit=10"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers=HEADERS)
        resp.raise_for_status()

    root = ET.fromstring(resp.text)
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    entries = root.findall("atom:entry", ns)
    results = []
    for entry in entries:
        title = entry.find("atom:title", ns)
        link = entry.find("atom:link", ns)
        author = entry.find("atom:author/atom:name", ns)
        results.append({
            "title": title.text if title is not None else "",
            "score": 0,
            "comments": 0,
            "url": link.get("href", "") if link is not None else "",
            "subreddit": f"r/{sub}",
            "author": author.text if author is not None else "",
        })

    data = {
        "platform": "reddit",
        "query": q,
        "subreddit": sub,
        "post_count": len(results),
        "posts": results[:5],
        "note": "Scores unavailable via RSS feed",
    }
    await _set_cached(cache_key, data)
    return data


@router.get("/hackernews")
async def get_hackernews(q: str = Query("AI coding agent")):
    cache_key = f"hn:{q}"
    cached = await _get_cached(cache_key)
    if cached:
        return cached

    url = f"https://hn.algolia.com/api/v1/search?query={quote(q, safe='')}&tags=story&hitsPerPage=10"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        hits = resp.json().get("hits", [])

    results = []
    for h in hits:
        results.append({
            "title": h.get("title"),
            "points": h.get("points", 0),
            "comments": h.get("num_comments", 0),
            "url": f"https://news.ycombinator.com/item?id={h.get('objectID')}",
        })

    total_points = sum(r["points"] for r in results)
    total_comments = sum(r["comments"] for r in results)
    data = {
        "platform": "hackernews",
        "query": q,
        "story_count": len(results),
        "total_points": total_points,
        "total_comments": total_comments,
        "avg_points": round(total_points / len(results)) if results else 0,
        "stories": results[:5],
    }
    await _set_cached(cache_key, data)
    return data


@router.get("/devto")
async def get_devto(tag: str = Query("ai")):
    cache_key = f"devto:{tag}"
    cached = await _get_cached(cache_key)
    if cached:
        return cached

    url = f"https://dev.to/api/articles?tag={quote(tag, safe='')}&top=7&per_page=10"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers={**HEADERS, "Accept": "application/json"})
        resp.raise_for_status()
        articles = resp.json()

    results = []
    for a in articles:
        results.append({
            "title": a.get("title"),
            "reactions": a.get("public_reactions_count", 0),
            "comments": a.get("comments_count", 0),
            "url": a.get("url"),
        })

    total_reactions = sum(r["reactions"] for r in results)
    total_comments = sum(r["comments"] for r in results)
    data = {
        "platform": "devto",
        "tag": tag,
        "article_count": len(results),
        "total_reactions": total_reactions,
        "total_comments": total_comments,
        "avg_reactions": round(total_reactions / len(results)) if results else 0,
        "articles": results[:5],
    }
    await _set_cached(cache_key, data)
    return data


@router.get("/github")
async def get_github(q: str = Query("AI coding agent")):
    cache_key = f"github:{q}"
    cached = await _get_cached(cache_key)
    if cached:
        return cached

    since = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")
    url = f"https://api.github.com/search/repositories?q={quote(q, safe='')}+created:>{since}&sort=stars&order=desc&per_page=10"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers={"User-Agent": "UzeraRAG/1.0"})
        resp.raise_for_status()
        repos = resp.json().get("items", [])

    results = []
    for r in repos:
        results.append({
            "name": r.get("full_name"),
            "stars": r.get("stargazers_count", 0),
            "forks": r.get("forks_count", 0),
            "description": (r.get("description") or "")[:120],
            "url": r.get("html_url"),
        })

    total_stars = sum(r["stars"] for r in results)
    data = {
        "platform": "github",
        "query": q,
        "repo_count": len(results),
        "total_stars": total_stars,
        "avg_stars": round(total_stars / len(results)) if results else 0,
        "repos": results[:5],
    }
    await _set_cached(cache_key, data)
    return data
