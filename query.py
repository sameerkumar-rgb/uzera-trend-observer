"""RAG query engine: retrieve relevant chunks and generate answers."""

from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_community.vectorstores import Chroma
import config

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


def get_vectorstore():
    embeddings = OpenAIEmbeddings(
        model=config.EMBEDDING_MODEL,
        openai_api_key=config.OPENAI_API_KEY,
    )
    return Chroma(
        persist_directory=config.CHROMA_PERSIST_DIR,
        embedding_function=embeddings,
        collection_name=config.COLLECTION_NAME,
    )


def ask(question: str) -> dict:
    vectorstore = get_vectorstore()
    docs = vectorstore.similarity_search(question, k=config.TOP_K)

    context = "\n\n".join(doc.page_content for doc in docs)
    prompt = PROMPT_TEMPLATE.format(context=context, question=question)

    llm = ChatOpenAI(
        model=config.LLM_MODEL,
        openai_api_key=config.OPENAI_API_KEY,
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


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python query.py 'your question here'")
        sys.exit(1)

    result = ask(sys.argv[1])
    print(f"\nAnswer: {result['answer']}\n")
    print("Sources:")
    for i, src in enumerate(result["sources"], 1):
        print(f"  {i}. {src['content']}...")
        print(f"     Metadata: {src['metadata']}")
