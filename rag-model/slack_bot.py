"""Slack bot for the Uzera Content Discovery RAG.

Setup:
1. Create a Slack app at https://api.slack.com/apps
2. Enable Socket Mode and Event Subscriptions
3. Subscribe to: message.channels, message.im, app_mention
4. Add bot scopes: chat:write, app_mentions:read, channels:history, im:history
5. Add SLACK_BOT_TOKEN and SLACK_APP_TOKEN to your .env file
6. Run: python slack_bot.py

Usage in Slack:
  @UzeraRAG Which communities should I post to about MCP?
  @UzeraRAG What are the hottest trends?
"""

import os

try:
    from slack_bolt import App
    from slack_bolt.adapter.socket_mode import SocketModeHandler
except ImportError:
    print("Install slack-bolt: pip install slack-bolt")
    exit(1)

from dotenv import load_dotenv
load_dotenv()

SLACK_BOT_TOKEN = os.getenv("SLACK_BOT_TOKEN")
SLACK_APP_TOKEN = os.getenv("SLACK_APP_TOKEN")

if not SLACK_BOT_TOKEN or not SLACK_APP_TOKEN:
    print("Error: Set SLACK_BOT_TOKEN and SLACK_APP_TOKEN in your .env file")
    exit(1)

app = App(token=SLACK_BOT_TOKEN)


@app.event("app_mention")
def handle_mention(event, say):
    text = event.get("text", "")
    # Remove the bot mention from the text
    question = text.split(">", 1)[-1].strip() if ">" in text else text.strip()
    if not question:
        say("Ask me anything about communities, trends, or launch strategy!")
        return

    try:
        from query import ask
        result = ask(question)
        answer = result["answer"]
        sources_count = len(result.get("sources", []))
        say(f"{answer}\n\n_[{sources_count} source(s) used]_")
    except Exception as e:
        say(f"Error: {e}")


@app.event("message")
def handle_dm(event, say):
    # Only respond to DMs (not channel messages without mention)
    if event.get("channel_type") != "im":
        return
    question = event.get("text", "").strip()
    if not question:
        return

    try:
        from query import ask
        result = ask(question)
        say(result["answer"])
    except Exception as e:
        say(f"Error: {e}")


if __name__ == "__main__":
    print("Uzera RAG Slack Bot starting...")
    handler = SocketModeHandler(app, SLACK_APP_TOKEN)
    handler.start()
