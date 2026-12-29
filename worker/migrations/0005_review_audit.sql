ALTER TABLE submissions
ADD COLUMN reviewer_name TEXT NOT NULL DEFAULT '';

ALTER TABLE submissions
ADD COLUMN rejection_reason TEXT NOT NULL DEFAULT '';

ALTER TABLE resource_submissions
ADD COLUMN reviewer_name TEXT NOT NULL DEFAULT '';

ALTER TABLE resource_submissions
ADD COLUMN rejection_reason TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS review_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_type TEXT NOT NULL CHECK(submission_type IN ('research', 'resource')),
  submission_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approved', 'rejected')),
  reviewer_name TEXT NOT NULL,
  reviewer_note TEXT NOT NULL DEFAULT '',
  free_access_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(free_access_confirmed IN (0, 1)),
  reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS review_audit_submission
ON review_audit(submission_type, submission_id, reviewed_at);
