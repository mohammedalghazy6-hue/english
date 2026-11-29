var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/worker.js
var ALLOWED_ORIGINS = /* @__PURE__ */ new Set([
  "https://mohammedalghazy6-hue.github.io",
  "https://mhmdalghazy94-sketch.github.io",
  "http://127.0.0.1:8000",
  "http://localhost:8000"
]);
var json = /* @__PURE__ */ __name((body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
}), "json");
function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type, X-Itqan-Client, X-Itqan-Filename",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS"
  };
}
__name(corsHeaders, "corsHeaders");
function bytesToBase64(bytes) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}
__name(bytesToBase64, "bytesToBase64");
function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
__name(base64ToBytes, "base64ToBytes");
function randomId(prefix = "") {
  return prefix + crypto.randomUUID();
}
__name(randomId, "randomId");
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64(new Uint8Array(digest));
}
__name(sha256, "sha256");
async function hashSecret(secret) {
  const iterations = 12e4;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `pbkdf2$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derived))}`;
}
__name(hashSecret, "hashSecret");
async function verifySecret(secret, storedHash) {
  const [algorithm, iterationText, saltText, expectedText] = storedHash.split("$");
  if (algorithm !== "pbkdf2") return false;
  const iterations = Number(iterationText);
  if (!Number.isSafeInteger(iterations) || iterations < 1e5 || iterations > 5e5) return false;
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: base64ToBytes(saltText), iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  const actual = bytesToBase64(new Uint8Array(derived));
  const expected = base64ToBytes(expectedText);
  const actualBytes = base64ToBytes(actual);
  if (actualBytes.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= actualBytes[index] ^ expected[index];
  return difference === 0;
}
__name(verifySecret, "verifySecret");
function getSessionToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)itqan_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}
__name(getSessionToken, "getSessionToken");
async function getSession(env, request) {
  const token = getSessionToken(request);
  if (!token) return null;
  const sessionHash = await sha256(token);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const teacher = await env.DB.prepare(`
    SELECT ts.id AS session_id, ts.teacher_id AS user_id, 'teacher' AS role,
           t.name, t.email, t.active
    FROM teacher_sessions ts
    JOIN teachers t ON t.id = ts.teacher_id
    WHERE ts.session_hash = ? AND ts.revoked_at IS NULL AND ts.expires_at > ?
  `).bind(sessionHash, now).first();
  if (teacher?.active) return teacher;
  const student = await env.DB.prepare(`
    SELECT ss.id AS session_id, ss.student_id AS user_id, 'student' AS role,
           s.name, s.teacher_id, s.active
    FROM student_sessions ss
    JOIN students s ON s.id = ss.student_id
    WHERE ss.session_hash = ? AND ss.revoked_at IS NULL AND ss.expires_at > ?
  `).bind(sessionHash, now).first();
  return student?.active ? student : null;
}
__name(getSession, "getSession");
function validateOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(origin);
}
__name(validateOrigin, "validateOrigin");
function validateMutation(request) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return true;
  return validateOrigin(request) && request.headers.get("X-Itqan-Client") === "1";
}
__name(validateMutation, "validateMutation");
async function readJson(request) {
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > 12 * 1024 * 1024) throw new Error("PAYLOAD_TOO_LARGE");
  const value = await request.json();
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_JSON");
  return value;
}
__name(readJson, "readJson");
async function recordLoginAttempt(env, accountKey, role, successful, request) {
  const ip = request.headers.get("CF-Connecting-IP") || "";
  await env.DB.prepare(
    "INSERT INTO login_attempts (id, account_key, role, ip_hash, successful) VALUES (?, ?, ?, ?, ?)"
  ).bind(randomId("login-"), accountKey.toLowerCase(), role, ip ? await sha256(ip) : null, successful ? 1 : 0).run();
}
__name(recordLoginAttempt, "recordLoginAttempt");
async function loginBlocked(env, accountKey, role, request) {
  const since = new Date(Date.now() - 15 * 60 * 1e3).toISOString();
  const account = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_attempts WHERE account_key = ? AND role = ? AND successful = 0 AND created_at > ?"
  ).bind(accountKey.toLowerCase(), role, since).first();
  if (Number(account?.count || 0) >= 5) return true;
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!ip) return false;
  const ipHash = await sha256(ip);
  const byIp = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND successful = 0 AND created_at > ?"
  ).bind(ipHash, since).first();
  return Number(byIp?.count || 0) >= 20;
}
__name(loginBlocked, "loginBlocked");
function sessionCookie(token, maxAge, secure = true) {
  const securePart = secure ? " Secure;" : "";
  return `itqan_session=${encodeURIComponent(token)}; HttpOnly;${securePart} SameSite=None; Path=/; Max-Age=${maxAge}`;
}
__name(sessionCookie, "sessionCookie");
async function createSession(env, role, userId) {
  const token = bytesToBase64(crypto.getRandomValues(new Uint8Array(32))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const hash = await sha256(token);
  const expires = new Date(Date.now() + 12 * 60 * 60 * 1e3).toISOString();
  const id = randomId(`${role}-session-`);
  if (role === "teacher") {
    await env.DB.prepare(
      "INSERT INTO teacher_sessions (id, teacher_id, session_hash, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(id, userId, hash, expires).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO student_sessions (id, student_id, session_hash, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(id, userId, hash, expires).run();
  }
  return { token, expires, maxAge: 43200 };
}
__name(createSession, "createSession");
async function handleOptions(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}
__name(handleOptions, "handleOptions");
var worker_default = {
  async fetch(request, env) {
    const cors = corsHeaders(request);
    if (request.method === "OPTIONS") return handleOptions(request);
    const url = new URL(request.url);
    if (!validateMutation(request)) return json({ error: "Origin or request header not allowed" }, 403, cors);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json({ ok: true, service: "itqan-api" }, 200, cors);
      }
      if (url.pathname === "/api/auth/bootstrap-teacher" && request.method === "POST") {
        const body = await readJson(request);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const name = String(body.name || "").trim();
        if (!email || !email.includes("@") || password.length < 12 || password.length > 128 || !name) {
          return json({ error: "Valid name, email and a 12- to 128-character password are required" }, 400, cors);
        }
        const id = randomId("teacher-");
        const inserted = await env.DB.prepare(`
          INSERT INTO teachers (id, role_id, email, password_hash, name, specialization)
          SELECT ?, 1, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM teachers)
        `).bind(id, email, await hashSecret(password), name, String(body.specialization || "").trim()).run();
        if (!inserted.meta?.changes) return json({ error: "Teacher already exists" }, 409, cors);
        const session = await createSession(env, "teacher", id);
        return json({ ok: true, user: { id, role: "teacher", name, email } }, 201, {
          ...cors,
          "Set-Cookie": sessionCookie(session.token, session.maxAge, new URL(request.url).protocol === "https:")
        });
      }
      if (url.pathname === "/api/auth/teacher/login" && request.method === "POST") {
        const body = await readJson(request);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!email || !password || password.length > 128) return json({ error: "Valid email and password are required" }, 400, cors);
        if (await loginBlocked(env, email, "teacher", request)) {
          return json({ error: "Too many failed attempts. Try again later." }, 429, cors);
        }
        const teacher = await env.DB.prepare(
          "SELECT id, name, email, password_hash, active FROM teachers WHERE email = ?"
        ).bind(email).first();
        const valid = teacher?.active && await verifySecret(password, teacher.password_hash);
        await recordLoginAttempt(env, email, "teacher", Boolean(valid), request);
        if (!valid) return json({ error: "Invalid login" }, 401, cors);
        const session = await createSession(env, "teacher", teacher.id);
        return json({ ok: true, user: { id: teacher.id, role: "teacher", name: teacher.name, email: teacher.email } }, 200, {
          ...cors,
          "Set-Cookie": sessionCookie(session.token, session.maxAge, new URL(request.url).protocol === "https:")
        });
      }
      if (url.pathname === "/api/auth/student/login" && request.method === "POST") {
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const code = String(body.code || "");
        if (!name || !code || code.length > 64) return json({ error: "Valid name and login code are required" }, 400, cors);
        if (await loginBlocked(env, name, "student", request)) {
          return json({ error: "Too many failed attempts. Try again later." }, 429, cors);
        }
        const candidates = await env.DB.prepare(
          "SELECT id, name, teacher_id, login_code_hash, active FROM students WHERE name = ? COLLATE NOCASE"
        ).bind(name).all();
        let student = null;
        for (const candidate of candidates.results || []) {
          if (candidate.active && await verifySecret(code, candidate.login_code_hash)) {
            student = candidate;
            break;
          }
        }
        await recordLoginAttempt(env, name, "student", Boolean(student), request);
        if (!student) return json({ error: "Invalid login" }, 401, cors);
        const session = await createSession(env, "student", student.id);
        return json({ ok: true, user: { id: student.id, role: "student", name: student.name, teacherId: student.teacher_id } }, 200, {
          ...cors,
          "Set-Cookie": sessionCookie(session.token, session.maxAge, new URL(request.url).protocol === "https:")
        });
      }
      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const session = await getSession(env, request);
        return session ? json({ authenticated: true, user: session }, 200, cors) : json({ authenticated: false }, 401, cors);
      }
      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const session = await getSession(env, request);
        if (session) {
          await env.DB.prepare(
            session.role === "teacher" ? "UPDATE teacher_sessions SET revoked_at = ? WHERE id = ?" : "UPDATE student_sessions SET revoked_at = ? WHERE id = ?"
          ).bind((/* @__PURE__ */ new Date()).toISOString(), session.session_id).run();
        }
        const logoutSecure = new URL(request.url).protocol === "https:";
        return json({ ok: true }, 200, { ...cors, "Set-Cookie": `itqan_session=; HttpOnly;${logoutSecure ? " Secure;" : ""} SameSite=None; Path=/; Max-Age=0` });
      }
      if (url.pathname === "/api/auth/password/change" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const currentPassword = String(body.currentPassword || "");
        const newPassword = String(body.newPassword || "");
        if (newPassword.length < 12 || newPassword.length > 128) return json({ error: "New password must contain 12 to 128 characters" }, 400, cors);
        const teacher = await env.DB.prepare(
          "SELECT password_hash FROM teachers WHERE id = ?"
        ).bind(session.user_id).first();
        if (!teacher || !await verifySecret(currentPassword, teacher.password_hash)) {
          return json({ error: "Current password is incorrect" }, 401, cors);
        }
        await env.DB.batch([
          env.DB.prepare("UPDATE teachers SET password_hash = ?, updated_at = ? WHERE id = ?").bind(await hashSecret(newPassword), (/* @__PURE__ */ new Date()).toISOString(), session.user_id),
          env.DB.prepare("UPDATE teacher_sessions SET revoked_at = ? WHERE teacher_id = ? AND revoked_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), session.user_id)
        ]);
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/auth/student/code/change" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const currentCode = String(body.currentCode || "");
        const newCode = String(body.newCode || "");
        if (newCode.length < 6 || newCode.length > 64) {
          return json({ error: "New login code must contain 6 to 64 characters" }, 400, cors);
        }
        const student = await env.DB.prepare("SELECT login_code_hash FROM students WHERE id = ? AND active = 1").bind(session.user_id).first();
        if (!student || !await verifySecret(currentCode, student.login_code_hash)) {
          return json({ error: "Current login code is incorrect" }, 401, cors);
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        await env.DB.batch([
          env.DB.prepare("UPDATE students SET login_code_hash = ?, updated_at = ? WHERE id = ?").bind(await hashSecret(newCode), now, session.user_id),
          env.DB.prepare("UPDATE student_sessions SET revoked_at = ? WHERE student_id = ? AND revoked_at IS NULL").bind(now, session.user_id)
        ]);
        return json({ ok: true }, 200, {
          ...cors,
          "Set-Cookie": `itqan_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`
        });
      }
      if (url.pathname === "/api/migration/import" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const state = body.state && typeof body.state === "object" ? body.state : body;
        if (!state || typeof state !== "object") return json({ error: "Invalid migration payload" }, 400, cors);
        const studentMap = /* @__PURE__ */ new Map();
        const lessonMap = /* @__PURE__ */ new Map();
        const activityMap = /* @__PURE__ */ new Map();
        const questionMap = /* @__PURE__ */ new Map();
        const credentials = [];
        const statements = [];
        const addStatements = /* @__PURE__ */ __name(async (items) => {
          for (let index = 0; index < items.length; index += 100) {
            await env.DB.batch(items.slice(index, index + 100));
          }
        }, "addStatements");
        for (const localStudent of Array.from(state.students || [])) {
          if (!localStudent || typeof localStudent !== "object") continue;
          const name = String(localStudent.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("student-");
          const suppliedCode = body.studentCodes?.[String(localStudent.id || "")];
          const loginCode = String(suppliedCode || "").trim() || bytesToBase64(crypto.getRandomValues(new Uint8Array(6))).replaceAll("+", "").replaceAll("/", "").replaceAll("=", "").slice(0, 8);
          studentMap.set(String(localStudent.id || ""), cloudId);
          credentials.push({ name, loginCode });
          statements.push(env.DB.prepare(`
            INSERT INTO students (id, role_id, teacher_id, name, stage, level, login_code_hash, active, can_print)
            VALUES (?, 2, ?, ?, ?, ?, ?, 1, ?)
          `).bind(
            cloudId,
            session.user_id,
            name,
            String(localStudent.stage || "").trim() || null,
            String(localStudent.level || "").trim() || null,
            await hashSecret(loginCode),
            localStudent.canPrint === false ? 0 : 1
          ));
        }
        for (const localLesson of Array.from(state.lessons || [])) {
          if (!localLesson || typeof localLesson !== "object") continue;
          const name = String(localLesson.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("lesson-");
          lessonMap.set(String(localLesson.id || ""), cloudId);
          statements.push(env.DB.prepare(`
            INSERT INTO lessons (id, teacher_id, name, description, mode, status, publish_at)
            VALUES (?, ?, ?, ?, 'html', 'published', ?)
          `).bind(
            cloudId,
            session.user_id,
            name,
            String(localLesson.description || "").trim() || null,
            String(localLesson.date || "").trim() || null
          ));
          if (typeof localLesson.html === "string" && localLesson.html.trim()) {
            statements.push(env.DB.prepare(`
              INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order)
              VALUES (?, ?, ?, ?, 0)
            `).bind(randomId("section-"), cloudId, name, localLesson.html));
          }
        }
        for (const localQuestion of Array.from(state.questions || [])) {
          if (!localQuestion || typeof localQuestion !== "object") continue;
          const prompt = String(localQuestion.prompt || "").trim();
          if (!prompt) continue;
          const cloudId = randomId("question-");
          const baseCode = String(localQuestion.code || localQuestion.id || `Q-${Date.now()}`).trim();
          let code = baseCode.slice(0, 32);
          if (code.length < 1) code = `Q-${crypto.randomUUID().slice(0, 8)}`;
          questionMap.set(String(localQuestion.id || ""), cloudId);
          const type = localQuestion.type === "\u0635\u062D \u0623\u0648 \u062E\u0637\u0623" ? "true_false" : localQuestion.type === "\u0645\u0632\u0627\u0648\u062C\u0629" ? "matching" : localQuestion.type === "\u0643\u062A\u0627\u0628\u0629 \u062C\u0648\u0627\u0628" || localQuestion.type === "\u0643\u062A\u0627\u0628\u0629 \u0646\u0635" ? "written" : "multiple_choice";
          statements.push(env.DB.prepare(`
            INSERT INTO questions (id, teacher_id, code, lesson_id, prompt, type, correct_answer, explanation, alternatives, source_references)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            cloudId,
            session.user_id,
            code,
            lessonMap.get(String(localQuestion.lessonId || "")) || null,
            prompt,
            type,
            String(localQuestion.correct || "").trim() || null,
            String(localQuestion.explanation || "").trim() || null,
            String(localQuestion.alternatives || "").trim() || null,
            String(localQuestion.references || "").trim() || null
          ));
          const answers = Array.isArray(localQuestion.answers) ? localQuestion.answers : [];
          answers.forEach((answer, index) => {
            const text = String(answer || "").trim();
            if (!text) return;
            statements.push(env.DB.prepare(`
              INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(
              randomId("option-"),
              cloudId,
              text,
              String(localQuestion.correct || "") === text ? 1 : 0,
              index
            ));
          });
        }
        const localActivities = [
          ...Array.from(state.homework || []).map((item) => ({ ...item, kind: "homework" })),
          ...Array.from(state.exams || []).map((item) => ({ ...item, kind: "exam" }))
        ];
        for (const localActivity of localActivities) {
          if (!localActivity || typeof localActivity !== "object") continue;
          const name = String(localActivity.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("activity-");
          activityMap.set(String(localActivity.id || ""), cloudId);
          statements.push(env.DB.prepare(`
            INSERT INTO activities (id, teacher_id, lesson_id, name, kind, description, status, due_at, max_attempts, total_points)
            VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?, 100)
          `).bind(
            cloudId,
            session.user_id,
            localActivity.lessonId ? lessonMap.get(String(localActivity.lessonId)) || null : null,
            name,
            localActivity.kind,
            String(localActivity.content || "").trim() || null,
            String(localActivity.endAt || localActivity.date || "").trim() || null,
            Number.isInteger(localActivity.maxAttempts) && localActivity.maxAttempts > 0 ? localActivity.maxAttempts : 1
          ));
        }
        for (const [activityLocalId, submissions] of Object.entries(state.submissions || {})) {
          const activityId = activityMap.get(activityLocalId);
          if (!activityId || !Array.isArray(submissions)) continue;
          for (const [index, localSubmission] of submissions.entries()) {
            const studentId = studentMap.get(String(localSubmission.studentId || ""));
            if (!studentId) continue;
            const submissionId = randomId("submission-");
            statements.push(env.DB.prepare(`
              INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, submitted_at)
              VALUES (?, ?, ?, ?, 'submitted', ?)
            `).bind(
              submissionId,
              activityId,
              studentId,
              index + 1,
              (/* @__PURE__ */ new Date()).toISOString()
            ));
          }
        }
        await addStatements(statements);
        return json({
          ok: true,
          migrated: {
            students: studentMap.size,
            lessons: lessonMap.size,
            questions: questionMap.size,
            activities: activityMap.size
          },
          credentials
        }, 200, cors);
      }
      if (url.pathname === "/api/students" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const rows = await env.DB.prepare(`
          SELECT s.id, s.name, s.stage, s.level, s.active, s.can_print, s.created_at,
                 GROUP_CONCAT(cs.class_id) AS class_ids
          FROM students s
          LEFT JOIN class_students cs ON cs.student_id = s.id
          WHERE s.teacher_id = ?
          GROUP BY s.id
          ORDER BY s.name
        `).bind(session.user_id).all();
        return json({
          students: (rows.results || []).map((student) => ({
            ...student,
            classIds: student.class_ids ? student.class_ids.split(",") : []
          }))
        }, 200, cors);
      }
      if (url.pathname === "/api/students" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const code = String(body.code || "");
        if (!name || code.length < 6 || code.length > 64) return json({ error: "Name and a 6- to 64-character login code are required" }, 400, cors);
        const id = randomId("student-");
        await env.DB.prepare(
          "INSERT INTO students (id, role_id, teacher_id, name, stage, level, login_code_hash, can_print) VALUES (?, 2, ?, ?, ?, ?, ?, ?)"
        ).bind(
          id,
          session.user_id,
          name,
          String(body.stage || "").trim() || null,
          String(body.level || "").trim() || null,
          await hashSecret(code),
          body.canPrint === false ? 0 : 1
        ).run();
        return json({ ok: true, student: { id, name } }, 201, cors);
      }
      if (url.pathname === "/api/classes" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const studentId = String(url.searchParams.get("studentId") || "");
        if (studentId) {
          const student = await env.DB.prepare("SELECT id FROM students WHERE id = ? AND teacher_id = ?").bind(studentId, session.user_id).first();
          if (!student) return json({ error: "Student not found" }, 404, cors);
        }
        const rows = await env.DB.prepare(
          `SELECT c.id, c.name, c.description, c.active, c.created_at,
                  CASE WHEN cs.student_id IS NULL THEN 0 ELSE 1 END AS assigned
           FROM classes c
           LEFT JOIN class_students cs ON cs.class_id = c.id AND cs.student_id = ?
           WHERE c.teacher_id = ? ORDER BY c.name`
        ).bind(studentId || null, session.user_id).all();
        return json({ classes: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/classes" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Class name is required" }, 400, cors);
        const id = randomId("class-");
        await env.DB.prepare(
          "INSERT INTO classes (id, teacher_id, name, description) VALUES (?, ?, ?, ?)"
        ).bind(id, session.user_id, name, String(body.description || "").trim() || null).run();
        if (Array.isArray(body.studentIds)) {
          const statements = body.studentIds.filter((studentId) => typeof studentId === "string").map((studentId) => env.DB.prepare(
            "INSERT OR IGNORE INTO class_students (class_id, student_id) SELECT ?, id FROM students WHERE id = ? AND teacher_id = ?"
          ).bind(id, studentId, session.user_id));
          if (statements.length) await env.DB.batch(statements);
        }
        return json({ ok: true, class: { id, name } }, 201, cors);
      }
      if (url.pathname === "/api/media" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const rows = await env.DB.prepare(
          "SELECT id, name, mime_type, r2_key, size_bytes, alt_text, created_at FROM media WHERE teacher_id = ? ORDER BY created_at DESC"
        ).bind(session.user_id).all();
        return json({ media: rows.results || [] }, 200, cors);
      }
      if (url.pathname.startsWith("/api/media/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
        const media = session.role === "teacher" ? await env.DB.prepare("SELECT r2_key, name, mime_type, size_bytes FROM media WHERE id = ? AND teacher_id = ?").bind(mediaId, session.user_id).first() : await env.DB.prepare(`
              SELECT m.r2_key, m.name, m.mime_type, m.size_bytes
              FROM media m
              JOIN students s ON s.id = ? AND s.teacher_id = m.teacher_id
              WHERE m.id = ?
            `).bind(session.user_id, mediaId).first();
        if (!media) return json({ error: "Media not found" }, 404, cors);
        const object = await env.itqan_media.get(media.r2_key);
        if (!object) return json({ error: "Media file not found" }, 404, cors);
        return new Response(object.body, {
          headers: {
            ...cors,
            "Content-Type": media.mime_type || "application/octet-stream",
            "Content-Disposition": `inline; filename="${String(media.name).replace(/["\r\n]/g, "_")}"`,
            "Cache-Control": "private, max-age=300",
            "Content-Length": String(media.size_bytes || 0)
          }
        });
      }
      if (url.pathname.startsWith("/api/media/") && request.method === "DELETE") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
        const media = await env.DB.prepare("SELECT r2_key FROM media WHERE id = ? AND teacher_id = ?").bind(mediaId, session.user_id).first();
        if (!media) return json({ error: "Media not found" }, 404, cors);
        await env.itqan_media.delete(media.r2_key);
        await env.DB.prepare("DELETE FROM media WHERE id = ? AND teacher_id = ?").bind(mediaId, session.user_id).run();
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/media" && request.method === "PUT") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        if (!env.itqan_media) return json({ error: "Media storage is not configured" }, 503, cors);
        const contentType = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        if (!["image/jpeg", "image/png", "image/gif", "image/webp", "audio/mpeg", "audio/wav", "audio/ogg", "application/pdf"].includes(contentType)) {
          return json({ error: "Unsupported media type" }, 415, cors);
        }
        const data = await request.arrayBuffer();
        if (!data.byteLength || data.byteLength > 10 * 1024 * 1024) {
          return json({ error: "Media must be between 1 byte and 10 MB" }, 413, cors);
        }
        const filename = String(request.headers.get("X-Itqan-Filename") || "upload").replace(/[^\w.\-\u0600-\u06FF]/g, "_").slice(0, 120);
        const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "";
        const id = randomId("media-");
        const r2Key = `teachers/${session.user_id}/${id}${extension}`;
        await env.itqan_media.put(r2Key, data, {
          httpMetadata: { contentType },
          customMetadata: { teacherId: session.user_id, originalName: filename }
        });
        await env.DB.prepare(
          "INSERT INTO media (id, teacher_id, name, mime_type, r2_key, size_bytes, alt_text) VALUES (?, ?, ?, ?, ?, ?, ?)"
        ).bind(id, session.user_id, filename, contentType, r2Key, data.byteLength, String(url.searchParams.get("alt") || "").trim() || null).run();
        return json({ ok: true, media: { id, name: filename, mimeType: contentType, r2Key, sizeBytes: data.byteLength } }, 201, cors);
      }
      if (url.pathname === "/api/dashboard" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const [students, classes, lessons, activities, submissions, unread] = await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS count FROM students WHERE teacher_id = ?").bind(session.user_id).first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ?").bind(session.user_id).first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM lessons WHERE teacher_id = ?").bind(session.user_id).first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ?").bind(session.user_id).first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id = s.activity_id WHERE a.teacher_id = ?").bind(session.user_id).first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM notifications WHERE recipient_role = 'teacher' AND recipient_id = ? AND read = 0").bind(session.user_id).first()
        ]);
        return json({
          dashboard: {
            students: Number(students?.count || 0),
            classes: Number(classes?.count || 0),
            lessons: Number(lessons?.count || 0),
            activities: Number(activities?.count || 0),
            submissions: Number(submissions?.count || 0),
            unreadNotifications: Number(unread?.count || 0)
          }
        }, 200, cors);
      }
      if (url.pathname === "/api/students" && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const id = String(body.id || "");
        if (!id) return json({ error: "Student id is required" }, 400, cors);
        const owned = await env.DB.prepare("SELECT id FROM students WHERE id = ? AND teacher_id = ?").bind(id, session.user_id).first();
        if (!owned) return json({ error: "Student not found" }, 404, cors);
        if (body.code !== void 0 && String(body.code || "").length < 6) {
          return json({ error: "Login code must contain at least 6 characters" }, 400, cors);
        }
        const statements = [env.DB.prepare(`
          UPDATE students
          SET name = COALESCE(?, name),
              stage = COALESCE(?, stage),
              level = COALESCE(?, level),
              active = COALESCE(?, active),
              can_print = COALESCE(?, can_print),
              login_code_hash = COALESCE(?, login_code_hash),
              updated_at = ?
          WHERE id = ? AND teacher_id = ?
        `).bind(
          body.name === void 0 ? null : String(body.name).trim() || null,
          body.stage === void 0 ? null : String(body.stage).trim() || null,
          body.level === void 0 ? null : String(body.level).trim() || null,
          body.active === void 0 ? null : body.active ? 1 : 0,
          body.canPrint === void 0 ? null : body.canPrint ? 1 : 0,
          body.code === void 0 ? null : await hashSecret(String(body.code)),
          (/* @__PURE__ */ new Date()).toISOString(),
          id,
          session.user_id
        )];
        if (Array.isArray(body.classIds)) {
          statements.push(env.DB.prepare("DELETE FROM class_students WHERE student_id = ?").bind(id));
          for (const classId of [...new Set(body.classIds.filter((classId2) => typeof classId2 === "string"))]) {
            statements.push(env.DB.prepare(`
              INSERT OR IGNORE INTO class_students (class_id, student_id)
              SELECT c.id, s.id FROM classes c
              JOIN students s ON s.id = ? AND s.teacher_id = ?
              WHERE c.id = ? AND c.teacher_id = ?
            `).bind(id, session.user_id, classId, session.user_id));
          }
        }
        if (body.code !== void 0 || body.active === false) {
          statements.push(env.DB.prepare(`
            UPDATE student_sessions SET revoked_at = ?
            WHERE student_id = ? AND revoked_at IS NULL
          `).bind((/* @__PURE__ */ new Date()).toISOString(), id));
        }
        await env.DB.batch(statements);
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/students" && request.method === "DELETE") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const id = String(body.id || "");
        if (!id) return json({ error: "Student id is required" }, 400, cors);
        const result = await env.DB.prepare("DELETE FROM students WHERE id = ? AND teacher_id = ?").bind(id, session.user_id).run();
        if (!result.meta?.changes) return json({ error: "Student not found" }, 404, cors);
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/lessons" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        let rows;
        if (session.role === "teacher") {
          rows = await env.DB.prepare(
            "SELECT id, course_id, name, description, mode, status, publish_at, created_at, updated_at FROM lessons WHERE teacher_id = ? ORDER BY updated_at DESC"
          ).bind(session.user_id).all();
        } else {
          rows = await env.DB.prepare(`
            SELECT l.id, l.course_id, l.name, l.description, l.mode, l.status, l.publish_at, l.created_at, l.updated_at
            FROM lessons l
            JOIN students s ON s.teacher_id = l.teacher_id
            WHERE s.id = ? AND l.status = 'published'
              AND (
                NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
                OR EXISTS (
                  SELECT 1 FROM lesson_classes lc
                  JOIN class_students cs ON cs.class_id = lc.class_id
                  WHERE lc.lesson_id = l.id AND cs.student_id = s.id
                )
              )
            ORDER BY l.updated_at DESC
          `).bind(session.user_id).all();
        }
        return json({ lessons: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/lessons" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Lesson name is required" }, 400, cors);
        const status = ["draft", "published", "scheduled", "archived"].includes(body.status) ? body.status : "draft";
        const id = randomId("lesson-");
        if (body.courseId) {
          const course = await env.DB.prepare("SELECT id FROM courses WHERE id = ? AND teacher_id = ?").bind(String(body.courseId), session.user_id).first();
          if (!course) return json({ error: "Course not found" }, 404, cors);
        }
        const statements = [env.DB.prepare(`
          INSERT INTO lessons (id, course_id, teacher_id, name, description, mode, status, publish_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          body.courseId ? String(body.courseId) : null,
          session.user_id,
          name,
          String(body.description || "").trim() || null,
          body.mode === "book" ? "book" : "html",
          status,
          String(body.publishAt || "").trim() || null
        )];
        if (Array.isArray(body.classIds)) {
          for (const classId of [...new Set(body.classIds.filter((classId2) => typeof classId2 === "string"))]) {
            statements.push(env.DB.prepare(`
              INSERT OR IGNORE INTO lesson_classes (lesson_id, class_id)
              SELECT ?, id FROM classes WHERE id = ? AND teacher_id = ?
            `).bind(id, classId, session.user_id));
          }
        }
        await env.DB.batch(statements);
        return json({ ok: true, lesson: { id, name, status } }, 201, cors);
      }
      if (url.pathname === "/api/lesson-progress" && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const lessonId = String(body.lessonId || "");
        if (!lessonId) return json({ error: "Lesson id is required" }, 400, cors);
        const lesson = await env.DB.prepare(`
          SELECT l.id FROM lessons l JOIN students s ON s.teacher_id = l.teacher_id
          WHERE l.id = ? AND s.id = ? AND l.status = 'published'
            AND (
              NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
              OR EXISTS (
                SELECT 1 FROM lesson_classes lc
                JOIN class_students cs ON cs.class_id = lc.class_id
                WHERE lc.lesson_id = l.id AND cs.student_id = s.id
              )
            )
        `).bind(lessonId, session.user_id).first();
        if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
        const progress = Math.max(0, Math.min(100, Number(body.progressPercent || 0)));
        const status = body.status === "completed" ? "completed" : "started";
        await env.DB.prepare(`
          INSERT INTO lesson_progress (lesson_id, student_id, status, progress_percent, last_page, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(lesson_id, student_id) DO UPDATE SET
            status = excluded.status,
            progress_percent = excluded.progress_percent,
            last_page = excluded.last_page,
            updated_at = excluded.updated_at
        `).bind(
          lessonId,
          session.user_id,
          status,
          progress,
          Number.isInteger(body.lastPage) ? body.lastPage : null,
          (/* @__PURE__ */ new Date()).toISOString()
        ).run();
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/activities" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        let rows;
        if (session.role === "teacher") {
          rows = await env.DB.prepare(`
            SELECT id, lesson_id, name, kind, description, status, starts_at, due_at, max_attempts, total_points, allow_late, created_at
            FROM activities WHERE teacher_id = ? ORDER BY created_at DESC
          `).bind(session.user_id).all();
        } else {
          rows = await env.DB.prepare(`
            SELECT DISTINCT a.id, a.lesson_id, a.name, a.kind, a.description, a.status, a.starts_at, a.due_at,
                            a.max_attempts, a.total_points, a.allow_late, a.created_at
            FROM activities a
            JOIN students s ON s.id = ?
            LEFT JOIN activity_classes ac ON ac.activity_id = a.id
            LEFT JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
            WHERE a.status = 'published' AND a.teacher_id = s.teacher_id
              AND (ac.activity_id IS NULL OR cs.student_id = s.id)
            ORDER BY a.created_at DESC
          `).bind(session.user_id).all();
        }
        return json({ activities: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/activities" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Activity name is required" }, 400, cors);
        const kind = ["homework", "exam", "poll", "survey"].includes(body.kind) ? body.kind : "homework";
        const status = ["draft", "published", "scheduled", "archived"].includes(body.status) ? body.status : "draft";
        const id = randomId("activity-");
        await env.DB.prepare(`
          INSERT INTO activities (id, teacher_id, lesson_id, name, kind, description, status, starts_at, due_at, max_attempts, total_points, allow_late)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          session.user_id,
          body.lessonId ? String(body.lessonId) : null,
          name,
          kind,
          String(body.description || "").trim() || null,
          status,
          String(body.startsAt || "").trim() || null,
          String(body.dueAt || "").trim() || null,
          Number.isInteger(body.maxAttempts) && body.maxAttempts > 0 ? body.maxAttempts : 1,
          Number.isInteger(body.totalPoints) && body.totalPoints > 0 ? body.totalPoints : 100,
          body.allowLate ? 1 : 0
        ).run();
        if (Array.isArray(body.classIds)) {
          const statements = body.classIds.filter((classId) => typeof classId === "string").map((classId) => env.DB.prepare(
            "INSERT OR IGNORE INTO activity_classes (activity_id, class_id) SELECT ?, id FROM classes WHERE id = ? AND teacher_id = ?"
          ).bind(id, classId, session.user_id));
          if (statements.length) await env.DB.batch(statements);
        }
        return json({ ok: true, activity: { id, name, kind, status } }, 201, cors);
      }
      if (url.pathname === "/api/questions" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const prompt = String(body.prompt || "").trim();
        const code = String(body.code || "").trim();
        if (!prompt || !code) return json({ error: "Question code and prompt are required" }, 400, cors);
        if (body.activityId) {
          const owned = await env.DB.prepare("SELECT id FROM activities WHERE id = ? AND teacher_id = ?").bind(String(body.activityId), session.user_id).first();
          if (!owned) return json({ error: "Activity not found" }, 404, cors);
        }
        const type = ["multiple_choice", "true_false", "matching", "written", "file", "audio"].includes(body.type) ? body.type : "written";
        const id = randomId("question-");
        await env.DB.prepare(`
          INSERT INTO questions (id, teacher_id, code, activity_id, lesson_id, prompt, type, points, correct_answer, explanation, alternatives, source_references, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          session.user_id,
          code,
          body.activityId ? String(body.activityId) : null,
          body.lessonId ? String(body.lessonId) : null,
          prompt,
          type,
          Number.isInteger(body.points) && body.points > 0 ? body.points : 1,
          typeof body.correctAnswer === "string" ? body.correctAnswer : null,
          typeof body.explanation === "string" ? body.explanation : null,
          typeof body.alternatives === "string" ? body.alternatives : null,
          typeof body.references === "string" ? body.references : null,
          Number.isInteger(body.sortOrder) ? body.sortOrder : 0
        ).run();
        if (Array.isArray(body.options)) {
          const statements = body.options.filter((option) => option && typeof option.text === "string").map((option, index) => env.DB.prepare(`
              INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(
            randomId("option-"),
            id,
            String(option.text).trim(),
            option.isCorrect ? 1 : 0,
            Number.isInteger(option.sortOrder) ? option.sortOrder : index
          ));
          if (statements.length) await env.DB.batch(statements);
        }
        return json({ ok: true, question: { id, code, prompt, type } }, 201, cors);
      }
      if (url.pathname.startsWith("/api/activities/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const activityId = decodeURIComponent(url.pathname.slice("/api/activities/".length));
        const activity = session.role === "teacher" ? await env.DB.prepare("SELECT * FROM activities WHERE id = ? AND teacher_id = ?").bind(activityId, session.user_id).first() : await env.DB.prepare(`
              SELECT a.* FROM activities a
              JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
              WHERE a.id = ? AND a.status = 'published'
                AND (
                  NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                  OR EXISTS (
                    SELECT 1 FROM activity_classes ac
                    JOIN class_students cs ON cs.class_id = ac.class_id
                    WHERE ac.activity_id = a.id AND cs.student_id = s.id
                  )
                )
            `).bind(session.user_id, activityId).first();
        if (!activity) return json({ error: "Activity not found" }, 404, cors);
        const questions = await env.DB.prepare(`
          SELECT id, code, prompt, type, points, explanation, alternatives, source_references, sort_order
          FROM questions WHERE activity_id = ? ORDER BY sort_order
        `).bind(activityId).all();
        const safeQuestions = [];
        for (const question of questions.results || []) {
          const options = await env.DB.prepare(
            "SELECT id, text, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order"
          ).bind(question.id).all();
          safeQuestions.push({ ...question, options: options.results || [] });
        }
        return json({ activity, questions: safeQuestions }, 200, cors);
      }
      if (url.pathname === "/api/submissions" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const activityId = String(url.searchParams.get("activityId") || "");
        if (!activityId) return json({ error: "activityId is required" }, 400, cors);
        if (session.role === "teacher") {
          const owned = await env.DB.prepare("SELECT id FROM activities WHERE id = ? AND teacher_id = ?").bind(activityId, session.user_id).first();
          if (!owned) return json({ error: "Activity not found" }, 404, cors);
          const rows2 = await env.DB.prepare(`
            SELECT s.id, s.activity_id, s.student_id, st.name AS student_name, s.attempt_number,
                   s.status, s.submitted_at, s.created_at,
                   g.score, g.max_score, g.graded_at
            FROM submissions s
            JOIN students st ON st.id = s.student_id
            LEFT JOIN grades g ON g.submission_id = s.id
            WHERE s.activity_id = ?
            ORDER BY s.submitted_at DESC, s.created_at DESC
          `).bind(activityId).all();
          return json({ submissions: rows2.results || [] }, 200, cors);
        }
        const rows = await env.DB.prepare(`
          SELECT s.id, s.activity_id, s.attempt_number, s.status, s.submitted_at, s.created_at,
                 g.score, g.max_score, g.graded_at
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          JOIN students st ON st.id = s.student_id
          WHERE s.activity_id = ? AND s.student_id = ? AND a.teacher_id = st.teacher_id
          ORDER BY s.attempt_number DESC
        `).bind(activityId, session.user_id).all();
        return json({ submissions: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/submissions" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const activityId = String(body.activityId || "");
        if (!activityId) return json({ error: "activityId is required" }, 400, cors);
        const activity = await env.DB.prepare(`
          SELECT a.id, a.max_attempts FROM activities a
          JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
          WHERE a.id = ? AND a.status = 'published'
            AND (
              NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
              OR EXISTS (
                SELECT 1 FROM activity_classes ac
                JOIN class_students cs ON cs.class_id = ac.class_id
                WHERE ac.activity_id = a.id AND cs.student_id = s.id
              )
            )
        `).bind(session.user_id, activityId).first();
        if (!activity) return json({ error: "Activity not found" }, 404, cors);
        const attempt = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM submissions WHERE activity_id = ? AND student_id = ?"
        ).bind(activityId, session.user_id).first();
        const attemptNumber = Number(attempt?.count || 0) + 1;
        if (attemptNumber > activity.max_attempts) return json({ error: "Maximum attempts reached" }, 409, cors);
        const submissionId = randomId("submission-");
        await env.DB.prepare(`
          INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, submitted_at)
          VALUES (?, ?, ?, ?, 'submitted', ?)
        `).bind(submissionId, activityId, session.user_id, attemptNumber, (/* @__PURE__ */ new Date()).toISOString()).run();
        const answerRows = Array.isArray(body.answers) ? body.answers : [];
        const statements = answerRows.filter((answer) => answer && typeof answer.questionId === "string").map((answer) => env.DB.prepare(`
            INSERT INTO answers (id, submission_id, question_id, answer_json, selected_option_id, text_answer)
            SELECT ?, ?, ?, ?, ?, ?
            WHERE EXISTS (SELECT 1 FROM questions WHERE id = ? AND activity_id = ?)
          `).bind(
          randomId("answer-"),
          submissionId,
          String(answer.questionId),
          JSON.stringify(answer.answerJson || null),
          typeof answer.optionId === "string" ? answer.optionId : null,
          typeof answer.text === "string" ? answer.text.slice(0, 1e4) : null,
          String(answer.questionId),
          activityId
        ));
        if (statements.length) await env.DB.batch(statements);
        await env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) SELECT ?, 'teacher', a.teacher_id, ? FROM activities a WHERE a.id = ?"
        ).bind(randomId("notice-"), `\u062A\u0633\u0644\u064A\u0645 \u062C\u062F\u064A\u062F \u0645\u0646 \u0637\u0627\u0644\u0628 \u0644\u0644\u0646\u0634\u0627\u0637`, activityId).run();
        return json({ ok: true, submissionId, attemptNumber }, 201, cors);
      }
      if (url.pathname === "/api/grades" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const submissionId = String(body.submissionId || "");
        const score = Number(body.score);
        const maxScore = Number(body.maxScore);
        if (!submissionId || !Number.isFinite(score) || score < 0 || !Number.isFinite(maxScore) || maxScore <= 0 || score > maxScore) {
          return json({ error: "Valid submissionId, score and maxScore are required" }, 400, cors);
        }
        const submission = await env.DB.prepare(`
          SELECT s.id, s.student_id FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          WHERE s.id = ? AND a.teacher_id = ?
        `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        const gradedAt = (/* @__PURE__ */ new Date()).toISOString();
        await env.DB.prepare(`
          INSERT INTO grades (id, submission_id, teacher_id, score, max_score, graded_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(submission_id) DO UPDATE SET
            teacher_id = excluded.teacher_id,
            score = excluded.score,
            max_score = excluded.max_score,
            graded_at = excluded.graded_at,
            updated_at = excluded.updated_at
        `).bind(randomId("grade-"), submissionId, session.user_id, score, maxScore, gradedAt, gradedAt).run();
        await env.DB.prepare("UPDATE submissions SET status = 'graded', updated_at = ? WHERE id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), submissionId).run();
        await env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)"
        ).bind(randomId("notice-"), submission.student_id, `\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u062F\u0631\u062C\u0629 \u062A\u0633\u0644\u064A\u0645\u0643: ${score} \u0645\u0646 ${maxScore}`).run();
        return json({ ok: true }, 200, cors);
      }
      if (url.pathname === "/api/grades" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const studentId = session.role === "teacher" ? String(url.searchParams.get("studentId") || "") : session.user_id;
        if (!studentId) return json({ error: "studentId is required" }, 400, cors);
        if (session.role === "teacher") {
          const owned = await env.DB.prepare("SELECT id FROM students WHERE id = ? AND teacher_id = ?").bind(studentId, session.user_id).first();
          if (!owned) return json({ error: "Student not found" }, 404, cors);
        }
        const rows = await env.DB.prepare(`
          SELECT a.id AS activity_id, a.name AS activity_name, a.kind, a.total_points,
                 s.id AS submission_id, s.status, g.score, g.max_score, g.graded_at
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          LEFT JOIN grades g ON g.submission_id = s.id
          WHERE s.student_id = ?
          ORDER BY g.graded_at DESC, s.submitted_at DESC
        `).bind(studentId).all();
        return json({ grades: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/feedback" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const submissionId = String(body.submissionId || "");
        const content = String(body.content || "").trim();
        if (!submissionId || !content) return json({ error: "submissionId and content are required" }, 400, cors);
        if (content.length > 1e4) return json({ error: "Feedback is too long" }, 413, cors);
        const submission = await env.DB.prepare(`
          SELECT s.id, s.student_id FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          WHERE s.id = ? AND a.teacher_id = ?
        `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        await env.DB.prepare(
          "INSERT INTO feedback (id, submission_id, teacher_id, content, private) VALUES (?, ?, ?, ?, ?)"
        ).bind(randomId("feedback-"), submissionId, session.user_id, content, body.private === false ? 0 : 1).run();
        await env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)"
        ).bind(randomId("notice-"), submission.student_id, "\u062A\u0645\u062A \u0625\u0636\u0627\u0641\u0629 \u062A\u063A\u0630\u064A\u0629 \u0631\u0627\u062C\u0639\u0629 \u062C\u062F\u064A\u062F\u0629 \u0644\u062A\u0633\u0644\u064A\u0645\u0643").run();
        return json({ ok: true }, 201, cors);
      }
      if (url.pathname === "/api/feedback" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const submissionId = String(url.searchParams.get("submissionId") || "");
        if (!submissionId) return json({ error: "submissionId is required" }, 400, cors);
        let submission;
        if (session.role === "teacher") {
          submission = await env.DB.prepare(`
            SELECT s.id FROM submissions s
            JOIN activities a ON a.id = s.activity_id
            WHERE s.id = ? AND a.teacher_id = ?
          `).bind(submissionId, session.user_id).first();
        } else {
          submission = await env.DB.prepare(
            "SELECT id FROM submissions WHERE id = ? AND student_id = ?"
          ).bind(submissionId, session.user_id).first();
        }
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        const rows = await env.DB.prepare(`
          SELECT id, content, private, created_at FROM feedback
          WHERE submission_id = ? AND (? = 'teacher' OR private = 0)
          ORDER BY created_at DESC
        `).bind(submissionId, session.role).all();
        return json({ feedback: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/notifications" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const rows = await env.DB.prepare(`
          SELECT id, text, read, created_at FROM notifications
          WHERE recipient_role = ? AND recipient_id = ?
          ORDER BY created_at DESC LIMIT 50
        `).bind(session.role, session.user_id).all();
        return json({ notifications: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/notifications/read" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        await env.DB.prepare(
          "UPDATE notifications SET read = 1 WHERE recipient_role = ? AND recipient_id = ?"
        ).bind(session.role, session.user_id).run();
        return json({ ok: true }, 200, cors);
      }
      return json({ error: "Not found" }, 404, cors);
    } catch (error) {
      if (error.message === "PAYLOAD_TOO_LARGE") {
        return json({ error: "Migration payload exceeds 12 MB" }, 413, cors);
      }
      if (error instanceof SyntaxError || error.message === "INVALID_JSON") {
        return json({ error: "Invalid JSON" }, 400, cors);
      }
      console.error(error);
      return json({ error: "Internal server error" }, 500, cors);
    }
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-pZCm4A/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-pZCm4A/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
