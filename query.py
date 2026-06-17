"""RAG query engine: retrieve relevant chunks and generate answers."""

from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_community.vectorstores import Chroma
from langchain.chains.retrieval_qa.base import RetrievalQA
from langchain_core.prompts import PromptTemplate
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


def get_qa_chain():
    vectorstore = get_vectorstore()
    retriever = vectorstore.as_retriever(search_kwargs={"k": config.TOP_K})

    llm = ChatOpenAI(
        model=config.LLM_MODEL,
        openai_api_key=config.OPENAI_API_KEY,
        temperature=0,
    )

    prompt = PromptTemplate(
        template=PROMPT_TEMPLATE,
        input_variables=["context", "question"],
    )

    return RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        chain_type_kwargs={"prompt": prompt},
        return_source_documents=True,
    )


def ask(question: str) -> dict:
    chain = get_qa_chain()
    result = chain.invoke({"query": question})
    return {
        "answer": result["result"],
        "sources": [
            {
                "content": doc.page_content[:200],
                "metadata": doc.metadata,
            }
            for doc in result.get("source_documents", [])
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
