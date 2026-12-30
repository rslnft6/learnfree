CREATE TABLE IF NOT EXISTS catalog_works (
  id TEXT PRIMARY KEY,
  scholar_id TEXT,
  openalex_id TEXT,
  title TEXT NOT NULL,
  doi TEXT,
  source_url TEXT,
  publication_year INTEGER,
  work_type TEXT NOT NULL DEFAULT 'research',
  venue TEXT NOT NULL DEFAULT '',
  citations_count INTEGER NOT NULL DEFAULT 0,
  is_oa INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  source TEXT NOT NULL DEFAULT 'openalex',
  raw_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS catalog_works_scholar
ON catalog_works(scholar_id, publication_year);
CREATE INDEX IF NOT EXISTS catalog_works_status
ON catalog_works(status, publication_year);

CREATE TABLE IF NOT EXISTS catalog_achievement_candidates (
  id TEXT PRIMARY KEY,
  scholar_id TEXT NOT NULL,
  title TEXT NOT NULL,
  title_ar TEXT NOT NULL DEFAULT '',
  year INTEGER,
  kind TEXT NOT NULL DEFAULT 'award',
  description TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  source TEXT NOT NULL DEFAULT 'wikidata',
  raw_json TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS catalog_achievement_candidates_status
ON catalog_achievement_candidates(status, year);
