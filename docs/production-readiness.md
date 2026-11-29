# ITQAN production readiness

## Automated checks

```powershell
npm run check
npm run verify:production
npm run d1:migrate:local
```

`npm run check` validates JavaScript syntax in `js/` and `src/`.

`npm run verify:production` verifies the deployed Worker health endpoint and confirms representative protected routes reject unauthenticated requests.

## Current deployment

- Worker: `itgan-api`
- URL: `https://itgan-api.mhmdalghazy94.workers.dev`
- Latest deployed version (2026-11-29): `aac86aa1-ce6a-4472-b05d-f76f3c88a08b`
- D1: `itqan_db`
- R2: `itqan-media`
- GitHub Pages remains the existing frontend; it was not changed for this release.
- Previous Worker version `1160d37f-f87a-49d1-bf94-eb7aad40f342` remains available in the deployment history.

## Release verification (2026-11-29)

- Rehearsed migrations `0004`–`0009` on a local copy of the production D1 export; row counts were preserved and `PRAGMA foreign_key_check` returned no violations.
- Applied all six pending migrations to the existing production D1. Wrangler reports no pending migrations.
- Confirmed the existing D1 and R2 bindings; no application secrets are required by the current Worker.
- `npm run verify:production` passed: health endpoint and five protected routes.
- Verified the production teacher login, identity, logout, and session revocation.
- CORS returned the requesting origin for both configured GitHub Pages origins.
- Production D1 currently contains one teacher and no students, lessons, activities, questions, or submissions. Student workflows and grade display were not tested against production data.
- The previous GitHub Pages site remains live by choice; replacing it before importing its content into D1 could expose an empty LMS.

## Security validation

Before public release:

- Create and verify a real teacher account.
- Create at least one real student.
- Confirm the teacher cannot view or modify another teacher's records.
- Confirm a student cannot enumerate or open another student's submissions.
- Confirm student activity responses exclude `correct_answer` and option `is_correct`.
- Confirm private feedback is hidden from students.
- Confirm R2 objects cannot be downloaded without a valid authenticated session.
- Confirm logout revokes the session.

## Operational validation

- Verify D1 migration history.
- Verify R2 uploads, downloads, and deletion.
- Verify free-tier quotas remain sufficient.
- Verify GitHub Pages deployment uses the final project files.
- Verify mobile and desktop layouts in the browser.
- Verify browser console is free of errors after login and logout.
