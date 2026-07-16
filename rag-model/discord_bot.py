"""Discord bot for the Uzera Content Discovery RAG.

Setup:
1. Create a Discord bot at https://discord.com/developers/applications
2. Add DISCORD_TOKEN to your .env file
3. Invite bot to your server with Message Content intent enabled
4. Run: python discord_bot.py

Commands:
  !ask <question>  — Ask the RAG a question
  !trends          — Show current hot trends
  !validate <topic> — Run live API validation
"""

import os
import json
import urllib.request
import urllib.parse

try:
    import discord
    from discord.ext import commands
except ImportError:
    print("Install discord.py: pip install discord.py")
    exit(1)

from dotenv import load_dotenv
load_dotenv()

DISCORD_TOKEN = os.getenv("DISCORD_TOKEN")
if not DISCORD_TOKEN:
    print("Error: Set DISCORD_TOKEN in your .env file")
    exit(1)

intents = discord.Intents.default()
intents.message_content = True
bot = commands.Bot(command_prefix="!", intents=intents)


@bot.event
async def on_ready():
    print(f"Uzera RAG Bot connected as {bot.user}")


@bot.command(name="ask")
async def ask_command(ctx, *, question: str):
    """Ask the RAG knowledge base a question."""
    async with ctx.typing():
        try:
            from query import ask
            result = ask(question)
            answer = result["answer"]
            # Truncate for Discord's 2000 char limit
            if len(answer) > 1900:
                answer = answer[:1900] + "..."
            sources_count = len(result.get("sources", []))
            await ctx.reply(f"{answer}\n\n*[{sources_count} source(s) used]*")
        except Exception as e:
            await ctx.reply(f"Error: {e}")


@bot.command(name="trends")
async def trends_command(ctx):
    """Show current hot trends from the knowledge base."""
    async with ctx.typing():
        try:
            from query import ask
            result = ask("What are the top 5 hottest trends right now with their heat scores?")
            await ctx.reply(result["answer"][:1900])
        except Exception as e:
            await ctx.reply(f"Error: {e}")


@bot.command(name="validate")
async def validate_command(ctx, *, topic: str = "AI coding agent"):
    """Validate a topic against live APIs."""
    async with ctx.typing():
        try:
            results = []
            # Reddit
            url = f"https://www.reddit.com/r/programming/search.json?q={urllib.parse.quote(topic)}&sort=hot&t=week&limit=5"
            req = urllib.request.Request(url, headers={"User-Agent": "UzeraRAGBot/1.0"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
            posts = data.get("data", {}).get("children", [])
            reddit_score = sum(p["data"].get("score", 0) for p in posts)
            results.append(f"**Reddit**: {len(posts)} posts, {reddit_score} total score")

            # HN
            url = f"https://hn.algolia.com/api/v1/search?query={urllib.parse.quote(topic)}&tags=story&hitsPerPage=5"
            with urllib.request.urlopen(url, timeout=10) as resp:
                data = json.loads(resp.read())
            hits = data.get("hits", [])
            hn_points = sum(h.get("points", 0) for h in hits)
            results.append(f"**Hacker News**: {len(hits)} stories, {hn_points} total points")

            msg = f"**Live validation for: {topic}**\n" + "\n".join(results)
            await ctx.reply(msg)
        except Exception as e:
            await ctx.reply(f"Error: {e}")


if __name__ == "__main__":
    bot.run(DISCORD_TOKEN)
