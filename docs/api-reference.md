# ITQAN API reference

## Base URL

`https://itgan-api.mhmdalghazy94.workers.dev`

## Response format

Successful JSON responses include `success: true` and `ok: true`. Most resource
responses preserve their existing named collection field, for example
`{ "success": true, "ok": true, "students": [...] }`.

Errors use HTTP status codes and:

```json
{
  "success": false,
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "A safe, user-facing description"
  }
}
```

Pagination is available on collection endpoints through `page` and `limit`
query parameters. `limit` is capped at 100. Collection responses include:

```json
{
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 120,
    "totalPages": 3,
    "hasNext": true,
    "hasPrevious": false
  }
}
```

Authenticated API responses are marked `Cache-Control: no-store`; do not place
user-specific data in a shared browser, CDN, or Worker cache. The Worker
coalesces identical concurrent GETs within the active browser session, but does
not retain their responses after completion.

## Authentication

The API authenticates browser requests using an HttpOnly `itqan_session` cookie.
Sessions must be restored through `/api/auth/me`; cookies are never JavaScript-readable.
Mutations require `X-Itqan-Client: 1`, and browser Origin plus CORS headers are
validated server-side. CORS does not authorize an unauthenticated request.
Students may opt to remember an account on a shared device. The browser stores
only the account ID and display name locally; a separate 30-day HttpOnly cookie
is scoped to the student-account restore/forget routes. Restoring rotates that
cookie and creates a regular 12-hour session. Forgetting the account revokes its
remembered session; changing the student's login code also revokes all sessions.

| Area | Routes |
| --- | --- |
| Authentication | `/api/auth/bootstrap-teacher`, `/api/auth/teacher/login`, `/api/auth/student/login`, `/api/auth/student/account/restore`, `/api/auth/student/account/forget`, `/api/auth/logout`, `/api/auth/me`, password/code/profile routes |
| Teachers | `/api/auth/profile`, `/api/dashboard` |
| Students | `/api/students`, `/api/students/:id/activity` |
| Classes | `/api/classes`, `/api/classes/:id` |
| Courses | `/api/courses`, `/api/courses/:id` |
| Lessons | `/api/lessons`, `/api/lessons/:id`, `/api/lesson-progress` |
| Activities | `/api/activities`, `/api/activities/:id` |
| Questions | `/api/questions` |
| Submissions | `/api/submissions`, `/api/submissions/draft`, `/api/submissions/:id` |
| Answers | Submission answer records are returned inside submission detail responses |
| Grades | `/api/grades`, `/api/grades/export.csv` |
| Feedback | `/api/feedback` |
| Media | `/api/media`, `/api/media/:id`, `/api/submission-media` |
| Reports | `/api/reports`, `/api/dashboard` |
| Notifications | `/api/notifications`, `/api/notifications/read` |

## Validation and security

- D1 inputs are passed through parameter binding; SQL string data is not concatenated as SQL.
- Teacher and student endpoints perform role and ownership checks in the Worker.
- Student submission, lesson, class, feedback, grade, and media responses are scope-filtered.
- Upload endpoints verify MIME type, size, and file signatures before R2 writes.
- Private R2 objects are served only through authenticated Worker routes.
- Internal errors are logged server-side and returned as generic `500` responses.
- Login and request windows apply rate limits using D1-backed request counters.

## Collection parameters

Use:

- `page` — positive integer, default `1`
- `limit` — positive integer, default `50`, maximum `100`

Supported collection endpoints include Students, Classes, Courses, Lessons,
Activities, Submissions, Grades, Feedback, Media, and Notifications.
