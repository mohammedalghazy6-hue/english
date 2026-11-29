# ITQAN D1 database schema

## Cloudflare resources

- Database name: `itqan_db`
- Database ID: `6695b8cf-be64-42d1-9390-7c3b56bbdb58`
- Worker binding: `DB`
- Region: EEUR
- Migrations:
  - `migrations/0001_initial.sql` — core LMS schema
  - `migrations/0002_auth_hardening.sql` — login attempts and password-reset tokens
  - `migrations/0003_lesson_class_scope.sql` — lesson-to-class access scope
  - `migrations/0004_student_grade_visibility.sql` — per-activity student grade visibility (pending)
  - `migrations/0005_lms_content_extensions.sql` — lesson ordering and extensible lesson blocks (pending)
  - `migrations/0006_assessment_extensions.sql` — assessment types, timings, and idempotency (pending)
  - `migrations/0007_grades_media_extensions.sql` — media visibility and replacement metadata (pending)
  - `migrations/0008_api_request_limits.sql` — per-window API request counters (pending)
  - `migrations/0009_performance_indexes.sql` — composite indexes for frequently ordered teacher/student queries (local only)

Wrangler reported migrations 0001–0003 applied remotely and 0004–0009 pending when checked on 2026-11-29. Migration 0009 has been applied to local D1 only. Apply pending migrations in order; do not apply 0009 alone before 0005, which adds `lessons.sort_order`.

## Core relationships

- `teachers` owns `students`, `classes`, `courses`, `lessons`, `activities`, and `media`.
- `students` belongs to a teacher and may join multiple `classes` through `class_students`.
- `lessons` may target multiple `classes` through `lesson_classes`; lessons without class links remain available to the teacher's students.
- `courses` may contain multiple `lessons`.
- `lessons` contain `lesson_sections` and `learning_resources`.
- `lesson_progress` records a student's progress per lesson.
- `lesson_blocks` stores extensible, ordered lesson content with JSON payloads; current block types are vocabulary and flashcards.
- `activities` may belong to a lesson and target one or more classes.
- `questions` belongs to a teacher and may be linked to an activity or lesson.
- `question_options` belongs to a question.
- `submissions` records a student attempt for an activity.
- `answers` belongs to a submission and a question.
- `grades` belongs to one submission.
- `feedback` belongs to a submission and is created by a teacher.
- `media_folders` organizes `media` under an owner.
- `login_attempts` supports authentication throttling.
- `password_reset_tokens` stores only hashed, expiring password-reset tokens.
- `lesson_classes` scopes lesson access to students enrolled in the selected classes.
- `activities.show_grades` controls whether students can view grades for an activity; it defaults to hidden.
- `courses.sort_order` and `lessons.sort_order` define teacher-controlled display order.
- `submissions.started_at`, `submissions.submitted_at`, and `submissions.ended_at`
  record the assessment timeline.
- `submissions.client_submission_id` provides replay-safe submission idempotency.
- `activities.show_answers` controls whether a student may see correct answers after grading.
- `media.visibility` separates private lesson/submission media from media intended for published public lesson presentation.

## Security-sensitive fields

- Teacher passwords are stored only in `teachers.password_hash`.
- Student login codes are stored only in `students.login_code_hash`.
- Browser-facing activity APIs must exclude `questions.correct_answer`, `questions.alternatives`, and `question_options.is_correct`.
- Session rows store only `session_hash`, never raw session tokens.
- Every session row has an expiry and optional revocation timestamp.

## Migration commands

```powershell
npm run d1:migrate:local
npm run d1:migrate
```

The local command creates or updates the Wrangler local D1 database. The remote command applies migrations to `itqan_db`.

Migrations are forward-only in this project. D1 does not automatically reverse an applied migration; any destructive schema change must be handled through a new compensating migration after a database backup.

## Lesson class access

Teachers can associate a lesson with one or more classes. Student lesson listing,
lesson details, lesson progress, and linked activities enforce class membership
in the Worker. Class targeting is an allow-list: when a lesson has no class links,
it remains visible to all students of its owner.

## Authentication recovery

Teacher password recovery is an administrative reset because no email delivery
provider is configured. Run `npm run auth:reset-teacher` from a trusted machine
with Wrangler authenticated to the owning Cloudflare account. The script prompts
for the teacher email and new password, stores a PBKDF2-SHA256 hash, and revokes
all active teacher sessions. Never share credentials or run the reset in a
shared terminal. Student login codes can be changed by the teacher in the
student-management interface; changing a code revokes that student's sessions.

## Teacher dashboard data

The teacher dashboard uses the existing schema without adding tables:

- `classes` and `class_students` manage class membership; `lesson_classes` and
  `activity_classes` scope published work to enrolled students.
- `courses`, `lessons`, `lesson_sections`, and `learning_resources` store
  teacher-managed learning content.
- `activities`, `questions`, and `question_options` store assignments and
  assessments. Objective options are inserted with their question in one D1
  batch, and student-facing activity responses omit answer keys and correctness
  flags.
- `submissions`, `answers`, `grades`, and `feedback` support attempts, file
  answers, manual/automatic grading, and teacher comments.
- `media` stores metadata for R2 objects. A media item referenced by a lesson,
  answer, or teacher profile cannot be deleted until the reference is removed.
- Student activity reports and grade CSV exports are derived from progress,
  submission, and grade records; they do not duplicate report data.
