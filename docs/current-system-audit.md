# ITQAN current-system audit

Date: 2026-11-28

## Backup

A complete pre-migration archive was created at:

`C:\Users\mhmda\.copilot\session-state\ba1c8cc1-6a99-4571-9e52-278890e28386\files\itqan-project-backup-2026-11-28.zip`

## Architecture

- The production site is a vanilla HTML/CSS/JavaScript application published as static files.
- GitHub Pages is the current hosting target.
- Content and application state are stored in `localStorage` under `itqan-learning-demo-v1`.
- Event settings are stored separately in `localStorage`.
- No active API client or Cloudflare binding is present in the application source.
- The workspace has no project-level Node package manifest or Wrangler configuration.
- `functions/node_modules` contains an orphaned Firebase/Google Cloud dependency tree. There is no corresponding Firebase Functions source or manifest in `functions/`.

## Current features

The platform currently includes:

- Local teacher and student role selection
- Student management
- Lesson management and lesson reader
- HTML lesson pages and book-building tools
- Question bank
- Flashcards
- Matching, writing, and multiple-choice activities
- Homework and exam submissions
- Local scores and reports
- Events and event settings
- Print, bookmarks, highlights, margin notes, and reading preferences
- Media, font, and page-layout tools

## Authentication and authorization findings

- Authentication is not secure: choosing a role is enough to enter it.
- Student selection uses a local student record with no password or login code.
- The teacher role has no server-side identity or authorization.
- UI checks such as `state.role !== "teacher"` are not security controls.
- Roles and all stored content can be changed through browser developer tools.
- The session is reset on every page load; browser state is not an account session.

## Data and storage findings

All persistent business data is currently browser-local, including:

- Student records
- Teacher profile
- Lessons and lesson pages
- Questions
- Homework and exam definitions
- Submissions and attempts
- Scores and report items
- Reader notes and bookmarks
- Media references
- Platform settings
- Notifications

This prevents cross-device access and gives no server-side integrity, recovery, or isolation between users.

## Firebase findings

No Firebase SDK initialization or Firebase API calls were found in application source files.

Only an orphaned dependency installation was found under `functions/node_modules`, including `firebase-admin`, `firebase-functions`, Firestore, and Google Cloud Storage packages. It should not be treated as an active implementation because no source file or package manifest accompanies it.

## Security findings

- Correct answers are embedded in browser-visible question objects.
- Student answers and grades are stored locally and can be modified.
- No cross-origin or API protection exists because there is currently no API.
- Local file/image limits are client-side only.
- No server-side validation, rate limiting, audit trail, or data isolation exists.
- Sensitive browser data is not encrypted at rest.

## Performance and reliability findings

- The single `itqan-learning-demo-v1` localStorage document mixes UI state with educational data.
- Large content, images, and lesson HTML may approach browser storage limits.
- The app has no caching strategy for a cloud-backed API.
- It has no migration or synchronization mechanism.
- Static assets should be inspected after Cloudflare integration for cache headers and API CORS rules.

## Baseline health check

A local static server on port 8000 returned HTTP 200 for:

- `/`
- `/styles.css`
- `/js/state.js`
- `/courses/english.html`
- `/events/art-showcase.html`

Node.js 24.21.0 and npm 11.19.0 are available. Wrangler is not currently installed.

## Migration priorities

1. Add a `wrangler.toml` project and install Wrangler.
2. Create repeatable D1 migrations and a documented schema.
3. Replace the role chooser with teacher/student API authentication.
4. Add server-side RBAC and ownership checks to every mutating/read API.
5. Split localStorage state into server-managed resources while preserving offline UI behavior if feasible.
6. Move uploaded media to R2 and store metadata in D1.
7. Remove the orphaned Firebase dependency tree only after verifying it is unused.
8. Deploy to a staging environment, test, then publish after explicit approval.
