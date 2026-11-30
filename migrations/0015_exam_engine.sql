ALTER TABLE activities ADD COLUMN cover_url TEXT;
ALTER TABLE activities ADD COLUMN subject TEXT;
ALTER TABLE activities ADD COLUMN passing_marks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activities ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activities ADD COLUMN grading_policy TEXT NOT NULL DEFAULT 'highest'
  CHECK (grading_policy IN ('highest', 'latest', 'first', 'selected'));
ALTER TABLE activities ADD COLUMN randomize_questions INTEGER NOT NULL DEFAULT 0
  CHECK (randomize_questions IN (0, 1));
ALTER TABLE activities ADD COLUMN randomize_options INTEGER NOT NULL DEFAULT 0
  CHECK (randomize_options IN (0, 1));
ALTER TABLE activities ADD COLUMN allow_navigation INTEGER NOT NULL DEFAULT 1
  CHECK (allow_navigation IN (0, 1));
ALTER TABLE activities ADD COLUMN allow_answer_change INTEGER NOT NULL DEFAULT 1
  CHECK (allow_answer_change IN (0, 1));
ALTER TABLE activities ADD COLUMN show_progress INTEGER NOT NULL DEFAULT 1
  CHECK (show_progress IN (0, 1));
ALTER TABLE activities ADD COLUMN allow_early_submit INTEGER NOT NULL DEFAULT 1
  CHECK (allow_early_submit IN (0, 1));
ALTER TABLE activities ADD COLUMN show_score INTEGER NOT NULL DEFAULT 1
  CHECK (show_score IN (0, 1));
ALTER TABLE activities ADD COLUMN show_correct_answers INTEGER NOT NULL DEFAULT 0
  CHECK (show_correct_answers IN (0, 1));
ALTER TABLE activities ADD COLUMN show_feedback INTEGER NOT NULL DEFAULT 1
  CHECK (show_feedback IN (0, 1));
ALTER TABLE activities ADD COLUMN show_model_answers INTEGER NOT NULL DEFAULT 0
  CHECK (show_model_answers IN (0, 1));

ALTER TABLE submissions ADD COLUMN expires_at TEXT;
ALTER TABLE submissions ADD COLUMN reviewed_at TEXT;

ALTER TABLE answers ADD COLUMN marked_for_review INTEGER NOT NULL DEFAULT 0
  CHECK (marked_for_review IN (0, 1));

ALTER TABLE answers ADD COLUMN saved_at TEXT;

CREATE TABLE IF NOT EXISTS question_banks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'shared', 'central')),
  category TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

ALTER TABLE questions ADD COLUMN bank_id TEXT REFERENCES question_banks(id) ON DELETE SET NULL;
ALTER TABLE questions ADD COLUMN category TEXT;
ALTER TABLE questions ADD COLUMN skill TEXT;
ALTER TABLE questions ADD COLUMN question_data TEXT;
ALTER TABLE questions ADD COLUMN partial_credit INTEGER NOT NULL DEFAULT 0
  CHECK (partial_credit IN (0, 1));

CREATE TABLE IF NOT EXISTS exam_attempt_questions (
  attempt_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  displayed_position INTEGER NOT NULL,
  question_snapshot TEXT NOT NULL,
  PRIMARY KEY (attempt_id, question_id),
  UNIQUE (attempt_id, displayed_position)
);

CREATE TABLE IF NOT EXISTS exam_attempt_options (
  attempt_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL REFERENCES question_options(id) ON DELETE CASCADE,
  displayed_position INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, question_id, option_id),
  UNIQUE (attempt_id, question_id, displayed_position)
);

CREATE TABLE IF NOT EXISTS exam_attempt_events (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  attempt_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_data TEXT,
  result TEXT NOT NULL DEFAULT 'processed',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_exam_attempt_events_attempt
  ON exam_attempt_events(attempt_id, created_at);

CREATE INDEX IF NOT EXISTS idx_exam_attempt_questions_attempt
  ON exam_attempt_questions(attempt_id, displayed_position);

CREATE INDEX IF NOT EXISTS idx_questions_bank
  ON questions(bank_id, difficulty, type);
