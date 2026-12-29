ALTER TABLE submissions
ADD COLUMN free_access_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(free_access_confirmed IN (0, 1));
