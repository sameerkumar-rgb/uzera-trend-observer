# Uzera Trend Observer

Interactive campaign planning tool for community launch management. A mini Notion/Linear for planning, tracking, and executing launch posts across 47+ developer communities.

Built for **Uzera** — a shared knowledge layer for AI coding agents.

## Features

- **Dashboard** — 47 communities with 6-factor scoring, platform/status/persona filtering, sorting
- **Status Tracking** — 6 states: Not Started → Drafted → Scheduled → Posted → Tracking → Skipped
- **Draft Composer** — Platform-aware character limits, copy to clipboard
- **KPI Tracker** — Demo Bookings, Trial Signups, Content Pieces, LinkedIn Followers
- **RAG Chat** — Ask questions about launch strategy, communities, trends (OpenAI + pgvector)
- **Live Validation** — Real-time data from Reddit, Hacker News, Dev.to, GitHub
- **Charts** — Platform distribution (donut), score histogram, engagement trends, radar
- **Data Export** — CSV, JSON, Markdown checklist
- **Dark/Light Theme** — Persisted, no flash on load
- **Real-time Sync** — Supabase Realtime subscriptions for collaborative use

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Vanilla JS, CSS custom properties, Chart.js, Supabase JS |
| Backend | FastAPI, Pydantic |
| Database | Supabase PostgreSQL + pgvector |
| RAG | LangChain, OpenAI (`gpt-4o-mini`, `text-embedding-3-small`), langchain-postgres |
| Deployment | Vercel (Mangum adapter) |

## Project Structure

```
├── index.html              # App shell
├── styles.css              # All styling (dark/light themes)
├── app.js                  # Frontend logic, StateManager, rendering
├── schema.sql              # Supabase database schema
├── vercel.json             # Vercel deployment config
├── requirements.txt        # Python dependencies
├── .env.example            # Required environment variables
├── api/
│   └── index.py            # Vercel serverless entrypoint (Mangum)
├── backend/
│   ├── main.py             # FastAPI app, CORS, auth, static serving
│   ├── config.py           # Environment config
│   ├── database.py         # Supabase client (thread-safe singleton)
│   ├── models.py           # Pydantic models
│   ├── seed.py             # Seed 47 communities + KPIs
│   ├── rag/
│   │   ├── ingest.py       # Document ingestion → pgvector
│   │   └── query.py        # RAG query engine
│   └── routers/
│       ├── communities.py  # GET /api/communities
│       ├── state.py        # State, drafts, KPIs, preferences
│       ├── external.py     # Reddit, HN, Dev.to, GitHub APIs
│       └── rag.py          # POST /api/ask, /api/ingest
├── knowledge/              # 8 knowledge base files for RAG
└── rag-model/              # Legacy standalone RAG (Flask + ChromaDB, archived)
```

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/sameer-kumar_uzera/uzera-trend-observer.git
cd uzera-trend-observer
pip install -r requirements.txt
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in your Supabase and OpenAI keys
```

### 3. Set up database

Run `schema.sql` in the Supabase SQL Editor, then seed:

```bash
python -m backend.seed
```

### 4. Run locally

```bash
uvicorn backend.main:app --reload
```

Open [http://localhost:8000](http://localhost:8000)

### 5. Ingest knowledge base (for RAG chat)

```bash
curl -X POST http://localhost:8000/api/ingest \
  -H "X-API-Key: your-admin-key"
```

Or use the **Settings → Ingest Knowledge** button in the UI.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Yes | Supabase service role key |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_DB_URL` | For RAG | PostgreSQL connection string (for pgvector) |
| `OPENAI_API_KEY` | For RAG | OpenAI API key |
| `ADMIN_API_KEY` | Yes | Protects `/api/config`, `/api/seed`, `/api/schema` |

## Scoring Formula

Each community gets a score (1–99) based on 6 weighted factors:

```
members     → min(1, log10(members+1) / 10) × 20
tier        → {1: 1.0, 2: 0.7, 3: 0.4}    × 25
platform    → {Reddit: 0.9, Dev.to: 0.85…} × 10
topicRelevance                               × 20
selfPromoTolerance                           × 15
timingBonus                                  × 10
```

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/health` | No | Health check |
| GET | `/api/config/status` | No | Config status (booleans only) |
| POST | `/api/config` | Admin | Update runtime config |
| POST | `/api/seed` | Admin | Seed communities + KPIs |
| POST | `/api/schema` | Admin | Execute schema.sql |
| GET | `/api/communities` | No | List all communities |
| GET | `/api/state` | No | Get user state |
| PUT | `/api/state/{id}/status` | No | Update community status |
| POST | `/api/ask` | No | RAG query |
| POST | `/api/ingest` | No | Re-index knowledge base |
| GET | `/api/external/reddit` | No | Live Reddit search |
| GET | `/api/external/hackernews` | No | Live HN search |
| GET | `/api/external/devto` | No | Live Dev.to search |
| GET | `/api/external/github` | No | Live GitHub search |

## Deployment

### Vercel

The project deploys to Vercel via `vercel.json` and the Mangum adapter in `api/index.py`. Set all environment variables in the Vercel dashboard.

## License

Private — Uzera internal tool.
