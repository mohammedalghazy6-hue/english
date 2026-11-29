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
    "Access-Control-Allow-Headers": "Content-Type, X-Itqan-Client",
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
async function loginBlocked(env, accountKey, role) {
  const since = new Date(Date.now() - 15 * 60 * 1e3).toISOString();
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_attempts WHERE account_key = ? AND role = ? AND successful = 0 AND created_at > ?"
  ).bind(accountKey.toLowerCase(), role, since).first();
  return Number(row?.count || 0) >= 5;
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
        const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM teachers").first();
        if (Number(count?.count || 0) > 0) return json({ error: "Teacher already exists" }, 409, cors);
        const body = await readJson(request);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const name = String(body.name || "").trim();
        if (!email || !email.includes("@") || password.length < 12 || !name) {
          return json({ error: "Valid name, email and a 12-character password are required" }, 400, cors);
        }
        const id = randomId("teacher-");
        await env.DB.prepare(
          "INSERT INTO teachers (id, role_id, email, password_hash, name, specialization) VALUES (?, 1, ?, ?, ?, ?)"
        ).bind(id, email, await hashSecret(password), name, String(body.specialization || "").trim()).run();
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
        if (!email || !password) return json({ error: "Email and password are required" }, 400, cors);
        if (await loginBlocked(env, email, "teacher")) {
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
        if (!name || !code) return json({ error: "Name and login code are required" }, 400, cors);
        if (await loginBlocked(env, name, "student")) {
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
        if (newPassword.length < 12) return json({ error: "New password must contain at least 12 characters" }, 400, cors);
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
      if (url.pathname === "/api/students" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const rows = await env.DB.prepare(
          "SELECT id, name, stage, level, active, can_print, created_at FROM students WHERE teacher_id = ? ORDER BY name"
        ).bind(session.user_id).all();
        return json({ students: rows.results || [] }, 200, cors);
      }
      if (url.pathname === "/api/students" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const code = String(body.code || "");
        if (!name || code.length < 6) return json({ error: "Name and a 6-character login code are required" }, 400, cors);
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
      return json({ error: "Not found" }, 404, cors);
    } catch (error) {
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

// .wrangler/tmp/bundle-t1qXJQ/middleware-insertion-facade.js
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

// .wrangler/tmp/bundle-t1qXJQ/middleware-loader.entry.ts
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
