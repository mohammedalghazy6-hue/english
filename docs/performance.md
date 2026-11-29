# Performance work and measurements

## Changes

- Added composite D1 indexes for teacher-scoped student, activity, and lesson lists; recent student submissions; lesson progress; notifications; and feedback.
- Replaced the student roster join/group query with a bounded student-page query and an indexed class-membership lookup.
- Batched the teacher dashboard's six counts and the student-page count/list queries.
- Replaced per-student grade queries in class and overview reports with aggregate queries. The overview runs its two statements in one D1 batch.
- Kept authenticated API JSON responses `Cache-Control: no-store`. No shared cache is used for student, teacher, grade, submission, feedback, or media data.
- Added in-flight coalescing for identical browser GET requests. Results are not retained after the request finishes; the map is cleared on login and logout.
- Added native lazy loading and asynchronous image decoding to lesson and assignment content images. Existing image compression remains available in the teacher's media tools.
- Retained the existing responsive styles and deferred script loading; no production JavaScript dependencies were added. The optional Pinterest script is already loaded only when a lesson needs it.

Collections continue to use `page` and `limit` (default 50, maximum 100). Cloudflare's edge remains responsible for any negotiated text-response compression; the Worker does not double-compress responses.

## Synthetic local benchmark

Run `npm run benchmark:performance` to repeat the SQL comparison. The script creates an in-memory SQLite database from migrations 0001–0008 and 0009, seeds 500 students, 40 lessons and activities per student, 20,000 submissions, 20,000 progress rows, and 25,000 notifications. It verifies that the old and new class/overview report results match, then reports 20 timed samples after three warmups.

Observed p50 query times in milliseconds on the local Node/SQLite runtime:

| Query | Before | After |
| --- | ---: | ---: |
| Teacher student page | 0.847 | 0.159 |
| Teacher activity page | 0.071 | 0.055 |
| Teacher lesson page | 0.069 | 0.055 |
| Student lesson progress | 0.058 | 0.056 |
| Student submissions | 0.138 | 0.102 |
| Student notifications | 0.098 | 0.121 |
| Class report | 74.862 | 41.414 |
| Teacher overview report | 73.757 | 68.915 |

The notification p50 was slower in this sample, although its query plan no longer needs a temporary sort. These in-memory SQLite timings are not Cloudflare D1 or network measurements and do not guarantee production latency.

The class report changed from 502 individual SQL statements to 2 (class ownership check plus aggregate query). The overview changed from 503 statements to 2 statements in one D1 batch. The teacher dashboard now batches its six count statements into one D1 call.

## Frontend asset baseline

The current `js/` and `css/` sources total 726,025 bytes across 40 files. Gzipping each file locally with Node's zlib produced an estimated combined 176,747 bytes; this is a local estimate, not a measurement of GitHub Pages transfer. All 22 application scripts use `defer`, and no unnecessary runtime libraries were found. First-party scripts remain a legacy global-script set rather than code-split chunks; splitting them safely requires a separate dependency-graph migration.

## Deployment status

Migration `0009_performance_indexes.sql` has been applied to the local D1 database only. Wrangler reports 0004–0009 pending remotely; the Worker and frontend changes are not deployed, and no production migration was applied. Apply the pending migrations in order, then deploy the Worker and frontend changes.
