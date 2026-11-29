ALTER TABLE courses
  ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0);

ALTER TABLE lessons
  ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0);

CREATE TABLE lesson_blocks (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  block_type TEXT NOT NULL CHECK (length(block_type) BETWEEN 1 AND 40),
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX idx_courses_teacher_order ON courses(teacher_id, sort_order, name);
CREATE INDEX idx_lessons_course_order ON lessons(course_id, sort_order, name);
CREATE INDEX idx_lesson_blocks_lesson_order ON lesson_blocks(lesson_id, sort_order);
