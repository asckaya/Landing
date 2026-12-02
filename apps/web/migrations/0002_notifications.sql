-- Notification channels (powered by pushoo) & alert deduplication state

CREATE TABLE IF NOT EXISTS notification_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  config_json TEXT NOT NULL DEFAULT '{}',
  events_json TEXT NOT NULL DEFAULT '[]',
  cooldown_min INTEGER NOT NULL DEFAULT 30,
  last_sent_at INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_states (
  key TEXT PRIMARY KEY,
  active INTEGER NOT NULL DEFAULT 0,
  last_notified_at INTEGER NOT NULL DEFAULT 0,
  last_level TEXT NOT NULL DEFAULT 'ok' CHECK (last_level IN ('ok', 'warn', 'alert')),
  cycle_key TEXT NOT NULL DEFAULT ''
);
