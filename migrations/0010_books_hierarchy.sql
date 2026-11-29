CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description TEXT,
  cover_path TEXT,
  unit_count INTEGER NOT NULL DEFAULT 0 CHECK (unit_count >= 0),
  stage TEXT,
  level TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_books_teacher_scope
  ON books(teacher_id, status, stage, level, sort_order);

ALTER TABLE courses
  ADD COLUMN book_id TEXT REFERENCES books(id) ON DELETE SET NULL;

ALTER TABLE courses
  ADD COLUMN cover_path TEXT;

ALTER TABLE courses
  ADD COLUMN stage TEXT;

ALTER TABLE courses
  ADD COLUMN level TEXT;

CREATE INDEX IF NOT EXISTS idx_courses_book_scope
  ON courses(book_id, stage, level, sort_order);

ALTER TABLE lessons
  ADD COLUMN cover_path TEXT;

ALTER TABLE lessons
  ADD COLUMN stage TEXT;

ALTER TABLE lessons
  ADD COLUMN level TEXT;

