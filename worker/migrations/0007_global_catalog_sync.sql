CREATE TABLE IF NOT EXISTS catalog_sync_state (
  source TEXT PRIMARY KEY,
  cursor TEXT NOT NULL DEFAULT '*',
  page_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0,
  last_synced_at TEXT,
  last_error TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS university_catalog_links (
  university_id TEXT NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  label TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'catalog',
  source TEXT NOT NULL DEFAULT 'official',
  verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (university_id, url)
);

CREATE INDEX IF NOT EXISTS university_catalog_links_kind
ON university_catalog_links(kind, verified);
