CREATE TABLE IF NOT EXISTS resource_submissions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 4 AND 180),
  source_url TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('research', 'book', 'course', 'dataset', 'scholar', 'heritage')),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  agent_report_json TEXT NOT NULL,
  reviewer_note TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS resource_submissions_url_unique
ON resource_submissions(lower(source_url))
WHERE status IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS resource_submissions_status_date
ON resource_submissions(status, submitted_at);
