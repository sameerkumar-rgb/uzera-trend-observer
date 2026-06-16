# RAG Model

A Retrieval-Augmented Generation (RAG) system that lets you ingest documents and ask questions about them using natural language.

## Architecture

```
Documents → Chunking → Embeddings → ChromaDB (Vector Store)
                                          ↓
User Question → Embedding → Similarity Search → Top-K Chunks → LLM → Answer
```

## Setup

1. Install dependencies:
```bash
pip install -r requirements.txt
```

2. Configure your API key:
```bash
cp .env.example .env
# Edit .env and add your OpenAI API key
```

## Usage

### Ingest documents
```bash
python ingest.py path/to/document.txt
python ingest.py path/to/document.pdf
python ingest.py path/to/directory/     # ingests all .txt files
```

### Ask questions
```bash
python query.py "What is this document about?"
```

### Interactive mode
```bash
python app.py                          # Q&A on already-ingested docs
python app.py path/to/document.txt     # ingest first, then Q&A
```

## Configuration

Edit `config.py` to customize:
- `EMBEDDING_MODEL` — OpenAI embedding model (default: `text-embedding-3-small`)
- `LLM_MODEL` — Chat model (default: `gpt-4o-mini`)
- `CHUNK_SIZE` — Text chunk size in characters (default: 500)
- `TOP_K` — Number of chunks retrieved per query (default: 5)

## Tech Stack

- **LangChain** — orchestration
- **OpenAI** — embeddings + LLM
- **ChromaDB** — vector storage
- **PyPDF** — PDF parsing
