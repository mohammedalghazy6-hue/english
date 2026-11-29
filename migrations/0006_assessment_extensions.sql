ALTER TABLE activities
  ADD COLUMN show_answers INTEGER NOT NULL DEFAULT 0
  CHECK (show_answers IN (0, 1));

ALTER TABLE submissions
  ADD COLUMN started_at TEXT;

ALTER TABLE submissions
  ADD COLUMN ended_at TEXT;

ALTER TABLE submissions
  ADD COLUMN client_submission_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_submissions_client_id
  ON submissions(client_submission_id)
  WHERE client_submission_id IS NOT NULL;

PRAGMA foreign_keys = OFF;

ALTER TABLE questions RENAME TO questions_legacy;

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  activity_id TEXT REFERENCES activities(id) ON DELETE CASCADE,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'multiple_choice', 'true_false', 'short_answer', 'long_answer',
    'fill_blank', 'matching', 'ordering', 'translation',
    'written', 'image', 'file', 'audio'
  )),
  points INTEGER NOT NULL DEFAULT 1 CHECK (points > 0),
  correct_answer TEXT,
  explanation TEXT,
  alternatives TEXT,
  source_references TEXT,
  media_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO questions (
  id, teacher_id, code, activity_id, lesson_id, prompt, type, points,
  correct_answer, explanation, alternatives, source_references, sort_order,
  created_at, updated_at
)
SELECT
  id, teacher_id, code, activity_id, lesson_id, prompt,
  CASE WHEN type IN ('multiple_choice', 'true_false', 'matching', 'written', 'file', 'audio') THEN type ELSE 'written' END,
  points, correct_answer, explanation, alternatives, source_references, sort_order,
  created_at, updated_at
FROM questions_legacy;

ALTER TABLE question_options RENAME TO question_options_legacy;

CREATE TABLE question_options (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  is_correct INTEGER NOT NULL DEFAULT 0 CHECK (is_correct IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (question_id, sort_order)
);

INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
SELECT id, question_id, text, is_correct, sort_order
FROM question_options_legacy;

ALTER TABLE answers RENAME TO answers_legacy;

CREATE TABLE answers (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer_json TEXT,
  selected_option_id TEXT REFERENCES question_options(id) ON DELETE SET NULL,
  text_answer TEXT,
  media_url TEXT,
  is_correct INTEGER CHECK (is_correct IN (0, 1)),
  points_awarded INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (submission_id, question_id)
);

INSERT INTO answers (
  id, submission_id, question_id, answer_json, selected_option_id,
  text_answer, media_url, is_correct, points_awarded, created_at
)
SELECT
  id, submission_id, question_id, answer_json, selected_option_id,
  text_answer, media_url, is_correct, points_awarded, created_at
FROM answers_legacy;

DROP TABLE answers_legacy;
DROP TABLE question_options_legacy;
DROP TABLE questions_legacy;

PRAGMA foreign_keys = ON;

CREATE INDEX IF NOT EXISTS idx_submissions_started ON submissions(started_at);
CREATE INDEX IF NOT EXISTS idx_submissions_submitted ON submissions(submitted_at);
