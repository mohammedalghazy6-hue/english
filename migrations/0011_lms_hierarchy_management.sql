ALTER TABLE books ADD COLUMN subject TEXT;
ALTER TABLE books ADD COLUMN deleted_at TEXT;

ALTER TABLE courses ADD COLUMN unit_number INTEGER;
ALTER TABLE courses ADD COLUMN image_path TEXT;
ALTER TABLE courses ADD COLUMN objectives TEXT;
ALTER TABLE courses ADD COLUMN deleted_at TEXT;

ALTER TABLE lessons ADD COLUMN lesson_number INTEGER;
ALTER TABLE lessons ADD COLUMN duration_minutes INTEGER;
ALTER TABLE lessons ADD COLUMN objectives TEXT;
ALTER TABLE lessons ADD COLUMN difficulty TEXT DEFAULT 'medium';
ALTER TABLE lessons ADD COLUMN prerequisites TEXT;
ALTER TABLE lessons ADD COLUMN available_at TEXT;
ALTER TABLE lessons ADD COLUMN summary_text TEXT;
ALTER TABLE lessons ADD COLUMN reference_name TEXT;
ALTER TABLE lessons ADD COLUMN reference_url TEXT;
ALTER TABLE lessons ADD COLUMN deleted_at TEXT;

CREATE TABLE IF NOT EXISTS lesson_versions (
  id TEXT PRIMARY KEY,
  lesson_id TEXT,
  teacher_id TEXT,
  version_number INTEGER,
  snapshot_json TEXT,
  created_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_lesson_versions_lesson
  ON lesson_versions(lesson_id, version_number);
CREATE INDEX IF NOT EXISTS idx_books_deleted ON books(deleted_at);
CREATE INDEX IF NOT EXISTS idx_courses_deleted ON courses(deleted_at);
CREATE INDEX IF NOT EXISTS idx_lessons_deleted ON lessons(deleted_at);
