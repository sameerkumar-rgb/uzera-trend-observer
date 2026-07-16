"""RAG query engine: retrieve relevant chunks and generate answers via pgvector."""

from langchain_openai import ChatOpenAI
from backend.config import OPENAI_API_KEY, LLM_MODEL, TOP_K
from backend.rag.ingest import get_vectorstore, get_embeddings

PROMPT_TEMPLATE = """You are Uzera's Content Discovery Assistant. You help with launch strategy,
community targeting, trend analysis, and content planning for Uzera — a shared knowledge layer
for AI coding agents.

Use the following context from the knowledge base to answer the question. Be specific — include
community names, platform details, posting angles, heat scores, and timing recommendations
when relevant. If you cannot answer from the context, say so.

Context:
{context}

Question: {question}

Answer:"""


def ask(question: str) -> dict:
    embeddings = get_embeddings()
    vectorstore = get_vectorstore(embeddings)
    docs = vectorstore.similarity_search(question, k=TOP_K)

    context = "\n\n".join(doc.page_content for doc in docs)
    prompt = PROMPT_TEMPLATE.format(context=context, question=question)

    llm = ChatOpenAI(
        model=LLM_MODEL,
        openai_api_key=OPENAI_API_KEY,
        temperature=0,
    )
    response = llm.invoke(prompt)

    return {
        "answer": response.content,
        "sources": [
            {
                "content": doc.page_content[:200],
                "metadata": doc.metadata,
            }
            for doc in docs
        ],
    }
