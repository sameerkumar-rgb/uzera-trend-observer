"""Interactive RAG chatbot — ingest documents and ask questions."""

import os
import sys
from ingest import ingest
from query import ask


def main():
    print("=" * 50)
    print("  RAG Model - Document Q&A")
    print("=" * 50)

    # Check for API key
    from config import OPENAI_API_KEY
    if not OPENAI_API_KEY:
        print("\nError: Set OPENAI_API_KEY in your .env file")
        print("Copy .env.example to .env and add your key")
        sys.exit(1)

    # Ingest documents if a path is provided
    if len(sys.argv) > 1:
        source = sys.argv[1]
        if os.path.exists(source):
            ingest(source)
            print()
        else:
            print(f"Path not found: {source}")
            sys.exit(1)

    # Interactive Q&A loop
    print("Ask questions about your documents (type 'quit' to exit):\n")
    while True:
        question = input("Q: ").strip()
        if not question or question.lower() in ("quit", "exit", "q"):
            print("Goodbye!")
            break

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
