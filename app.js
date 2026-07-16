// ===== API CONFIG =====
const API_BASE = '/api';
const SETTINGS_KEY = 'uzera-settings';
let _supabaseClient = null;

function getSavedSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch { return {}; }
}

function getSupabaseUrl() { return getSavedSettings().supabaseUrl || ''; }
function getSupabaseAnonKey() { return getSavedSettings().supabaseAnonKey || ''; }

function getSupabase() {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  if (!_supabaseClient && url && key && window.supabase) {
    _supabaseClient = window.supabase.createClient(url, key);
  }
  return _supabaseClient;
}

// ===== SETTINGS PANEL =====
function openSettings() {
  const settings = getSavedSettings();
  document.getElementById('settSupabaseUrl').value = settings.supabaseUrl || '';
  document.getElementById('settSupabaseAnonKey').value = settings.supabaseAnonKey || '';
  document.getElementById('settSupabaseServiceKey').value = settings.supabaseServiceKey || '';
  document.getElementById('settSupabaseDbUrl').value = settings.supabaseDbUrl || '';
  document.getElementById('settOpenaiKey').value = settings.openaiKey || '';
  document.getElementById('settAdminApiKey').value = settings.adminApiKey || '';
  setSettingsStatus('', '');
  document.getElementById('settingsModal').classList.add('open');
}

function closeSettings() {
  document.getElementById('settingsModal').classList.remove('open');
}

function setSettingsStatus(msg, type) {
  const el = document.getElementById('settingsStatus');
  el.textContent = msg;
  el.className = 'settings-status' + (type ? ' ' + type : '');
  el.style.display = msg ? 'block' : 'none';
}

async function saveSettings() {
  const settings = {
    supabaseUrl: document.getElementById('settSupabaseUrl').value.trim(),
    supabaseAnonKey: document.getElementById('settSupabaseAnonKey').value.trim(),
    supabaseServiceKey: document.getElementById('settSupabaseServiceKey').value.trim(),
    supabaseDbUrl: document.getElementById('settSupabaseDbUrl').value.trim(),
    openaiKey: document.getElementById('settOpenaiKey').value.trim(),
    adminApiKey: document.getElementById('settAdminApiKey').value.trim(),
  };

  // Save to localStorage (for frontend Supabase client)
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

  // Reset Supabase client to pick up new keys
  _supabaseClient = null;

  // Send backend keys to config endpoint
  setSettingsStatus('Saving...', 'info');
  try {
    const result = await apiFetch('/config', {
      method: 'POST',
      body: JSON.stringify({
        supabase_url: settings.supabaseUrl,
        supabase_service_key: settings.supabaseServiceKey,
        supabase_anon_key: settings.supabaseAnonKey,
        supabase_db_url: settings.supabaseDbUrl,
        openai_api_key: settings.openaiKey,
      }),
    });

    if (result && result.status === 'ok') {
      setSettingsStatus('Saved! Updated: ' + result.updated.join(', '), 'success');
      // Re-init StateManager with new credentials
      StateManager._apiAvailable = false;
      StateManager._realtimeSubscriptions.forEach(ch => {
        try { ch.unsubscribe(); } catch {}
      });
      StateManager._realtimeSubscriptions = [];
      await StateManager.init();
      // Re-render
      renderCommunityGrid();
      renderKPIs();
      renderProgressIndicator();
    } else {
      setSettingsStatus('Saved to browser. Backend unreachable — start server with: uvicorn backend.main:app --reload', 'error');
    }
  } catch (e) {
    setSettingsStatus('Saved to browser. Backend error: ' + e.message, 'error');
  }
}

async function testConnection() {
  setSettingsStatus('Testing...', 'info');
  try {
    const health = await apiFetch('/health');
    if (!health) {
      setSettingsStatus('Backend not reachable. Start server with: uvicorn backend.main:app --reload', 'error');
      return;
    }

    const configStatus = await apiFetch('/config/status');
    if (!configStatus) {
      setSettingsStatus('Backend running but config endpoint failed', 'error');
      return;
    }

    const parts = [];
    parts.push('Backend: OK');
    parts.push('Supabase URL: ' + (configStatus.supabase_url ? 'SET' : 'MISSING'));
    parts.push('Service Key: ' + (configStatus.supabase_service_key ? 'SET' : 'MISSING'));
    parts.push('Anon Key: ' + (configStatus.supabase_anon_key ? 'SET' : 'MISSING'));
    parts.push('DB URL: ' + (configStatus.supabase_db_url ? 'SET' : 'MISSING'));
    parts.push('OpenAI Key: ' + (configStatus.openai_api_key ? 'SET' : 'MISSING'));

    const allSet = Object.values(configStatus).every(Boolean);
    setSettingsStatus(parts.join('\n'), allSet ? 'success' : 'info');
  } catch (e) {
    setSettingsStatus('Connection failed: ' + e.message, 'error');
  }
}

async function seedDatabase() {
  setSettingsStatus('Seeding communities...', 'info');
  try {
    const result = await apiFetch('/seed', { method: 'POST' });
    if (result && result.status === 'ok') {
      setSettingsStatus(result.message, 'success');
    } else {
      setSettingsStatus('Seed failed: ' + (result?.message || 'Unknown error'), 'error');
    }
  } catch (e) {
    setSettingsStatus('Seed error: ' + e.message, 'error');
  }
}

async function ingestKnowledge() {
  setSettingsStatus('Ingesting knowledge files into pgvector... (this may take 30-60s)', 'info');
  try {
    const result = await apiFetch('/ingest', { method: 'POST' });
    if (result && result.status === 'ok') {
      setSettingsStatus(result.message, 'success');
    } else {
      setSettingsStatus('Ingest failed: ' + (result?.message || result?.detail || 'Unknown error'), 'error');
    }
  } catch (e) {
    setSettingsStatus('Ingest error: ' + e.message, 'error');
  }
}

async function runSchema() {
  setSettingsStatus('Note: For best results, copy schema.sql and run it directly in Supabase SQL Editor. Attempting via API...', 'info');
  try {
    const result = await apiFetch('/schema', { method: 'POST' });
    if (result) {
      if (result.status === 'ok') {
        setSettingsStatus(result.message, 'success');
      } else if (result.hint) {
        setSettingsStatus(result.message + '\n' + result.hint, result.status === 'partial' ? 'info' : 'error');
      } else {
        setSettingsStatus(result.message, 'error');
      }
    } else {
      setSettingsStatus('Schema endpoint failed', 'error');
    }
  } catch (e) {
    setSettingsStatus('Schema error: ' + e.message + '\nCopy schema.sql and run in Supabase SQL Editor instead.', 'error');
  }
}

// Push saved settings to backend on startup
async function pushSavedSettingsToBackend() {
  const settings = getSavedSettings();
  if (!settings.supabaseUrl && !settings.openaiKey) return;
  try {
    await apiFetch('/config', {
      method: 'POST',
      body: JSON.stringify({
        supabase_url: settings.supabaseUrl || '',
        supabase_service_key: settings.supabaseServiceKey || '',
        supabase_anon_key: settings.supabaseAnonKey || '',
        supabase_db_url: settings.supabaseDbUrl || '',
        openai_api_key: settings.openaiKey || '',
      }),
    });
  } catch { /* silent — backend may not be running */ }
}

function getAdminApiKey() {
  return getSavedSettings().adminApiKey || '';
}

async function apiFetch(path, options = {}) {
  try {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    // Attach admin key for protected endpoints
    const adminKey = getAdminApiKey();
    if (adminKey) {
      headers['X-API-Key'] = adminKey;
    }
    const resp = await fetch(API_BASE + path, { ...options, headers });
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}));
      throw new Error(body.detail || `API ${resp.status}`);
    }
    return await resp.json();
  } catch (e) {
    console.warn('API call failed:', path, e.message);
    return null;
  }
}

// ===== STATE MANAGER (dual-layer: localStorage cache + API source of truth) =====
const StateManager = {
  KEY: 'uzera-trend-observer-state',
  _state: null,
  _apiAvailable: false,
  _realtimeSubscriptions: [],

  defaults() {
    return {
      theme: 'dark',
      communityStatuses: {},
      communityNotes: {},
      communityAngles: {},
      drafts: {},
      kpis: {
        demoBookings: { value: 0, target: 75 },
        trialSignups: { value: 0, target: 150 },
        contentPieces: { value: 0, target: 90 },
        linkedinFollowers: { value: 0, target: 2500 }
      },
      sortBy: 'score',
      activePersonas: [],
      statusFilter: 'all'
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      this._state = raw ? { ...this.defaults(), ...JSON.parse(raw) } : this.defaults();
    } catch {
      this._state = this.defaults();
    }
    return this._state;
  },

  get() {
    if (!this._state) this.load();
    return this._state;
  },

  set(key, value) {
    this._state[key] = value;
    this._save();
  },

  update(fn) {
    fn(this._state);
    this._save();
  },

  _save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this._state));
    } catch { /* quota exceeded - silent */ }
  },

  // --- Async API methods ---

  async init() {
    // 1. Load from localStorage first (instant)
    this.load();

    // 2. Try to fetch from API (source of truth)
    try {
      const [stateData, draftsData, kpisData, prefsData] = await Promise.all([
        apiFetch('/state'),
        apiFetch('/drafts'),
        apiFetch('/kpis'),
        apiFetch('/preferences'),
      ]);

      if (stateData) {
        this._apiAvailable = true;
        // Merge API state into local state
        for (const [cid, data] of Object.entries(stateData)) {
          if (data.status && data.status !== 'Not Started') {
            this._state.communityStatuses[cid] = data.status;
          }
          if (data.notes) this._state.communityNotes[cid] = data.notes;
          if (data.custom_angle) this._state.communityAngles[cid] = data.custom_angle;
        }
      }

      if (draftsData) {
        for (const [cid, data] of Object.entries(draftsData)) {
          this._state.drafts[cid] = data;
        }
      }

      if (kpisData && Object.keys(kpisData).length > 0) {
        for (const [key, data] of Object.entries(kpisData)) {
          if (this._state.kpis[key]) {
            this._state.kpis[key].value = data.value;
            if (data.target) this._state.kpis[key].target = data.target;
          }
        }
      }

      if (prefsData && prefsData.theme) {
        this._state.theme = prefsData.theme;
        this._state.sortBy = prefsData.sort_by || 'score';
        this._state.activePersonas = prefsData.active_personas || [];
        this._state.statusFilter = prefsData.status_filter || 'all';
      }

      this._save();
    } catch (e) {
      console.warn('API init failed, using localStorage:', e.message);
    }

    // 3. Subscribe to Supabase Realtime
    this._subscribeRealtime();
  },

  _subscribeRealtime() {
    const sb = getSupabase();
    if (!sb) return;

    try {
      const channel = sb.channel('state-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_state' }, payload => {
          const row = payload.new;
          if (!row || !row.community_id) return;
          if (row.status) this._state.communityStatuses[row.community_id] = row.status;
          if (row.notes !== undefined) this._state.communityNotes[row.community_id] = row.notes;
          if (row.custom_angle !== undefined) this._state.communityAngles[row.community_id] = row.custom_angle || '';
          this._save();
          renderCommunityGrid();
          renderProgressIndicator();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'drafts' }, payload => {
          const row = payload.new;
          if (!row || !row.community_id) return;
          this._state.drafts[row.community_id] = { title: row.title, body: row.body };
          this._save();
          renderCommunityGrid();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kpis' }, payload => {
          const row = payload.new;
          if (!row || !row.metric_key) return;
          if (this._state.kpis[row.metric_key]) {
            this._state.kpis[row.metric_key].value = row.value;
            if (row.target) this._state.kpis[row.metric_key].target = row.target;
          }
          this._save();
          renderKPIs();
        })
        .subscribe();

      this._realtimeSubscriptions.push(channel);
    } catch (e) {
      console.warn('Realtime subscription failed:', e.message);
    }
  },

  async updateStatus(id, status) {
    this.update(s => { s.communityStatuses[id] = status; });
    if (this._apiAvailable) {
      apiFetch(`/state/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    }
  },

  async updateNotes(id, notes) {
    this.update(s => { s.communityNotes[id] = notes; });
    if (this._apiAvailable) {
      apiFetch(`/state/${id}/notes`, { method: 'PUT', body: JSON.stringify({ notes }) });
    }
  },

  async updateAngle(id, angle) {
    this.update(s => { s.communityAngles[id] = angle; });
    if (this._apiAvailable) {
      apiFetch(`/state/${id}/angle`, { method: 'PUT', body: JSON.stringify({ angle }) });
    }
  },

  async deleteAngle(id) {
    this.update(s => { delete s.communityAngles[id]; });
    if (this._apiAvailable) {
      apiFetch(`/state/${id}/angle`, { method: 'DELETE' });
    }
  },

  async saveDraftAPI(id, title, body) {
    this.update(s => { s.drafts[id] = { title, body }; });
    if (this._apiAvailable) {
      apiFetch(`/drafts/${id}`, { method: 'PUT', body: JSON.stringify({ title, body }) });
    }
  },

  async updateKPI(key, value) {
    this.update(s => { s.kpis[key].value = value; });
    if (this._apiAvailable) {
      apiFetch(`/kpis/${key}`, { method: 'PUT', body: JSON.stringify({ value }) });
    }
  },

  async savePreferences() {
    if (this._apiAvailable) {
      const s = this._state;
      apiFetch('/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          theme: s.theme,
          sort_by: s.sortBy,
          active_personas: s.activePersonas,
          status_filter: s.statusFilter,
        }),
      });
    }
  },

  async reset() {
    if (!confirm('Reset all data? This will clear statuses, notes, drafts, and KPIs.')) return;
    localStorage.removeItem(this.KEY);
    this._state = this.defaults();
    if (this._apiAvailable) {
      await apiFetch('/state/reset', { method: 'POST' });
    }
    location.reload();
  }
};

// ===== COMMUNITY DATA =====
const communities = [
  // Reddit Tier 1
  { id: 'r-programming', name: "r/programming", members: 6800000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "Show r/programming: We built a shared knowledge layer for AI coding agents", bestTime: "Tue-Thu, 8-10 AM EST", why: "Largest general programming community", url: "https://reddit.com/r/programming", personas: ["Developer", "Tech Lead"], topicRelevance: 0.9, selfPromoTolerance: 0.3, timingBonus: 0.8 },
  { id: 'r-devops', name: "r/devops", members: 350000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "How we keep AI coding agents consistent across a team - focus on observability and audit trails", bestTime: "Tue-Thu, 8-10 AM EST", why: "DevOps engineers care about consistency, audit trails, compliance", url: "https://reddit.com/r/devops", personas: ["Developer", "Tech Lead", "Eng Manager"], topicRelevance: 0.85, selfPromoTolerance: 0.35, timingBonus: 0.8 },
  { id: 'r-experienceddevs', name: "r/ExperiencedDevs", members: 200000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "The real cost of running multiple AI coding agents with no shared context", bestTime: "Tue-Thu, 8-10 AM EST", why: "Senior engineers feel context drift pain daily", url: "https://reddit.com/r/ExperiencedDevs", personas: ["Tech Lead", "Eng Manager"], topicRelevance: 0.95, selfPromoTolerance: 0.2, timingBonus: 0.8 },
  { id: 'r-chatgptcoding', name: "r/ChatGPTCoding", members: 300000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "We built a tool that gives AI coding agents persistent memory of your codebase", bestTime: "Tue-Thu, 8-10 AM EST", why: "Developers already using AI for code", url: "https://reddit.com/r/ChatGPTCoding", personas: ["Developer", "Influencer"], topicRelevance: 0.95, selfPromoTolerance: 0.5, timingBonus: 0.8 },
  { id: 'r-claudeai', name: "r/ClaudeAI", members: 200000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "Built a Knowledge Tree that Claude Code can query via MCP before writing code", bestTime: "Tue-Thu, 8-10 AM EST", why: "Direct target audience for MCP integration", url: "https://reddit.com/r/ClaudeAI", personas: ["Developer", "Influencer"], topicRelevance: 1.0, selfPromoTolerance: 0.4, timingBonus: 0.9 },
  { id: 'r-cursor', name: "r/cursor", members: 100000, platform: "Reddit", tier: 1, schedule: "Launch Day", angle: "Sharing codebase knowledge across Cursor and other agents with one integration", bestTime: "Tue-Thu, 8-10 AM EST", why: "Cursor users wanting better context management", url: "https://reddit.com/r/cursor", personas: ["Developer"], topicRelevance: 1.0, selfPromoTolerance: 0.45, timingBonus: 0.85 },
  // Reddit Tier 2
  { id: 'r-webdev', name: "r/webdev", members: 3100000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "How we stopped our AI agents from generating conflicting frontend patterns", bestTime: "Tue-Thu, 8-10 AM EST", why: "Web developers using AI tools daily", url: "https://reddit.com/r/webdev", personas: ["Developer"], topicRelevance: 0.7, selfPromoTolerance: 0.3, timingBonus: 0.7 },
  { id: 'r-sideproject', name: "r/SideProject", members: 200000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "I built a knowledge layer for AI coding agents. Here's the architecture.", bestTime: "Tue-Thu, 8-10 AM EST", why: "Builders sharing what they made", url: "https://reddit.com/r/SideProject", personas: ["Developer", "Influencer"], topicRelevance: 0.65, selfPromoTolerance: 0.7, timingBonus: 0.7 },
  { id: 'r-selfhosted', name: "r/selfhosted", members: 400000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "Self-hosted knowledge layer for AI coding agents, no code leaves your environment", bestTime: "Tue-Thu, 8-10 AM EST", why: "Engineers who want control. BYOK and local-first", url: "https://reddit.com/r/selfhosted", personas: ["Developer", "CTO"], topicRelevance: 0.75, selfPromoTolerance: 0.35, timingBonus: 0.7 },
  { id: 'r-machinelearning', name: "r/MachineLearning", members: 3000000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "Why we built structured Knowledge Trees instead of embeddings for coding agent context", bestTime: "Tue-Thu, 8-10 AM EST", why: "Appreciates 'not RAG, not embeddings' positioning", url: "https://reddit.com/r/MachineLearning", personas: ["Developer", "Tech Lead"], topicRelevance: 0.8, selfPromoTolerance: 0.2, timingBonus: 0.7 },
  { id: 'r-localllama', name: "r/LocalLLaMA", members: 500000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "Giving local coding agents shared knowledge of your codebase architecture", bestTime: "Tue-Thu, 8-10 AM EST", why: "Technical users running local models", url: "https://reddit.com/r/LocalLLaMA", personas: ["Developer"], topicRelevance: 0.8, selfPromoTolerance: 0.4, timingBonus: 0.7 },
  { id: 'r-softwarearchitecture', name: "r/softwarearchitecture", members: 50000, platform: "Reddit", tier: 2, schedule: "Week 1", angle: "Enforcing architecture decisions across AI coding agents automatically", bestTime: "Tue-Thu, 8-10 AM EST", why: "Architects who care about consistency", url: "https://reddit.com/r/softwarearchitecture", personas: ["Tech Lead", "Eng Manager", "CTO"], topicRelevance: 0.9, selfPromoTolerance: 0.3, timingBonus: 0.65 },
  // Reddit Tier 3
  { id: 'r-vibecoding', name: "r/vibecoding", members: 50000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "Vibe coding is great until your agents start contradicting each other", bestTime: "Tue-Thu", why: "Developers coding with AI tools, growing fast", url: "https://reddit.com/r/vibecoding", personas: ["Developer", "Influencer"], topicRelevance: 0.7, selfPromoTolerance: 0.5, timingBonus: 0.5 },
  { id: 'r-learnprogramming', name: "r/learnprogramming", members: 4500000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "How to keep your AI coding agents consistent as a beginner", bestTime: "Tue-Thu", why: "New developers using AI tools heavily", url: "https://reddit.com/r/learnprogramming", personas: ["Developer"], topicRelevance: 0.4, selfPromoTolerance: 0.15, timingBonus: 0.5 },
  { id: 'r-startups', name: "r/startups", members: 1200000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "We built the missing piece for teams using AI coding agents", bestTime: "Tue-Thu", why: "Startup founders evaluating dev tools", url: "https://reddit.com/r/startups", personas: ["CTO", "Eng Manager"], topicRelevance: 0.5, selfPromoTolerance: 0.3, timingBonus: 0.5 },
  { id: 'r-saas', name: "r/SaaS", members: 100000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "Launched our dev tool SaaS: a knowledge layer for AI coding agents", bestTime: "Tue-Thu", why: "SaaS builders who understand dev tools value", url: "https://reddit.com/r/SaaS", personas: ["CTO", "Influencer"], topicRelevance: 0.5, selfPromoTolerance: 0.6, timingBonus: 0.5 },
  { id: 'r-opensource', name: "r/opensource", members: 100000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "Only post if there is an open source angle", bestTime: "Tue-Thu", why: "OSS community - only post if applicable", url: "https://reddit.com/r/opensource", personas: ["Developer"], topicRelevance: 0.4, selfPromoTolerance: 0.2, timingBonus: 0.4 },
  { id: 'r-csharp', name: "r/csharp", members: 250000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "How Uzera's Knowledge Tree handles C#-specific patterns and conventions", bestTime: "Tue-Thu", why: "Language-specific community", url: "https://reddit.com/r/csharp", personas: ["Developer"], topicRelevance: 0.55, selfPromoTolerance: 0.25, timingBonus: 0.5 },
  { id: 'r-golang', name: "r/golang", members: 300000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "How Uzera's Knowledge Tree handles Go-specific patterns and conventions", bestTime: "Tue-Thu", why: "Language-specific community", url: "https://reddit.com/r/golang", personas: ["Developer"], topicRelevance: 0.55, selfPromoTolerance: 0.2, timingBonus: 0.5 },
  { id: 'r-rust', name: "r/rust", members: 350000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "How Uzera's Knowledge Tree handles Rust-specific patterns and conventions", bestTime: "Tue-Thu", why: "Language-specific community", url: "https://reddit.com/r/rust", personas: ["Developer"], topicRelevance: 0.55, selfPromoTolerance: 0.2, timingBonus: 0.5 },
  { id: 'r-typescript', name: "r/typescript", members: 200000, platform: "Reddit", tier: 3, schedule: "Week 2+", angle: "How Uzera's Knowledge Tree handles TypeScript-specific patterns and conventions", bestTime: "Tue-Thu", why: "Language-specific community", url: "https://reddit.com/r/typescript", personas: ["Developer"], topicRelevance: 0.6, selfPromoTolerance: 0.25, timingBonus: 0.5 },
  // Dev.to
  { id: 'devto-showdev', name: "#showdev", members: 800000, platform: "Dev.to", tier: 1, schedule: "Launch Day", angle: "Show Dev: Uzera, a shared knowledge layer for AI coding agents", bestTime: "Mon-Wed, 7-9 AM UTC", why: "Developers sharing what they built", url: "https://dev.to/t/showdev", personas: ["Developer", "Influencer"], topicRelevance: 0.9, selfPromoTolerance: 0.8, timingBonus: 0.85 },
  { id: 'devto-ai', name: "#ai", members: 600000, platform: "Dev.to", tier: 1, schedule: "Week 1", angle: "Why AI coding agents need shared memory (and how we built it)", bestTime: "Mon-Wed, 7-9 AM UTC", why: "General AI content, high traffic", url: "https://dev.to/t/ai", personas: ["Developer", "Tech Lead"], topicRelevance: 0.9, selfPromoTolerance: 0.6, timingBonus: 0.8 },
  { id: 'devto-discuss', name: "#discuss", members: 500000, platform: "Dev.to", tier: 1, schedule: "Pre-Launch", angle: "How does your team keep AI coding agents consistent?", bestTime: "Mon-Wed, 7-9 AM UTC", why: "Open-ended questions, seed the problem", url: "https://dev.to/t/discuss", personas: ["Developer", "Tech Lead", "Eng Manager"], topicRelevance: 0.85, selfPromoTolerance: 0.7, timingBonus: 0.75 },
  { id: 'devto-devops', name: "#devops", members: 200000, platform: "Dev.to", tier: 2, schedule: "Week 2", angle: "Observability for AI coding agents: what did the AI do and why", bestTime: "Mon-Wed, 7-9 AM UTC", why: "DevOps engineers, audit trails resonate", url: "https://dev.to/t/devops", personas: ["Developer", "Tech Lead"], topicRelevance: 0.8, selfPromoTolerance: 0.5, timingBonus: 0.7 },
  { id: 'devto-productivity', name: "#productivity", members: 300000, platform: "Dev.to", tier: 2, schedule: "Week 1", angle: "How to stop AI agents from rediscovering your codebase every session", bestTime: "Mon-Wed, 7-9 AM UTC", why: "Developers looking for workflow improvements", url: "https://dev.to/t/productivity", personas: ["Developer"], topicRelevance: 0.75, selfPromoTolerance: 0.6, timingBonus: 0.7 },
  { id: 'devto-tutorial', name: "#tutorial", members: 400000, platform: "Dev.to", tier: 2, schedule: "Week 1", angle: "Set up a shared Knowledge Tree for Claude Code, Cursor, and Copilot in 5 minutes", bestTime: "Mon-Wed, 7-9 AM UTC", why: "How-to content, long-term search traffic", url: "https://dev.to/t/tutorial", personas: ["Developer"], topicRelevance: 0.85, selfPromoTolerance: 0.7, timingBonus: 0.75 },
  { id: 'devto-webdev', name: "#webdev", members: 350000, platform: "Dev.to", tier: 2, schedule: "Week 2", angle: "Multi-agent coding without the mess: giving agents a shared playbook", bestTime: "Mon-Wed, 7-9 AM UTC", why: "Web developers, large following", url: "https://dev.to/t/webdev", personas: ["Developer"], topicRelevance: 0.65, selfPromoTolerance: 0.55, timingBonus: 0.65 },
  // Hashnode
  { id: 'hashnode-devtools', name: "#developer-tools", members: 150000, platform: "Hashnode", tier: 2, schedule: "Week 1", angle: "Uzera: one Knowledge Tree, four AI coding agents, zero context drift", bestTime: "Mon-Wed, Morning UTC", why: "Developers evaluating new tools", url: "https://hashnode.com/n/developer-tools", personas: ["Developer", "Tech Lead"], topicRelevance: 0.8, selfPromoTolerance: 0.6, timingBonus: 0.65 },
  { id: 'hashnode-ai', name: "#ai (Hashnode)", members: 120000, platform: "Hashnode", tier: 2, schedule: "Week 1", angle: "The architecture behind Uzera's Knowledge Tree", bestTime: "Mon-Wed, Morning UTC", why: "AI builders and users", url: "https://hashnode.com/n/ai", personas: ["Developer", "Tech Lead"], topicRelevance: 0.8, selfPromoTolerance: 0.6, timingBonus: 0.65 },
  { id: 'hashnode-devops', name: "#devops (Hashnode)", members: 80000, platform: "Hashnode", tier: 2, schedule: "Week 2", angle: "Hash-chained audit trails for AI coding agents", bestTime: "Mon-Wed, Morning UTC", why: "DevOps focused", url: "https://hashnode.com/n/devops", personas: ["Developer", "Tech Lead", "Compliance Lead"], topicRelevance: 0.75, selfPromoTolerance: 0.55, timingBonus: 0.6 },
  { id: 'hashnode-webdev', name: "#web-development", members: 100000, platform: "Hashnode", tier: 2, schedule: "Week 2", angle: "How we keep Claude Code and Cursor aligned on the same codebase", bestTime: "Mon-Wed, Morning UTC", why: "Web devs", url: "https://hashnode.com/n/web-development", personas: ["Developer"], topicRelevance: 0.65, selfPromoTolerance: 0.55, timingBonus: 0.6 },
  // Hacker News
  { id: 'show-hn', name: "Show HN", members: 5000000, platform: "Other", tier: 1, schedule: "Launch Day", angle: "Show HN: Uzera, a shared knowledge layer for AI coding agents", bestTime: "Tue-Thu, 8-11 AM EST", why: "Highest signal tech audience", url: "https://news.ycombinator.com/submit", personas: ["Developer", "Tech Lead", "CTO"], topicRelevance: 0.9, selfPromoTolerance: 0.5, timingBonus: 0.95 },
  { id: 'ask-hn', name: "Ask HN", members: 5000000, platform: "Other", tier: 1, schedule: "Pre-Launch", angle: "Ask HN: How do you keep multiple AI coding agents consistent on one codebase?", bestTime: "Tue-Thu, 8-11 AM EST", why: "Seed the problem pre-launch", url: "https://news.ycombinator.com/submit", personas: ["Developer", "Tech Lead", "CTO"], topicRelevance: 0.85, selfPromoTolerance: 0.4, timingBonus: 0.9 },
  // Discord
  { id: 'discord-anthropic', name: "Anthropic / Claude Discord", members: 100000, platform: "Discord", tier: 1, schedule: "Launch Day", angle: "Share in project showcase. Show the MCP integration.", bestTime: "10 AM - 2 PM EST", why: "Direct Claude user community", url: "https://discord.gg/anthropic", personas: ["Developer", "Influencer"], topicRelevance: 1.0, selfPromoTolerance: 0.6, timingBonus: 0.8 },
  { id: 'discord-cursor', name: "Cursor Community Discord", members: 50000, platform: "Discord", tier: 1, schedule: "Launch Day", angle: "Share how Uzera feeds context to Cursor via MCP.", bestTime: "10 AM - 2 PM EST", why: "Cursor power users", url: "https://discord.gg/cursor", personas: ["Developer"], topicRelevance: 1.0, selfPromoTolerance: 0.55, timingBonus: 0.8 },
  { id: 'discord-tph', name: "The Programmer's Hangout", members: 200000, platform: "Discord", tier: 2, schedule: "Week 1", angle: "Share in #project-showcase or relevant channel.", bestTime: "10 AM - 2 PM EST", why: "Large developer community", url: "https://discord.gg/programming", personas: ["Developer"], topicRelevance: 0.6, selfPromoTolerance: 0.4, timingBonus: 0.65 },
  { id: 'discord-python', name: "Python Discord", members: 400000, platform: "Discord", tier: 2, schedule: "Week 1", angle: "Share a Python-specific Knowledge Tree example.", bestTime: "10 AM - 2 PM EST", why: "Python-specific audience", url: "https://discord.gg/python", personas: ["Developer"], topicRelevance: 0.6, selfPromoTolerance: 0.35, timingBonus: 0.65 },
  { id: 'discord-reactiflux', name: "Reactiflux", members: 200000, platform: "Discord", tier: 3, schedule: "Week 2", angle: "Only post if you have a React/JS-specific example.", bestTime: "10 AM - 2 PM EST", why: "React ecosystem developers", url: "https://discord.gg/reactiflux", personas: ["Developer"], topicRelevance: 0.5, selfPromoTolerance: 0.3, timingBonus: 0.5 },
  // Slack
  { id: 'slack-devops', name: "DevOps Chat Slack", members: 20000, platform: "Slack", tier: 2, schedule: "Week 1", angle: "Share in #tools or #new-releases. Focus on audit trails and observability.", bestTime: "Weekdays, business hours", why: "DevOps tool evaluators", url: "https://devopschat.co", personas: ["Developer", "Tech Lead", "Compliance Lead"], topicRelevance: 0.8, selfPromoTolerance: 0.4, timingBonus: 0.6 },
  { id: 'slack-ctocraft', name: "CTO Craft Slack", members: 15000, platform: "Slack", tier: 2, schedule: "Week 1", angle: "Share in #tools-and-tech. Management angle: consistency, compliance, governance.", bestTime: "Weekdays, business hours", why: "CTOs evaluating dev infrastructure", url: "https://ctocraft.com", personas: ["CTO", "Eng Manager"], topicRelevance: 0.85, selfPromoTolerance: 0.35, timingBonus: 0.6 },
  { id: 'slack-rands', name: "Rands Leadership Slack", members: 10000, platform: "Slack", tier: 3, schedule: "Week 2", angle: "Focus on team-level benefits, not individual productivity.", bestTime: "Weekdays, business hours", why: "Engineering management community", url: "https://randsinrepose.com/welcome-to-rands-leadership-slack/", personas: ["Eng Manager", "CTO"], topicRelevance: 0.6, selfPromoTolerance: 0.2, timingBonus: 0.5 },
  { id: 'slack-launchpass', name: "LaunchPass Slack", members: 8000, platform: "Slack", tier: 3, schedule: "Week 2", angle: "Share launch story and early metrics.", bestTime: "Weekdays, business hours", why: "SaaS builders community", url: "https://launchpass.com", personas: ["CTO", "Influencer"], topicRelevance: 0.45, selfPromoTolerance: 0.6, timingBonus: 0.5 },
  { id: 'slack-writethedocs', name: "Write the Docs Slack", members: 12000, platform: "Slack", tier: 3, schedule: "Week 2", angle: "If Knowledge Tree relates to documentation.", bestTime: "Weekdays, business hours", why: "Documentation-focused devs", url: "https://www.writethedocs.org/slack/", personas: ["Developer", "Tech Lead"], topicRelevance: 0.5, selfPromoTolerance: 0.3, timingBonus: 0.45 },
  // Twitter / X
  { id: 'twitter-claudeai', name: "@claudeai thread", members: 500000, platform: "Twitter", tier: 1, schedule: "Launch Day", angle: "Reply to threads about context management, quote-tweet with Uzera's angle", bestTime: "Tue-Thu, 9-11 AM EST", why: "Claude Code users hitting context limits daily", url: "https://twitter.com/claudeai", personas: ["Developer", "Influencer"], topicRelevance: 0.95, selfPromoTolerance: 0.5, timingBonus: 0.85 },
  { id: 'twitter-anthropic', name: "@AnthropicAI thread", members: 800000, platform: "Twitter", tier: 1, schedule: "Launch Day", angle: "Engage in replies when they post about Claude Code or MCP features", bestTime: "Tue-Thu, 9-11 AM EST", why: "Power users in reply threads", url: "https://twitter.com/AnthropicAI", personas: ["Developer", "Tech Lead", "Influencer"], topicRelevance: 0.9, selfPromoTolerance: 0.4, timingBonus: 0.85 },
  { id: 'twitter-cursor', name: "@cursor_ai thread", members: 300000, platform: "Twitter", tier: 1, schedule: "Launch Day", angle: "Reply to feature request threads with how Uzera solves context sharing", bestTime: "Tue-Thu, 9-11 AM EST", why: "Users asking for better context persistence", url: "https://twitter.com/cursor_ai", personas: ["Developer"], topicRelevance: 0.9, selfPromoTolerance: 0.45, timingBonus: 0.85 },
  { id: 'twitter-mcp', name: "@MCP_Community", members: 50000, platform: "Twitter", tier: 1, schedule: "Launch Day", angle: "DM or tag them for a product highlight feature. Uzera's MCP integration is a direct fit.", bestTime: "Tue-Thu, 9-11 AM EST", why: "MCP ecosystem account highlights MCP projects", url: "https://twitter.com/MCP_Community", personas: ["Developer", "Influencer"], topicRelevance: 1.0, selfPromoTolerance: 0.7, timingBonus: 0.8 },
  { id: 'twitter-bcherny', name: "@bcherny (Boris Cherny)", members: 80000, platform: "Twitter", tier: 1, schedule: "Launch Day", angle: "Engage in replies to his Claude Code threads. His audience = your audience.", bestTime: "Tue-Thu, 9-11 AM EST", why: "Creator of Claude Code, attracts power users", url: "https://twitter.com/bcherny", personas: ["Developer", "Tech Lead", "Influencer"], topicRelevance: 0.95, selfPromoTolerance: 0.5, timingBonus: 0.85 },
  { id: 'twitter-ambassadors', name: "Claude Community Ambassadors", members: 30000, platform: "Twitter", tier: 2, schedule: "Week 1", angle: "Connect with ambassadors to get Uzera featured in local meetups and posts.", bestTime: "Varies", why: "Anthropic's local AI builder communities", url: "https://twitter.com", personas: ["Developer", "Influencer"], topicRelevance: 0.8, selfPromoTolerance: 0.6, timingBonus: 0.6 },
  // Other platforms
  { id: 'producthunt', name: "Product Hunt", members: 2000000, platform: "Other", tier: 1, schedule: "Launch Day", angle: "Prepare tagline, 5 screenshots, 2-min video, maker comment. Get 10+ upvotes in first hour.", bestTime: "Tue-Thu, 12:01 AM PST", why: "Product discovery platform", url: "https://producthunt.com", personas: ["Developer", "CTO", "Influencer"], topicRelevance: 0.85, selfPromoTolerance: 0.9, timingBonus: 0.95 },
  { id: 'indiehackers', name: "Indie Hackers", members: 500000, platform: "Other", tier: 1, schedule: "Launch Day", angle: "Share revenue transparency, build story, or architecture decisions.", bestTime: "Mon-Wed, 9 AM EST", why: "Builders who appreciate transparency", url: "https://indiehackers.com", personas: ["CTO", "Influencer"], topicRelevance: 0.7, selfPromoTolerance: 0.8, timingBonus: 0.75 },
  { id: 'linkedin', name: "LinkedIn", members: 900000000, platform: "Other", tier: 1, schedule: "Launch Day", angle: "Cross-post the 'why we built this' story.", bestTime: "Tue-Thu, 8-10 AM local", why: "Professional network, broad reach", url: "https://linkedin.com", personas: ["Tech Lead", "Eng Manager", "CTO", "Influencer"], topicRelevance: 0.65, selfPromoTolerance: 0.7, timingBonus: 0.8 },
  { id: 'lobsters', name: "Lobste.rs", members: 50000, platform: "Other", tier: 2, schedule: "Week 1", angle: "Post the technical blog: How we built the Knowledge Tree.", bestTime: "Tue-Thu, morning", why: "Very high signal audience, invite-only", url: "https://lobste.rs", personas: ["Developer", "Tech Lead"], topicRelevance: 0.85, selfPromoTolerance: 0.2, timingBonus: 0.7 },
  { id: 'dailydev', name: "daily.dev", members: 1000000, platform: "Other", tier: 3, schedule: "Week 2", angle: "Dev news aggregator. May auto-pick up blog posts from Dev.to.", bestTime: "Anytime", why: "Auto-aggregation if blog posts get traction", url: "https://daily.dev", personas: ["Developer"], topicRelevance: 0.6, selfPromoTolerance: 0.5, timingBonus: 0.4 },
  { id: 'hackernoon', name: "Hacker Noon", members: 500000, platform: "Other", tier: 2, schedule: "Week 2", angle: "Submit a guest post. Strong SEO and technical audience.", bestTime: "Weekdays", why: "Guest posts with strong SEO value", url: "https://hackernoon.com", personas: ["Developer", "Tech Lead"], topicRelevance: 0.7, selfPromoTolerance: 0.6, timingBonus: 0.6 },
  { id: 'medium', name: "Medium (publications)", members: 2000000, platform: "Other", tier: 2, schedule: "Week 2", angle: "Publish in Better Programming, Towards Data Science, or Level Up Coding.", bestTime: "Mon-Wed", why: "Built-in audiences via major publications", url: "https://medium.com", personas: ["Developer", "Tech Lead", "Influencer"], topicRelevance: 0.65, selfPromoTolerance: 0.6, timingBonus: 0.6 },
];

// ===== SCORING ENGINE (6-factor) =====
function computeScore(c) {
  // members: 20%, tier: 25%, platform: 10%, topicRelevance: 20%, selfPromoTolerance: 15%, timing: 10%
  const tierScore = { 1: 1.0, 2: 0.7, 3: 0.4 };
  const platformScore = { Reddit: 0.9, "Dev.to": 0.85, Hashnode: 0.7, Discord: 0.75, Twitter: 0.85, Slack: 0.6, Other: 0.8 };

  const memberNorm = Math.min(1, Math.log10(c.members + 1) / 10);
  const tierNorm = tierScore[c.tier] || 0.5;
  const platNorm = platformScore[c.platform] || 0.7;
  const topicNorm = c.topicRelevance || 0.5;
  const promoNorm = c.selfPromoTolerance || 0.5;
  const timingNorm = c.timingBonus || 0.5;

  const raw = (memberNorm * 20 + tierNorm * 25 + platNorm * 10 + topicNorm * 20 + promoNorm * 15 + timingNorm * 10);
  return Math.min(99, Math.max(1, Math.round(raw)));
}

function getScoreBreakdown(c) {
  const tierScore = { 1: 1.0, 2: 0.7, 3: 0.4 };
  const platformScore = { Reddit: 0.9, "Dev.to": 0.85, Hashnode: 0.7, Discord: 0.75, Twitter: 0.85, Slack: 0.6, Other: 0.8 };
  return {
    members: Math.min(1, Math.log10(c.members + 1) / 10),
    tier: tierScore[c.tier] || 0.5,
    platform: platformScore[c.platform] || 0.7,
    topicRelevance: c.topicRelevance || 0.5,
    selfPromoTolerance: c.selfPromoTolerance || 0.5,
    timingBonus: c.timingBonus || 0.5
  };
}

// Compute scores
communities.forEach(c => { c.score = computeScore(c); });

// ===== HELPERS =====
function formatMembers(n) {
  if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(0) + 'K';
  return n.toString();
}

function getPlatformClass(p) {
  const map = { Reddit: 'reddit', 'Dev.to': 'devto', Hashnode: 'hashnode', Discord: 'discord', Twitter: 'twitter', Slack: 'slack', Other: 'other' };
  return 'platform-' + (map[p] || 'other');
}

const upArrow = '<svg viewBox="0 0 12 12" fill="none"><path d="M6 2v8M6 2L3 5M6 2l3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

const STATUS_FLOW = ['Not Started', 'Drafted', 'Scheduled', 'Posted', 'Tracking', 'Skipped'];
const STATUS_CLASSES = {
  'Not Started': 'status-not-started',
  'Drafted': 'status-drafted',
  'Scheduled': 'status-scheduled',
  'Posted': 'status-posted',
  'Tracking': 'status-tracking',
  'Skipped': 'status-skipped'
};

const PERSONAS = ['Developer', 'Tech Lead', 'Eng Manager', 'CTO', 'Compliance Lead', 'Influencer'];

const PLATFORM_CHAR_LIMITS = {
  Reddit: 40000, 'Dev.to': 50000, Hashnode: 50000, Discord: 2000,
  Twitter: 280, Slack: 4000, Other: 10000
};

function getStatus(id) {
  return StateManager.get().communityStatuses[id] || 'Not Started';
}

function cycleStatus(id) {
  const current = getStatus(id);
  const idx = STATUS_FLOW.indexOf(current);
  const next = STATUS_FLOW[(idx + 1) % STATUS_FLOW.length];
  const prev = current;
  StateManager.updateStatus(id, next);
  // Auto-increment content pieces KPI when marked as Posted
  if (next === 'Posted' && prev !== 'Posted') {
    const newVal = StateManager.get().kpis.contentPieces.value + 1;
    StateManager.updateKPI('contentPieces', newVal);
    renderKPIs();
  }
  renderCommunityGrid();
  renderProgressIndicator();
}

function showToast(msg) {
  const toast = document.getElementById('copyToast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

// ===== DEBOUNCE =====
function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

// ===== SORTING =====
function getSorted(list) {
  const sortBy = StateManager.get().sortBy || 'score';
  const sorted = [...list];
  switch (sortBy) {
    case 'score': sorted.sort((a, b) => b.score - a.score); break;
    case 'members': sorted.sort((a, b) => b.members - a.members); break;
    case 'platform': sorted.sort((a, b) => a.platform.localeCompare(b.platform)); break;
    case 'tier': sorted.sort((a, b) => a.tier - b.tier); break;
    case 'status': sorted.sort((a, b) => {
      const ai = STATUS_FLOW.indexOf(getStatus(a.id));
      const bi = STATUS_FLOW.indexOf(getStatus(b.id));
      return ai - bi;
    }); break;
    case 'name': sorted.sort((a, b) => a.name.localeCompare(b.name)); break;
    default: sorted.sort((a, b) => b.score - a.score);
  }
  return sorted;
}

// ===== RENDER: STATS =====
function renderStats() {
  const totalReach = communities.reduce((s, c) => s + c.members, 0);
  const tier1Count = communities.filter(c => c.tier === 1).length;
  const platforms = new Set(communities.map(c => c.platform)).size;
  const avgScore = Math.round(communities.reduce((s, c) => s + c.score, 0) / communities.length);

  document.getElementById('statsBar').innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Reach</div><div class="stat-value">${formatMembers(totalReach)}</div><div class="stat-change up">${upArrow} Across ${communities.length} communities</div></div>
    <div class="stat-card"><div class="stat-label">Tier 1 Communities</div><div class="stat-value">${tier1Count}</div><div class="stat-change up">${upArrow} Launch Day priority</div></div>
    <div class="stat-card"><div class="stat-label">Platforms</div><div class="stat-value">${platforms}</div><div class="stat-change up">${upArrow} Multi-channel coverage</div></div>
    <div class="stat-card"><div class="stat-label">Avg Engagement Score</div><div class="stat-value">${avgScore}</div><div class="stat-change up">${upArrow} 6-factor weighted</div></div>
  `;
}

// ===== RENDER: KPIs =====
function renderKPIs() {
  const kpis = StateManager.get().kpis;
  const items = [
    { key: 'demoBookings', label: 'Demo Bookings', gradient: 'var(--gradient-1)' },
    { key: 'trialSignups', label: 'Trial Signups', gradient: 'var(--gradient-2)' },
    { key: 'contentPieces', label: 'Content Pieces', gradient: 'var(--gradient-3)' },
    { key: 'linkedinFollowers', label: 'LinkedIn Followers', gradient: 'var(--gradient-1)' }
  ];

  document.getElementById('kpiBar').innerHTML = items.map(item => {
    const kpi = kpis[item.key];
    const pct = Math.min(100, Math.round((kpi.value / kpi.target) * 100));
    const barColor = pct >= 100 ? 'var(--accent-green)' : pct >= 50 ? 'var(--accent-blue)' : 'var(--accent-orange)';
    return `<div class="kpi-card">
      <div class="kpi-label">${item.label}</div>
      <div class="kpi-value-row">
        <span class="kpi-value" onclick="editKPI('${item.key}')" data-tooltip="Click to edit">${kpi.value.toLocaleString()}</span>
        <span class="kpi-target">/ ${kpi.target.toLocaleString()}</span>
      </div>
      <div class="kpi-progress"><div class="kpi-progress-fill" style="width:${pct}%;background:${barColor}"></div></div>
    </div>`;
  }).join('');
}

function editKPI(key) {
  const kpi = StateManager.get().kpis[key];
  const newVal = prompt(`Enter new value for ${key}:`, kpi.value);
  if (newVal === null) return;
  const num = parseInt(newVal, 10);
  if (isNaN(num) || num < 0) return;
  StateManager.updateKPI(key, num);
  renderKPIs();
}

// ===== RENDER: PROGRESS INDICATOR =====
function renderProgressIndicator() {
  const statuses = StateManager.get().communityStatuses;
  const posted = communities.filter(c => statuses[c.id] === 'Posted' || statuses[c.id] === 'Tracking').length;
  const total = communities.length;
  const pct = Math.round((posted / total) * 100);

  document.getElementById('progressIndicator').innerHTML = `
    <div class="progress-text"><span>${posted}</span> / ${total} communities posted</div>
    <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
  `;
}

// ===== RENDER: COMMUNITY GRID =====
let currentFilter = 'all';

function renderCommunityGrid() {
  const grid = document.getElementById('communityGrid');
  const state = StateManager.get();
  const search = (document.getElementById('searchBox')?.value || '').toLowerCase();
  const statusFilter = state.statusFilter || 'all';
  const activePersonas = state.activePersonas || [];

  let filtered = communities;
  if (currentFilter !== 'all') filtered = filtered.filter(c => c.platform === currentFilter);
  if (statusFilter !== 'all') filtered = filtered.filter(c => getStatus(c.id) === statusFilter);
  if (activePersonas.length > 0) filtered = filtered.filter(c => c.personas.some(p => activePersonas.includes(p)));
  if (search) filtered = filtered.filter(c =>
    c.name.toLowerCase().includes(search) ||
    c.angle.toLowerCase().includes(search) ||
    c.platform.toLowerCase().includes(search)
  );

  filtered = getSorted(filtered);

  grid.innerHTML = filtered.map(c => {
    const status = getStatus(c.id);
    const note = state.communityNotes[c.id] || '';
    const editedAngle = state.communityAngles[c.id];
    const isEdited = editedAngle && editedAngle !== c.angle;
    const displayAngle = editedAngle || c.angle;
    const hasDraft = !!state.drafts[c.id];
    const bd = getScoreBreakdown(c);

    return `<div class="community-card" data-tier="${c.tier}">
      ${hasDraft ? '<div class="draft-indicator" data-tooltip="Draft saved"></div>' : ''}
      <div class="card-top">
        <div class="card-top-left">
          <span class="card-platform ${getPlatformClass(c.platform)}">${c.platform}</span>
          <span class="card-tier tier-${c.tier}">Tier ${c.tier}</span>
        </div>
        <span class="status-badge ${STATUS_CLASSES[status]}" onclick="cycleStatus('${c.id}')" data-tooltip="Click to advance">${status}</span>
      </div>
      <div class="card-name-row">
        <span class="card-name">${c.name}</span>
        <a href="${c.url}" target="_blank" rel="noopener" class="card-link" data-tooltip="Open community">
          <svg viewBox="0 0 16 16" fill="none"><path d="M6 3H3v10h10v-3M9 2h5v5M14 2L7 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </a>
      </div>
      <div class="card-members">${formatMembers(c.members)} members &middot; ${c.schedule}</div>
      <div class="persona-badges">${c.personas.map(p => `<span class="persona-badge">${p}</span>`).join('')}</div>
      <div class="card-angle" onclick="startEditAngle('${c.id}', this)" data-tooltip="Click to edit">${displayAngle}</div>
      ${isEdited ? `<div class="card-angle-actions"><span class="angle-edited-badge">Edited</span><button class="card-action-btn" onclick="resetAngle('${c.id}');event.stopPropagation()">Reset</button></div>` : ''}
      <div class="card-notes">
        <button class="card-notes-toggle" onclick="toggleNotes('${c.id}', this)">${note ? 'Notes (saved)' : '+ Add notes'}</button>
        <textarea class="card-notes-area" id="notes-${c.id}" style="display:${note ? 'block' : 'none'}" placeholder="Add notes..." oninput="saveNote('${c.id}', this.value)">${note}</textarea>
      </div>
      <div class="card-meta">
        <span class="meta-tag meta-score" onclick="toggleBreakdown('bd-${c.id}')" style="cursor:pointer" data-tooltip="Click for breakdown">${c.score}/99</span>
        <span class="meta-tag">${c.bestTime}</span>
      </div>
      <div class="score-breakdown" id="bd-${c.id}" style="display:none">
        <div class="score-breakdown-row"><span class="label">Members (20%)</span><span class="value">${(bd.members * 20).toFixed(1)}</span></div>
        <div class="score-breakdown-row"><span class="label">Tier (25%)</span><span class="value">${(bd.tier * 25).toFixed(1)}</span></div>
        <div class="score-breakdown-row"><span class="label">Platform (10%)</span><span class="value">${(bd.platform * 10).toFixed(1)}</span></div>
        <div class="score-breakdown-row"><span class="label">Topic Relevance (20%)</span><span class="value">${(bd.topicRelevance * 20).toFixed(1)}</span></div>
        <div class="score-breakdown-row"><span class="label">Promo Tolerance (15%)</span><span class="value">${(bd.selfPromoTolerance * 15).toFixed(1)}</span></div>
        <div class="score-breakdown-row"><span class="label">Timing (10%)</span><span class="value">${(bd.timingBonus * 10).toFixed(1)}</span></div>
      </div>
      <div class="card-actions">
        <button class="card-action-btn ${hasDraft ? 'has-draft' : ''}" onclick="openDraftComposer('${c.id}')">
          <svg viewBox="0 0 16 16" fill="none" width="12" height="12"><path d="M2 11.5V14h2.5L12.06 6.44 9.56 3.94 2 11.5zM14.35 4.15a.67.67 0 000-.95l-1.55-1.55a.67.67 0 00-.95 0L10.6 2.9l2.5 2.5 1.25-1.25z" fill="currentColor"/></svg>
          ${hasDraft ? 'Edit Draft' : 'Draft Post'}
        </button>
      </div>
    </div>`;
  }).join('');
}

function toggleBreakdown(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function toggleNotes(id, btn) {
  const area = document.getElementById('notes-' + id);
  if (area.style.display === 'none') {
    area.style.display = 'block';
    area.focus();
  } else {
    area.style.display = 'none';
  }
}

const saveNote = debounce(function (id, value) {
  StateManager.updateNotes(id, value);
}, 500);

function startEditAngle(id, el) {
  const state = StateManager.get();
  const current = state.communityAngles[id] || communities.find(c => c.id === id).angle;
  const textarea = document.createElement('textarea');
  textarea.className = 'card-angle-editing';
  textarea.value = current;
  el.replaceWith(textarea);
  textarea.focus();

  const save = () => {
    const newAngle = textarea.value.trim();
    if (newAngle) {
      StateManager.updateAngle(id, newAngle);
    }
    renderCommunityGrid();
  };
  textarea.addEventListener('blur', save);
  textarea.addEventListener('keydown', e => {
    if (e.key === 'Escape') { textarea.blur(); }
  });
}

function resetAngle(id) {
  StateManager.deleteAngle(id);
  renderCommunityGrid();
}

// ===== DRAFT COMPOSER =====
let currentDraftId = null;

function openDraftComposer(id) {
  currentDraftId = id;
  const c = communities.find(x => x.id === id);
  const state = StateManager.get();
  const draft = state.drafts[id] || {};
  const angle = state.communityAngles[id] || c.angle;
  const limit = PLATFORM_CHAR_LIMITS[c.platform] || 10000;

  document.getElementById('draftCommunityName').textContent = c.name;
  document.getElementById('draftTitle').value = draft.title || '';
  document.getElementById('draftBody').value = draft.body || angle;
  document.getElementById('draftCharLimit').dataset.limit = limit;
  updateCharCounter();

  document.getElementById('draftModal').classList.add('open');
}

function closeDraftComposer() {
  document.getElementById('draftModal').classList.remove('open');
  currentDraftId = null;
}

function updateCharCounter() {
  const body = document.getElementById('draftBody').value;
  const limit = parseInt(document.getElementById('draftCharLimit').dataset.limit, 10);
  const counter = document.getElementById('draftCharLimit');
  counter.textContent = `${body.length} / ${limit}`;
  counter.className = body.length > limit ? 'char-counter over' : 'char-counter';
}

function saveDraft() {
  if (!currentDraftId) return;
  const title = document.getElementById('draftTitle').value;
  const body = document.getElementById('draftBody').value;
  StateManager.saveDraftAPI(currentDraftId, title, body);
  if (getStatus(currentDraftId) === 'Not Started') {
    StateManager.updateStatus(currentDraftId, 'Drafted');
  }
  closeDraftComposer();
  renderCommunityGrid();
  renderProgressIndicator();
  showToast('Draft saved');
}

function copyDraft() {
  const title = document.getElementById('draftTitle').value;
  const body = document.getElementById('draftBody').value;
  const text = title ? `${title}\n\n${body}` : body;
  navigator.clipboard.writeText(text);
  showToast('Copied to clipboard');
}

// ===== RENDER: PLATFORM CHART (Chart.js donut) =====
let donutChart = null;

function renderDonutChart() {
  const ctx = document.getElementById('donutChartCanvas');
  if (!ctx) return;
  const platforms = {};
  communities.forEach(c => {
    if (!platforms[c.platform]) platforms[c.platform] = 0;
    platforms[c.platform]++;
  });

  const labels = Object.keys(platforms);
  const data = Object.values(platforms);
  const colors = ['#ff7849', '#5b8def', '#60a5fa', '#818cf8', '#60a5fa', '#f472b6', '#a78bfa'];

  if (donutChart) donutChart.destroy();
  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors.slice(0, labels.length), borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: getComputedStyle(document.body).getPropertyValue('--text-secondary').trim(), font: { family: 'Inter', size: 12 }, padding: 16 } }
      },
      cutout: '65%'
    }
  });
}

// ===== RENDER: ENGAGEMENT LINE CHART =====
let lineChart = null;

function renderLineChart() {
  const ctx = document.getElementById('lineChartCanvas');
  if (!ctx) return;
  const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6', 'Week 7', 'Week 8'];
  const predicted = [92, 88, 78, 72, 82, 90, 80, 74];

  if (lineChart) lineChart.destroy();
  lineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: weeks,
      datasets: [{
        label: 'Predicted Engagement %',
        data: predicted,
        borderColor: '#5b8def',
        backgroundColor: 'rgba(91,141,239,0.1)',
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#5b8def',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: false, min: 60, max: 100, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#4e5a74', font: { family: 'Inter' } } },
        x: { grid: { display: false }, ticks: { color: '#4e5a74', font: { family: 'Inter' } } }
      }
    }
  });
}

// ===== RENDER: RADAR CHART =====
let radarChart = null;

function renderRadarChart() {
  const ctx = document.getElementById('radarChartCanvas');
  if (!ctx) return;
  const signals = [
    { label: 'AI Agent Context', value: 94 },
    { label: 'MCP Adoption', value: 89 },
    { label: 'Multi-Agent Orch.', value: 82 },
    { label: 'Tool Fatigue', value: 71 },
    { label: 'Self-Hosted AI', value: 86 },
    { label: 'Enterprise Gov.', value: 77 }
  ];

  if (radarChart) radarChart.destroy();
  radarChart = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: signals.map(s => s.label),
      datasets: [{
        label: 'Confidence',
        data: signals.map(s => s.value),
        borderColor: '#a78bfa',
        backgroundColor: 'rgba(167,139,250,0.15)',
        borderWidth: 2,
        pointBackgroundColor: '#a78bfa',
        pointBorderColor: '#fff',
        pointBorderWidth: 1,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        r: {
          beginAtZero: true,
          max: 100,
          grid: { color: 'rgba(255,255,255,0.06)' },
          angleLines: { color: 'rgba(255,255,255,0.06)' },
          pointLabels: { color: '#8a95b0', font: { family: 'Inter', size: 11 } },
          ticks: { display: false }
        }
      }
    }
  });
}

// ===== RENDER: HISTOGRAM =====
let histogramChart = null;

function renderHistogram() {
  const ctx = document.getElementById('histogramCanvas');
  if (!ctx) return;
  const buckets = [
    { label: '1-20', count: 0 },
    { label: '21-40', count: 0 },
    { label: '41-60', count: 0 },
    { label: '61-80', count: 0 },
    { label: '81-99', count: 0 }
  ];
  communities.forEach(c => {
    if (c.score <= 20) buckets[0].count++;
    else if (c.score <= 40) buckets[1].count++;
    else if (c.score <= 60) buckets[2].count++;
    else if (c.score <= 80) buckets[3].count++;
    else buckets[4].count++;
  });

  if (histogramChart) histogramChart.destroy();
  histogramChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: buckets.map(b => b.label),
      datasets: [{
        label: 'Communities',
        data: buckets.map(b => b.count),
        backgroundColor: ['#f87171', '#fbbf24', '#5b8def', '#34d399', '#a78bfa'],
        borderWidth: 0,
        borderRadius: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#4e5a74', font: { family: 'Inter' }, stepSize: 5 } },
        x: { grid: { display: false }, ticks: { color: '#4e5a74', font: { family: 'Inter' } } }
      }
    }
  });
}

// ===== RENDER: TRENDS =====
function renderTrends() {
  document.getElementById('trendStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Peak Engagement Week</div><div class="stat-value">Week 1</div><div class="stat-change up">${upArrow} Launch momentum</div></div>
    <div class="stat-card"><div class="stat-label">Predicted Viral Potential</div><div class="stat-value">78%</div><div class="stat-change up">${upArrow} Based on community fit</div></div>
    <div class="stat-card"><div class="stat-label">Sustained Interest</div><div class="stat-value">6 wks</div><div class="stat-change up">${upArrow} Above baseline</div></div>
    <div class="stat-card"><div class="stat-label">Content Decay Rate</div><div class="stat-value">-8%/wk</div><div class="stat-change down">${upArrow} After initial spike</div></div>
  `;

  const signals = [
    { title: "AI Agent Context Management", signal: "Rising", confidence: 94, direction: "up", detail: "Search volume for 'AI agent context' up 340% in 6 months. r/ClaudeAI and r/cursor discussions about context drift tripled.", communities: ["r/ClaudeAI", "r/cursor", "r/ChatGPTCoding"] },
    { title: "MCP Protocol Adoption", signal: "Accelerating", confidence: 89, direction: "up", detail: "MCP-related repos on GitHub grew 5x. Anthropic's MCP ecosystem expanding rapidly, creating natural demand.", communities: ["Anthropic / Claude Discord", "@MCP_Community", "#ai"] },
    { title: "Multi-Agent Orchestration", signal: "Emerging", confidence: 82, direction: "up", detail: "Teams running 3+ AI agents simultaneously is becoming standard. Pain point of conflicting outputs is intensifying.", communities: ["r/ExperiencedDevs", "r/devops", "r/softwarearchitecture"] },
    { title: "Developer Tool Fatigue", signal: "Stabilizing", confidence: 71, direction: "neutral", detail: "Some saturation in 'yet another dev tool' messaging. Position as infrastructure layer, not just another tool.", communities: ["r/programming", "Show HN", "Indie Hackers"] },
    { title: "Self-Hosted AI Tools", signal: "Growing", confidence: 86, direction: "up", detail: "r/selfhosted and r/LocalLLaMA showing strong demand for tools that keep data local. BYOK angle resonates.", communities: ["r/selfhosted", "r/LocalLLaMA", "#developer-tools"] },
    { title: "Enterprise AI Governance", signal: "Emerging", confidence: 77, direction: "up", detail: "CTOs asking about audit trails for AI-generated code. Compliance and governance becoming buying criteria.", communities: ["CTO Craft Slack", "Rands Leadership Slack", "#devops (Hashnode)"] },
  ];

  document.getElementById('trendSignals').innerHTML = signals.map(s => {
    const color = s.direction === 'up' ? 'var(--accent-green)' : s.direction === 'down' ? 'var(--accent-red)' : 'var(--accent-orange)';
    const grad = s.direction === 'up' ? 'linear-gradient(90deg, #34d399, #22d3ee)' : s.direction === 'down' ? 'linear-gradient(90deg, #f87171, #fbbf24)' : 'linear-gradient(90deg, #fbbf24, #f59e0b)';
    const commTags = s.communities ? `<div class="signal-communities">${s.communities.map(c =>
      `<span class="signal-comm-tag" onclick="filterFromSignal('${c.replace(/'/g, "\\'")}')">${c}</span>`
    ).join('')}</div>` : '';
    return `<div class="prediction-card">
      <div class="pred-header">
        <div><div style="font-size:15px;font-weight:700;letter-spacing:-0.2px">${s.title}</div><div style="font-size:12px;color:${color};font-weight:600;margin-top:6px">${s.signal}</div></div>
        <div><div class="pred-score">${s.confidence}</div><div class="pred-label">Confidence</div></div>
      </div>
      <div class="confidence-bar"><div class="confidence-fill" style="width:${s.confidence}%;background:${grad}"></div></div>
      <p style="font-size:13px;color:var(--text-secondary);line-height:1.6">${s.detail}</p>
      ${commTags}
    </div>`;
  }).join('');
}

function filterFromSignal(communityName) {
  // Switch to dashboard tab and set search to the community name
  document.getElementById('searchBox').value = communityName;
  switchTab('dashboard', document.querySelector('.nav-tab'));
  renderCommunityGrid();
}

// ===== RENDER: PREDICTIONS =====
function renderPredictions() {
  const topCommunities = [...communities].sort((a, b) => b.score - a.score).slice(0, 12);

  document.getElementById('predStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Highest Predicted Score</div><div class="stat-value">${topCommunities[0].score}</div><div class="stat-change up">${upArrow} ${topCommunities[0].name}</div></div>
    <div class="stat-card"><div class="stat-label">Communities Above 80</div><div class="stat-value">${communities.filter(c => c.score >= 80).length}</div><div class="stat-change up">${upArrow} High engagement predicted</div></div>
    <div class="stat-card"><div class="stat-label">Best Platform</div><div class="stat-value">Reddit</div><div class="stat-change up">${upArrow} Highest avg score</div></div>
    <div class="stat-card"><div class="stat-label">Model Confidence</div><div class="stat-value">87%</div><div class="stat-change up">${upArrow} 6-factor model</div></div>
  `;

  document.getElementById('predictionGrid').innerHTML = topCommunities.map(c => {
    const viralChance = Math.round(c.score * 0.7 + c.topicRelevance * 15 + c.selfPromoTolerance * 10);
    const estimatedViews = Math.round(c.members * (c.score / 100) * 0.02);
    const estimatedComments = Math.round(estimatedViews * 0.03);
    const grad = c.score >= 80 ? 'linear-gradient(90deg, #34d399, #22d3ee)' : c.score >= 60 ? 'linear-gradient(90deg, #5b8def, #a78bfa)' : 'linear-gradient(90deg, #fbbf24, #f59e0b)';

    return `<div class="prediction-card">
      <div class="pred-header">
        <div><div style="font-size:15px;font-weight:700;letter-spacing:-0.2px">${c.name}</div><span class="card-platform ${getPlatformClass(c.platform)}" style="margin-top:8px;display:inline-flex">${c.platform}</span></div>
        <div><div class="pred-score">${c.score}</div><div class="pred-label">Engagement</div></div>
      </div>
      <div class="confidence-bar"><div class="confidence-fill" style="width:${c.score}%;background:${grad}"></div></div>
      <div class="pred-details">
        <div class="pred-detail"><span class="pred-detail-label">Viral Potential</span><span class="pred-detail-value">${Math.min(99, viralChance)}%</span></div>
        <div class="pred-detail"><span class="pred-detail-label">Est. Views</span><span class="pred-detail-value">${formatMembers(estimatedViews)}</span></div>
        <div class="pred-detail"><span class="pred-detail-label">Est. Comments</span><span class="pred-detail-value">${estimatedComments}</span></div>
        <div class="pred-detail"><span class="pred-detail-label">Best Window</span><span class="pred-detail-value">${c.bestTime}</span></div>
        <div class="pred-detail"><span class="pred-detail-label">Schedule</span><span class="pred-detail-value">${c.schedule}</span></div>
      </div>
    </div>`;
  }).join('');
}

// ===== RENDER: TOPICS =====
function renderTopics() {
  const topics = [
    { title: "Shared Knowledge Layer for AI Agents", desc: "Position Uzera as the missing infrastructure layer that connects all AI coding agents to a single source of truth.", tags: ["Infrastructure", "Multi-Agent", "Context"], score: 96, platforms: "Reddit, HN, Dev.to, Product Hunt" },
    { title: "Context Drift is Costing You Hours", desc: "Lead with the problem: every AI coding agent starts from scratch each session. Quantify the cost.", tags: ["Pain Point", "Productivity", "Teams"], score: 93, platforms: "r/ExperiencedDevs, r/devops, LinkedIn" },
    { title: "Knowledge Tree vs RAG/Embeddings", desc: "Technical differentiation explaining why structured Knowledge Trees outperform traditional RAG for codebase context.", tags: ["Technical", "Architecture", "ML"], score: 91, platforms: "r/MachineLearning, HN, r/LocalLLaMA" },
    { title: "MCP Integration Deep Dive", desc: "Show exactly how Uzera plugs into Claude Code, Cursor, and Copilot via MCP. Demo-driven content.", tags: ["Tutorial", "MCP", "Integration"], score: 89, platforms: "r/ClaudeAI, r/cursor, Dev.to #tutorial" },
    { title: "Self-Hosted AI Agent Memory", desc: "Emphasize the self-hosted, BYOK, local-first angle. No code leaves your environment.", tags: ["Self-Hosted", "Privacy", "Enterprise"], score: 87, platforms: "r/selfhosted, r/LocalLLaMA, HN" },
    { title: "Hash-Chained Audit Trails", desc: "Every AI decision is logged with tamper-proof audit trails. Position for DevOps and compliance audiences.", tags: ["DevOps", "Compliance", "Audit"], score: 84, platforms: "r/devops, CTO Craft, Dev.to #devops" },
    { title: "Architecture Decision Enforcement", desc: "Show how Knowledge Trees enforce architecture patterns across all AI agents.", tags: ["Architecture", "Standards", "Quality"], score: 82, platforms: "r/softwarearchitecture, r/ExperiencedDevs" },
    { title: "From Vibe Coding to Team Coding", desc: "Fun angle: vibe coding works solo, but when your team has 4 agents making different decisions, you need shared context.", tags: ["Teams", "Culture", "Trending"], score: 80, platforms: "r/vibecoding, r/SideProject, Twitter/X" },
    { title: "5-Minute Setup Tutorial", desc: "Quick-start content: connect Uzera to Claude Code + Cursor in under 5 minutes.", tags: ["Tutorial", "Quick Start", "SEO"], score: 78, platforms: "Dev.to #tutorial, Hashnode, YouTube" },
    { title: "Build Story: Why We Built This", desc: "Founder narrative about identifying the multi-agent context problem and building Uzera.", tags: ["Narrative", "Transparency", "Founder"], score: 75, platforms: "Indie Hackers, LinkedIn, r/startups" },
  ];

  document.getElementById('topicList').innerHTML = topics.map((t, i) => `
    <div class="topic-card">
      <div class="topic-rank ${i < 3 ? 'top-3' : ''}">#${i + 1}</div>
      <div class="topic-info">
        <h3>${t.title}</h3>
        <p>${t.desc}</p>
        <div class="topic-tags">
          ${t.tags.map(tag => `<span class="topic-tag">${tag}</span>`).join('')}
          <span class="meta-tag" style="color:var(--text-muted);font-size:10px">${t.platforms}</span>
        </div>
      </div>
      <div class="topic-score-block">
        <div class="topic-score">${t.score}</div>
        <div class="topic-score-label">Resonance</div>
      </div>
    </div>
  `).join('');
}

// ===== RENDER: TIMING =====
function renderTiming() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const platforms = [
    { name: 'Reddit', hours: [0,5,5,5,4,1,1] },
    { name: 'Dev.to', hours: [4,5,4,3,2,1,0] },
    { name: 'Hashnode', hours: [4,5,4,3,2,1,0] },
    { name: 'Hacker News', hours: [2,5,5,4,3,1,0] },
    { name: 'Discord', hours: [3,4,4,4,3,2,2] },
    { name: 'Twitter/X', hours: [3,5,4,5,3,1,1] },
    { name: 'Product Hunt', hours: [1,5,4,5,2,0,0] },
    { name: 'LinkedIn', hours: [3,5,5,5,3,0,0] },
    { name: 'Indie Hackers', hours: [4,4,4,3,2,1,0] },
    { name: 'Slack', hours: [3,4,4,4,3,0,0] },
  ];

  const grid = document.getElementById('heatmapGrid');
  let html = '<div class="heatmap-header"></div>';
  days.forEach(d => { html += `<div class="heatmap-header">${d}</div>`; });

  platforms.forEach(p => {
    html += `<div class="heatmap-row-label">${p.name}</div>`;
    p.hours.forEach(h => {
      const labels = ['Avoid', 'Low', 'Medium', 'Good', 'Great', 'Best'];
      html += `<div class="heatmap-cell heat-${h}">${labels[h]}</div>`;
    });
  });
  grid.innerHTML = html;

  const insights = [
    { title: "Reddit Sweet Spot", detail: "Tuesday-Thursday, 8-10 AM EST. Posts during this window get 3x more upvotes.", score: "Tue-Thu", label: "8-10 AM EST" },
    { title: "Hacker News Window", detail: "Show HN posts perform best Tue-Wed morning, 8-11 AM EST. Get 3-5 early upvotes.", score: "Tue-Wed", label: "8-11 AM EST" },
    { title: "Product Hunt Launch", detail: "Launch at 12:01 AM PST for full day of voting. Tuesday-Thursday only.", score: "Tue-Thu", label: "12:01 AM PST" },
    { title: "Dev.to Digest", detail: "Mon-Wed, 7-9 AM UTC. Early-week posts get featured in weekly digest.", score: "Mon-Wed", label: "7-9 AM UTC" },
    { title: "LinkedIn Engagement", detail: "Tue-Thu, 8-10 AM local time. First 60 minutes determines algorithmic reach.", score: "Tue-Thu", label: "8-10 AM local" },
    { title: "Discord Activity Peaks", detail: "10 AM - 2 PM EST sees highest activity. Post in project showcase channels.", score: "Daily", label: "10AM-2PM EST" },
  ];

  document.getElementById('timingInsights').innerHTML = insights.map(ins => `
    <div class="prediction-card">
      <div class="pred-header">
        <div style="font-size:15px;font-weight:700;letter-spacing:-0.2px">${ins.title}</div>
        <div><div class="pred-score" style="font-size:18px">${ins.score}</div><div class="pred-label">${ins.label}</div></div>
      </div>
      <p style="font-size:13px;color:var(--text-secondary);line-height:1.6;margin-top:14px">${ins.detail}</p>
    </div>
  `).join('');
}

// ===== RENDER: TIMELINE =====
function renderTimeline() {
  const phases = [
    { phase: "Pre-Launch", title: "Seed the Problem", desc: "Post open-ended questions in discussion communities to validate the pain point and build awareness.", communities: ["Ask HN", "Dev.to #discuss", "r/ExperiencedDevs"] },
    { phase: "Launch Day", title: "Full-Scale Launch Blitz", desc: "Coordinated launch across all Tier 1 communities. Product Hunt at midnight PST, then Reddit/HN/Twitter at 8 AM EST.", communities: ["Product Hunt", "Show HN", "r/programming", "r/devops", "r/ChatGPTCoding", "r/ClaudeAI", "r/cursor", "Dev.to #showdev", "Anthropic Discord", "Cursor Discord", "LinkedIn", "Twitter/X", "Indie Hackers"] },
    { phase: "Week 1", title: "Expand to Tier 2 Communities", desc: "Roll out to Tier 2 communities with refined messaging based on Launch Day feedback.", communities: ["r/webdev", "r/selfhosted", "r/MachineLearning", "r/LocalLLaMA", "r/SideProject", "Dev.to #ai", "Dev.to #productivity", "Dev.to #tutorial", "Hashnode #developer-tools", "Python Discord", "Programmer's Hangout", "DevOps Chat Slack", "CTO Craft Slack", "Lobste.rs"] },
    { phase: "Week 2+", title: "Long-Tail & Tier 3 Expansion", desc: "Content marketing in niche communities. Language-specific examples, tutorial content for long-term SEO.", communities: ["r/vibecoding", "r/learnprogramming", "r/startups", "r/SaaS", "r/softwarearchitecture", "Dev.to #devops", "Dev.to #webdev", "Hashnode #devops", "Hashnode #web-development", "Reactiflux", "Hacker Noon", "Medium publications", "daily.dev"] },
    { phase: "Ongoing", title: "Community Engagement & Content Flywheel", desc: "Regular engagement in top-performing communities. Respond to every comment. Share user stories.", communities: ["All high-performing communities", "Twitter/X engagement", "Blog cross-posting"] }
  ];

  document.getElementById('launchTimeline').innerHTML = phases.map((p, i) => `
    <div class="timeline-item ${i <= 1 ? 'active' : ''}">
      <div class="timeline-phase">${p.phase}</div>
      <div class="timeline-title">${p.title}</div>
      <div class="timeline-desc">${p.desc}</div>
      <div class="timeline-communities">
        ${p.communities.map(c => `<span class="timeline-comm-tag">${c}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

// ===== RENDER: RULES =====
function renderRules() {
  const rules = [
    { num: 1, title: "Read the community rules first", desc: "Every subreddit, Discord, and Slack has its own self-promotion policy. Some ban it entirely. Getting banned on launch day is worse than not posting at all." },
    { num: 2, title: "Do not post the same text everywhere", desc: "Rewrite for each community. Reddit hates marketing speak. HN wants technical depth. Dev.to wants tutorials. Adjust tone." },
    { num: 3, title: "Lead with the problem, not the product", desc: "'How do you keep AI agents consistent?' works better than 'Check out Uzera!' in every single community." },
    { num: 4, title: "Respond to every comment within 2 hours", desc: "Non-negotiable on launch day. Communities reward engaged founders and punish drive-by promoters." },
    { num: 5, title: "Track everything with UTM parameters", desc: "Every link you post should have a unique utm_source so you know which communities actually send traffic." },
    { num: 6, title: "Seed before you sell", desc: "Post the 'problem' question in 3-5 communities at least one week before launch." },
  ];

  document.getElementById('rulesList').innerHTML = rules.map(r => `
    <div class="topic-card">
      <div class="topic-rank top-3">#${r.num}</div>
      <div class="topic-info">
        <h3>${r.title}</h3>
        <p>${r.desc}</p>
      </div>
    </div>
  `).join('');

  const utms = [
    { platform: "Reddit r/programming", utm: "reddit_programming" },
    { platform: "Dev.to #showdev", utm: "devto_showdev" },
    { platform: "Hacker News", utm: "hackernews" },
    { platform: "Product Hunt", utm: "producthunt" },
    { platform: "Indie Hackers", utm: "indiehackers" },
    { platform: "Reddit r/devops", utm: "reddit_devops" },
    { platform: "Reddit r/ClaudeAI", utm: "reddit_claudeai" },
    { platform: "Reddit r/cursor", utm: "reddit_cursor" },
    { platform: "LinkedIn", utm: "linkedin" },
    { platform: "Twitter/X", utm: "twitter" },
    { platform: "Discord Anthropic", utm: "discord_anthropic" },
    { platform: "Hashnode", utm: "hashnode" },
  ];

  document.getElementById('utmLinks').innerHTML = utms.map(u => `
    <div class="prediction-card" style="cursor:pointer" onclick="copyUTM('${u.utm}')">
      <div style="font-size:13px;font-weight:700;margin-bottom:10px;letter-spacing:-0.2px">${u.platform}</div>
      <code style="font-size:11px;color:var(--accent-cyan);word-break:break-all;background:rgba(34,211,238,0.06);padding:10px 14px;border-radius:8px;display:block;border:1px solid rgba(34,211,238,0.1);font-family:'SF Mono',Monaco,monospace">uzera.com/?utm_source=${u.utm}&utm_medium=community&utm_campaign=launch</code>
      <div style="font-size:11px;color:var(--text-muted);margin-top:10px;text-align:center;font-weight:500">Click to copy</div>
    </div>
  `).join('');
}

function copyUTM(utm) {
  const full = 'https://uzera.com/?utm_source=' + utm + '&utm_medium=community&utm_campaign=launch';
  navigator.clipboard.writeText(full);
  showToast('Copied: ' + utm);
}

// ===== DATA EXPORT =====
function toggleExportMenu() {
  document.getElementById('exportMenu').classList.toggle('open');
}

function exportCSV() {
  const state = StateManager.get();
  const header = 'Name,Platform,Tier,Members,Score,Status,Schedule,Best Time,Notes,Angle\n';
  const rows = communities.map(c => {
    const status = getStatus(c.id);
    const note = (state.communityNotes[c.id] || '').replace(/"/g, '""');
    const angle = (state.communityAngles[c.id] || c.angle).replace(/"/g, '""');
    return `"${c.name}","${c.platform}",${c.tier},${c.members},${c.score},"${status}","${c.schedule}","${c.bestTime}","${note}","${angle}"`;
  }).join('\n');
  downloadFile(header + rows, 'uzera-communities.csv', 'text/csv');
  toggleExportMenu();
}

function exportJSON() {
  const dump = JSON.stringify(StateManager.get(), null, 2);
  downloadFile(dump, 'uzera-state.json', 'application/json');
  toggleExportMenu();
}

function exportMarkdown() {
  const state = StateManager.get();
  const groups = {};
  communities.forEach(c => {
    const key = `Tier ${c.tier} - ${c.schedule}`;
    if (!groups[key]) groups[key] = [];
    const status = getStatus(c.id);
    const check = (status === 'Posted' || status === 'Tracking') ? 'x' : ' ';
    groups[key].push(`- [${check}] **${c.name}** (${c.platform}) - Score: ${c.score} - Status: ${status}`);
  });

  let md = '# Uzera Community Launch Checklist\n\n';
  for (const [group, items] of Object.entries(groups)) {
    md += `## ${group}\n${items.join('\n')}\n\n`;
  }
  downloadFile(md, 'uzera-checklist.md', 'text/markdown');
  toggleExportMenu();
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ===== THEME TOGGLE =====
function toggleTheme() {
  const isLight = document.body.classList.toggle('theme-light');
  StateManager.set('theme', isLight ? 'light' : 'dark');
  StateManager.savePreferences();
  updateThemeIcon();
  // Re-render charts with new colors
  setTimeout(() => {
    renderDonutChart();
    renderLineChart();
    renderRadarChart();
    renderHistogram();
  }, 100);
}

function updateThemeIcon() {
  const btn = document.getElementById('themeToggle');
  const isLight = document.body.classList.contains('theme-light');
  btn.innerHTML = isLight
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>';
}

// ===== TAB SWITCHING =====
function switchTab(tabId, btn) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  const tabEl = document.getElementById('tab-' + tabId);
  tabEl.classList.remove('active');
  void tabEl.offsetWidth;
  tabEl.classList.add('active');
  if (btn) btn.classList.add('active');
  else document.querySelector(`.nav-tab[onclick*="'${tabId}'"]`)?.classList.add('active');
}

// ===== FILTER HANDLERS =====
function filterCommunities(platform, btn) {
  currentFilter = platform;
  btn.parentElement.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderCommunityGrid();
}

function filterByStatus(status, btn) {
  StateManager.set('statusFilter', status);
  StateManager.savePreferences();
  btn.parentElement.querySelectorAll('.filter-btn:not(.persona-active)').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderCommunityGrid();
}

function togglePersonaFilter(persona, btn) {
  const state = StateManager.get();
  const active = state.activePersonas || [];
  const idx = active.indexOf(persona);
  if (idx >= 0) {
    active.splice(idx, 1);
    btn.classList.remove('persona-active');
  } else {
    active.push(persona);
    btn.classList.add('persona-active');
  }
  StateManager.set('activePersonas', active);
  StateManager.savePreferences();
  renderCommunityGrid();
}

function handleSearch(value) {
  renderCommunityGrid();
}

function handleSort(value) {
  StateManager.set('sortBy', value);
  StateManager.savePreferences();
  renderCommunityGrid();
}

// ===== RAG CHAT =====
let chatOpen = false;

function toggleChatPanel() {
  chatOpen = !chatOpen;
  document.getElementById('chatPanel').classList.toggle('open', chatOpen);
}

function askSuggestion(btn) {
  const question = btn.textContent;
  document.getElementById('chatInput').value = question;
  sendChatMessage();
}

async function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const question = input.value.trim();
  if (!question) return;

  input.value = '';
  const messages = document.getElementById('chatMessages');

  // Hide suggestions after first message
  const suggestions = document.getElementById('chatSuggestions');
  if (suggestions) suggestions.style.display = 'none';

  // Add user message
  const userMsg = document.createElement('div');
  userMsg.className = 'chat-message chat-message-user';
  userMsg.innerHTML = `<p>${escapeHtml(question)}</p>`;
  messages.appendChild(userMsg);

  // Add loading indicator
  const loadingMsg = document.createElement('div');
  loadingMsg.className = 'chat-message chat-message-bot loading';
  loadingMsg.innerHTML = '<p>Thinking...</p>';
  messages.appendChild(loadingMsg);
  messages.scrollTop = messages.scrollHeight;

  // Disable send button
  const sendBtn = document.querySelector('.chat-send-btn');
  sendBtn.disabled = true;

  try {
    const result = await apiFetch('/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    });

    messages.removeChild(loadingMsg);

    const botMsg = document.createElement('div');
    botMsg.className = 'chat-message chat-message-bot';

    if (result && result.answer) {
      let html = `<p>${escapeHtml(result.answer).replace(/\n/g, '<br>')}</p>`;
      if (result.sources && result.sources.length > 0) {
        html += `<div class="chat-sources"><details><summary>${result.sources.length} sources</summary>`;
        result.sources.forEach((src, i) => {
          const file = src.metadata?.source || src.metadata?.file || `Source ${i + 1}`;
          html += `<div class="source-item">${escapeHtml(file)}: ${escapeHtml(src.content)}</div>`;
        });
        html += '</details></div>';
      }
      botMsg.innerHTML = html;
    } else {
      botMsg.innerHTML = '<p>Sorry, I couldn\'t get an answer. Make sure the RAG system is configured (OPENAI_API_KEY set and knowledge ingested).</p>';
    }

    messages.appendChild(botMsg);
  } catch (e) {
    messages.removeChild(loadingMsg);
    const errMsg = document.createElement('div');
    errMsg.className = 'chat-message chat-message-bot';
    errMsg.innerHTML = `<p>Error: ${escapeHtml(e.message)}</p>`;
    messages.appendChild(errMsg);
  }

  sendBtn.disabled = false;
  messages.scrollTop = messages.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ===== INIT =====
async function init() {
  // Push any saved settings to backend first
  await pushSavedSettingsToBackend();

  // Load state (localStorage first, then API)
  await StateManager.init();
  const state = StateManager.get();

  // Apply theme before render
  if (state.theme === 'light') {
    document.body.classList.add('theme-light');
  }
  updateThemeIcon();

  // Set sort dropdown
  const sortSelect = document.getElementById('sortSelect');
  if (sortSelect) sortSelect.value = state.sortBy || 'score';

  // Restore persona filter buttons
  const personaBtns = document.querySelectorAll('[data-persona]');
  personaBtns.forEach(btn => {
    if ((state.activePersonas || []).includes(btn.dataset.persona)) {
      btn.classList.add('persona-active');
    }
  });

  // Set date
  document.getElementById('dateDisplay').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  // Render everything
  renderStats();
  renderKPIs();
  renderProgressIndicator();
  renderCommunityGrid();
  renderTrends();
  renderPredictions();
  renderTopics();
  renderTiming();
  renderTimeline();
  renderRules();

  // Init Chart.js charts after DOM is ready
  setTimeout(() => {
    renderDonutChart();
    renderLineChart();
    renderRadarChart();
    renderHistogram();
  }, 200);

  // Close export menu on outside click
  document.addEventListener('click', e => {
    const menu = document.getElementById('exportMenu');
    const wrap = document.querySelector('.export-wrap');
    if (menu && wrap && !wrap.contains(e.target)) {
      menu.classList.remove('open');
    }
  });
}

// Apply theme immediately (before DOMContentLoaded) to avoid flash
(function () {
  try {
    const raw = localStorage.getItem('uzera-trend-observer-state');
    if (raw) {
      const s = JSON.parse(raw);
      if (s.theme === 'light') document.body.classList.add('theme-light');
    }
  } catch {}
})();

document.addEventListener('DOMContentLoaded', init);
