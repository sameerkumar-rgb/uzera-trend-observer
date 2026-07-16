-- Uzera Trend Observer - Supabase Schema
-- Run this in the Supabase SQL Editor

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Table: communities (47 seed rows)
CREATE TABLE IF NOT EXISTS communities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    members INTEGER NOT NULL DEFAULT 0,
    platform TEXT NOT NULL,
    tier INTEGER NOT NULL CHECK (tier IN (1, 2, 3)),
    schedule TEXT NOT NULL,
    angle TEXT NOT NULL,
    best_time TEXT NOT NULL,
    why TEXT NOT NULL,
    url TEXT NOT NULL,
    personas TEXT[] NOT NULL DEFAULT '{}',
    topic_relevance REAL NOT NULL DEFAULT 0.5,
    self_promo_tolerance REAL NOT NULL DEFAULT 0.5,
    timing_bonus REAL NOT NULL DEFAULT 0.5,
    score INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table: user_state (Realtime enabled)
CREATE TABLE IF NOT EXISTS user_state (
    user_id TEXT NOT NULL DEFAULT 'shared',
    community_id TEXT NOT NULL REFERENCES communities(id),
    status TEXT NOT NULL DEFAULT 'Not Started',
    notes TEXT DEFAULT '',
    custom_angle TEXT DEFAULT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, community_id)
);

-- Table: drafts (Realtime enabled)
CREATE TABLE IF NOT EXISTS drafts (
    user_id TEXT NOT NULL DEFAULT 'shared',
    community_id TEXT NOT NULL REFERENCES communities(id),
    title TEXT DEFAULT '',
    body TEXT DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, community_id)
);

-- Table: kpis (Realtime enabled)
CREATE TABLE IF NOT EXISTS kpis (
    user_id TEXT NOT NULL DEFAULT 'shared',
    metric_key TEXT NOT NULL,
    value INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, metric_key)
);

-- Table: user_preferences
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY DEFAULT 'shared',
    theme TEXT DEFAULT 'dark',
    sort_by TEXT DEFAULT 'score',
    active_personas TEXT[] DEFAULT '{}',
    status_filter TEXT DEFAULT 'all'
);

-- Table: documents (pgvector - for langchain-postgres PGVector)
-- Note: langchain-postgres creates its own tables, but we ensure the extension is ready

-- Table: external_cache
CREATE TABLE IF NOT EXISTS external_cache (
    cache_key TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    fetched_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- Enable Realtime on relevant tables
ALTER PUBLICATION supabase_realtime ADD TABLE user_state;
ALTER PUBLICATION supabase_realtime ADD TABLE drafts;
ALTER PUBLICATION supabase_realtime ADD TABLE kpis;

-- Seed default KPIs
INSERT INTO kpis (user_id, metric_key, value, target) VALUES
    ('shared', 'demoBookings', 0, 75),
    ('shared', 'trialSignups', 0, 150),
    ('shared', 'contentPieces', 0, 90),
    ('shared', 'linkedinFollowers', 0, 2500)
ON CONFLICT (user_id, metric_key) DO NOTHING;
