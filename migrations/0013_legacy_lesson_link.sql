ALTER TABLE lessons ADD COLUMN legacy_local_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_lessons_teacher_legacy_local
  ON lessons(teacher_id, legacy_local_id)
  WHERE legacy_local_id IS NOT NULL;
