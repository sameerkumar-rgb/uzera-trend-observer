# Uzera Content Discovery RAG

A full-stack RAG system for Uzera's content discovery and launch strategy. Ask natural language questions about communities, trends, predictions, competitors, and posting strategy.

## Features

- **Web UI** — Chat interface + live API validation dashboard
- **Chat Widget** — Embeddable widget for the Customer Discovery Tracker
- **Live Validation** — Real-time search across Reddit, HN, Dev.to, GitHub
- **Discord Bot** — `!ask`, `!trends`, `!validate` commands
- **Slack Bot** — @mention or DM to query the knowledge base
- **CLI** — Terminal-based interactive Q&A

## Architecture

```
knowledge/ (8 files)        Flask Web Server (:5000)
  communities.txt      →   ┌──────────────────────────┐
  trends.txt           →   │  /api/ask    → RAG Query  │ ← Web UI
  predictions.txt      →   │  /api/ingest → Re-index   │ ← Chat Widget
  strategy.txt         →   │  /api/validate/* → Live   │ ← Discord Bot
  market-data.txt      →   │  /api/status → Health     │ ← Slack Bot
  competitor-landscape  →   └──────────────────────────┘
  mcp-ecosystem.txt    →        ↓              ↓
  agent-sprawl-gov.txt →   ChromaDB        OpenAI API
                          (vectors)    (embeddings + LLM)
```

## Quick Start

```bash
pip install -r requirements.txt
cp .env.example .env        # Add your OpenAI API key
python server.py            # Web UI at http://localhost:5000
```

## Usage

### Web UI
```bash
python server.py            # Opens at http://localhost:5000
```
Two tabs: **Ask RAG** (chat) and **Live Validation** (real-time API search).

### CLI
```bash
python app.py               # Interactive terminal chat
python query.py "question"  # Single question
```

### Embed in Customer Discovery Tracker
Already connected! Start the server, then open the Customer Discovery dashboard.
A chat bubble appears in the bottom-right corner.

### Discord Bot
```bash
pip install discord.py
python discord_bot.py       # Requires DISCORD_TOKEN in .env
```
Commands: `!ask <question>`, `!trends`, `!validate <topic>`

### Slack Bot
```bash
pip install slack-bolt
python slack_bot.py         # Requires SLACK_BOT_TOKEN + SLACK_APP_TOKEN in .env
```
Usage: @mention the bot or DM it directly.

## Deploy

### Docker
```bash
docker build -t uzera-rag .
docker run -p 5000:5000 --env-file .env uzera-rag
```

### Railway / Render
Push to GitHub, connect the repo, set `OPENAI_API_KEY` env var. Uses `Procfile`.

## Knowledge Base

| File | Contents |
|------|----------|
| `communities.txt` | 50+ communities, X/Twitter PMF accounts, posting angles |
| `trends.txt` | 8 daily trends, weekly digest, monthly report |
| `predictions.txt` | 6 predicted trends with confidence and timing |
| `strategy.txt` | Posting rules, launch schedule, UTM templates |
| `market-data.txt` | $10.8B market, 95% adoption, tool market share |
| `competitor-landscape.txt` | Competitors, positioning, content angles |
| `mcp-ecosystem.txt` | 97M SDK downloads, context file limitations |
| `agent-sprawl-governance.txt` | Gartner data, 150K agents/enterprise by 2028 |

Add `.txt` or `.pdf` files to `knowledge/`, then click **Re-index** in the web UI.
