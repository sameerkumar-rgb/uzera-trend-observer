"""Flask web server for the Uzera Content Discovery RAG."""

import os
import json
import urllib.request
import urllib.parse
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import config

# Detect Vercel serverless environment
IS_VERCEL = os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME")

web_folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
app = Flask(__name__, static_folder=web_folder, static_url_path="")
CORS(app)


# Auto-ingest on Vercel cold start (filesystem is ephemeral /tmp)
if IS_VERCEL and not os.path.exists(config.CHROMA_PERSIST_DIR) and config.OPENAI_API_KEY:
    try:
        from ingest import ingest
        ingest(config.KNOWLEDGE_DIR)
    except Exception:
        pass


# ===================== RAG ENDPOINTS =====================

@app.route("/")
def index():
    return send_from_directory("web", "index.html")


@app.route("/api/set-key", methods=["POST"])
def set_api_key():
    data = request.get_json()
    key = data.get("key", "").strip()
    if not key:
        return jsonify({"error": "No API key provided"}), 400
    os.environ["OPENAI_API_KEY"] = key
    config.OPENAI_API_KEY = key
    return jsonify({"status": "ok", "message": "API key updated"})


@app.route("/api/ask", methods=["POST"])
def ask_question():
    # Auto-ingest if DB missing (e.g. key was set after cold start)
    if not os.path.exists(config.CHROMA_PERSIST_DIR) and config.OPENAI_API_KEY:
        from ingest import ingest
        ingest(config.KNOWLEDGE_DIR)

    data = request.get_json()
    question = data.get("question", "").strip()
    if not question:
        return jsonify({"error": "No question provided"}), 400

    try:
        from query import ask
        result = ask(question)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/ingest", methods=["POST"])
def ingest_knowledge():
    try:
        from ingest import ingest
        # Remove old DB to re-ingest fresh
        import shutil
        if os.path.exists(config.CHROMA_PERSIST_DIR):
            shutil.rmtree(config.CHROMA_PERSIST_DIR)
        ingest(config.KNOWLEDGE_DIR)
        return jsonify({"status": "ok", "message": "Knowledge base re-indexed"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/status")
def status():
    has_key = bool(config.OPENAI_API_KEY and config.OPENAI_API_KEY != "your-new-key-here")
    has_db = os.path.exists(config.CHROMA_PERSIST_DIR)
    knowledge_files = []
    if os.path.exists(config.KNOWLEDGE_DIR):
        knowledge_files = [f for f in os.listdir(config.KNOWLEDGE_DIR) if f.endswith(".txt")]
    return jsonify({
        "api_key_set": has_key,
        "db_exists": has_db,
        "knowledge_files": knowledge_files,
        "model": config.LLM_MODEL,
        "embedding_model": config.EMBEDDING_MODEL,
    })


# ===================== LIVE API VALIDATION =====================

@app.route("/api/validate/reddit")
def validate_reddit():
    import xml.etree.ElementTree as ET
    query = request.args.get("q", "AI coding agent")
    sub = request.args.get("sub", "programming")
    try:
        url = f"https://www.reddit.com/r/{sub}/search.rss?q={urllib.parse.quote(query)}&sort=hot&t=week&limit=10"
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        })
        with urllib.request.urlopen(req, timeout=10) as resp:
            root = ET.fromstring(resp.read())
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
        return jsonify({
            "platform": "reddit",
            "query": query,
            "subreddit": sub,
            "post_count": len(results),
            "total_score": 0,
            "total_comments": 0,
            "avg_score": 0,
            "posts": results[:5],
            "note": "Scores unavailable via RSS feed — post titles and links are live",
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/validate/hackernews")
def validate_hn():
    query = request.args.get("q", "AI coding agent")
    try:
        url = f"https://hn.algolia.com/api/v1/search?query={urllib.parse.quote(query)}&tags=story&hitsPerPage=10"
        with urllib.request.urlopen(url, timeout=10) as resp:
            data = json.loads(resp.read())
        hits = data.get("hits", [])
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
        return jsonify({
            "platform": "hackernews",
            "query": query,
            "story_count": len(results),
            "total_points": total_points,
            "total_comments": total_comments,
            "avg_points": round(total_points / len(results)) if results else 0,
            "stories": results[:5],
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/validate/devto")
def validate_devto():
    tag = request.args.get("tag", "ai")
    try:
        url = f"https://dev.to/api/articles?tag={urllib.parse.quote(tag)}&top=7&per_page=10"
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept": "application/json",
        })
        with urllib.request.urlopen(req, timeout=10) as resp:
            articles = json.loads(resp.read())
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
        return jsonify({
            "platform": "devto",
            "tag": tag,
            "article_count": len(results),
            "total_reactions": total_reactions,
            "total_comments": total_comments,
            "avg_reactions": round(total_reactions / len(results)) if results else 0,
            "articles": results[:5],
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/validate/github")
def validate_github():
    query = request.args.get("q", "AI coding agent")
    try:
        from datetime import datetime, timedelta
        since = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")
        url = f"https://api.github.com/search/repositories?q={urllib.parse.quote(query)}+created:>{since}&sort=stars&order=desc&per_page=10"
        req = urllib.request.Request(url, headers={"User-Agent": "UzeraRAG/1.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read())
        repos = data.get("items", [])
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
        return jsonify({
            "platform": "github",
            "query": query,
            "repo_count": len(results),
            "total_stars": total_stars,
            "avg_stars": round(total_stars / len(results)) if results else 0,
            "repos": results[:5],
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    print("=" * 55)
    print("  Uzera Content Discovery RAG — Web UI")
    print("  http://localhost:5000")
    print("=" * 55)
    app.run(host="0.0.0.0", port=5000, debug=True)
