CREATE TABLE IF NOT EXISTS writing_questions (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  local_question_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  lesson_name TEXT NOT NULL,
  page_title TEXT,
  prompt TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  response_type TEXT NOT NULL CHECK (response_type IN ('short', 'long', 'paragraph', 'essay', 'code')),
  min_words INTEGER NOT NULL DEFAULT 0 CHECK (min_words BETWEEN 0 AND 10000),
  max_words INTEGER NOT NULL DEFAULT 1000 CHECK (max_words BETWEEN 1 AND 20000 AND max_words >= min_words),
  model_answer TEXT NOT NULL DEFAULT '',
  rubric_json TEXT NOT NULL DEFAULT '[]',
  required_elements_json TEXT NOT NULL DEFAULT '[]',
  max_attempts INTEGER NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 20),
  allow_resubmission INTEGER NOT NULL DEFAULT 0 CHECK (allow_resubmission IN (0, 1)),
  allow_edit_after_submit INTEGER NOT NULL DEFAULT 0 CHECK (allow_edit_after_submit IN (0, 1)),
  is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (teacher_id, local_question_id)
);

CREATE TABLE IF NOT EXISTS writing_submissions (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES writing_questions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number BETWEEN 1 AND 20),
  response_text TEXT NOT NULL,
  word_count INTEGER NOT NULL CHECK (word_count >= 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  score REAL CHECK (score BETWEEN 0 AND 100),
  feedback TEXT NOT NULL DEFAULT '',
  client_submission_id TEXT,
  submitted_at TEXT NOT NULL,
  graded_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (question_id, student_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_writing_questions_teacher
  ON writing_questions(teacher_id, is_active, is_published, updated_at);
CREATE INDEX IF NOT EXISTS idx_writing_submissions_question
  ON writing_submissions(question_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_writing_submissions_student
  ON writing_submissions(student_id, question_id, attempt_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_writing_submissions_client_id
  ON writing_submissions(question_id, student_id, client_submission_id)
  WHERE client_submission_id IS NOT NULL;
