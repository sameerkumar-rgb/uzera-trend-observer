"""Document ingestion pipeline: load, chunk, embed, store in Supabase pgvector."""

import os
from langchain_community.document_loaders import TextLoader, DirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings
from langchain_postgres import PGVector
from backend.config import (
    OPENAI_API_KEY, EMBEDDING_MODEL, CHUNK_SIZE, CHUNK_OVERLAP,
    SUPABASE_URL, SUPABASE_SERVICE_KEY, KNOWLEDGE_DIR,
)


def _get_connection_string() -> str:
    db_url = os.getenv("SUPABASE_DB_URL", "")
    if db_url:
        return db_url
    raise RuntimeError(
        "SUPABASE_DB_URL must be set for pgvector. "
        "Format: postgresql://postgres.[project]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres"
    )


def get_embeddings():
    return OpenAIEmbeddings(
        model=EMBEDDING_MODEL,
        openai_api_key=OPENAI_API_KEY,
    )


def get_vectorstore(embeddings=None):
    if embeddings is None:
        embeddings = get_embeddings()
    return PGVector(
        embeddings=embeddings,
        collection_name="uzera_knowledge",
        connection=_get_connection_string(),
        use_jsonb=True,
    )


def ingest(source_path: str | None = None, *, clean: bool = True):
    """Ingest documents into pgvector.

    Args:
        source_path: Directory or file to ingest. Defaults to KNOWLEDGE_DIR.
        clean: If True (default), deletes existing collection before re-indexing.
               Set to False for incremental/additive ingestion.
    """
    source = source_path or KNOWLEDGE_DIR
    if not os.path.exists(source):
        raise FileNotFoundError(f"Knowledge directory not found: {source}")

    if os.path.isdir(source):
        loader = DirectoryLoader(source, glob="**/*.txt", loader_cls=TextLoader)
    else:
        loader = TextLoader(source)

    documents = loader.load()

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
    )
    chunks = splitter.split_documents(documents)

    embeddings = get_embeddings()
    vectorstore = PGVector.from_documents(
        documents=chunks,
        embedding=embeddings,
        collection_name="uzera_knowledge",
        connection=_get_connection_string(),
        use_jsonb=True,
        pre_delete_collection=clean,
    )

    return len(chunks)
