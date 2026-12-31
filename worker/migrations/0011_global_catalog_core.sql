CREATE TABLE IF NOT EXISTS unified_records (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL DEFAULT '',
  doi TEXT,
  pmid TEXT,
  title TEXT NOT NULL,
  authors TEXT NOT NULL DEFAULT '',
  abstract TEXT NOT NULL DEFAULT '',
  year INTEGER,
  field TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  record_type TEXT NOT NULL DEFAULT 'research',
  source_url TEXT,
  is_free INTEGER NOT NULL DEFAULT 0 CHECK(is_free IN (0,1)),
  open_access INTEGER NOT NULL DEFAULT 0 CHECK(open_access IN (0,1)),
  license TEXT NOT NULL DEFAULT '',
  license_verified INTEGER NOT NULL DEFAULT 0 CHECK(license_verified IN (0,1)),
  citations_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  raw_json TEXT NOT NULL DEFAULT '{}',
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS unified_records_doi_unique
ON unified_records(lower(doi)) WHERE doi IS NOT NULL;
CREATE INDEX IF NOT EXISTS unified_records_search
ON unified_records(status, open_access, is_free, year);
CREATE INDEX IF NOT EXISTS unified_records_source
ON unified_records(source, source_id);

CREATE TABLE IF NOT EXISTS source_sync_runs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('ok','partial','failed')),
  records_seen INTEGER NOT NULL DEFAULT 0,
  records_added INTEGER NOT NULL DEFAULT 0,
  records_updated INTEGER NOT NULL DEFAULT 0,
  cursor TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS source_sync_runs_source_time
ON source_sync_runs(source, started_at);

CREATE TABLE IF NOT EXISTS search_benchmark_cases (
  id TEXT PRIMARY KEY,
  query TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'ar',
  field TEXT NOT NULL DEFAULT '',
  expected_source TEXT NOT NULL DEFAULT '',
  expected_type TEXT NOT NULL DEFAULT 'research',
  minimum_relevance REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS search_benchmark_runs (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL,
  provider_set TEXT NOT NULL DEFAULT '',
  result_count INTEGER NOT NULL DEFAULT 0,
  free_result_count INTEGER NOT NULL DEFAULT 0,
  relevant_result_count INTEGER NOT NULL DEFAULT 0,
  broken_link_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  detail_json TEXT NOT NULL DEFAULT '{}',
  ran_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(case_id) REFERENCES search_benchmark_cases(id) ON DELETE CASCADE
);
