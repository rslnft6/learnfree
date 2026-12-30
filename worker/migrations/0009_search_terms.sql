CREATE TABLE IF NOT EXISTS popular_search_terms (
  term TEXT PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'ar',
  search_count INTEGER NOT NULL DEFAULT 1,
  useful_results INTEGER NOT NULL DEFAULT 0,
  free_links INTEGER NOT NULL DEFAULT 0,
  last_searched_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS popular_search_terms_rank
ON popular_search_terms(search_count DESC, useful_results DESC, updated_at DESC);
