PRAGMA foreign_keys = ON;

DROP INDEX IF EXISTS idx_students_teacher;
CREATE INDEX IF NOT EXISTS idx_students_teacher_name
  ON students(teacher_id, name);

DROP INDEX IF EXISTS idx_activities_teacher;
CREATE INDEX IF NOT EXISTS idx_activities_teacher_created
  ON activities(teacher_id, created_at DESC);

DROP INDEX IF EXISTS idx_lessons_teacher;
CREATE INDEX IF NOT EXISTS idx_lessons_teacher_order
  ON lessons(teacher_id, course_id, sort_order, updated_at DESC);

DROP INDEX IF EXISTS idx_lesson_progress_student;
CREATE INDEX IF NOT EXISTS idx_lesson_progress_student_updated
  ON lesson_progress(student_id, updated_at DESC);

DROP INDEX IF EXISTS idx_submissions_activity;
CREATE INDEX IF NOT EXISTS idx_submissions_activity_recent
  ON submissions(activity_id, submitted_at DESC, created_at DESC);

DROP INDEX IF EXISTS idx_submissions_student;
CREATE INDEX IF NOT EXISTS idx_submissions_student_recent
  ON submissions(student_id, COALESCE(submitted_at, updated_at) DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON notifications(recipient_role, recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_submission_created
  ON feedback(submission_id, created_at DESC);
