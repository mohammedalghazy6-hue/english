ALTER TABLE activities
  ADD COLUMN require_approval INTEGER NOT NULL DEFAULT 1
  CHECK (require_approval IN (0, 1));

ALTER TABLE activities
  ADD COLUMN allow_resubmission INTEGER NOT NULL DEFAULT 1
  CHECK (allow_resubmission IN (0, 1));

ALTER TABLE activities
  ADD COLUMN closed_at TEXT;

CREATE TABLE IF NOT EXISTS activity_students (
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (activity_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_activity_students_student
  ON activity_students(student_id, activity_id);

ALTER TABLE grades
  ADD COLUMN approved_at TEXT;

ALTER TABLE grades
  ADD COLUMN approved_by TEXT REFERENCES teachers(id) ON DELETE SET NULL;

ALTER TABLE questions
  ADD COLUMN allow_multiple INTEGER NOT NULL DEFAULT 0
  CHECK (allow_multiple IN (0, 1));

ALTER TABLE questions
  ADD COLUMN shuffle_options INTEGER NOT NULL DEFAULT 0
  CHECK (shuffle_options IN (0, 1));

ALTER TABLE questions
  ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'medium'
  CHECK (difficulty IN ('easy', 'medium', 'hard'));

ALTER TABLE questions
  ADD COLUMN wrong_explanation TEXT;

ALTER TABLE questions
  ADD COLUMN time_limit_seconds INTEGER NOT NULL DEFAULT 0
  CHECK (time_limit_seconds >= 0);

UPDATE grades
SET approved_at = graded_at,
    approved_by = teacher_id
WHERE approved_at IS NULL;
