PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK(length(author) BETWEEN 1 AND 48),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS messages_room_id_id ON messages(room_id, id);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 8 AND 240),
  authors TEXT NOT NULL DEFAULT '',
  doi TEXT,
  source_url TEXT NOT NULL,
  abstract TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  agent_report_json TEXT NOT NULL,
  reviewer_note TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS submissions_doi_unique ON submissions(lower(doi)) WHERE doi IS NOT NULL;
CREATE INDEX IF NOT EXISTS submissions_status_date ON submissions(status, submitted_at);

INSERT OR IGNORE INTO rooms (id, title, description) VALUES
  ('research-methods', 'Research methods', 'Discuss study design, methods, reproducibility, and evidence.'),
  ('open-science', 'Open science', 'Open access, open data, repositories, and responsible sharing.'),
  ('learning-together', 'Learning together', 'Ask learning questions and share free educational resources.'),
  ('arabic-knowledge', 'Arabic knowledge', 'Research, learning, and scientific resources in Arabic.'),
  ('help-and-feedback', 'Help and feedback', 'Get help using LEARN FREE and suggest improvements.');
