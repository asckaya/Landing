-- Landing D1 Schema (Free-Tier optimized with in-row JSON ring buffers)

CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  iata TEXT NOT NULL DEFAULT 'VPS',
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  region_group TEXT NOT NULL DEFAULT 'apac',
  location TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  kernel TEXT NOT NULL DEFAULT '',
  spec TEXT NOT NULL DEFAULT '',
  arch TEXT NOT NULL DEFAULT '',
  uptime_sec INTEGER NOT NULL DEFAULT 0,
  cpu_pct REAL NOT NULL DEFAULT 0,
  ram_pct REAL NOT NULL DEFAULT 0,
  disk_pct REAL NOT NULL DEFAULT 0,
  load_1 REAL NOT NULL DEFAULT 0,
  load_5 REAL NOT NULL DEFAULT 0,
  load_15 REAL NOT NULL DEFAULT 0,
  rx_mbps REAL NOT NULL DEFAULT 0,
  tx_mbps REAL NOT NULL DEFAULT 0,
  billing_mode TEXT NOT NULL DEFAULT 'both' CHECK (billing_mode IN ('both', 'out', 'in')),
  rx_used_bytes INTEGER NOT NULL DEFAULT 0,
  tx_used_bytes INTEGER NOT NULL DEFAULT 0,
  quota_limit_gb REAL NOT NULL DEFAULT 2048,
  alert_threshold INTEGER NOT NULL DEFAULT 85,
  reset_day INTEGER NOT NULL DEFAULT 1,
  cycle_key TEXT NOT NULL DEFAULT '',
  containers_json TEXT NOT NULL DEFAULT '[]',
  history_json TEXT NOT NULL DEFAULT '[]',
  last_seen_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS web_services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  proto TEXT NOT NULL DEFAULT 'HTTPS',
  category TEXT NOT NULL DEFAULT 'api',
  expected_status INTEGER NOT NULL DEFAULT 200,
  tls_days INTEGER NOT NULL DEFAULT 90,
  tls_issuer TEXT NOT NULL DEFAULT 'Cloudflare / ACME',
  tls_cipher TEXT NOT NULL DEFAULT 'TLS 1.3',
  tls_expire TEXT NOT NULL DEFAULT '',
  checks_json TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS signals (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  level TEXT NOT NULL DEFAULT 'ok' CHECK (level IN ('ok', 'warn', 'alert')),
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL DEFAULT 'vps' CHECK (target_type IN ('vps', 'web')),
  target_id TEXT NOT NULL,
  target_label TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_signals_ts ON signals (ts DESC);
