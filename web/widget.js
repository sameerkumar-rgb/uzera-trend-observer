/**
 * Uzera RAG Chat Widget — embed in any page with:
 * <script src="http://localhost:5000/widget.js"></script>
 */
(function () {
  const RAG_API = "http://localhost:5000";

  const style = document.createElement("style");
  style.textContent = `
    #uzera-rag-toggle {
      position: fixed; bottom: 24px; right: 24px; z-index: 99999;
      width: 52px; height: 52px; border-radius: 50%; background: #6c5ce7;
      border: none; cursor: pointer; box-shadow: 0 4px 16px rgba(108,92,231,0.4);
      display: flex; align-items: center; justify-content: center; color: white; font-size: 22px;
      transition: transform 0.2s;
    }
    #uzera-rag-toggle:hover { transform: scale(1.1); }
    #uzera-rag-panel {
      position: fixed; bottom: 88px; right: 24px; z-index: 99999;
      width: 380px; height: 500px; background: #1a1d27; border: 1px solid #2d3140;
      border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      display: none; flex-direction: column; overflow: hidden; font-family: 'Inter', sans-serif;
    }
    #uzera-rag-panel.open { display: flex; }
    .rag-header { padding: 14px 16px; background: #232733; border-bottom: 1px solid #2d3140; display: flex; align-items: center; justify-content: space-between; }
    .rag-header-title { font-size: 14px; font-weight: 600; color: #a29bfe; }
    .rag-header-close { background: none; border: none; color: #8b8fa3; cursor: pointer; font-size: 18px; }
    .rag-messages { flex: 1; overflow-y: auto; padding: 12px; }
    .rag-msg { margin-bottom: 10px; font-size: 13px; line-height: 1.5; }
    .rag-msg-user { text-align: right; }
    .rag-msg-user .rag-bubble { background: #6c5ce7; color: white; display: inline-block; padding: 8px 12px; border-radius: 10px 10px 2px 10px; max-width: 85%; }
    .rag-msg-bot .rag-bubble { background: #232733; color: #e4e6ed; display: inline-block; padding: 8px 12px; border-radius: 10px 10px 10px 2px; max-width: 85%; border: 1px solid #2d3140; white-space: pre-wrap; }
    .rag-msg-bot .rag-bubble.loading { color: #8b8fa3; }
    .rag-input-area { padding: 10px 12px; border-top: 1px solid #2d3140; display: flex; gap: 8px; }
    .rag-input { flex: 1; padding: 8px 12px; background: #232733; border: 1px solid #2d3140; border-radius: 6px; color: #e4e6ed; font-size: 13px; outline: none; font-family: inherit; }
    .rag-input:focus { border-color: #6c5ce7; }
    .rag-input::placeholder { color: #8b8fa3; }
    .rag-send { padding: 8px 14px; background: #6c5ce7; border: none; border-radius: 6px; color: white; cursor: pointer; font-size: 13px; }
    .rag-send:disabled { opacity: 0.5; }
  `;
  document.head.appendChild(style);

  const toggle = document.createElement("button");
  toggle.id = "uzera-rag-toggle";
  toggle.innerHTML = '<i class="ri-robot-line" style="font-size:24px"></i>';
  toggle.title = "Ask RAG Assistant";

  const panel = document.createElement("div");
  panel.id = "uzera-rag-panel";
  panel.innerHTML = `
    <div class="rag-header">
      <span class="rag-header-title">Uzera RAG Assistant</span>
      <button class="rag-header-close" onclick="document.getElementById('uzera-rag-panel').classList.remove('open')">&times;</button>
    </div>
    <div class="rag-messages" id="rag-messages">
      <div class="rag-msg rag-msg-bot"><div class="rag-bubble">Ask me about communities, trends, strategy, or anything in the knowledge base.</div></div>
    </div>
    <div class="rag-input-area">
      <input class="rag-input" id="rag-input" placeholder="Ask a question..." onkeydown="if(event.key==='Enter')window.__ragSend()">
      <button class="rag-send" id="rag-send" onclick="window.__ragSend()">Ask</button>
    </div>
  `;

  document.body.appendChild(toggle);
  document.body.appendChild(panel);

  toggle.addEventListener("click", () => panel.classList.toggle("open"));

  window.__ragSend = async function () {
    const input = document.getElementById("rag-input");
    const msgs = document.getElementById("rag-messages");
    const q = input.value.trim();
    if (!q) return;

    input.value = "";
    msgs.innerHTML += `<div class="rag-msg rag-msg-user"><div class="rag-bubble">${esc(q)}</div></div>`;
    msgs.innerHTML += `<div class="rag-msg rag-msg-bot" id="rag-loading"><div class="rag-bubble loading">Thinking...</div></div>`;
    msgs.scrollTop = msgs.scrollHeight;
    document.getElementById("rag-send").disabled = true;

    try {
      const resp = await fetch(RAG_API + "/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await resp.json();
      document.getElementById("rag-loading")?.remove();
      const answer = data.error ? "Error: " + data.error : data.answer;
      msgs.innerHTML += `<div class="rag-msg rag-msg-bot"><div class="rag-bubble">${esc(answer)}</div></div>`;
    } catch (e) {
      document.getElementById("rag-loading")?.remove();
      msgs.innerHTML += `<div class="rag-msg rag-msg-bot"><div class="rag-bubble" style="color:#e17055">Server not reachable. Start it with: python server.py</div></div>`;
    }
    msgs.scrollTop = msgs.scrollHeight;
    document.getElementById("rag-send").disabled = false;
    input.focus();
  };

  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
})();
