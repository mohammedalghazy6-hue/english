ALTER TABLE question_banks ADD COLUMN subject TEXT;
ALTER TABLE question_banks ADD COLUMN stage TEXT;
ALTER TABLE question_banks ADD COLUMN level TEXT;
ALTER TABLE question_banks ADD COLUMN curriculum TEXT;
ALTER TABLE question_banks ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK (status IN ('active', 'archived'));

ALTER TABLE questions ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK (status IN ('draft', 'active', 'archived', 'needs_review'));
ALTER TABLE questions ADD COLUMN review_status TEXT NOT NULL DEFAULT 'approved'
  CHECK (review_status IN ('draft', 'pending', 'approved', 'rejected'));
ALTER TABLE questions ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE questions ADD COLUMN keywords TEXT;
ALTER TABLE questions ADD COLUMN subject TEXT;
ALTER TABLE questions ADD COLUMN stage TEXT;
ALTER TABLE questions ADD COLUMN level TEXT;
ALTER TABLE questions ADD COLUMN language TEXT NOT NULL DEFAULT 'ar'
  CHECK (language IN ('ar', 'en', 'other'));
ALTER TABLE questions ADD COLUMN usage_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE questions ADD COLUMN ai_generated INTEGER NOT NULL DEFAULT 0
  CHECK (ai_generated IN (0, 1));
ALTER TABLE questions ADD COLUMN ai_model TEXT;
ALTER TABLE questions ADD COLUMN review_note TEXT;

CREATE TABLE IF NOT EXISTS question_bank_collaborators (
  bank_id TEXT NOT NULL REFERENCES question_banks(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  permission TEXT NOT NULL DEFAULT 'use'
    CHECK (permission IN ('use', 'edit', 'manage')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (bank_id, teacher_id)
);

CREATE TABLE IF NOT EXISTS question_versions (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  snapshot_json TEXT NOT NULL,
  change_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (question_id, version)
);

CREATE TABLE IF NOT EXISTS question_usage (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('exam', 'homework', 'lesson')),
  target_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (question_id, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS question_categories (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES question_categories(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (teacher_id, name)
);

CREATE INDEX IF NOT EXISTS idx_questions_central_status
  ON questions(status, review_status, difficulty, type);
CREATE INDEX IF NOT EXISTS idx_questions_central_usage
  ON questions(usage_count DESC);
CREATE INDEX IF NOT EXISTS idx_question_usage_target
  ON question_usage(target_type, target_id);
