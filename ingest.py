"""Document ingestion pipeline: load, chunk, embed, and store documents."""

import os
import sys
from langchain_community.document_loaders import TextLoader, PyPDFLoader, DirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings
from langchain_community.vectorstores import Chroma
import config


def get_loader(path: str):
    if os.path.isdir(path):
        return DirectoryLoader(path, glob="**/*.txt", loader_cls=TextLoader)
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        return PyPDFLoader(path)
    return TextLoader(path)


def ingest(source_path: str):
    print(f"Loading documents from: {source_path}")
    loader = get_loader(source_path)
    documents = loader.load()
    print(f"Loaded {len(documents)} document(s)")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=config.CHUNK_SIZE,
        chunk_overlap=config.CHUNK_OVERLAP,
    )
    chunks = splitter.split_documents(documents)
    print(f"Split into {len(chunks)} chunks")

    embeddings = OpenAIEmbeddings(
        model=config.EMBEDDING_MODEL,
        openai_api_key=config.OPENAI_API_KEY,
    )

    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory=config.CHROMA_PERSIST_DIR,
        collection_name=config.COLLECTION_NAME,
    )
    print(f"Stored {len(chunks)} chunks in ChromaDB at {config.CHROMA_PERSIST_DIR}")
    return vectorstore


if __name__ == "__main__":
    source = sys.argv[1] if len(sys.argv) > 1 else config.KNOWLEDGE_DIR
    if not os.path.exists(source):
        print(f"Path not found: {source}")
        sys.exit(1)
    ingest(source)
