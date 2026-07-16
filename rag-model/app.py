"""Uzera Content Discovery RAG — interactive Q&A over launch strategy data."""

import os
import sys
from ingest import ingest
from query import ask
import config


def main():
    print("=" * 55)
    print("  Uzera Content Discovery RAG")
    print("  Ask questions about communities, trends & strategy")
    print("=" * 55)

    if not config.OPENAI_API_KEY:
        print("\nError: Set OPENAI_API_KEY in your .env file")
        print("Copy .env.example to .env and add your key")
        sys.exit(1)

    # Auto-ingest knowledge base if not already done
    if not os.path.exists(config.CHROMA_PERSIST_DIR):
        print("\nFirst run — ingesting knowledge base...")
        ingest(config.KNOWLEDGE_DIR)
        print()

    print("Example questions:")
    print('  "Which communities should I post to about MCP?"')
    print('  "What are the hottest trends right now?"')
    print('  "Give me a launch day plan for Hacker News"')
    print('  "What content should I post on LinkedIn?"')
    print('  "Which trends are predicted to rise?"')
    print()
    print("Type 'quit' to exit, 'reindex' to re-ingest knowledge.\n")

    while True:
        question = input("Q: ").strip()
        if not question or question.lower() in ("quit", "exit", "q"):
            print("Goodbye!")
            break

        if question.lower() == "reindex":
            print("Re-ingesting knowledge base...")
            ingest(config.KNOWLEDGE_DIR)
            print("Done!\n")
            continue

        try:
            result = ask(question)
            print(f"\nA: {result['answer']}")
            if result["sources"]:
                print(f"\n  [{len(result['sources'])} source(s) used]")
            print()
        except Exception as e:
            print(f"\nError: {e}\n")


if __name__ == "__main__":
    main()
