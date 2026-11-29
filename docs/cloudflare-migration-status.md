# Cloudflare migration status

Date: 2026-11-28

## Current D1 status (checked 2026-11-29)

Wrangler reports migrations 0001–0003 applied remotely and 0004–0009 pending.
Migration 0009 and the performance Worker/frontend changes are local only.
This supersedes earlier phase notes stating that no remote migrations were
pending. Do not apply 0009 before the earlier pending migrations, especially
0005, which adds columns used by the performance indexes.

## Completed

- Created and applied D1 migrations `0001_initial.sql` and `0002_auth_hardening.sql`.
- Added a Cloudflare Worker source with:
  - Teacher bootstrap and login
  - Student login by name and hashed login code
  - HttpOnly, Secure, SameSite=None session cookies
  - 12-hour sessions
  - PBKDF2-SHA256 password/code hashing
  - Login attempt throttling
  - Teacher and student role checks
  - Logout and teacher password change
  - Student and class APIs
  - Media metadata and R2 upload APIs
- Added a dedicated R2 bucket named `itqan-media`.
- Connected the browser login screen to the Worker API.
- Changed student creation to require a cloud login code.
- Removed the orphaned Firebase dependency directory after confirming no application source referenced Firebase.

## Available resources

- D1 database: `itqan_db`
- D1 database ID: `6695b8cf-be64-42d1-9390-7c3b56bbdb58`
- D1 binding: `DB`
- R2 bucket: `itqan-media`
- R2 binding: `itqan_media`
- Intended Worker name: `itgan-api`
- Intended Worker URL: `https://itgan-api.mhmdalghazy94.workers.dev`

## Deployment status

Deployment completed with explicit approval on 2026-11-28:

- Worker: `itgan-api`
- Public URL: `https://itgan-api.mhmdalghazy94.workers.dev`
- Deployed version: `3e0aa7f3-7eb9-4896-bd2c-b6790beeecea`
- Health endpoint: verified successfully
- CORS preflight: verified for the GitHub Pages origin
- Unauthenticated `/api/auth/me`: verified to return HTTP 401
- Remote D1 teacher table: available and currently empty
- Remote R2 bucket: `itqan-media`

Wrangler local tests passed for:

- Health endpoint
- Teacher bootstrap
- Teacher login
- Student creation
- Student login
- Session restoration

## Teacher dashboard phase

The next LMS phase has been implemented and deployed:

- Dashboard summary endpoint
- Cloud-backed lesson listing and creation
- Student-owned lesson progress updates
- Cloud-backed activity listing and creation
- Activity detail endpoint that excludes correct-answer fields
- Student submission endpoint with attempt limits
- Teacher submission listing
- Grade creation/update and student grade notifications
- Cloud notification listing and read-state update
- Teacher dashboard status panel in the existing home page

The expanded remote Worker version is `7ed548a3-bcaa-4ef9-a345-3890520015f8`.

Local integration tests created and retrieved a class, lesson, activity, and dashboard summary. Remote health passed, and unauthenticated dashboard access was rejected.

## Student experience phase

The latest deployment adds browser-side cloud helpers for:

- Published lesson listings
- Lesson progress and page position synchronization
- Cloud activity access
- Student submissions
- Submission status and grades
- Cloud notifications and marking notifications as read

The student home page now contains a cloud lesson status panel. The deployed student-experience Worker version is `799af528-c143-460d-9855-00050bde59dc`.

Remote verification confirmed:

- `/api/health` returns success.
- `/api/lessons` rejects unauthenticated access with HTTP 401.
- `/api/lesson-progress` rejects unauthenticated access with HTTP 403.

## Student dashboard completion work

The current local changes extend the student area with class membership,
lesson-progress history, submission drafts, public teacher feedback, and
student-safe submission details. Drafts remain excluded from teacher submission
queues and do not consume an additional attempt when submitted.

Activity grades are hidden from students by default. Teachers can enable grade
visibility per activity; the Worker gates grades in submission and grade
responses. Student notifications never include a grade value. Migration
`0004_student_grade_visibility.sql` adds the visibility flag.

These latest changes are local and have not been migrated remotely or deployed.

## LMS lesson system phase

The local Worker and browser UI now support ordered courses and lessons,
multiple rich-text lesson sections, attached images/audio/video/PDF resources,
validated external links and video links, English vocabulary with browser
pronunciation, flashcards, student lesson progress, and activities linked to a
lesson. Lesson blocks use an extensible JSON-backed `lesson_blocks` table.

Migration `0005_lms_content_extensions.sql` adds the ordering columns and block
table. It has not been applied to remote D1, and the Worker/UI changes have not
been deployed.

## Assessments phase

The assessment API now supports the original objective and written question types
plus short answers, fill-in-the-blank, matching, ordering, translation, image,
and audio questions. Objective types can receive server-side automatic grading;
long, written, file, and audio responses remain available for manual grading.

Submissions now carry start, submission, and end timestamps and an optional
unique client operation ID for replay-safe retries. A draft can be resumed and
submitted as the same attempt. Draft answers remain autosaved locally and in D1.

Migration `0006_assessment_extensions.sql` adds assessment visibility, timing,
idempotency, and an expanded question type constraint. It has been applied only
to local D1 and has not been deployed or applied to remote production.

## Grades and R2 phase

The `/api/reports` endpoint now provides server-computed student totals,
percentages, average performance, completed and overdue activity counts, lesson
progress, feedback, class averages, and class comparisons. CSV exports and
student/teacher grade endpoints remain teacher-owned or student-self-only.

R2 media remains private by default and is delivered through authenticated
Worker routes. The browser never receives R2 credentials. Uploads validate both
the declared MIME type and file signature, use 10 MB teacher limits and 5 MB
submission limits, are organized under teacher/category paths, and can be
replaced or deleted through owned-media endpoints.

Migration `0007_grades_media_extensions.sql` adds media visibility and
replacement timestamps. It has been applied only to local D1 and is not deployed
to production.

## API organization and resilience phase

The Worker now uses strict allowed-origin CORS, mutation-origin headers,
server-side JSON response envelopes, user-safe error objects, server-side rate
limits, and collection pagination. D1 is used with prepared statements throughout;
no API endpoint relies on CORS for authentication.

Migration `0008_api_request_limits.sql` adds D1-backed API request counters.
It has been applied only locally. `/api/students`, `/api/classes`, `/api/courses`,
`/api/lessons`, `/api/activities`, `/api/submissions`, `/api/grades`,
`/api/feedback`, `/api/media`, and `/api/notifications` expose page/limit
pagination metadata. API documentation is maintained in
`docs/api-reference.md`.

## Media, feedback, questions, and reports phase

The Worker was expanded and deployed as version `0b0f12d3-9050-4686-b43c-f7c8fc7df196`.

Added capabilities:

- Secured R2 media upload, retrieval, and deletion.
- Teacher question creation with server-side correct-answer storage.
- Student-safe activity detail responses that omit correct answers and option correctness.
- Grade report endpoint for teachers and students.
- Submission feedback creation and retrieval.
- Cloud grades panel in the reports page.

Remote verification confirmed:

- `/api/health` succeeds.
- `/api/grades`, `/api/media/test-id`, and `/api/feedback` reject unauthenticated access with HTTP 401.

The remote account did not show an existing Worker or R2 bucket, so the resources were created locally in configuration or in the Cloudflare account where noted above. Deployment still requires explicit approval.

## Firebase removal and local-data migration phase

Firebase removal is complete for application source:

- No Firebase SDK or API calls remain in HTML or JavaScript application files.
- The orphaned Firebase dependency directory was removed.
- Authentication is implemented through Cloudflare Worker sessions.
- Firestore-style application data is stored in D1.
- Storage is implemented through R2.
- The original browser `localStorage` state is not deleted during migration.

Added migration support:

- `/api/migration/import` accepts a validated, authenticated teacher migration payload.
- Students, lessons, lesson sections, questions, options, and activities are imported into D1.
- Student records without existing codes receive generated codes for one-time download by the teacher.
- The settings page includes an original JSON backup download.
- The settings page includes an explicit Cloudflare migration action.

The deployed migration-ready Worker version is `fb745b39-ebf5-4ad0-99eb-cc44ff6b69ec`.

Remote verification confirmed:

- `/api/health` succeeds.
- `/api/migration/import` rejects an unauthenticated request with HTTP 403.

## Authentication and class access phase

Completed on 2026-11-28:

- Added teacher password change and a free administrative password-reset command (`npm run auth:reset-teacher`). The reset stores a PBKDF2-SHA256 hash and revokes existing teacher sessions; it has not been run against a real account.
- Added student login-code changes, account disabling, class membership management, and session revocation when credentials or account status change.
- Added class-scoped lesson access through `lesson_classes`; lesson listing, details, progress, and linked activity access check membership in the Worker.
- Tightened teacher bootstrap and login throttling, and excluded correct-answer data from student-facing activity responses.
- Applied `0003_lesson_class_scope.sql` to remote D1 `itqan_db`.
- Deployed Worker version `0f087358-a3cc-4b0d-bb4b-76ed66eb803f` to `https://itgan-api.mhmdalghazy94.workers.dev`.

Verification:

- `npm run check` and `node --check scripts/reset-teacher-password.js` passed.
- All three migrations are applied remotely; Wrangler reports no pending migrations.
- Worker dry-run confirmed the D1 (`DB`) and R2 bindings.
- `/api/health` returned HTTP 200 after deployment.
- Local integration tests verified class isolation, student-code changes, and that student responses omit correct answers. Password reset was not executed on production.

Operational limitation: there is no configured email provider, so teacher password recovery requires the Cloudflare account owner to run the administrative Wrangler reset command. Do not treat this as user-initiated email recovery.

## Teacher dashboard phase

The teacher dashboard changes are implemented in the Worker and browser client. They reuse the existing D1 schema; no migration is required.

Implemented capabilities:

- Teacher profile updates and class, course, lesson, and activity management.
- Student search/filtering, class assignment, account status and login-code management, and per-student activity reports.
- Lesson sections, class-scoped publishing, lesson media, and R2 uploads.
- Homework/exam creation, question types, validated objective options, manual and automatic grading, feedback, and reopening activities.
- Submission review, class/student access checks, and CSV grade export.
- Referenced media cannot be deleted until its lesson, answer, or teacher-profile reference is removed.

Verification performed against an isolated local D1/R2 environment:

- Project checks, JavaScript syntax checks, and `wrangler deploy --dry-run` passed.
- Integration checks covered teacher/student sessions, objective question validation and atomic option insertion, duplicate question codes, student-safe question responses, class-scoped lesson media, cross-student media isolation, and protection against deleting referenced media.
- Earlier local integration checks also covered grading, feedback, activity reopening, due-date enforcement, student activity reports, and CSV export.

**Deployment status:** the phase-five Worker was deployed to `https://itgan-api.mhmdalghazy94.workers.dev` as version `1160d37f-f87a-49d1-bf94-eb7aad40f342`. Production verification returned HTTP 200 for `/api/health`, HTTP 401 for unauthenticated `/api/auth/me`, `/api/lessons`, and `/api/activities`, and HTTP 403 for `/api/media`. No D1 migrations were needed, and no production records were changed by verification.

The browser-side phase-five changes remain in the local project; the static site was not published. Publish the updated site separately before considering the teacher dashboard fully available to users.
