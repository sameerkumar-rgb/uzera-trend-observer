# Uzera Content Discovery RAG

A Retrieval-Augmented Generation system built specifically for Uzera's content discovery and launch strategy. Ask natural language questions about communities, trends, predictions, and posting strategy.

## Architecture

```
knowledge/              ChromaDB
  communities.txt  →  ┌──────────┐     ┌────────────┐
  trends.txt       →  │ Chunking │ ──→ │ Embeddings │ ──→ Vector Store
  predictions.txt  →  └──────────┘     └────────────┘        ↓
  strategy.txt     →                                    Similarity Search
                                                             ↓
User Question ──→ Embedding ──→ Top-K Chunks ──→ GPT-4o-mini ──→ Answer
```

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env
# Add your OpenAI API key to .env
```

## Usage

### Interactive mode (auto-ingests on first run)
```bash
python app.py
```

### Example questions
- "Which communities should I post to about MCP integration?"
- "What are the hottest trends this week?"
- "Give me a launch day checklist"
- "What content should I post on Reddit tier 1 communities?"
- "Which trends are predicted to explode in 2-4 weeks?"
- "What's the best time to post on Hacker News?"
- "What topics should I avoid posting about?"

### Manual commands
```bash
python ingest.py                    # Re-ingest knowledge base
python ingest.py path/to/docs/     # Ingest additional documents
python query.py "your question"    # Single question mode
```

## Knowledge Base

The `knowledge/` directory contains structured data from the Customer Discovery Tracker:

| File | Contents |
|------|----------|
| `communities.txt` | 50+ communities across Reddit, Dev.to, HN, Discord, Slack, etc. |
| `trends.txt` | Daily trends, weekly digest, monthly report with heat scores |
| `predictions.txt` | 6 predicted trends with confidence levels and timing |
| `strategy.txt` | Posting rules, launch schedule, UTM templates, content ideas |

## Adding Knowledge

Drop `.txt` or `.pdf` files into `knowledge/` and run `python ingest.py` or type `reindex` in the interactive app.
