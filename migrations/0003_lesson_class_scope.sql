PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS lesson_classes (
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY (lesson_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_classes_class
  ON lesson_classes(class_id, lesson_id);
