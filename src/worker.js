const ALLOWED_ORIGINS = new Set([
  "https://mohammedalghazy6-hue.github.io",
  "https://mhmdalghazy94-sketch.github.io",
  "http://127.0.0.1:8000",
  "http://localhost:8000",
]);

function apiStatusCode(status) {
  if (status === 400) return "VALIDATION_ERROR";
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 415) return "UNSUPPORTED_MEDIA_TYPE";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "INTERNAL_ERROR";
  return "REQUEST_FAILED";
}

const json = (body, status = 200, headers = {}) => {
  let envelope = body;
  if (status >= 400 && body && typeof body.error === "string") {
    envelope = {
      success: false,
      ok: false,
      error: {
        code: apiStatusCode(status),
        message: body.error,
      },
    };
  } else if (status >= 200 && status < 300 && body && typeof body === "object" && !Array.isArray(body)) {
    envelope = {
      success: body.success ?? true,
      ok: body.ok ?? true,
      ...body,
    };
  }
  return new Response(JSON.stringify(envelope), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      ...headers,
    },
  });
};

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type, X-Itqan-Client, X-Itqan-Filename",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Vary": "Origin",
  };
}

function bytesToBase64(bytes) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomId(prefix = "") {
  return prefix + crypto.randomUUID();
}

function isValidExternalHttpUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parsePagination(url, defaultLimit = 50) {
  const rawPage = Number(url.searchParams.get("page") || 1);
  const rawLimit = Number(url.searchParams.get("limit") || defaultLimit);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : defaultLimit;
  return { page, limit, offset: (page - 1) * limit };
}

function paginationMeta(total, page, limit) {
  const safeTotal = Math.max(0, Number(total || 0));
  const totalPages = Math.ceil(safeTotal / limit);
  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
    hasNext: page < totalPages,
    hasPrevious: page > 1,
  };
}

async function checkApiRateLimit(env, request, scope, limit) {
  try {
    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
    const keyHash = await sha256(`${scope}|${ip}`);
    const windowStart = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
    const row = await env.DB.prepare(`
    INSERT INTO api_request_limits (key_hash, scope, window_start, request_count)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(key_hash, scope, window_start)
    DO UPDATE SET request_count = api_request_limits.request_count + 1,
                  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    RETURNING request_count
    `).bind(keyHash, scope, windowStart).first();
    if (Number(row?.request_count || 0) > limit) return false;
    return true;
  } catch {
    return true;
  }
}

function lessonContentParts(content) {
  return String(content || "")
    .split(/<!--\s*lesson-page-break\s*-->/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function lessonPageContent(page) {
  if (typeof page?.html === "string") return page.html.trim();
  if (typeof page?.text !== "string" || !page.text.trim()) return "";
  const escapedText = page.text.replace(/[&<>"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
  })[character]);
  return `<p>${escapedText}</p>`;
}

function normalizedAnswerText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("ar")
    .replace(/[إأآا]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/[ة]/g, "ه")
    .replace(/\s+/g, " ")
    .replace(/[.?!،؛,:;]+/g, "")
    .trim();
}

function countWritingWords(value) {
  const text = String(value || "").trim();
  return text ? text.split(/\s+/u).length : 0;
}

function parseWritingItems(value) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function serializeWritingQuestion(row, includeModelAnswer = false) {
  const result = {
    id: row.id,
    localQuestionId: row.local_question_id,
    lessonId: row.lesson_id,
    pageId: row.page_id,
    lessonName: row.lesson_name,
    pageTitle: row.page_title || "",
    prompt: row.prompt,
    instructions: row.instructions || "",
    responseType: row.response_type,
    minWords: Number(row.min_words),
    maxWords: Number(row.max_words),
    rubric: parseWritingItems(row.rubric_json),
    requiredElements: parseWritingItems(row.required_elements_json),
    maxAttempts: Number(row.max_attempts),
    allowResubmission: Boolean(row.allow_resubmission),
    allowEditAfterSubmit: Boolean(row.allow_edit_after_submit),
    published: Boolean(row.is_published),
    active: Boolean(row.is_active),
  };
  if (includeModelAnswer) result.modelAnswer = row.model_answer || "";
  if (row.response_count !== undefined) result.responseCount = Number(row.response_count);
  if (row.attempt_count !== undefined) result.attemptCount = Number(row.attempt_count);
  if (row.latest_submission_id) {
    result.latestSubmission = {
      id: row.latest_submission_id,
      attemptNumber: Number(row.latest_attempt_number),
      status: row.latest_status,
      score: row.latest_score === null ? null : Number(row.latest_score),
      feedback: row.latest_feedback || "",
      response: row.latest_response_text || "",
      wordCount: Number(row.latest_word_count || 0),
      submittedAt: row.latest_submitted_at,
      gradedAt: row.latest_graded_at || null,
    };
  }
  return result;
}

function inspectMediaSignature(bytes, declaredType) {
  const data = new Uint8Array(bytes);
  const first = (count) => Array.from(data.slice(0, count));
  if (declaredType.startsWith("image/")) {
    if (declaredType === "image/png") return first(8).join(",") === "137,80,78,71,13,10,26,10";
    if (declaredType === "image/jpeg") return data[0] === 255 && data[1] === 216 && data[2] === 255;
    if (declaredType === "image/gif") return String.fromCharCode(...first(6)).startsWith("GIF");
    if (declaredType === "image/webp") return String.fromCharCode(...first(4)) === "RIFF"
      && String.fromCharCode(...data.slice(8, 12)) === "WEBP";
  }
  if (declaredType === "application/pdf") return String.fromCharCode(...first(5)) === "%PDF-";
  if (declaredType.startsWith("audio/")) return data.length >= 12;
  if (declaredType.startsWith("video/")) return data.length >= 12;
  if (declaredType === "text/plain") return true;
  if (["application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(declaredType)) {
    return data.length >= 4;
  }
  return false;
}

function normalizeLessonBlocks(value) {
  if (value === undefined) return { blocks: null };
  if (!Array.isArray(value) || value.length > 250) {
    return { error: "blocks must be an array with no more than 250 entries" };
  }
  const blocks = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "Each lesson block must be an object" };
    }
    if (item.type === "vocabulary") {
      const word = String(item.word || "").trim();
      const translation = String(item.translation || "").trim();
      if (!word || !translation || word.length > 200 || translation.length > 500) {
        return { error: "Vocabulary entries need a word and translation within the allowed limits" };
      }
      blocks.push({ type: "vocabulary", content: { word, translation }, sortOrder: index });
      continue;
    }
    if (item.type === "flashcard") {
      const front = String(item.front || "").trim();
      const back = String(item.back || "").trim();
      if (!front || !back || front.length > 500 || back.length > 1000) {
        return { error: "Flashcards need front and back text within the allowed limits" };
      }
      blocks.push({ type: "flashcard", content: { front, back }, sortOrder: index });
      continue;
    }
    return { error: "Unsupported lesson block type" };
  }
  return { blocks };
}

function normalizeLessonPages(value, summary = {}, book = {}) {
  if (value === undefined) return { contentJson: null, pages: null };
  if (!Array.isArray(value) || value.length > 100) {
    return { error: "pages must be an array with no more than 100 entries" };
  }
  const allowedPageTypes = new Set([
    "text", "youtube", "image", "html", "multiple-choice", "true-false", "written", "matching", "flashcards", "audio",
  ]);
  for (const page of value) {
    if (!page || typeof page !== "object" || Array.isArray(page)) return { error: "Each lesson page must be an object" };
    if (page.id !== undefined && (typeof page.id !== "string" || page.id.length > 160)) {
      return { error: "Lesson page id is invalid" };
    }
    if (page.title !== undefined && (typeof page.title !== "string" || page.title.length > 200)) {
      return { error: "Lesson page title is too long" };
    }
    if (page.pageType !== undefined && !allowedPageTypes.has(page.pageType)) {
      return { error: "Unsupported lesson page type" };
    }
    if (page.html !== undefined && typeof page.html !== "string") return { error: "Lesson page HTML must be text" };
    if (page.text !== undefined && typeof page.text !== "string") return { error: "Lesson page text must be text" };
  }
  const contentJson = JSON.stringify({
    pages: value,
    summary: summary && typeof summary === "object" && !Array.isArray(summary) ? summary : {},
    book: book && typeof book === "object" && !Array.isArray(book) ? book : {},
  });
  if (new TextEncoder().encode(contentJson).byteLength > 10 * 1024 * 1024) {
    return { error: "Lesson pages are too large to save (10 MB limit)" };
  }
  return { contentJson, pages: value };
}

function normalizeExternalLessonResources(value) {
  if (value === undefined) return { resources: null };
  if (!Array.isArray(value) || value.length > 50) {
    return { error: "resources must be an array with no more than 50 entries" };
  }
  const resources = [];
  for (const resource of value) {
    if (!resource || typeof resource !== "object" || Array.isArray(resource)) {
      return { error: "Each external resource must be an object" };
    }
    const name = String(resource.name || "").trim();
    if (!["link", "video"].includes(resource.type)) {
      return { error: "External resource type must be link or video" };
    }
    const resourceType = resource.type;
    const url = String(resource.url || "").trim();
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { error: "Resource URLs must be valid HTTP or HTTPS links" };
    }
    if (!name || name.length > 200 || url.length > 2048
      || !["http:", "https:"].includes(parsedUrl.protocol)) {
      return { error: "External resources need a valid name and HTTP or HTTPS URL" };
    }
    resources.push({ name, resourceType, url });
  }
  return { resources };
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64(new Uint8Array(digest));
}

async function hashSecret(secret) {
  const iterations = 100000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  return `pbkdf2$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derived))}`;
}

async function verifySecret(secret, storedHash) {
  const [algorithm, iterationText, saltText, expectedText] = storedHash.split("$");
  if (algorithm !== "pbkdf2") return false;
  const iterations = Number(iterationText);
  if (!Number.isSafeInteger(iterations) || iterations !== 100000) return false;
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: base64ToBytes(saltText), iterations, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  const actual = bytesToBase64(new Uint8Array(derived));
  const expected = base64ToBytes(expectedText);
  const actualBytes = base64ToBytes(actual);
  if (actualBytes.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= actualBytes[index] ^ expected[index];
  return difference === 0;
}

function getSessionToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)itqan_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function getStudentRememberToken(request, studentId) {
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(studentId)) return "";
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)itqan_student_${studentId}=([^;]+)`));
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

async function getSession(env, request) {
  const token = getSessionToken(request);
  if (!token) return null;
  const sessionHash = await sha256(token);
  const now = new Date().toISOString();
  const teacher = await env.DB.prepare(`
    SELECT ts.id AS session_id, ts.teacher_id AS user_id, 'teacher' AS role,
           t.name, t.email, t.specialization, t.avatar_url, t.active
    FROM teacher_sessions ts
    JOIN teachers t ON t.id = ts.teacher_id
    WHERE ts.session_hash = ? AND ts.revoked_at IS NULL AND ts.expires_at > ?
  `).bind(sessionHash, now).first();
  if (teacher?.active) return teacher;
  const student = await env.DB.prepare(`
    SELECT ss.id AS session_id, ss.student_id AS user_id, 'student' AS role,
           s.name, s.stage, s.level, s.teacher_id, s.active
    FROM student_sessions ss
    JOIN students s ON s.id = ss.student_id
    WHERE ss.session_hash = ? AND ss.revoked_at IS NULL AND ss.expires_at > ?
  `).bind(sessionHash, now).first();
  return student?.active ? student : null;
}

function validateOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(origin);
}

function validateMutation(request) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return true;
  return validateOrigin(request) && request.headers.get("X-Itqan-Client") === "1";
}

async function readJson(request) {
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > 12 * 1024 * 1024) throw new Error("PAYLOAD_TOO_LARGE");
  const value = await request.json();
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_JSON");
  return value;
}

async function recordLoginAttempt(env, accountKey, role, successful, request) {
  const ip = request.headers.get("CF-Connecting-IP") || "";
  await env.DB.prepare(
    "INSERT INTO login_attempts (id, account_key, role, ip_hash, successful) VALUES (?, ?, ?, ?, ?)",
  ).bind(randomId("login-"), accountKey.toLowerCase(), role, ip ? await sha256(ip) : null, successful ? 1 : 0).run();
}

async function loginBlocked(env, accountKey, role, request) {
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const account = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_attempts WHERE account_key = ? AND role = ? AND successful = 0 AND created_at > ?",
  ).bind(accountKey.toLowerCase(), role, since).first();
  if (Number(account?.count || 0) >= 5) return true;
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!ip) return false;
  const ipHash = await sha256(ip);
  const byIp = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND successful = 0 AND created_at > ?",
  ).bind(ipHash, since).first();
  return Number(byIp?.count || 0) >= 20;
}

function sessionCookie(token, maxAge, secure = true) {
  const securePart = secure ? " Secure;" : "";
  return `itqan_session=${encodeURIComponent(token)}; HttpOnly;${securePart} SameSite=None; Path=/; Max-Age=${maxAge}`;
}

function studentRememberCookie(studentId, token, maxAge, secure = true) {
  const securePart = secure ? " Secure;" : "";
  return `itqan_student_${studentId}=${encodeURIComponent(token)}; HttpOnly;${securePart} SameSite=None; Path=/api/auth/student/account; Max-Age=${maxAge}`;
}

function jsonWithCookies(body, status, headers, cookies) {
  const response = json(body, status, headers);
  cookies.forEach((cookie) => response.headers.append("Set-Cookie", cookie));
  return response;
}

async function createSession(env, role, userId, maxAge = 12 * 60 * 60) {
  const token = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const hash = await sha256(token);
  const expires = new Date(Date.now() + maxAge * 1000).toISOString();
  const id = randomId(`${role}-session-`);
  if (role === "teacher") {
    await env.DB.prepare(
      "INSERT INTO teacher_sessions (id, teacher_id, session_hash, expires_at) VALUES (?, ?, ?, ?)",
    ).bind(id, userId, hash, expires).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO student_sessions (id, student_id, session_hash, expires_at) VALUES (?, ?, ?, ?)",
    ).bind(id, userId, hash, expires).run();
  }
  return { token, expires, maxAge };
}

async function handleOptions(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);
    if (request.method === "OPTIONS") return handleOptions(request);
    const url = new URL(request.url);
    if (!validateMutation(request)) return json({ error: "Origin or request header not allowed" }, 403, cors);
    const rateScope = url.pathname.startsWith("/api/auth/")
      ? "auth"
      : ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)
        ? "mutation"
        : "read";
    const rateLimit = rateScope === "auth" ? 20 : rateScope === "mutation" ? 120 : 300;
    if (!await checkApiRateLimit(env, request, rateScope, rateLimit)) {
      return json({ error: "Too many requests. Try again later." }, 429, {
        ...cors,
        "Retry-After": "60",
      });
    }
    const publicAuthRoutes = [
      "/api/auth/bootstrap-teacher",
      "/api/auth/teacher/login",
      "/api/auth/student/login",
      "/api/auth/student/account/restore",
      "/api/auth/student/account/forget",
    ];
    if (url.pathname.startsWith("/api/")
      && url.pathname !== "/api/health"
      && !publicAuthRoutes.includes(url.pathname)
      && !getSessionToken(request)) {
      return json({ error: "Authentication required" }, 401, cors);
    }

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json({ ok: true, service: "itqan-api" }, 200, cors);
      }

      if (url.pathname === "/api/ai/generate" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        if (!env.GEMINI_API_KEY) return json({ error: "AI provider is not configured" }, 503, cors);
        const body = await readJson(request);
        const action = String(body.action || "").trim();
        const input = String(body.input || "").trim();
        const allowedActions = new Set([
          "lesson_title", "lesson_description", "objectives", "summary", "simplify",
          "rewrite", "questions", "activities", "examples", "illustrations",
          "outline", "student_summary", "flashcards", "review_questions",
          "proofreading",
        ]);
        if (!allowedActions.has(action)) return json({ error: "Unsupported AI action" }, 400, cors);
        if (!input || input.length > 30000) return json({ error: "AI input must contain 1 to 30000 characters" }, 400, cors);
        const instructions = {
          lesson_title: "اقترح عنوانًا تعليميًا عربيًا موجزًا وواضحًا.",
          lesson_description: "اكتب وصفًا تعليميًا عربيًا مناسبًا للدرس.",
          objectives: "أنشئ أهدافًا تعليمية قابلة للقياس بصيغة نقاط مرتبة.",
          summary: "لخص المحتوى التعليمي العربي بوضوح مع نقاط رئيسية.",
          simplify: "بسّط المحتوى للطلاب مع الحفاظ على المعنى العلمي ودون اختراع معلومات.",
          rewrite: "أعد صياغة المحتوى بأسلوب تربوي واضح ومناسب للعربية والإنجليزية.",
          questions: "أنشئ أسئلة متنوعة ومفيدة من المحتوى مع الإجابات الصحيحة.",
          activities: "اقترح أنشطة تعليمية عملية تلائم الدرس.",
          examples: "اقترح أمثلة وتطبيقات تعليمية واقعية.",
          illustrations: "اقترح أوصافًا دقيقة لرسوم أو صور توضيحية مناسبة للمحتوى.",
          outline: "أنشئ مخططًا علميًا منظمًا للدرس.",
          student_summary: "أنشئ ملخصًا موجزًا ومناسبًا للطلاب.",
          flashcards: "أنشئ بطاقات تعليمية بصيغة: وجه البطاقة | خلف البطاقة، كل بطاقة في سطر.",
          review_questions: "أنشئ أسئلة مراجعة عربية متدرجة.",
          proofreading: "صحح النحو والإملاء والأسلوب مع الحفاظ على المعنى.",
        };
        const model = String(body.model || "gemini-2.5-flash").trim().slice(0, 80);
        const response = await fetch(
          `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              system_instruction: {
                parts: [{
                  text: "أنت مساعد تعليمي متخصص لمنصة عربية. استخدم معلومات الإدخال فقط، لا تخترع حقائق، وتجنب المواد الحساسة، واعطِ ناتجًا منظّمًا وقابلًا للاستخدام مباشرة.",
                }],
              },
              contents: [{
                role: "user",
                parts: [{ text: `${instructions[action]}\n\nالمحتوى:\n${input}` }],
              }],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 6000,
              },
            }),
          },
        );
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          const providerMessage = result?.error?.message;
          console.error("Gemini AI request failed", response.status, providerMessage ? providerMessage.slice(0, 300) : "");
          return json({ error: "تعذر الاتصال بخدمة الذكاء الاصطناعي حاليًا." }, 502, cors);
        }
        const text = (result?.candidates?.[0]?.content?.parts || [])
          .map((part) => typeof part.text === "string" ? part.text : "")
          .join("")
          .trim()
          .slice(0, 30000);
        if (!text) return json({ error: "لم تنتج خدمة الذكاء الاصطناعي نصًا." }, 502, cors);
        return json({ ok: true, action, text }, 200, cors);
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
        return json({ ok: true, user: { id, role: "teacher", name, email, specialization: "" } }, 201, {
          ...cors,
          "Set-Cookie": sessionCookie(session.token, session.maxAge, new URL(request.url).protocol === "https:"),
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
          "SELECT id, name, email, specialization, avatar_url, password_hash, active FROM teachers WHERE email = ?",
        ).bind(email).first();
        const valid = teacher?.active && await verifySecret(password, teacher.password_hash);
        await recordLoginAttempt(env, email, "teacher", Boolean(valid), request);
        if (!valid) return json({ error: "Invalid login" }, 401, cors);
        const session = await createSession(env, "teacher", teacher.id);
        return json({ ok: true, user: { id: teacher.id, role: "teacher", name: teacher.name, email: teacher.email, specialization: teacher.specialization || "", avatar_url: teacher.avatar_url || "" } }, 200, {
          ...cors,
          "Set-Cookie": sessionCookie(session.token, session.maxAge, new URL(request.url).protocol === "https:"),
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
          "SELECT id, name, stage, level, teacher_id, login_code_hash, active FROM students WHERE name = ? COLLATE NOCASE",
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
        const secure = new URL(request.url).protocol === "https:";
        const cookies = [sessionCookie(session.token, session.maxAge, secure)];
        if (body.remember === true) {
          const rememberedSession = await createSession(env, "student", student.id, 30 * 24 * 60 * 60);
          cookies.push(studentRememberCookie(student.id, rememberedSession.token, rememberedSession.maxAge, secure));
        }
        return jsonWithCookies({
          ok: true,
          user: { id: student.id, role: "student", name: student.name, stage: student.stage || "", level: student.level || "" },
        }, 200, cors, cookies);
      }

      if (url.pathname === "/api/auth/student/account/restore" && request.method === "POST") {
        const body = await readJson(request);
        const studentId = String(body.studentId || "");
        if (!/^[A-Za-z0-9_-]{1,160}$/.test(studentId)) return json({ error: "Valid student account is required" }, 400, cors);
        const token = getStudentRememberToken(request, studentId);
        const secure = new URL(request.url).protocol === "https:";
        const clearCookie = studentRememberCookie(studentId, "", 0, secure);
        if (!token) return jsonWithCookies({ error: "Saved student account is no longer available" }, 401, cors, [clearCookie]);
        const remembered = await env.DB.prepare(`
          SELECT ss.id AS session_id, s.id, s.name, s.stage, s.level
          FROM student_sessions ss
          JOIN students s ON s.id = ss.student_id
          WHERE ss.student_id = ? AND ss.session_hash = ?
            AND ss.revoked_at IS NULL AND ss.expires_at > ? AND s.active = 1
        `).bind(studentId, await sha256(token), new Date().toISOString()).first();
        if (!remembered) return jsonWithCookies({ error: "Saved student account is no longer available" }, 401, cors, [clearCookie]);

        const session = await createSession(env, "student", studentId);
        const rememberedSession = await createSession(env, "student", studentId, 30 * 24 * 60 * 60);
        await env.DB.prepare("UPDATE student_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
          .bind(new Date().toISOString(), remembered.session_id).run();
        return jsonWithCookies({
          ok: true,
          user: { id: remembered.id, role: "student", name: remembered.name, stage: remembered.stage || "", level: remembered.level || "" },
        }, 200, cors, [
          sessionCookie(session.token, session.maxAge, secure),
          studentRememberCookie(studentId, rememberedSession.token, rememberedSession.maxAge, secure),
        ]);
      }

      if (url.pathname === "/api/auth/student/account/forget" && request.method === "POST") {
        const body = await readJson(request);
        const studentId = String(body.studentId || "");
        if (!/^[A-Za-z0-9_-]{1,160}$/.test(studentId)) return json({ error: "Valid student account is required" }, 400, cors);
        const token = getStudentRememberToken(request, studentId);
        if (token) {
          await env.DB.prepare(`
            UPDATE student_sessions SET revoked_at = ?
            WHERE student_id = ? AND session_hash = ? AND revoked_at IS NULL
          `).bind(new Date().toISOString(), studentId, await sha256(token)).run();
        }
        const secure = new URL(request.url).protocol === "https:";
        return jsonWithCookies({ ok: true }, 200, cors, [studentRememberCookie(studentId, "", 0, secure)]);
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const session = await getSession(env, request);
        return session
          ? json({
              authenticated: true,
              user: session.role === "teacher"
                ? {
                    id: session.user_id,
                    role: session.role,
                    name: session.name,
                    email: session.email,
                    specialization: session.specialization || "",
                    avatar_url: session.avatar_url || "",
                  }
                : {
                    id: session.user_id,
                    role: session.role,
                    name: session.name,
                    stage: session.stage || "",
                    level: session.level || "",
                  },
            }, 200, cors)
          : json({ authenticated: false }, 401, cors);
      }

      if (url.pathname === "/api/auth/profile" && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const specialization = String(body.specialization || "").trim();
        if (!name || name.length > 80 || specialization.length > 100) {
          return json({ error: "A name (up to 80 characters) and specialization (up to 100 characters) are required" }, 400, cors);
        }
        let avatarUrl;
        if (body.avatarUrl !== undefined) {
          avatarUrl = String(body.avatarUrl || "").trim() || null;
          if (avatarUrl) {
            let parsed;
            try { parsed = new URL(avatarUrl, request.url); } catch { return json({ error: "Invalid avatar URL" }, 400, cors); }
            const mediaId = parsed.pathname.startsWith("/api/media/")
              ? decodeURIComponent(parsed.pathname.slice("/api/media/".length))
              : "";
            if (parsed.origin !== new URL(request.url).origin || parsed.search || parsed.hash || !mediaId) {
              return json({ error: "Avatar must reference an uploaded media file" }, 400, cors);
            }
            const media = await env.DB.prepare("SELECT id FROM media WHERE id = ? AND teacher_id = ? AND mime_type LIKE 'image/%'")
              .bind(mediaId, session.user_id).first();
            if (!media) return json({ error: "Avatar media not found" }, 404, cors);
            avatarUrl = `/api/media/${encodeURIComponent(mediaId)}`;
          }
        }
        const fields = ["name = ?", "specialization = ?", "updated_at = ?"];
        const values = [name, specialization || null, new Date().toISOString()];
        if (avatarUrl !== undefined) { fields.splice(2, 0, "avatar_url = ?"); values.splice(2, 0, avatarUrl); }
        values.push(session.user_id);
        await env.DB.prepare(`UPDATE teachers SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
        return json({ ok: true, profile: { name, specialization, ...(avatarUrl !== undefined ? { avatarUrl } : {}) } }, 200, cors);
      }

      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const session = await getSession(env, request);
        if (session) {
          await env.DB.prepare(
            session.role === "teacher"
              ? "UPDATE teacher_sessions SET revoked_at = ? WHERE id = ?"
              : "UPDATE student_sessions SET revoked_at = ? WHERE id = ?",
          ).bind(new Date().toISOString(), session.session_id).run();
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
          "SELECT password_hash FROM teachers WHERE id = ?",
        ).bind(session.user_id).first();
        if (!teacher || !await verifySecret(currentPassword, teacher.password_hash)) {
          return json({ error: "Current password is incorrect" }, 401, cors);
        }
        await env.DB.batch([
          env.DB.prepare("UPDATE teachers SET password_hash = ?, updated_at = ? WHERE id = ?")
            .bind(await hashSecret(newPassword), new Date().toISOString(), session.user_id),
          env.DB.prepare("UPDATE teacher_sessions SET revoked_at = ? WHERE teacher_id = ? AND revoked_at IS NULL")
            .bind(new Date().toISOString(), session.user_id),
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
        const student = await env.DB.prepare("SELECT login_code_hash FROM students WHERE id = ? AND active = 1")
          .bind(session.user_id).first();
        if (!student || !await verifySecret(currentCode, student.login_code_hash)) {
          return json({ error: "Current login code is incorrect" }, 401, cors);
        }
        const now = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare("UPDATE students SET login_code_hash = ?, updated_at = ? WHERE id = ?")
            .bind(await hashSecret(newCode), now, session.user_id),
          env.DB.prepare("UPDATE student_sessions SET revoked_at = ? WHERE student_id = ? AND revoked_at IS NULL")
            .bind(now, session.user_id),
        ]);
        return json({ ok: true }, 200, {
          ...cors,
          "Set-Cookie": `itqan_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`,
        });
      }

      if (url.pathname === "/api/migration/import" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const state = body.state && typeof body.state === "object" ? body.state : body;
        if (!state || typeof state !== "object") return json({ error: "Invalid migration payload" }, 400, cors);

        const studentMap = new Map();
        const lessonMap = new Map();
        const activityMap = new Map();
        const questionMap = new Map();
        const credentials = [];
        const statements = [];

        const addStatements = async (items) => {
          for (let index = 0; index < items.length; index += 100) {
            await env.DB.batch(items.slice(index, index + 100));
          }
        };

        for (const localStudent of Array.from(state.students || [])) {
          if (!localStudent || typeof localStudent !== "object") continue;
          const name = String(localStudent.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("student-");
          const suppliedCode = body.studentCodes?.[String(localStudent.id || "")];
          const loginCode = String(suppliedCode || "").trim() || bytesToBase64(crypto.getRandomValues(new Uint8Array(6)))
            .replaceAll("+", "").replaceAll("/", "").replaceAll("=", "").slice(0, 8);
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
            localStudent.canPrint === false ? 0 : 1,
          ));
        }

        for (const localLesson of Array.from(state.lessons || [])) {
          if (!localLesson || typeof localLesson !== "object") continue;
          const name = String(localLesson.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("lesson-");
          lessonMap.set(String(localLesson.id || ""), cloudId);
          const rawDate = String(localLesson.publishAt || localLesson.date || "").trim();
          const parsedDate = rawDate
            ? Date.parse(rawDate.length === 10 ? `${rawDate}T00:00:00.000Z` : rawDate)
            : Number.NaN;
          const futureDate = Number.isFinite(parsedDate) && parsedDate > Date.now();
          const lessonStatus = ["published", "draft", "scheduled", "archived"].includes(localLesson.status)
            ? localLesson.status
            : localLesson.hidden === true || localLesson.visibility === "draft"
              ? "draft"
              : futureDate ? "scheduled" : "published";
          const publishAt = lessonStatus === "scheduled" && Number.isFinite(parsedDate)
            ? new Date(parsedDate).toISOString()
            : null;
          if (lessonStatus === "scheduled" && !publishAt) {
            return json({ error: `Lesson "${name}" needs a valid publication date` }, 400, cors);
          }
          statements.push(env.DB.prepare(`
            INSERT INTO lessons (id, teacher_id, name, description, mode, status, publish_at)
            VALUES (?, ?, ?, ?, 'html', ?, ?)
          `).bind(
            cloudId,
            session.user_id,
            name,
            String(localLesson.description || "").trim() || null,
            lessonStatus,
            publishAt,
          ));

          const legacyPages = Array.isArray(localLesson.pages) && localLesson.pages.length
            ? localLesson.pages
            : lessonContentParts(localLesson.html).map((html, index) => ({
                id: `${localLesson.id || cloudId}-page-${index + 1}`,
                title: `${name} — ${index + 1}`,
                pageType: "html",
                html,
              }));
          if (legacyPages.length > 100) return json({ error: `Lesson "${name}" has more than 100 pages` }, 413, cors);
          if (legacyPages.some((page) => !page || typeof page !== "object" || Array.isArray(page))) {
            return json({ error: `Lesson "${name}" contains an invalid page` }, 400, cors);
          }
          const pageData = JSON.stringify({
            pages: legacyPages,
            summary: localLesson.summary && typeof localLesson.summary === "object" ? localLesson.summary : {},
            book: localLesson.book && typeof localLesson.book === "object" ? localLesson.book : {},
          });
          if (new TextEncoder().encode(pageData).byteLength > 10 * 1024 * 1024) {
            return json({ error: `Lesson "${name}" is too large to import (10 MB limit)` }, 413, cors);
          }
          legacyPages.forEach((page, index) => {
            const content = typeof page.html === "string" ? page.html : typeof page.text === "string"
              ? `<p>${page.text.replace(/[&<>"]/g, (character) => ({
                  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
                })[character])}</p>`
              : "";
            if (!content.trim()) return;
            statements.push(env.DB.prepare(`
              INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(randomId("section-"), cloudId, String(page.title || `${name} — ${index + 1}`).slice(0, 200), content, index));
          });
          statements.push(env.DB.prepare(`
            INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
            VALUES (?, ?, 'legacy_pages', ?, 0)
          `).bind(randomId("block-"), cloudId, pageData));
        }

        const importedQuestions = new Map();
        for (const localQuestion of Array.from(state.questions || [])) {
          if (!localQuestion || typeof localQuestion !== "object") continue;
          const prompt = String(localQuestion.prompt || "").trim();
          if (!prompt) continue;
          const cloudId = randomId("question-");
          const baseCode = String(localQuestion.code || localQuestion.id || `Q-${Date.now()}`).trim();
          let code = baseCode.slice(0, 32);
          if (code.length < 1) code = `Q-${crypto.randomUUID().slice(0, 8)}`;
          questionMap.set(String(localQuestion.id || ""), cloudId);
          importedQuestions.set(String(localQuestion.id || ""), localQuestion);
          const type = localQuestion.type === "صح أو خطأ" ? "true_false"
            : localQuestion.type === "مزاوجة" ? "matching"
            : localQuestion.type === "كتابة جواب" || localQuestion.type === "كتابة نص" ? "written"
            : "multiple_choice";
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
            String(localQuestion.references || "").trim() || null,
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
              index,
            ));
          });
        }

        const localActivities = [
          ...Array.from(state.homework || []).map((item) => ({ ...item, kind: "homework" })),
          ...Array.from(state.exams || []).map((item) => ({ ...item, kind: "exam" })),
        ];
        for (const localActivity of localActivities) {
          if (!localActivity || typeof localActivity !== "object") continue;
          const name = String(localActivity.name || "").trim();
          if (!name) continue;
          const cloudId = randomId("activity-");
          activityMap.set(String(localActivity.id || ""), cloudId);
          const rawStart = String(localActivity.startAt || "").trim();
          const rawDue = String(localActivity.endAt || localActivity.date || "").trim();
          const startsAt = rawStart || null;
          const dueAt = rawDue
            ? rawDue.length === 10 ? `${rawDue}T23:59:59.999Z` : rawDue
            : null;
          const parsedStart = startsAt ? Date.parse(startsAt) : Number.NaN;
          const activityStatus = localActivity.hidden === true || localActivity.visibility === "hidden"
            ? "draft"
            : Number.isFinite(parsedStart) && parsedStart > Date.now()
              ? "scheduled"
              : "published";
          statements.push(env.DB.prepare(`
            INSERT INTO activities (id, teacher_id, lesson_id, name, kind, description, status, starts_at, due_at, max_attempts, total_points)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100)
          `).bind(
            cloudId,
            session.user_id,
            localActivity.lessonId ? lessonMap.get(String(localActivity.lessonId)) || null : null,
            name,
            localActivity.kind,
            String(localActivity.content || "").trim() || null,
            activityStatus,
            startsAt,
            dueAt,
            Number.isInteger(localActivity.maxAttempts) && localActivity.maxAttempts > 0 ? localActivity.maxAttempts : 1,
          ));
          const selectedQuestionIds = Array.isArray(localActivity.questionIds) ? localActivity.questionIds : [];
          for (const [index, localQuestionId] of selectedQuestionIds.entries()) {
            const localQuestion = importedQuestions.get(String(localQuestionId));
            if (!localQuestion || !String(localQuestion.prompt || "").trim()) continue;
            const type = localQuestion.type === "صح أو خطأ" ? "true_false"
              : localQuestion.type === "مزاوجة" ? "matching"
              : ["كتابة جواب", "كتابة نص"].includes(localQuestion.type) ? "written"
              : "multiple_choice";
            const questionId = randomId("question-");
            statements.push(env.DB.prepare(`
              INSERT INTO questions (
                id, teacher_id, code, activity_id, lesson_id, prompt, type, points, correct_answer,
                explanation, alternatives, source_references, sort_order
              ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
            `).bind(
              questionId,
              session.user_id,
              `M-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
              cloudId,
              lessonMap.get(String(localQuestion.lessonId || "")) || null,
              String(localQuestion.prompt).trim(),
              type,
              String(localQuestion.correct || "").trim() || null,
              String(localQuestion.explanation || "").trim() || null,
              String(localQuestion.alternatives || "").trim() || null,
              String(localQuestion.references || "").trim() || null,
              index,
            ));
            (Array.isArray(localQuestion.answers) ? localQuestion.answers : []).forEach((answer, optionIndex) => {
              const text = String(answer || "").trim();
              if (!text) return;
              statements.push(env.DB.prepare(`
                INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
                VALUES (?, ?, ?, ?, ?)
              `).bind(
                randomId("option-"),
                questionId,
                text,
                String(localQuestion.correct || "") === text ? 1 : 0,
                optionIndex,
              ));
            });
          }

          const assignment = localActivity.assignment && typeof localActivity.assignment === "object"
            ? localActivity.assignment
            : {};
          const choice = assignment.choice;
          if (choice && typeof choice === "object" && String(choice.prompt || "").trim()) {
            const options = Array.isArray(choice.options) ? choice.options.filter((option) => option && typeof option === "object") : [];
            if (options.length >= 2 && options.length <= 10) {
              const questionId = randomId("question-");
              const correctOptionIds = new Set(Array.isArray(choice.correctOptionIds) ? choice.correctOptionIds.map(String) : []);
              statements.push(env.DB.prepare(`
                INSERT INTO questions (
                  id, teacher_id, code, activity_id, lesson_id, prompt, type, points, explanation,
                  allow_multiple, sort_order
                ) VALUES (?, ?, ?, ?, ?, ?, 'multiple_choice', 1, ?, ?, ?)
              `).bind(
                questionId,
                session.user_id,
                `M-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
                cloudId,
                lessonMap.get(String(localActivity.lessonId || "")) || null,
                String(choice.prompt).trim(),
                String(choice.explanation || "").trim() || null,
                choice.multipleAnswers === true ? 1 : 0,
                selectedQuestionIds.length,
              ));
              options.forEach((option, optionIndex) => {
                const text = String(option.text || "").trim();
                if (!text) return;
                statements.push(env.DB.prepare(`
                  INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
                  VALUES (?, ?, ?, ?, ?)
                `).bind(
                  randomId("option-"),
                  questionId,
                  text,
                  correctOptionIds.has(String(option.id)) ? 1 : 0,
                  optionIndex,
                ));
              });
            }
          }
          const written = assignment.written;
          if (written && typeof written === "object" && String(written.prompt || "").trim()) {
            statements.push(env.DB.prepare(`
              INSERT INTO questions (
                id, teacher_id, code, activity_id, lesson_id, prompt, type, points,
                correct_answer, alternatives, sort_order
              ) VALUES (?, ?, ?, ?, ?, ?, 'written', 1, ?, ?, ?)
            `).bind(
              randomId("question-"),
              session.user_id,
              `M-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
              cloudId,
              lessonMap.get(String(localActivity.lessonId || "")) || null,
              String(written.prompt).trim(),
              Array.isArray(written.answers) ? String(written.answers[0] || "").trim() || null : null,
              Array.isArray(written.answers) ? written.answers.slice(1).map(String).join("\n") || null : null,
              selectedQuestionIds.length + 1,
            ));
          }
          for (const [legacyKey, questionType] of [["file", "file"], ["audio", "audio"]]) {
            const responseConfig = assignment[legacyKey];
            if (!responseConfig || typeof responseConfig !== "object") continue;
            statements.push(env.DB.prepare(`
              INSERT INTO questions (id, teacher_id, code, activity_id, lesson_id, prompt, type, points, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
            `).bind(
              randomId("question-"),
              session.user_id,
              `M-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
              cloudId,
              lessonMap.get(String(localActivity.lessonId || "")) || null,
              String(responseConfig.instructions || localActivity.name).trim(),
              questionType,
              selectedQuestionIds.length + 2,
            ));
          }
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
              new Date().toISOString(),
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
            activities: activityMap.size,
          },
          credentials,
        }, 200, cors);
      }

      if (url.pathname === "/api/students" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const { page, limit, offset } = parsePagination(url);
        const [count, rows] = await env.DB.batch([
          env.DB.prepare("SELECT COUNT(*) AS count FROM students WHERE teacher_id = ?")
            .bind(session.user_id),
          env.DB.prepare(`
          SELECT s.id, s.name, s.stage, s.level, s.active, s.can_print, s.created_at,
                 (SELECT GROUP_CONCAT(cs.class_id)
                  FROM class_students cs WHERE cs.student_id = s.id) AS class_ids
          FROM students s
          WHERE s.teacher_id = ?
          ORDER BY s.name
          LIMIT ? OFFSET ?
        `).bind(session.user_id, limit, offset),
        ]);
        return json({
          students: (rows.results || []).map((student) => ({
            ...student,
            classIds: student.class_ids ? student.class_ids.split(",") : [],
          })),
          pagination: paginationMeta(count.results?.[0]?.count, page, limit),
        }, 200, cors);
      }

      if (url.pathname.startsWith("/api/students/") && url.pathname.endsWith("/activity") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const studentId = decodeURIComponent(url.pathname.slice("/api/students/".length, -"/activity".length));
        const student = await env.DB.prepare(
          "SELECT id, name FROM students WHERE id = ? AND teacher_id = ?",
        ).bind(studentId, session.user_id).first();
        if (!student) return json({ error: "Student not found" }, 404, cors);
        const [progress, submissions] = await Promise.all([
          env.DB.prepare(`
            SELECT l.id AS lesson_id, l.name AS lesson_name, lp.status, lp.progress_percent,
                   lp.last_page, lp.updated_at
            FROM lesson_progress lp
            JOIN lessons l ON l.id = lp.lesson_id
            WHERE lp.student_id = ? AND l.teacher_id = ?
            ORDER BY lp.updated_at DESC
          `).bind(studentId, session.user_id).all(),
          env.DB.prepare(`
            SELECT s.id AS submission_id, s.activity_id, a.name AS activity_name, a.kind,
                   s.attempt_number, s.status, s.submitted_at, g.score, g.max_score, g.graded_at
            FROM submissions s
            JOIN activities a ON a.id = s.activity_id
            LEFT JOIN grades g ON g.submission_id = s.id
            WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
            ORDER BY s.submitted_at DESC, s.created_at DESC
          `).bind(studentId, session.user_id).all(),
        ]);
        return json({
          student,
          lessonProgress: progress.results || [],
          submissions: submissions.results || [],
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
          "INSERT INTO students (id, role_id, teacher_id, name, stage, level, login_code_hash, can_print) VALUES (?, 2, ?, ?, ?, ?, ?, ?)",
        ).bind(
          id,
          session.user_id,
          name,
          String(body.stage || "").trim() || null,
          String(body.level || "").trim() || null,
          await hashSecret(code),
          body.canPrint === false ? 0 : 1,
        ).run();
        return json({ ok: true, student: { id, name } }, 201, cors);
      }

      if (url.pathname === "/api/classes" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        if (session.role === "student") {
          const count = await env.DB.prepare(`
            SELECT COUNT(*) AS count FROM class_students cs
            JOIN classes c ON c.id = cs.class_id
            WHERE cs.student_id = ? AND c.teacher_id = ? AND c.active = 1
          `).bind(session.user_id, session.teacher_id).first();
          const rows = await env.DB.prepare(`
            SELECT c.id, c.name, c.description
            FROM classes c
            JOIN class_students cs ON cs.class_id = c.id
            WHERE cs.student_id = ? AND c.teacher_id = ? AND c.active = 1
            ORDER BY c.name
            LIMIT ? OFFSET ?
          `).bind(session.user_id, session.teacher_id, limit, offset).all();
          return json({ classes: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
        }
        const studentId = String(url.searchParams.get("studentId") || "");
        if (studentId) {
          const student = await env.DB.prepare("SELECT id FROM students WHERE id = ? AND teacher_id = ?")
            .bind(studentId, session.user_id).first();
          if (!student) return json({ error: "Student not found" }, 404, cors);
        }
        const rows = await env.DB.prepare(
          `SELECT c.id, c.name, c.description, c.active, c.created_at,
                  CASE WHEN cs.student_id IS NULL THEN 0 ELSE 1 END AS assigned
           FROM classes c
           LEFT JOIN class_students cs ON cs.class_id = c.id AND cs.student_id = ?
           WHERE c.teacher_id = ? ORDER BY c.name LIMIT ? OFFSET ?`,
        ).bind(studentId || null, session.user_id, limit, offset).all();
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ?",
        ).bind(session.user_id).first();
        return json({ classes: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/classes" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Class name is required" }, 400, cors);
        const id = randomId("class-");
        await env.DB.prepare(
          "INSERT INTO classes (id, teacher_id, name, description) VALUES (?, ?, ?, ?)",
        ).bind(id, session.user_id, name, String(body.description || "").trim() || null).run();
        if (Array.isArray(body.studentIds)) {
          const statements = body.studentIds
            .filter((studentId) => typeof studentId === "string")
            .map((studentId) => env.DB.prepare(
              "INSERT OR IGNORE INTO class_students (class_id, student_id) SELECT ?, id FROM students WHERE id = ? AND teacher_id = ?",
            ).bind(id, studentId, session.user_id));
          if (statements.length) await env.DB.batch(statements);
        }
        return json({ ok: true, class: { id, name } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/classes/") && ["PATCH", "DELETE"].includes(request.method)) {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const classId = decodeURIComponent(url.pathname.slice("/api/classes/".length));
        const owned = await env.DB.prepare("SELECT id FROM classes WHERE id = ? AND teacher_id = ?")
          .bind(classId, session.user_id).first();
        if (!owned) return json({ error: "Class not found" }, 404, cors);
        if (request.method === "DELETE") {
          const used = await env.DB.prepare(`
            SELECT EXISTS(SELECT 1 FROM lesson_classes WHERE class_id = ?)
                OR EXISTS(SELECT 1 FROM activity_classes WHERE class_id = ?) AS used
          `).bind(classId, classId).first();
          if (used?.used) return json({ error: "Remove this class from its lessons and activities before deleting it" }, 409, cors);
          await env.DB.prepare("DELETE FROM classes WHERE id = ? AND teacher_id = ?")
            .bind(classId, session.user_id).run();
          return json({ ok: true }, 200, cors);
        }
        const body = await readJson(request);
        const name = body.name === undefined ? null : String(body.name).trim();
        if (name !== null && !name) return json({ error: "Class name cannot be empty" }, 400, cors);
        if (name !== null && name.length > 100) return json({ error: "Class name is too long" }, 400, cors);
        const active = body.active === undefined ? null : body.active ? 1 : 0;
        const description = body.description === undefined ? undefined : String(body.description).trim() || null;
        if (description && description.length > 500) return json({ error: "Class description is too long" }, 400, cors);
        const fields = [];
        const values = [];
        if (name !== null) { fields.push("name = ?"); values.push(name); }
        if (description !== undefined) { fields.push("description = ?"); values.push(description); }
        if (active !== null) { fields.push("active = ?"); values.push(active); }
        if (!fields.length) return json({ error: "No class changes were supplied" }, 400, cors);
        try {
          fields.push("updated_at = ?");
          values.push(new Date().toISOString(), classId, session.user_id);
          await env.DB.prepare(
            `UPDATE classes SET ${fields.join(", ")} WHERE id = ? AND teacher_id = ?`,
          ).bind(...values).run();
        } catch (error) {
          if (String(error.message).includes("UNIQUE")) return json({ error: "A class with this name already exists" }, 409, cors);
          throw error;
        }
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/books" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        let query;
        let bindings;
        if (session.role === "teacher") {
          query = "SELECT * FROM books WHERE teacher_id = ? AND deleted_at IS NULL ORDER BY sort_order, name LIMIT ? OFFSET ?";
          bindings = [session.user_id, limit, offset];
        } else {
          query = `SELECT b.* FROM books b
                   JOIN students s ON s.id = ? AND s.teacher_id = b.teacher_id
                   WHERE b.deleted_at IS NULL AND b.status = 'published'
                   AND (b.stage IS NULL OR b.stage = '' OR b.stage = s.stage)
                   AND (b.level IS NULL OR b.level = '' OR b.level = s.level)
                   ORDER BY b.sort_order, b.name LIMIT ? OFFSET ?`;
          bindings = [session.user_id, limit, offset];
        }
        const rows = await env.DB.prepare(query).bind(...bindings).all();
        const count = session.role === "teacher"
          ? await env.DB.prepare("SELECT COUNT(*) AS count FROM books WHERE teacher_id = ? AND deleted_at IS NULL").bind(session.user_id).first()
          : { count: (rows.results || []).length };
        return json({ books: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/books" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const description = String(body.description || "").trim();
        const coverPath = String(body.coverPath || "").trim();
        const stage = String(body.stage || "").trim();
        const level = String(body.level || "").trim();
        const subject = String(body.subject || "").trim();
        const bookUrl = String(body.bookUrl || "").trim();
        const summaryPath = String(body.summaryPath || "").trim();
        const unitCount = body.unitCount === undefined ? 0 : Number(body.unitCount);
        const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
        const status = ["draft", "published", "archived"].includes(body.status) ? body.status : "draft";
        if (!name || name.length > 120 || description.length > 2000) return json({ error: "Book name and description are required and within length limits" }, 400, cors);
        if (bookUrl.length > 1000 || (bookUrl && !isValidExternalHttpUrl(bookUrl))) return json({ error: "Book URL must be a valid HTTP or HTTPS address" }, 400, cors);
        if (summaryPath.length > 255 || (summaryPath && !/^\/api\/media\/[A-Za-z0-9._-]+$/.test(summaryPath))) return json({ error: "Book summary must reference an uploaded media file" }, 400, cors);
        if (!Number.isInteger(unitCount) || unitCount < 0 || unitCount > 100) return json({ error: "Unit count must be between 0 and 100" }, 400, cors);
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Book order must be between 0 and 10000" }, 400, cors);
        const id = randomId("book-");
        await env.DB.prepare(`
          INSERT INTO books (id, teacher_id, name, description, cover_path, unit_count, subject, stage, level, status, sort_order, book_url, summary_path)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(id, session.user_id, name, description || null, coverPath || null, unitCount, subject || null, stage || null, level || null, status, sortOrder, bookUrl || null, summaryPath || null).run();
        return json({ ok: true, book: { id, name, status } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/books/") && ["PATCH", "DELETE"].includes(request.method)) {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bookId = decodeURIComponent(url.pathname.slice("/api/books/".length));
        const current = await env.DB.prepare("SELECT * FROM books WHERE id = ? AND teacher_id = ?")
          .bind(bookId, session.user_id).first();
        if (!current) return json({ error: "Book not found" }, 404, cors);
        if (request.method === "DELETE") {
          await env.DB.prepare("UPDATE books SET deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), new Date().toISOString(), bookId, session.user_id).run();
          return json({ ok: true }, 200, cors);
        }
        const body = await readJson(request);
        if (body.restore === true) {
          await env.DB.prepare("UPDATE books SET deleted_at = NULL, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), bookId, session.user_id).run();
          return json({ ok: true, restored: true }, 200, cors);
        }
        const fields = [];
        const values = [];
        for (const [key, column, transform] of [
          ["name", "name", (value) => String(value).trim()],
          ["description", "description", (value) => String(value).trim() || null],
          ["coverPath", "cover_path", (value) => String(value).trim() || null],
          ["stage", "stage", (value) => String(value).trim() || null],
          ["level", "level", (value) => String(value).trim() || null],
          ["subject", "subject", (value) => String(value).trim() || null],
          ["bookUrl", "book_url", (value) => String(value).trim() || null],
          ["summaryPath", "summary_path", (value) => String(value).trim() || null],
        ]) {
          if (body[key] !== undefined) {
            const value = transform(body[key]);
            if (key === "name" && (!value || value.length > 120)) return json({ error: "Book name must contain 1 to 120 characters" }, 400, cors);
            if (key === "description" && value && value.length > 2000) return json({ error: "Book description is too long" }, 413, cors);
            if (key === "bookUrl" && value && (value.length > 1000 || !isValidExternalHttpUrl(value))) return json({ error: "Book URL must be a valid HTTP or HTTPS address" }, 400, cors);
            if (key === "summaryPath" && value && (value.length > 255 || !/^\/api\/media\/[A-Za-z0-9._-]+$/.test(value))) return json({ error: "Book summary must reference an uploaded media file" }, 400, cors);
            fields.push(`${column} = ?`); values.push(value);
          }
        }
        if (body.unitCount !== undefined) {
          const unitCount = Number(body.unitCount);
          if (!Number.isInteger(unitCount) || unitCount < 0 || unitCount > 100) return json({ error: "Unit count must be between 0 and 100" }, 400, cors);
          fields.push("unit_count = ?"); values.push(unitCount);
        }
        if (body.status !== undefined) {
          if (!["draft", "published", "archived"].includes(body.status)) return json({ error: "Invalid book status" }, 400, cors);
          fields.push("status = ?"); values.push(body.status);
        }
        if (body.sortOrder !== undefined) {
          const sortOrder = Number(body.sortOrder);
          if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Book order must be between 0 and 10000" }, 400, cors);
          fields.push("sort_order = ?"); values.push(sortOrder);
        }
        if (!fields.length) return json({ error: "No book changes were supplied" }, 400, cors);
        fields.push("updated_at = ?"); values.push(new Date().toISOString(), bookId, session.user_id);
        await env.DB.prepare(`UPDATE books SET ${fields.join(", ")} WHERE id = ? AND teacher_id = ?`).bind(...values).run();
        return json({ ok: true }, 200, cors);
      }

      if (/^\/api\/books\/[^/]+\/copy$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bookId = decodeURIComponent(url.pathname.split("/")[3]);
        const book = await env.DB.prepare("SELECT * FROM books WHERE id = ? AND teacher_id = ?").bind(bookId, session.user_id).first();
        if (!book) return json({ error: "Book not found" }, 404, cors);
        const id = randomId("book-");
        await env.DB.prepare(`
          INSERT INTO books (id, teacher_id, name, description, cover_path, unit_count, subject, stage, level, status, sort_order, book_url, summary_path)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
        `).bind(id, session.user_id, `${book.name} - نسخة`, book.description, book.cover_path, book.unit_count || 0, book.subject, book.stage, book.level, Number(book.sort_order || 0), book.book_url || null, book.summary_path || null).run();
        return json({ ok: true, book: { id, name: `${book.name} - نسخة`, status: "draft" } }, 201, cors);
      }

      if (url.pathname === "/api/courses" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        const rows = session.role === "teacher"
          ? await env.DB.prepare(
              "SELECT * FROM courses WHERE teacher_id = ? AND deleted_at IS NULL ORDER BY sort_order, name LIMIT ? OFFSET ?",
            ).bind(session.user_id, limit, offset).all()
          : await env.DB.prepare(`
              SELECT c.*
              FROM courses c
              JOIN students s ON s.id = ? AND s.teacher_id = c.teacher_id
              LEFT JOIN books b ON b.id = c.book_id AND b.teacher_id = c.teacher_id
              WHERE c.status = 'published' AND c.deleted_at IS NULL
              AND (c.stage IS NULL OR c.stage = '' OR c.stage = s.stage)
              AND (c.level IS NULL OR c.level = '' OR c.level = s.level)
              AND (c.book_id IS NULL OR (b.id IS NOT NULL AND b.deleted_at IS NULL AND b.status = 'published'))
              AND (b.stage IS NULL OR b.stage = '' OR b.stage = s.stage)
              AND (b.level IS NULL OR b.level = '' OR b.level = s.level)
              ORDER BY c.sort_order, c.name LIMIT ? OFFSET ?
            `).bind(session.user_id, limit, offset).all();
        const count = session.role === "teacher"
          ? await env.DB.prepare("SELECT COUNT(*) AS count FROM courses WHERE teacher_id = ? AND deleted_at IS NULL").bind(session.user_id).first()
          : { count: (rows.results || []).length };
        return json({ courses: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/courses" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        const description = String(body.description || "").trim();
        const status = ["draft", "published", "archived"].includes(body.status) ? body.status : "draft";
        const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
        const bookId = String(body.bookId || "").trim() || null;
        const coverPath = String(body.coverPath || "").trim();
        const stage = String(body.stage || "").trim();
        const level = String(body.level || "").trim();
        const unitNumber = body.unitNumber === undefined ? null : Number(body.unitNumber);
        const objectives = String(body.objectives || "").trim();
        const imagePath = String(body.imagePath || "").trim();
        if (!name || name.length > 120 || description.length > 2000) return json({ error: "Course name and description are required and within length limits" }, 400, cors);
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Course order must be between 0 and 10000" }, 400, cors);
        if (bookId) {
          const book = await env.DB.prepare("SELECT id FROM books WHERE id = ? AND teacher_id = ?").bind(bookId, session.user_id).first();
          if (!book) return json({ error: "Book not found" }, 404, cors);
        }
        const id = randomId("course-");
        await env.DB.prepare(
          "INSERT INTO courses (id, teacher_id, book_id, name, description, cover_path, stage, level, unit_number, image_path, objectives, status, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(id, session.user_id, bookId, name, description || null, coverPath || null, stage || null, level || null, unitNumber, imagePath || null, objectives || null, status, sortOrder).run();
        return json({ ok: true, course: { id, name, status, sort_order: sortOrder } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/courses/") && ["PATCH", "DELETE"].includes(request.method)) {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const courseId = decodeURIComponent(url.pathname.slice("/api/courses/".length));
        const current = await env.DB.prepare(
          "SELECT * FROM courses WHERE id = ? AND teacher_id = ?",
        ).bind(courseId, session.user_id).first();
        if (!current) return json({ error: "Course not found" }, 404, cors);
        if (request.method === "DELETE") {
          await env.DB.prepare("UPDATE courses SET deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), new Date().toISOString(), courseId, session.user_id).run();
          return json({ ok: true }, 200, cors);
        }
        const body = await readJson(request);
        if (body.restore === true) {
          await env.DB.prepare("UPDATE courses SET deleted_at = NULL, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), courseId, session.user_id).run();
          return json({ ok: true, restored: true }, 200, cors);
        }
        const fields = [];
        const values = [];
        if (body.name !== undefined) {
          const name = String(body.name).trim();
          if (!name || name.length > 120) return json({ error: "Course name must contain 1 to 120 characters" }, 400, cors);
          fields.push("name = ?"); values.push(name);
        }
        if (body.description !== undefined) {
          const description = String(body.description).trim();
          if (description.length > 2000) return json({ error: "Course description is too long" }, 413, cors);
          fields.push("description = ?"); values.push(description || null);
        }
        if (body.status !== undefined) {
          if (!["draft", "published", "archived"].includes(body.status)) return json({ error: "Invalid course status" }, 400, cors);
          fields.push("status = ?"); values.push(body.status);
        }
        if (body.sortOrder !== undefined) {
          const sortOrder = Number(body.sortOrder);
          if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Course order must be between 0 and 10000" }, 400, cors);
          fields.push("sort_order = ?"); values.push(sortOrder);
        }
        for (const [key, column] of [["coverPath", "cover_path"], ["stage", "stage"], ["level", "level"]]) {
          if (body[key] !== undefined) {
            fields.push(`${column} = ?`); values.push(String(body[key] || "").trim() || null);
          }
          for (const [key, column] of [["unitNumber", "unit_number"], ["imagePath", "image_path"], ["objectives", "objectives"]]) {
            if (body[key] !== undefined) {
              if (key === "unitNumber") {
                const unitNumber = Number(body[key]);
                if (!Number.isInteger(unitNumber) || unitNumber < 0 || unitNumber > 10000) return json({ error: "Unit number must be between 0 and 10000" }, 400, cors);
                fields.push("unit_number = ?"); values.push(unitNumber);
              } else {
                fields.push(`${column} = ?`); values.push(String(body[key] || "").trim() || null);
              }
            }
          }
        }
        if (body.bookId !== undefined) {
          const bookId = String(body.bookId || "").trim() || null;
          if (bookId) {
            const book = await env.DB.prepare("SELECT id FROM books WHERE id = ? AND teacher_id = ?").bind(bookId, session.user_id).first();
            if (!book) return json({ error: "Book not found" }, 404, cors);
          }
          fields.push("book_id = ?"); values.push(bookId);
        }
        if (!fields.length) return json({ error: "No course changes were supplied" }, 400, cors);
        fields.push("updated_at = ?"); values.push(new Date().toISOString(), courseId, session.user_id);
        await env.DB.prepare(`UPDATE courses SET ${fields.join(", ")} WHERE id = ? AND teacher_id = ?`)
          .bind(...values).run();
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/media" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const mediaPrefix = `teachers/${session.user_id}/`;
        const { page, limit, offset } = parsePagination(url);
        const count = await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM media WHERE teacher_id = ? AND substr(r2_key, 1, ?) = ?`,
        ).bind(session.user_id, mediaPrefix.length, mediaPrefix).first();
        const rows = await env.DB.prepare(
          `SELECT id, name, mime_type, r2_key, size_bytes, alt_text, visibility, created_at
           FROM media WHERE teacher_id = ? AND substr(r2_key, 1, ?) = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        ).bind(session.user_id, mediaPrefix.length, mediaPrefix, limit, offset).all();
        return json({ media: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname.startsWith("/api/media/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
        const media = session.role === "teacher"
          ? await env.DB.prepare("SELECT r2_key, name, mime_type, size_bytes FROM media WHERE id = ? AND teacher_id = ?")
              .bind(mediaId, session.user_id).first()
          : await env.DB.prepare(`
              SELECT m.r2_key, m.name, m.mime_type, m.size_bytes
              FROM media m
              JOIN students s ON s.id = ? AND s.teacher_id = m.teacher_id
              WHERE m.id = ?
               AND (
                 (
                   substr(m.r2_key, 1, 12) = 'submissions/'
                   AND substr(m.r2_key, 1, length('submissions/' || s.id || '/')) = ('submissions/' || s.id || '/')
                 )
                 OR (
                   substr(m.r2_key, 1, 12) != 'submissions/'
                   AND (
                     m.visibility = 'public'
                     OR EXISTS (
                       SELECT 1 FROM learning_resources lr
                       JOIN lessons l ON l.id = lr.lesson_id
                       WHERE lr.url = ('/api/media/' || m.id)
                         AND (
                           l.status = 'published'
                           OR (l.status = 'scheduled' AND l.publish_at IS NOT NULL AND l.publish_at <= ?)
                         )
                         AND (
                           NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
                           OR EXISTS (
                             SELECT 1 FROM lesson_classes lc
                             JOIN classes c ON c.id = lc.class_id AND c.active = 1
                             JOIN class_students cs ON cs.class_id = lc.class_id AND cs.student_id = s.id
                             WHERE lc.lesson_id = l.id
                           )
                         )
                       )
                   )
                 )
               )
            `).bind(session.user_id, mediaId, new Date().toISOString()).first();
        if (!media) return json({ error: "Media not found" }, 404, cors);
        const object = await env.itqan_media.get(media.r2_key);
        if (!object) return json({ error: "Media file not found" }, 404, cors);
        return new Response(object.body, {
          headers: {
            ...cors,
            "Content-Type": media.mime_type || "application/octet-stream",
            "Content-Disposition": `inline; filename="${String(media.name).replace(/["\r\n]/g, "_")}"`,
            "Cache-Control": "private, max-age=300",
            "Content-Length": String(media.size_bytes || 0),
          },
        });
      }

      if (url.pathname.startsWith("/api/media/") && request.method === "PUT") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        if (!env.itqan_media) return json({ error: "Media storage is not configured" }, 503, cors);
        const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
        const current = await env.DB.prepare(`
          SELECT r2_key, mime_type FROM media
          WHERE id = ? AND teacher_id = ?
        `).bind(mediaId, session.user_id).first();
        if (!current) return json({ error: "Media not found" }, 404, cors);
        const contentType = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        if (![
          "image/jpeg", "image/png", "image/gif", "image/webp",
          "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm", "audio/aac", "audio/mp4", "application/pdf",
          "video/mp4", "video/webm", "text/plain", "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ].includes(contentType)) return json({ error: "Unsupported media type" }, 415, cors);
        const data = await request.arrayBuffer();
        if (!data.byteLength || data.byteLength > 10 * 1024 * 1024) return json({ error: "Media must be between 1 byte and 10 MB" }, 413, cors);
        if (!inspectMediaSignature(data, contentType)) return json({ error: "File content does not match the declared media type" }, 415, cors);
        const filename = String(request.headers.get("X-Itqan-Filename") || "replacement")
          .replace(/[^\w.\-\u0600-\u06FF]/g, "_").slice(0, 120);
        await env.itqan_media.put(current.r2_key, data, {
          httpMetadata: { contentType },
          customMetadata: { teacherId: session.user_id, originalName: filename, replaced: "true" },
        });
        await env.DB.prepare(`
          UPDATE media SET name = ?, mime_type = ?, size_bytes = ?, replaced_at = ?
          WHERE id = ? AND teacher_id = ?
        `).bind(filename, contentType, data.byteLength, new Date().toISOString(), mediaId, session.user_id).run();
        return json({ ok: true, media: { id: mediaId, name: filename, mimeType: contentType, sizeBytes: data.byteLength } }, 200, cors);
      }

      if (url.pathname.startsWith("/api/media/") && request.method === "DELETE") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
        const mediaPrefix = `teachers/${session.user_id}/`;
        const media = await env.DB.prepare(`
          SELECT r2_key FROM media
          WHERE id = ? AND teacher_id = ? AND substr(r2_key, 1, ?) = ?
        `).bind(mediaId, session.user_id, mediaPrefix.length, mediaPrefix).first();
        if (!media) return json({ error: "Media not found" }, 404, cors);
        const mediaUrl = `/api/media/${mediaId}`;
        const usage = await env.DB.prepare(`
          SELECT
            EXISTS (SELECT 1 FROM learning_resources WHERE url = ?)
            OR EXISTS (SELECT 1 FROM answers WHERE media_url = ?)
            OR EXISTS (SELECT 1 FROM teachers WHERE id = ? AND avatar_url = ?) AS in_use
        `).bind(mediaUrl, mediaUrl, session.user_id, mediaUrl).first();
        if (usage?.in_use) return json({ error: "Media is in use; remove its references before deleting it" }, 409, cors);
        await env.itqan_media.delete(media.r2_key);
        await env.DB.prepare(`
          DELETE FROM media WHERE id = ? AND teacher_id = ? AND substr(r2_key, 1, ?) = ?
        `).bind(mediaId, session.user_id, mediaPrefix.length, mediaPrefix).run();
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/media" && request.method === "PUT") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        if (!env.itqan_media) return json({ error: "Media storage is not configured" }, 503, cors);
        const contentType = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        if (![
          "image/jpeg", "image/png", "image/gif", "image/webp",
          "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm", "audio/aac", "audio/mp4", "application/pdf",
          "video/mp4", "video/webm",
          "text/plain", "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ].includes(contentType)) {
          return json({ error: "Unsupported media type" }, 415, cors);
        }
        const data = await request.arrayBuffer();
        if (!data.byteLength || data.byteLength > 10 * 1024 * 1024) {
          return json({ error: "Media must be between 1 byte and 10 MB" }, 413, cors);
        }
        if (!inspectMediaSignature(data, contentType)) {
          return json({ error: "File content does not match the declared media type" }, 415, cors);
        }
        const filename = String(request.headers.get("X-Itqan-Filename") || "upload").replace(/[^\w.\-\u0600-\u06FF]/g, "_").slice(0, 120);
        const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "";
        const id = randomId("media-");
        const category = contentType.startsWith("image/")
          ? "images"
          : contentType.startsWith("audio/")
            ? "audio"
            : contentType === "application/pdf"
              ? "pdf"
              : contentType.startsWith("video/")
                ? "video"
                : "documents";
        const r2Key = `teachers/${session.user_id}/${category}/${id}${extension}`;
        const visibility = url.searchParams.get("visibility") === "public" ? "public" : "private";
        await env.itqan_media.put(r2Key, data, {
          httpMetadata: { contentType },
          customMetadata: { teacherId: session.user_id, originalName: filename },
        });
        await env.DB.prepare(
          "INSERT INTO media (id, teacher_id, name, mime_type, r2_key, size_bytes, alt_text, visibility) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(id, session.user_id, filename, contentType, r2Key, data.byteLength, String(url.searchParams.get("alt") || "").trim() || null, visibility).run();
        return json({ ok: true, media: { id, name: filename, mimeType: contentType, r2Key, sizeBytes: data.byteLength } }, 201, cors);
      }

      if (url.pathname === "/api/submission-media" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        if (!env.itqan_media) return json({ error: "Media storage is not configured" }, 503, cors);
        const contentType = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        if (![
          "image/jpeg", "image/png", "image/gif", "image/webp",
          "audio/mpeg", "audio/wav", "audio/ogg", "application/pdf",
          "text/plain", "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ].includes(contentType)) return json({ error: "Unsupported answer file type" }, 415, cors);
        const data = await request.arrayBuffer();
        if (!data.byteLength || data.byteLength > 5 * 1024 * 1024) {
          return json({ error: "Answer file must be between 1 byte and 5 MB" }, 413, cors);
        }
        if (!inspectMediaSignature(data, contentType)) {
          return json({ error: "File content does not match the declared answer file type" }, 415, cors);
        }
        const filename = String(request.headers.get("X-Itqan-Filename") || "answer")
          .replace(/[^\w.\-\u0600-\u06FF]/g, "_").slice(0, 120);
        const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "";
        const id = randomId("submission-media-");
        const r2Key = `submissions/${session.user_id}/${id}${extension}`;
        await env.itqan_media.put(r2Key, data, {
          httpMetadata: { contentType },
          customMetadata: { teacherId: session.teacher_id, studentId: session.user_id, originalName: filename },
        });
        try {
          await env.DB.prepare(
            "INSERT INTO media (id, teacher_id, name, mime_type, r2_key, size_bytes) VALUES (?, ?, ?, ?, ?, ?)",
          ).bind(id, session.teacher_id, filename, contentType, r2Key, data.byteLength).run();
        } catch (error) {
          await env.itqan_media.delete(r2Key);
          throw error;
        }
        return json({ ok: true, media: { id, name: filename, mimeType: contentType } }, 201, cors);
      }

      if (url.pathname === "/api/dashboard" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const counts = await env.DB.batch([
          env.DB.prepare("SELECT COUNT(*) AS count FROM students WHERE teacher_id = ?").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ?").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM lessons WHERE teacher_id = ?").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ?").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id = s.activity_id WHERE a.teacher_id = ? AND s.status != 'draft'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM notifications WHERE recipient_role = 'teacher' AND recipient_id = ? AND read = 0").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ? AND status = 'published'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ? AND status = 'draft'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ? AND status = 'archived'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id = s.activity_id LEFT JOIN grades g ON g.submission_id = s.id WHERE a.teacher_id = ? AND s.status != 'draft' AND s.status = 'submitted'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id = s.activity_id LEFT JOIN grades g ON g.submission_id = s.id WHERE a.teacher_id = ? AND s.status = 'graded'").bind(session.user_id),
          env.DB.prepare("SELECT COUNT(*) AS count FROM grades g JOIN submissions s ON s.id = g.submission_id JOIN activities a ON a.id = s.activity_id WHERE a.teacher_id = ? AND g.approved_at IS NULL").bind(session.user_id),
        ]);
        const count = (index) => Number(counts[index]?.results?.[0]?.count || 0);
        return json({
          dashboard: {
            students: count(0),
            classes: count(1),
            lessons: count(2),
            activities: count(3),
            submissions: count(4),
            unreadNotifications: count(5),
            publishedActivities: count(6),
            draftActivities: count(7),
            archivedActivities: count(8),
            awaitingCorrection: count(9),
            correctedActivities: count(10),
            awaitingApproval: count(11),
          },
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
        if (body.code !== undefined && (String(body.code || "").length < 6 || String(body.code || "").length > 64)) {
          return json({ error: "Login code must contain 6 to 64 characters" }, 400, cors);
        }
        if (body.name !== undefined && (!String(body.name).trim() || String(body.name).trim().length > 80)) {
          return json({ error: "Student name must contain 1 to 80 characters" }, 400, cors);
        }
        if (body.classIds !== undefined) {
          if (!Array.isArray(body.classIds) || body.classIds.some((classId) => typeof classId !== "string")) {
            return json({ error: "classIds must be an array of class ids" }, 400, cors);
          }
          const classIds = [...new Set(body.classIds)];
          if (classIds.length) {
            const placeholders = classIds.map(() => "?").join(", ");
            const owned = await env.DB.prepare(
              `SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ? AND id IN (${placeholders})`,
            ).bind(session.user_id, ...classIds).first();
            if (Number(owned?.count || 0) !== classIds.length) return json({ error: "One or more classes were not found" }, 404, cors);
          }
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
          body.name === undefined ? null : String(body.name).trim() || null,
          body.stage === undefined ? null : String(body.stage).trim() || null,
          body.level === undefined ? null : String(body.level).trim() || null,
          body.active === undefined ? null : body.active ? 1 : 0,
          body.canPrint === undefined ? null : body.canPrint ? 1 : 0,
          body.code === undefined ? null : await hashSecret(String(body.code)),
          new Date().toISOString(),
          id,
          session.user_id,
        )];
        if (Array.isArray(body.classIds)) {
          statements.push(env.DB.prepare("DELETE FROM class_students WHERE student_id = ?").bind(id));
          for (const classId of [...new Set(body.classIds)]) {
            statements.push(env.DB.prepare(`
              INSERT OR IGNORE INTO class_students (class_id, student_id)
              SELECT c.id, s.id FROM classes c
              JOIN students s ON s.id = ? AND s.teacher_id = ?
              WHERE c.id = ? AND c.teacher_id = ?
            `).bind(id, session.user_id, classId, session.user_id));
          }
        }
        if (body.code !== undefined || body.active === false) {
          statements.push(env.DB.prepare(`
            UPDATE student_sessions SET revoked_at = ?
            WHERE student_id = ? AND revoked_at IS NULL
          `).bind(new Date().toISOString(), id));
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

      if (/^\/api\/courses\/[^/]+\/copy$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const courseId = decodeURIComponent(url.pathname.split("/")[3]);
        const course = await env.DB.prepare("SELECT * FROM courses WHERE id = ? AND teacher_id = ?").bind(courseId, session.user_id).first();
        if (!course) return json({ error: "Course not found" }, 404, cors);
        const id = randomId("course-");
        await env.DB.prepare(`
          INSERT INTO courses (id, teacher_id, book_id, name, description, cover_path, stage, level, unit_number, image_path, objectives, status, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
        `).bind(id, session.user_id, course.book_id, `${course.name} - نسخة`, course.description, course.cover_path, course.stage, course.level, course.unit_number, course.image_path, course.objectives, Number(course.sort_order || 0)).run();
        return json({ ok: true, course: { id, name: `${course.name} - نسخة`, status: "draft" } }, 201, cors);
      }

      if (/^\/api\/lessons\/[^/]+\/copy$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const lessonId = decodeURIComponent(url.pathname.split("/")[3]);
        const lesson = await env.DB.prepare("SELECT * FROM lessons WHERE id = ? AND teacher_id = ?").bind(lessonId, session.user_id).first();
        if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
        const id = randomId("lesson-");
        const statements = [env.DB.prepare(`
          INSERT INTO lessons (id, course_id, teacher_id, name, description, mode, status, publish_at, sort_order, cover_path, stage, level, lesson_number, duration_minutes, objectives, difficulty, prerequisites, available_at, summary_text, reference_name, reference_url)
          VALUES (?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(id, lesson.course_id, session.user_id, `${lesson.name} - نسخة`, lesson.description, lesson.mode, lesson.sort_order, lesson.cover_path, lesson.stage, lesson.level, lesson.lesson_number, lesson.duration_minutes, lesson.objectives, lesson.difficulty || "medium", lesson.prerequisites, lesson.available_at, lesson.summary_text, lesson.reference_name, lesson.reference_url)];
        const [sections, resources, blocks] = await Promise.all([
          env.DB.prepare("SELECT * FROM lesson_sections WHERE lesson_id = ? ORDER BY sort_order").bind(lessonId).all(),
          env.DB.prepare("SELECT * FROM learning_resources WHERE lesson_id = ? ORDER BY sort_order").bind(lessonId).all(),
          env.DB.prepare("SELECT * FROM lesson_blocks WHERE lesson_id = ? ORDER BY sort_order").bind(lessonId).all(),
        ]);
        for (const section of sections.results || []) statements.push(env.DB.prepare(
          "INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order) VALUES (?, ?, ?, ?, ?)",
        ).bind(randomId("section-"), id, section.title, section.content_html, section.sort_order));
        for (const resource of resources.results || []) statements.push(env.DB.prepare(
          "INSERT INTO learning_resources (id, lesson_id, name, resource_type, url, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(randomId("resource-"), id, resource.name, resource.resource_type, resource.url, resource.sort_order));
        for (const block of blocks.results || []) statements.push(env.DB.prepare(
          "INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order) VALUES (?, ?, ?, ?, ?)",
        ).bind(randomId("block-"), id, block.block_type, block.content_json, block.sort_order));
        await env.DB.batch(statements);
        return json({ ok: true, lesson: { id, name: `${lesson.name} - نسخة`, status: "draft" } }, 201, cors);
      }

      if (url.pathname === "/api/lessons/sync-local" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        if (!Array.isArray(body.lessons) || body.lessons.length > 100) {
          return json({ error: "lessons must be an array with no more than 100 entries" }, 400, cors);
        }
        const synced = [];
        for (const local of body.lessons) {
          if (!local || typeof local !== "object" || Array.isArray(local)) continue;
          const localId = String(local.id || "").trim();
          const name = String(local.name || "").trim();
          const description = String(local.description || "").trim();
          if (!localId || localId.length > 160 || !name || name.length > 120 || description.length > 2000) {
            return json({ error: "Each local lesson needs an id, a name of 1 to 120 characters, and a description no longer than 2000 characters" }, 400, cors);
          }
          const sourcePages = Array.isArray(local.pages)
            ? local.pages
            : lessonContentParts(local.html).map((html, index) => ({
                id: `${localId}-page-${index + 1}`,
                title: `صفحة ${index + 1}`,
                pageType: "html",
                html,
              }));
          if (sourcePages.length > 100) return json({ error: `Lesson "${name}" has more than 100 pages` }, 413, cors);
          if (sourcePages.some((page) => !page || typeof page !== "object" || Array.isArray(page))) {
            return json({ error: `Lesson "${name}" contains an invalid page` }, 400, cors);
          }
          const pageData = JSON.stringify({
            pages: sourcePages,
            summary: local.summary && typeof local.summary === "object" ? local.summary : {},
            book: local.book && typeof local.book === "object" ? local.book : {},
          });
          if (new TextEncoder().encode(pageData).byteLength > 10 * 1024 * 1024) {
            return json({ error: `Lesson "${name}" is too large to synchronize (10 MB limit)` }, 413, cors);
          }

          const rawDate = String(local.publishAt || local.date || "").trim();
          const parsedDate = rawDate ? Date.parse(rawDate.length === 10 ? `${rawDate}T00:00:00.000Z` : rawDate) : Number.NaN;
          const futureDate = Number.isFinite(parsedDate) && parsedDate > Date.now();
          const status = ["published", "draft", "scheduled", "archived"].includes(local.status)
            ? local.status
            : local.hidden === true || local.visibility === "draft"
              ? "draft"
              : futureDate ? "scheduled" : "published";
          const publishAt = status === "scheduled" && Number.isFinite(parsedDate)
            ? new Date(parsedDate).toISOString()
            : null;
          if (status === "scheduled" && !publishAt) {
            return json({ error: `Lesson "${name}" needs a valid publication date` }, 400, cors);
          }
          const availableAt = String(local.availableAt || "").trim() || null;
          if (availableAt && !Number.isFinite(Date.parse(availableAt))) {
            return json({ error: `Lesson "${name}" has an invalid availability date` }, 400, cors);
          }
          const courseId = String(local.courseId || local.course_id || "").trim() || null;
          if (courseId) {
            const course = await env.DB.prepare("SELECT id FROM courses WHERE id = ? AND teacher_id = ? AND deleted_at IS NULL")
              .bind(courseId, session.user_id).first();
            if (!course) return json({ error: `Unit not found while synchronizing lesson "${name}"` }, 404, cors);
          }
          const legacyLocalId = localId;
          const current = await env.DB.prepare(
            "SELECT id, course_id FROM lessons WHERE teacher_id = ? AND legacy_local_id = ?",
          ).bind(session.user_id, legacyLocalId).first();
          const cloudId = current?.id || randomId("lesson-");
          const lessonValues = [
            courseId || current?.course_id || null,
            session.user_id,
            name,
            description || null,
            status,
            publishAt,
            Number.isInteger(Number(local.sortOrder)) && Number(local.sortOrder) >= 0 && Number(local.sortOrder) <= 10000
              ? Number(local.sortOrder)
              : 0,
            String(local.coverPath || "").trim() || null,
            String(local.stage || "").trim() || null,
            String(local.level || "").trim() || null,
            Number.isInteger(Number(local.lessonNumber)) && Number(local.lessonNumber) >= 0 && Number(local.lessonNumber) <= 10000
              ? Number(local.lessonNumber)
              : null,
            Number.isInteger(Number(local.durationMinutes)) && Number(local.durationMinutes) >= 0 && Number(local.durationMinutes) <= 1440
              ? Number(local.durationMinutes)
              : null,
            String(local.objectives || "").trim() || null,
            ["beginner", "medium", "advanced"].includes(local.difficulty) ? local.difficulty : "medium",
            String(local.prerequisites || "").trim() || null,
            availableAt,
            String(local.summaryText || local.summary?.concepts || "").trim() || null,
            String(local.referenceName || "").trim() || null,
            String(local.referenceUrl || "").trim() || null,
            legacyLocalId,
          ];
          const statements = current
            ? [env.DB.prepare(`
                UPDATE lessons SET course_id = ?, name = ?, description = ?, status = ?, publish_at = ?,
                  sort_order = ?, cover_path = ?, stage = ?, level = ?, lesson_number = ?, duration_minutes = ?,
                  objectives = ?, difficulty = ?, prerequisites = ?, available_at = ?, summary_text = ?,
                  reference_name = ?, reference_url = ?, updated_at = ?
                WHERE id = ? AND teacher_id = ?
              `).bind(
                lessonValues[0], lessonValues[2], lessonValues[3], lessonValues[4], lessonValues[5],
                lessonValues[6], lessonValues[7], lessonValues[8], lessonValues[9], lessonValues[10],
                lessonValues[11], lessonValues[12], lessonValues[13], lessonValues[14], lessonValues[15],
                lessonValues[16], lessonValues[17], lessonValues[18], new Date().toISOString(), cloudId, session.user_id,
              )]
            : [env.DB.prepare(`
                INSERT INTO lessons (
                  id, course_id, teacher_id, name, description, mode, status, publish_at, sort_order,
                  cover_path, stage, level, lesson_number, duration_minutes, objectives, difficulty,
                  prerequisites, available_at, summary_text, reference_name, reference_url, legacy_local_id
                ) VALUES (?, ?, ?, ?, ?, 'html', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `).bind(
                cloudId,
                ...lessonValues,
              )];
          statements.push(env.DB.prepare("DELETE FROM lesson_sections WHERE lesson_id = ?").bind(cloudId));
          statements.push(env.DB.prepare("DELETE FROM lesson_blocks WHERE lesson_id = ? AND block_type = 'legacy_pages'").bind(cloudId));
          sourcePages.forEach((page, index) => {
            const content = typeof page?.html === "string" ? page.html.slice(0, 50000) : "";
            if (!content.trim()) return;
            statements.push(env.DB.prepare(`
              INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(
              randomId("section-"),
              cloudId,
              String(page.title || `${name} — ${index + 1}`).slice(0, 200),
              content,
              index,
            ));
          });
          statements.push(env.DB.prepare(`
            INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
            VALUES (?, ?, 'legacy_pages', ?, 0)
          `).bind(randomId("block-"), cloudId, pageData));
          await env.DB.batch(statements);
          synced.push({ localId, id: cloudId, name, status });
        }
        return json({ ok: true, lessons: synced }, 200, cors);
      }

      if (url.pathname === "/api/lessons" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        let rows;
        if (session.role === "teacher") {
          const count = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM lessons WHERE teacher_id = ? AND deleted_at IS NULL",
          ).bind(session.user_id).first();
          rows = await env.DB.prepare(
            "SELECT * FROM lessons WHERE teacher_id = ? AND deleted_at IS NULL ORDER BY course_id, sort_order, updated_at DESC LIMIT ? OFFSET ?",
          ).bind(session.user_id, limit, offset).all();
          rows.pagination = paginationMeta(count?.count, page, limit);
        } else {
          const now = new Date().toISOString();
          rows = await env.DB.prepare(`
            SELECT l.id, l.course_id, l.name, l.description, l.mode, l.status, l.publish_at, l.sort_order, l.cover_path, l.lesson_number, l.created_at, l.updated_at,
                   COALESCE(lp.progress_percent, 0) AS progress_percent, lp.status AS progress_status,
                   lp.last_page, lp.updated_at AS progress_updated_at
            FROM lessons l
            JOIN students s ON s.teacher_id = l.teacher_id
            LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = s.id
            LEFT JOIN courses c ON c.id = l.course_id AND c.teacher_id = l.teacher_id
            LEFT JOIN books b ON b.id = c.book_id AND b.teacher_id = c.teacher_id
            WHERE s.id = ? AND (
                l.deleted_at IS NULL
              ) AND (
                l.status = 'published'
                OR (l.status = 'scheduled' AND l.publish_at IS NOT NULL AND l.publish_at <= ?)
              )
              AND (l.course_id IS NULL OR (
                c.status = 'published' AND c.deleted_at IS NULL
                AND (c.book_id IS NULL OR (b.id IS NOT NULL AND b.status = 'published' AND b.deleted_at IS NULL))
              ))
              AND (b.stage IS NULL OR b.stage = '' OR b.stage = s.stage)
              AND (b.level IS NULL OR b.level = '' OR b.level = s.level)
              AND (l.stage IS NULL OR l.stage = '' OR l.stage = s.stage)
              AND (l.level IS NULL OR l.level = '' OR l.level = s.level)
              AND (
                NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
                OR EXISTS (
                  SELECT 1 FROM lesson_classes lc
                  JOIN classes c ON c.id = lc.class_id AND c.active = 1
                  JOIN class_students cs ON cs.class_id = lc.class_id
                  WHERE lc.lesson_id = l.id AND cs.student_id = s.id
                )
              )
            ORDER BY COALESCE(c.sort_order, 0), l.sort_order, l.updated_at DESC
            LIMIT ? OFFSET ?
          `).bind(session.user_id, now, limit, offset).all();
          rows.pagination = paginationMeta((rows.results || []).length + (page > 1 ? offset : 0), page, limit);
        }
        return json({ lessons: rows.results || [], pagination: rows.pagination || paginationMeta((rows.results || []).length, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/lessons" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Lesson name is required" }, 400, cors);
        if (name.length > 120 || String(body.description || "").length > 2000 || String(body.content || "").length > 50000) {
          return json({ error: "Lesson name, description, or content exceeds the allowed size" }, 413, cors);
        }
        const status = ["draft", "published", "scheduled", "archived"].includes(body.status) ? body.status : "draft";
        const publishAt = String(body.publishAt || "").trim() || null;
        const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
        const coverPath = String(body.coverPath || "").trim();
        const stage = String(body.stage || "").trim();
        const level = String(body.level || "").trim();
        const lessonNumber = body.lessonNumber === undefined ? null : Number(body.lessonNumber);
        const durationMinutes = body.durationMinutes === undefined ? null : Number(body.durationMinutes);
        const objectives = String(body.objectives || "").trim();
        const difficulty = ["beginner", "medium", "advanced"].includes(body.difficulty) ? body.difficulty : "medium";
        const prerequisites = String(body.prerequisites || "").trim();
        const availableAt = String(body.availableAt || "").trim() || null;
        const summaryText = String(body.summaryText || "").trim();
        const referenceName = String(body.referenceName || "").trim();
        const referenceUrl = String(body.referenceUrl || "").trim();
        if (lessonNumber !== null && (!Number.isInteger(lessonNumber) || lessonNumber < 0 || lessonNumber > 10000)) return json({ error: "Lesson number is out of range" }, 400, cors);
        if (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440)) return json({ error: "Duration is out of range" }, 400, cors);
        const blocksResult = normalizeLessonBlocks(body.blocks);
        const pagesResult = normalizeLessonPages(body.pages, body.summary, body.book);
        const resourcesResult = normalizeExternalLessonResources(body.resources);
        if (publishAt && !Number.isFinite(Date.parse(publishAt))) return json({ error: "Invalid publish date" }, 400, cors);
        if (status === "scheduled" && !publishAt) return json({ error: "A scheduled lesson needs a publish date" }, 400, cors);
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Lesson order must be between 0 and 10000" }, 400, cors);
        if (blocksResult.error) return json({ error: blocksResult.error }, 400, cors);
        if (pagesResult.error) return json({ error: pagesResult.error }, 400, cors);
        if (resourcesResult.error) return json({ error: resourcesResult.error }, 400, cors);
        const id = randomId("lesson-");
        if (body.courseId) {
          const course = await env.DB.prepare("SELECT id FROM courses WHERE id = ? AND teacher_id = ?")
            .bind(String(body.courseId), session.user_id).first();
          if (!course) return json({ error: "Course not found" }, 404, cors);
        }
        const statements = [env.DB.prepare(`
          INSERT INTO lessons (id, course_id, teacher_id, name, description, mode, status, publish_at, sort_order, cover_path, stage, level, lesson_number, duration_minutes, objectives, difficulty, prerequisites, available_at, summary_text, reference_name, reference_url)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          body.courseId ? String(body.courseId) : null,
          session.user_id,
          name,
          String(body.description || "").trim() || null,
          body.mode === "book" ? "book" : "html",
          status,
          publishAt,
          sortOrder,
          coverPath || null,
          stage || null,
          level || null,
          lessonNumber,
          durationMinutes,
          objectives || null,
          difficulty,
          prerequisites || null,
          availableAt,
          summaryText || null,
          referenceName || null,
          referenceUrl || null,
        )];
        if (body.classIds !== undefined && (!Array.isArray(body.classIds) || body.classIds.some((classId) => typeof classId !== "string"))) {
          return json({ error: "classIds must be an array of class ids" }, 400, cors);
        }
        const classIds = Array.isArray(body.classIds)
          ? [...new Set(body.classIds.filter((classId) => typeof classId === "string"))]
          : [];
        if (classIds.length) {
          const placeholders = classIds.map(() => "?").join(", ");
          const ownedClasses = await env.DB.prepare(
           `SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ? AND id IN (${placeholders})`,
          ).bind(session.user_id, ...classIds).first();
          if (Number(ownedClasses?.count || 0) !== classIds.length) return json({ error: "One or more classes were not found" }, 404, cors);
        }
        const contentParts = body.content !== undefined
          ? lessonContentParts(body.content)
          : (pagesResult.pages || []).map(lessonPageContent).filter(Boolean);
        contentParts.forEach((content, index) => {
          statements.push(env.DB.prepare(`
           INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order)
           VALUES (?, ?, ?, ?, ?)
          `).bind(randomId("section-"), id, index ? `${name} — ${index + 1}` : name, content, index));
        });
        for (const classId of classIds) {
          statements.push(env.DB.prepare(
           "INSERT INTO lesson_classes (lesson_id, class_id) VALUES (?, ?)",
          ).bind(id, classId));
        }
        if (body.mediaIds !== undefined && (!Array.isArray(body.mediaIds) || body.mediaIds.some((mediaId) => typeof mediaId !== "string"))) {
          return json({ error: "mediaIds must be an array of media ids" }, 400, cors);
        }
        const mediaIds = Array.isArray(body.mediaIds)
          ? [...new Set(body.mediaIds.filter((mediaId) => typeof mediaId === "string"))]
          : [];
        if (mediaIds.length) {
          const placeholders = mediaIds.map(() => "?").join(", ");
          const mediaRows = await env.DB.prepare(
           `SELECT id, name, mime_type FROM media WHERE teacher_id = ? AND id IN (${placeholders})`,
          ).bind(session.user_id, ...mediaIds).all();
          if ((mediaRows.results || []).length !== mediaIds.length) return json({ error: "One or more media files were not found" }, 404, cors);
          for (const media of mediaRows.results) {
           statements.push(env.DB.prepare(`
             INSERT INTO learning_resources (id, lesson_id, name, resource_type, url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?)
           `).bind(
             randomId("resource-"), id, media.name, media.mime_type || "application/octet-stream",
             `/api/media/${media.id}`, mediaIds.indexOf(media.id),
           ));
          }
        }
        for (const [index, resource] of (resourcesResult.resources || []).entries()) {
          statements.push(env.DB.prepare(`
            INSERT INTO learning_resources (id, lesson_id, name, resource_type, url, sort_order)
            VALUES (?, ?, ?, ?, ?, ?)
          `).bind(randomId("resource-"), id, resource.name, resource.resourceType, resource.url, mediaIds.length + index));
        }
        for (const block of blocksResult.blocks || []) {
          statements.push(env.DB.prepare(`
            INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
            VALUES (?, ?, ?, ?, ?)
          `).bind(randomId("block-"), id, block.type, JSON.stringify(block.content), block.sortOrder));
        }
        if (pagesResult.contentJson !== null) {
          statements.push(env.DB.prepare(`
            INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
            VALUES (?, ?, 'legacy_pages', ?, 1000)
          `).bind(randomId("block-"), id, pagesResult.contentJson));
        }
        await env.DB.batch(statements);
        return json({ ok: true, lesson: { id, name, status } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/lessons/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const lessonId = decodeURIComponent(url.pathname.slice("/api/lessons/".length));
        const lesson = session.role === "teacher"
          ? await env.DB.prepare("SELECT * FROM lessons WHERE id = ? AND teacher_id = ? AND deleted_at IS NULL")
              .bind(lessonId, session.user_id).first()
          : await env.DB.prepare(`
              SELECT l.*, COALESCE(lp.progress_percent, 0) AS progress_percent,
                     lp.status AS progress_status, lp.last_page
              FROM lessons l
              JOIN students s ON s.teacher_id = l.teacher_id
              LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = s.id
              LEFT JOIN courses c ON c.id = l.course_id AND c.teacher_id = l.teacher_id
              LEFT JOIN books b ON b.id = c.book_id AND b.teacher_id = c.teacher_id
              WHERE l.id = ? AND l.deleted_at IS NULL AND s.id = ? AND (
                  l.status = 'published'
                  OR (l.status = 'scheduled' AND l.publish_at IS NOT NULL AND l.publish_at <= ?)
                )
                  AND (l.course_id IS NULL OR (
                    c.status = 'published' AND c.deleted_at IS NULL
                    AND (c.book_id IS NULL OR (b.id IS NOT NULL AND b.status = 'published' AND b.deleted_at IS NULL))
                  ))
                  AND (b.stage IS NULL OR b.stage = '' OR b.stage = s.stage)
                  AND (b.level IS NULL OR b.level = '' OR b.level = s.level)
                  AND (l.stage IS NULL OR l.stage = '' OR l.stage = s.stage)
                  AND (l.level IS NULL OR l.level = '' OR l.level = s.level)
                AND (
                  NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
                  OR EXISTS (
                    SELECT 1 FROM lesson_classes lc
                    JOIN classes c ON c.id = lc.class_id AND c.active = 1
                    JOIN class_students cs ON cs.class_id = lc.class_id AND cs.student_id = s.id
                    WHERE lc.lesson_id = l.id
                  )
                )
            `).bind(lessonId, session.user_id, new Date().toISOString()).first();
        if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
        const [sections, resources, blocks] = await Promise.all([
          env.DB.prepare("SELECT id, title, content_html, sort_order FROM lesson_sections WHERE lesson_id = ? ORDER BY sort_order")
            .bind(lessonId).all(),
          env.DB.prepare("SELECT id, name, resource_type, url, sort_order FROM learning_resources WHERE lesson_id = ? ORDER BY sort_order")
            .bind(lessonId).all(),
          env.DB.prepare("SELECT id, block_type, content_json, sort_order FROM lesson_blocks WHERE lesson_id = ? ORDER BY sort_order, id")
            .bind(lessonId).all(),
        ]);
        const classIds = session.role === "teacher"
          ? await env.DB.prepare("SELECT class_id FROM lesson_classes WHERE lesson_id = ?")
              .bind(lessonId).all()
          : { results: [] };
        const lessonBlocks = (blocks.results || []).flatMap((block) => {
          const content = JSON.parse(block.content_json);
          if (block.block_type === "legacy_pages" && session.role === "student") {
            const now = Date.now();
            content.pages = (Array.isArray(content.pages) ? content.pages : []).filter((page) =>
              page && page.hidden !== true
              && (!page.availableAt || !Number.isFinite(Date.parse(page.availableAt)) || Date.parse(page.availableAt) <= now));
          }
          return [{
            id: block.id,
            type: block.block_type,
            ...content,
            sort_order: block.sort_order,
          }];
        });
        return json({
          lesson,
          sections: sections.results || [],
          resources: resources.results || [],
          blocks: lessonBlocks,
          classIds: (classIds.results || []).map((row) => row.class_id),
        }, 200, cors);
      }

      if (url.pathname.startsWith("/api/lessons/") && ["PATCH", "DELETE"].includes(request.method)) {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const lessonId = decodeURIComponent(url.pathname.slice("/api/lessons/".length));
        const lesson = await env.DB.prepare("SELECT * FROM lessons WHERE id = ? AND teacher_id = ?")
          .bind(lessonId, session.user_id).first();
        if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
        if (request.method === "DELETE") {
          await env.DB.prepare("UPDATE lessons SET deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), new Date().toISOString(), lessonId, session.user_id).run();
          return json({ ok: true }, 200, cors);
        }
        const body = await readJson(request);
        if (body.restore === true) {
          await env.DB.prepare("UPDATE lessons SET deleted_at = NULL, updated_at = ? WHERE id = ? AND teacher_id = ?")
            .bind(new Date().toISOString(), lessonId, session.user_id).run();
          return json({ ok: true, restored: true }, 200, cors);
        }
        const fields = [];
        const values = [];
        const blocksResult = normalizeLessonBlocks(body.blocks);
        const pagesResult = normalizeLessonPages(body.pages, body.summary, body.book);
        const resourcesResult = normalizeExternalLessonResources(body.resources);
        if (blocksResult.error) return json({ error: blocksResult.error }, 400, cors);
        if (pagesResult.error) return json({ error: pagesResult.error }, 400, cors);
        if (resourcesResult.error) return json({ error: resourcesResult.error }, 400, cors);
        if (body.name !== undefined) {
          const name = String(body.name).trim();
          if (!name || name.length > 120) return json({ error: "Lesson name must contain 1 to 120 characters" }, 400, cors);
          fields.push("name = ?"); values.push(name);
        }
        if (body.description !== undefined) {
          const description = String(body.description).trim();
          if (description.length > 2000) return json({ error: "Lesson description is too long" }, 413, cors);
          fields.push("description = ?"); values.push(description || null);
        }
        if (body.courseId !== undefined) {
          const courseId = String(body.courseId || "").trim() || null;
          if (courseId) {
            const course = await env.DB.prepare("SELECT id FROM courses WHERE id = ? AND teacher_id = ?")
              .bind(courseId, session.user_id).first();
            if (!course) return json({ error: "Course not found" }, 404, cors);
          }
          fields.push("course_id = ?"); values.push(courseId);
        }
        if (body.status !== undefined) {
          if (!["draft", "published", "scheduled", "archived"].includes(body.status)) return json({ error: "Invalid lesson status" }, 400, cors);
          fields.push("status = ?"); values.push(body.status);
        }
        const publishAt = body.publishAt === undefined
          ? lesson.publish_at
          : String(body.publishAt || "").trim() || null;
        if (body.publishAt !== undefined) {
          if (publishAt && !Number.isFinite(Date.parse(publishAt))) return json({ error: "Invalid publish date" }, 400, cors);
          fields.push("publish_at = ?"); values.push(publishAt);
        }
        if (body.sortOrder !== undefined) {
          const sortOrder = Number(body.sortOrder);
          if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return json({ error: "Lesson order must be between 0 and 10000" }, 400, cors);
          fields.push("sort_order = ?"); values.push(sortOrder);
        }
        for (const [key, column] of [["coverPath", "cover_path"], ["stage", "stage"], ["level", "level"]]) {
          if (body[key] !== undefined) {
            fields.push(`${column} = ?`); values.push(String(body[key] || "").trim() || null);
          }
        }
        for (const [key, column] of [
          ["lessonNumber", "lesson_number"], ["durationMinutes", "duration_minutes"],
          ["objectives", "objectives"], ["prerequisites", "prerequisites"],
          ["summaryText", "summary_text"], ["referenceName", "reference_name"], ["referenceUrl", "reference_url"],
          ["availableAt", "available_at"],
        ]) {
          if (body[key] !== undefined) {
            if (["lessonNumber", "durationMinutes"].includes(key)) {
              const number = Number(body[key]);
              if (!Number.isInteger(number) || number < 0 || (key === "lessonNumber" ? number > 10000 : number > 1440)) {
                return json({ error: key === "lessonNumber" ? "Lesson number is out of range" : "Duration is out of range" }, 400, cors);
              }
              fields.push(`${column} = ?`); values.push(number);
            } else {
              const value = String(body[key] || "").trim();
              if (key === "availableAt" && value && !Number.isFinite(Date.parse(value))) return json({ error: "Invalid availability date" }, 400, cors);
              fields.push(`${column} = ?`); values.push(value || null);
            }
          }
        }
        if (body.difficulty !== undefined) {
          if (!["beginner", "medium", "advanced"].includes(body.difficulty)) return json({ error: "Invalid lesson difficulty" }, 400, cors);
          fields.push("difficulty = ?"); values.push(body.difficulty);
        }
        if (body.status === "scheduled" && !publishAt) return json({ error: "A scheduled lesson needs a publish date" }, 400, cors);
        if (body.content !== undefined && String(body.content).length > 50000) return json({ error: "Lesson content is too long" }, 413, cors);
        const statements = [];
        if (fields.length) {
          fields.push("updated_at = ?"); values.push(new Date().toISOString(), lessonId, session.user_id);
          statements.push(env.DB.prepare(
            `UPDATE lessons SET ${fields.join(", ")} WHERE id = ? AND teacher_id = ?`,
          ).bind(...values));
        }
        if (body.content !== undefined || pagesResult.pages !== null) {
          statements.push(env.DB.prepare("DELETE FROM lesson_sections WHERE lesson_id = ?").bind(lessonId));
          const sectionTitle = String(body.name || "").trim() || "محتوى الدرس";
          const contentParts = body.content !== undefined
            ? lessonContentParts(body.content)
            : (pagesResult.pages || []).map(lessonPageContent).filter(Boolean);
          contentParts.forEach((content, index) => {
            statements.push(env.DB.prepare(`
              INSERT INTO lesson_sections (id, lesson_id, title, content_html, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(randomId("section-"), lessonId, index ? `${sectionTitle} — ${index + 1}` : sectionTitle, content, index));
          });
        }
        if (blocksResult.blocks !== null) {
          statements.push(env.DB.prepare("DELETE FROM lesson_blocks WHERE lesson_id = ? AND block_type != 'legacy_pages'").bind(lessonId));
          for (const block of blocksResult.blocks) {
            statements.push(env.DB.prepare(`
              INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(randomId("block-"), lessonId, block.type, JSON.stringify(block.content), block.sortOrder));
          }
        }
        if (pagesResult.contentJson !== null) {
          statements.push(env.DB.prepare("DELETE FROM lesson_blocks WHERE lesson_id = ? AND block_type = 'legacy_pages'").bind(lessonId));
          statements.push(env.DB.prepare(`
            INSERT INTO lesson_blocks (id, lesson_id, block_type, content_json, sort_order)
            VALUES (?, ?, 'legacy_pages', ?, 1000)
          `).bind(randomId("block-"), lessonId, pagesResult.contentJson));
        }
        let mediaCount = 0;
        if (body.mediaIds !== undefined) {
          if (!Array.isArray(body.mediaIds) || body.mediaIds.some((mediaId) => typeof mediaId !== "string")) {
            return json({ error: "mediaIds must be an array of media ids" }, 400, cors);
          }
          const mediaIds = [...new Set(body.mediaIds)];
          mediaCount = mediaIds.length;
          if (mediaIds.length) {
            const placeholders = mediaIds.map(() => "?").join(", ");
            const mediaRows = await env.DB.prepare(
              `SELECT id, name, mime_type FROM media WHERE teacher_id = ? AND id IN (${placeholders})`,
            ).bind(session.user_id, ...mediaIds).all();
            if ((mediaRows.results || []).length !== mediaIds.length) return json({ error: "One or more media files were not found" }, 404, cors);
            statements.push(env.DB.prepare("DELETE FROM learning_resources WHERE lesson_id = ? AND url LIKE '/api/media/%'").bind(lessonId));
            for (const media of mediaRows.results) {
              statements.push(env.DB.prepare(`
                INSERT INTO learning_resources (id, lesson_id, name, resource_type, url, sort_order)
                VALUES (?, ?, ?, ?, ?, ?)
              `).bind(
                randomId("resource-"), lessonId, media.name, media.mime_type || "application/octet-stream",
                `/api/media/${media.id}`, mediaIds.indexOf(media.id),
              ));
            }
          } else {
            statements.push(env.DB.prepare("DELETE FROM learning_resources WHERE lesson_id = ? AND url LIKE '/api/media/%'").bind(lessonId));
          }
        }
        if (resourcesResult.resources !== null) {
          if (body.mediaIds === undefined) {
            const existingMedia = await env.DB.prepare(
              "SELECT COUNT(*) AS count FROM learning_resources WHERE lesson_id = ? AND url LIKE '/api/media/%'",
            ).bind(lessonId).first();
            mediaCount = Number(existingMedia?.count || 0);
          }
          statements.push(env.DB.prepare("DELETE FROM learning_resources WHERE lesson_id = ? AND resource_type IN ('link', 'video')").bind(lessonId));
          for (const [index, resource] of resourcesResult.resources.entries()) {
            statements.push(env.DB.prepare(`
              INSERT INTO learning_resources (id, lesson_id, name, resource_type, url, sort_order)
              VALUES (?, ?, ?, ?, ?, ?)
            `).bind(randomId("resource-"), lessonId, resource.name, resource.resourceType, resource.url, mediaCount + index));
          }
        }
        if (body.classIds !== undefined) {
          if (!Array.isArray(body.classIds) || body.classIds.some((id) => typeof id !== "string")) {
            return json({ error: "classIds must be an array of class ids" }, 400, cors);
          }
          const classIds = [...new Set(body.classIds)];
          if (classIds.length) {
            const placeholders = classIds.map(() => "?").join(", ");
            const ownedClasses = await env.DB.prepare(
              `SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ? AND id IN (${placeholders})`,
            ).bind(session.user_id, ...classIds).first();
            if (Number(ownedClasses?.count || 0) !== classIds.length) return json({ error: "One or more classes were not found" }, 404, cors);
          }
          statements.push(env.DB.prepare("DELETE FROM lesson_classes WHERE lesson_id = ?").bind(lessonId));
          for (const classId of classIds) {
            statements.push(env.DB.prepare("INSERT INTO lesson_classes (lesson_id, class_id) VALUES (?, ?)")
              .bind(lessonId, classId));
          }
        }
        if (!statements.length) return json({ error: "No lesson changes were supplied" }, 400, cors);
        const versionRow = await env.DB.prepare(
          "SELECT COALESCE(MAX(version_number), 0) AS count FROM lesson_versions WHERE lesson_id = ?",
        ).bind(lessonId).first();
        statements.unshift(env.DB.prepare(`
          INSERT INTO lesson_versions (id, lesson_id, teacher_id, version_number, snapshot_json)
          VALUES (?, ?, ?, ?, ?)
        `).bind(
          randomId("lesson-version-"),
          lessonId,
          session.user_id,
          Number(versionRow?.count || 0) + 1,
          JSON.stringify({ lesson, changes: body, savedAt: new Date().toISOString() }),
        ));
        await env.DB.batch(statements);
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/lesson-progress" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const rows = await env.DB.prepare(`
          SELECT l.id AS lesson_id, l.name AS lesson_name, lp.status, lp.progress_percent,
                 lp.last_page, lp.updated_at
          FROM lesson_progress lp
          JOIN lessons l ON l.id = lp.lesson_id
          JOIN students s ON s.id = lp.student_id AND s.teacher_id = l.teacher_id
          WHERE lp.student_id = ? AND (
              l.status = 'published'
              OR (l.status = 'scheduled' AND l.publish_at IS NOT NULL AND l.publish_at <= ?)
            )
            AND (
              NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
              OR EXISTS (
                SELECT 1 FROM lesson_classes lc
                JOIN classes c ON c.id = lc.class_id AND c.active = 1
                JOIN class_students cs ON cs.class_id = lc.class_id
                WHERE lc.lesson_id = l.id AND cs.student_id = s.id
              )
            )
          ORDER BY lp.updated_at DESC
        `).bind(session.user_id, new Date().toISOString()).all();
        return json({ progress: rows.results || [] }, 200, cors);
      }

      if (url.pathname === "/api/lesson-progress" && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const lessonId = String(body.lessonId || "");
        if (!lessonId) return json({ error: "Lesson id is required" }, 400, cors);
        const now = new Date().toISOString();
        const lesson = await env.DB.prepare(`
          SELECT l.id FROM lessons l JOIN students s ON s.teacher_id = l.teacher_id
          WHERE l.id = ? AND s.id = ? AND (
              l.status = 'published'
              OR (l.status = 'scheduled' AND l.publish_at IS NOT NULL AND l.publish_at <= ?)
            )
            AND (
              NOT EXISTS (SELECT 1 FROM lesson_classes lc WHERE lc.lesson_id = l.id)
              OR EXISTS (
                SELECT 1 FROM lesson_classes lc
                JOIN classes c ON c.id = lc.class_id AND c.active = 1
                JOIN class_students cs ON cs.class_id = lc.class_id
                WHERE lc.lesson_id = l.id AND cs.student_id = s.id
              )
            )
        `).bind(lessonId, session.user_id, now).first();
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
          new Date().toISOString(),
        ).run();
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/question-banks" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const rows = await env.DB.prepare(`
          SELECT * FROM question_banks
          WHERE owner_id = ? OR visibility = 'central' OR (visibility = 'shared' AND owner_id != ?)
          ORDER BY updated_at DESC
        `).bind(session.user_id, session.user_id).all();
        return json({ banks: rows.results || [] }, 200, cors);
      }

      if (url.pathname === "/api/question-banks" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name || name.length > 120) return json({ error: "Bank name must contain 1 to 120 characters" }, 400, cors);
        const visibility = ["private", "shared", "central"].includes(body.visibility) ? body.visibility : "private";
        if (visibility === "central") return json({ error: "Only platform administration can create a central bank" }, 403, cors);
        const id = randomId("question-bank-");
        await env.DB.prepare(`
          INSERT INTO question_banks (id, owner_id, name, description, visibility, category)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(
          id, session.user_id, name,
          String(body.description || "").trim() || null,
          visibility,
          String(body.category || "").trim() || null,
        ).run();
        return json({ ok: true, bank: { id, name, visibility } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/question-banks/") && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bankId = decodeURIComponent(url.pathname.slice("/api/question-banks/".length));
        const owned = await env.DB.prepare("SELECT id FROM question_banks WHERE id = ? AND owner_id = ?")
          .bind(bankId, session.user_id).first();
        if (!owned) return json({ error: "Question bank not found or not owned" }, 404, cors);
        const body = await readJson(request);
        const fields = [];
        const values = [];
        if (body.name !== undefined) {
          const name = String(body.name || "").trim();
          if (!name || name.length > 120) return json({ error: "Invalid bank name" }, 400, cors);
          fields.push("name = ?"); values.push(name);
        }
        if (body.description !== undefined) { fields.push("description = ?"); values.push(String(body.description || "").trim() || null); }
        if (body.category !== undefined) { fields.push("category = ?"); values.push(String(body.category || "").trim() || null); }
        if (body.visibility !== undefined) {
          if (!["private", "shared"].includes(body.visibility)) return json({ error: "Invalid bank visibility" }, 400, cors);
          fields.push("visibility = ?"); values.push(body.visibility);
        }
        if (!fields.length) return json({ error: "No bank changes supplied" }, 400, cors);
        fields.push("updated_at = ?"); values.push(new Date().toISOString(), bankId, session.user_id);
        await env.DB.prepare(`UPDATE question_banks SET ${fields.join(", ")} WHERE id = ? AND owner_id = ?`)
          .bind(...values).run();
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/question-banks/stats" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const accessible = `
          (q.owner_id = ? OR q.bank_id IN (
            SELECT id FROM question_banks WHERE visibility = 'central'
            UNION SELECT bank_id FROM question_bank_collaborators WHERE teacher_id = ?
          ))
        `;
        const [summary, byType, byDifficulty, bySubject, byTeacher, recent, mostUsed, review] = await env.DB.batch([
          env.DB.prepare(`
            SELECT COUNT(*) AS total,
                   SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
                   SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archived,
                   SUM(CASE WHEN ai_generated = 1 THEN 1 ELSE 0 END) AS ai_generated
            FROM questions q WHERE ${accessible}
          `).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT type, COUNT(*) AS count FROM questions q WHERE ${accessible} GROUP BY type`).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT difficulty, COUNT(*) AS count FROM questions q WHERE ${accessible} GROUP BY difficulty`).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT COALESCE(subject, 'غير محدد') AS subject, COUNT(*) AS count FROM questions q WHERE ${accessible} GROUP BY subject`).bind(session.user_id, session.user_id),
          env.DB.prepare(`
            SELECT t.name AS teacher_name, COUNT(q.id) AS count
            FROM questions q JOIN teachers t ON t.id = q.teacher_id
            WHERE ${accessible} GROUP BY t.id, t.name ORDER BY count DESC
          `).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT id, code, prompt, type, difficulty, created_at FROM questions q WHERE ${accessible} ORDER BY created_at DESC LIMIT 10`).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT id, code, prompt, type, difficulty, usage_count FROM questions q WHERE ${accessible} ORDER BY usage_count DESC LIMIT 10`).bind(session.user_id, session.user_id),
          env.DB.prepare(`SELECT COUNT(*) AS count FROM questions q WHERE ${accessible} AND (status = 'needs_review' OR review_status = 'pending')`).bind(session.user_id, session.user_id),
        ]);
        const bankCount = await env.DB.prepare(`
          SELECT COUNT(*) AS count FROM question_banks
          WHERE owner_id = ? OR visibility = 'central'
             OR id IN (SELECT bank_id FROM question_bank_collaborators WHERE teacher_id = ?)
        `).bind(session.user_id, session.user_id).first();
        return json({
          stats: {
            banks: Number(bankCount?.count || 0),
            ...(summary.results?.[0] || {}),
            byType: byType.results || [],
            byDifficulty: byDifficulty.results || [],
            bySubject: bySubject.results || [],
            byTeacher: byTeacher.results || [],
            recent: recent.results || [],
            mostUsed: mostUsed.results || [],
            needsReview: Number(review.results?.[0]?.count || 0),
          },
        }, 200, cors);
      }

      if (/^\/api\/question-banks\/[^/]+\/usage$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bankId = decodeURIComponent(url.pathname.split("/")[3] || "");
        const body = await readJson(request);
        const questionId = String(body.questionId || "");
        const targetType = String(body.targetType || "");
        const targetId = String(body.targetId || "");
        if (!["exam", "homework", "lesson"].includes(targetType) || !targetId) {
          return json({ error: "Valid targetType and targetId are required" }, 400, cors);
        }
        const bank = await env.DB.prepare(`
          SELECT id FROM question_banks
          WHERE id = ? AND (owner_id = ? OR visibility IN ('shared', 'central')
            OR id IN (SELECT bank_id FROM question_bank_collaborators WHERE teacher_id = ?))
        `).bind(bankId, session.user_id, session.user_id).first();
        if (!bank) return json({ error: "Question bank not found or inaccessible" }, 404, cors);
        const question = await env.DB.prepare(
          "SELECT id FROM questions WHERE id = ? AND bank_id = ?",
        ).bind(questionId, bankId).first();
        if (!question) return json({ error: "Question not found in bank" }, 404, cors);
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO question_usage (id, question_id, target_type, target_id, teacher_id)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(question_id, target_type, target_id) DO NOTHING
          `).bind(randomId("question-usage-"), questionId, targetType, targetId, session.user_id),
          env.DB.prepare("UPDATE questions SET usage_count = usage_count + 1 WHERE id = ?").bind(questionId),
        ]);
        return json({ ok: true }, 201, cors);
      }

      if (url.pathname.startsWith("/api/question-banks/") && request.method === "DELETE") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bankId = decodeURIComponent(url.pathname.slice("/api/question-banks/".length));
        const result = await env.DB.prepare(
          "UPDATE question_banks SET is_active = 0, updated_at = ? WHERE id = ? AND owner_id = ?",
        ).bind(new Date().toISOString(), bankId, session.user_id).run();
        if (!Number(result.meta?.changes || 0)) return json({ error: "Question bank not found or not owned" }, 404, cors);
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/activities" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        let rows;
        if (session.role === "teacher") {
          const count = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM activities WHERE teacher_id = ?",
          ).bind(session.user_id).first();
          rows = await env.DB.prepare(`
            SELECT id, lesson_id, name, kind, description, status, starts_at, due_at, max_attempts, total_points,
                   allow_late, show_grades, show_answers, require_approval, allow_resubmission, closed_at, created_at
            FROM activities WHERE teacher_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?
          `).bind(session.user_id, limit, offset).all();
          rows.pagination = paginationMeta(count?.count, page, limit);
        } else {
          const now = new Date().toISOString();
          rows = await env.DB.prepare(`
            SELECT DISTINCT a.id, a.lesson_id, a.name, a.kind, a.description, a.status, a.starts_at, a.due_at,
                            a.max_attempts, a.total_points, a.allow_late, a.created_at
            FROM activities a
            JOIN students s ON s.id = ?
            WHERE a.teacher_id = s.teacher_id
              AND (
                a.status = 'published'
                OR (a.status = 'scheduled' AND a.starts_at IS NOT NULL AND a.starts_at <= ?)
              )
              AND (
                EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = s.id)
                OR (
                  NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                  AND (
                    NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                    OR EXISTS (
                      SELECT 1 FROM activity_classes ac
                      JOIN classes c ON c.id = ac.class_id AND c.active = 1
                      JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
                      WHERE ac.activity_id = a.id
                    )
                  )
                )
              )
            ORDER BY a.created_at DESC LIMIT ? OFFSET ?
          `).bind(session.user_id, now, limit, offset).all();
          rows.pagination = paginationMeta((rows.results || []).length + (page > 1 ? offset : 0), page, limit);
        }
        return json({ activities: rows.results || [], pagination: rows.pagination || paginationMeta((rows.results || []).length, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/activities" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Activity name is required" }, 400, cors);
        if (name.length > 120) return json({ error: "Activity name is too long" }, 400, cors);
        const kind = ["homework", "exam", "poll", "survey"].includes(body.kind) ? body.kind : "homework";
        const status = ["draft", "published", "scheduled", "archived"].includes(body.status) ? body.status : "draft";
        const startsAt = String(body.startsAt || "").trim() || null;
        const dueAt = String(body.dueAt || "").trim() || null;
        const maxAttempts = body.maxAttempts === undefined ? 1 : Number(body.maxAttempts);
        const totalPoints = body.totalPoints === undefined ? 100 : Number(body.totalPoints);
        const passingMarks = body.passingMarks === undefined ? 0 : Number(body.passingMarks);
        const durationMinutes = body.durationMinutes === undefined ? 0 : Number(body.durationMinutes);
        if (!Number.isInteger(passingMarks) || passingMarks < 0 || passingMarks > totalPoints) {
          return json({ error: "Passing marks must be between 0 and total points" }, 400, cors);
        }
        if (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440) {
          return json({ error: "Duration must be between 0 and 1440 minutes" }, 400, cors);
        }
        if (body.showGrades !== undefined && typeof body.showGrades !== "boolean") {
          return json({ error: "showGrades must be a boolean" }, 400, cors);
        }
        if (body.showAnswers !== undefined && typeof body.showAnswers !== "boolean") {
          return json({ error: "showAnswers must be a boolean" }, 400, cors);
        }
        if ((startsAt && !Number.isFinite(Date.parse(startsAt))) || (dueAt && !Number.isFinite(Date.parse(dueAt)))) {
          return json({ error: "Start and due dates must be valid date-time values" }, 400, cors);
        }
        if (status === "scheduled" && !startsAt) return json({ error: "A scheduled activity needs a start date" }, 400, cors);
        if (startsAt && dueAt && Date.parse(dueAt) <= Date.parse(startsAt)) {
          return json({ error: "Due date must be later than the start date" }, 400, cors);
        }
        if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
          return json({ error: "Attempts must be between 1 and 20" }, 400, cors);
        }
        if (!Number.isInteger(totalPoints) || totalPoints < 1 || totalPoints > 10000) {
          return json({ error: "Total points must be between 1 and 10000" }, 400, cors);
        }
        const lessonId = body.lessonId ? String(body.lessonId) : null;
        if (lessonId) {
          const lesson = await env.DB.prepare("SELECT id FROM lessons WHERE id = ? AND teacher_id = ?")
            .bind(lessonId, session.user_id).first();
          if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
        }
        if (body.classIds !== undefined && (!Array.isArray(body.classIds) || body.classIds.some((classId) => typeof classId !== "string"))) {
          return json({ error: "classIds must be an array of class ids" }, 400, cors);
        }
        const classIds = Array.isArray(body.classIds)
          ? [...new Set(body.classIds.filter((classId) => typeof classId === "string"))]
          : [];
        if (classIds.length) {
          const placeholders = classIds.map(() => "?").join(", ");
          const ownedClasses = await env.DB.prepare(
            `SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ? AND id IN (${placeholders})`,
          ).bind(session.user_id, ...classIds).first();
          if (Number(ownedClasses?.count || 0) !== classIds.length) return json({ error: "One or more classes were not found" }, 404, cors);
        }
        if (body.studentIds !== undefined && (!Array.isArray(body.studentIds) || body.studentIds.some((studentId) => typeof studentId !== "string"))) {
          return json({ error: "studentIds must be an array of student ids" }, 400, cors);
        }
        const studentIds = Array.isArray(body.studentIds)
          ? [...new Set(body.studentIds.filter((studentId) => typeof studentId === "string" && studentId))]
          : [];
        if (studentIds.length) {
          const placeholders = studentIds.map(() => "?").join(", ");
          const ownedStudents = await env.DB.prepare(
            `SELECT COUNT(*) AS count FROM students WHERE teacher_id = ? AND id IN (${placeholders})`,
          ).bind(session.user_id, ...studentIds).first();
          if (Number(ownedStudents?.count || 0) !== studentIds.length) return json({ error: "One or more students were not found" }, 404, cors);
        }
        const id = randomId("activity-");
        const statements = [env.DB.prepare(`
          INSERT INTO activities (
            id, teacher_id, lesson_id, name, kind, description, status, starts_at, due_at,
            max_attempts, total_points, allow_late, show_grades, show_answers,
            require_approval, allow_resubmission, passing_marks, duration_minutes,
            grading_policy, randomize_questions, randomize_options, allow_navigation,
            allow_answer_change, show_progress, allow_early_submit, show_score,
            show_correct_answers, show_feedback, show_model_answers, subject, cover_url
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          session.user_id,
          lessonId,
          name,
          kind,
          String(body.description || "").trim() || null,
          status,
          startsAt,
          dueAt,
          maxAttempts,
          totalPoints,
          body.allowLate ? 1 : 0,
          body.showGrades === true ? 1 : 0,
          body.showAnswers === true ? 1 : 0,
          body.requireApproval === false ? 0 : 1,
          body.allowResubmission === false ? 0 : 1,
          passingMarks,
          durationMinutes,
          ["highest", "latest", "first", "selected"].includes(body.gradingPolicy) ? body.gradingPolicy : "highest",
          body.randomizeQuestions === true ? 1 : 0,
          body.randomizeOptions === true ? 1 : 0,
          body.allowNavigation === false ? 0 : 1,
          body.allowAnswerChange === false ? 0 : 1,
          body.showProgress === false ? 0 : 1,
          body.allowEarlySubmit === false ? 0 : 1,
          body.showScore === false ? 0 : 1,
          body.showCorrectAnswers === true ? 1 : 0,
          body.showFeedback === false ? 0 : 1,
          body.showModelAnswers === true ? 1 : 0,
          String(body.subject || "").trim().slice(0, 120) || null,
          typeof body.coverUrl === "string" ? body.coverUrl.trim().slice(0, 2048) || null : null,
        )];
        for (const classId of classIds) {
          statements.push(env.DB.prepare(
            "INSERT INTO activity_classes (activity_id, class_id) VALUES (?, ?)",
          ).bind(id, classId));
        }
        for (const studentId of studentIds) {
          statements.push(env.DB.prepare(
            "INSERT INTO activity_students (activity_id, student_id) VALUES (?, ?)",
          ).bind(id, studentId));
        }
        await env.DB.batch(statements);
        return json({ ok: true, activity: { id, name, kind, status } }, 201, cors);
      }

      if (url.pathname.startsWith("/api/activities/") && request.method === "PATCH") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const activityId = decodeURIComponent(url.pathname.slice("/api/activities/".length));
        const current = await env.DB.prepare(
          "SELECT id, lesson_id, starts_at, due_at FROM activities WHERE id = ? AND teacher_id = ?",
        ).bind(activityId, session.user_id).first();
        if (!current) return json({ error: "Activity not found" }, 404, cors);
        const body = await readJson(request);
        const fields = [];
        const values = [];
        const addField = (column, value) => {
          fields.push(`${column} = ?`);
          values.push(value);
        };
        if (body.name !== undefined) {
          const name = String(body.name).trim();
          if (!name || name.length > 120) return json({ error: "Activity name must contain 1 to 120 characters" }, 400, cors);
          addField("name", name);
        }
        if (body.description !== undefined) addField("description", String(body.description).trim() || null);
        if (body.status !== undefined) {
          if (!["draft", "published", "scheduled", "archived"].includes(body.status)) {
            return json({ error: "Invalid activity status" }, 400, cors);
          }
          addField("status", body.status);
        }
        if (body.lessonId !== undefined) {
          const lessonId = String(body.lessonId || "").trim() || null;
          if (lessonId) {
            const lesson = await env.DB.prepare("SELECT id FROM lessons WHERE id = ? AND teacher_id = ?")
              .bind(lessonId, session.user_id).first();
            if (!lesson) return json({ error: "Lesson not found" }, 404, cors);
          }
          addField("lesson_id", lessonId);
        }
        if (body.startsAt !== undefined) {
          const startsAt = String(body.startsAt || "").trim() || null;
          if (startsAt && !Number.isFinite(Date.parse(startsAt))) return json({ error: "Invalid start date" }, 400, cors);
          addField("starts_at", startsAt);
        }
        if (body.dueAt !== undefined) {
          const dueAt = String(body.dueAt || "").trim() || null;
          if (dueAt && !Number.isFinite(Date.parse(dueAt))) return json({ error: "Invalid due date" }, 400, cors);
          addField("due_at", dueAt);
        }
        if (body.maxAttempts !== undefined) {
          const maxAttempts = Number(body.maxAttempts);
          if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) return json({ error: "Attempts must be between 1 and 20" }, 400, cors);
          addField("max_attempts", maxAttempts);
        }
        if (body.totalPoints !== undefined) {
          const totalPoints = Number(body.totalPoints);
          if (!Number.isInteger(totalPoints) || totalPoints < 1 || totalPoints > 10000) return json({ error: "Total points must be between 1 and 10000" }, 400, cors);
          addField("total_points", totalPoints);
        }
        if (body.allowLate !== undefined) addField("allow_late", body.allowLate ? 1 : 0);
        if (body.showGrades !== undefined) {
          if (typeof body.showGrades !== "boolean") return json({ error: "showGrades must be a boolean" }, 400, cors);
          addField("show_grades", body.showGrades ? 1 : 0);
        }
        if (body.showAnswers !== undefined) {
          if (typeof body.showAnswers !== "boolean") return json({ error: "showAnswers must be a boolean" }, 400, cors);
          addField("show_answers", body.showAnswers ? 1 : 0);
        }
        if (body.requireApproval !== undefined) {
          if (typeof body.requireApproval !== "boolean") return json({ error: "requireApproval must be a boolean" }, 400, cors);
          addField("require_approval", body.requireApproval ? 1 : 0);
        }
        if (body.allowResubmission !== undefined) {
          if (typeof body.allowResubmission !== "boolean") return json({ error: "allowResubmission must be a boolean" }, 400, cors);
          addField("allow_resubmission", body.allowResubmission ? 1 : 0);
        }
        const examBooleanFields = {
          randomizeQuestions: "randomize_questions",
          randomizeOptions: "randomize_options",
          allowNavigation: "allow_navigation",
          allowAnswerChange: "allow_answer_change",
          showProgress: "show_progress",
          allowEarlySubmit: "allow_early_submit",
          showScore: "show_score",
          showCorrectAnswers: "show_correct_answers",
          showFeedback: "show_feedback",
          showModelAnswers: "show_model_answers",
        };
        for (const [bodyKey, column] of Object.entries(examBooleanFields)) {
          if (body[bodyKey] !== undefined) {
            if (typeof body[bodyKey] !== "boolean") return json({ error: `${bodyKey} must be a boolean` }, 400, cors);
            addField(column, body[bodyKey] ? 1 : 0);
          }
        }
        if (body.passingMarks !== undefined) {
          const passingMarks = Number(body.passingMarks);
          if (!Number.isInteger(passingMarks) || passingMarks < 0) return json({ error: "Invalid passing marks" }, 400, cors);
          addField("passing_marks", passingMarks);
        }
        if (body.durationMinutes !== undefined) {
          const durationMinutes = Number(body.durationMinutes);
          if (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440) return json({ error: "Invalid exam duration" }, 400, cors);
          addField("duration_minutes", durationMinutes);
        }
        if (body.gradingPolicy !== undefined) {
          if (!["highest", "latest", "first", "selected"].includes(body.gradingPolicy)) return json({ error: "Invalid grading policy" }, 400, cors);
          addField("grading_policy", body.gradingPolicy);
        }
        if (body.subject !== undefined) addField("subject", String(body.subject || "").trim().slice(0, 120) || null);
        const startsAt = body.startsAt === undefined ? current.starts_at : String(body.startsAt || "").trim() || null;
        const dueAt = body.dueAt === undefined ? current.due_at : String(body.dueAt || "").trim() || null;
        const status = body.status === undefined ? null : body.status;
        if (status === "scheduled" && !startsAt) return json({ error: "A scheduled activity needs a start date" }, 400, cors);
        if (startsAt && dueAt && Date.parse(dueAt) <= Date.parse(startsAt)) {
          return json({ error: "Due date must be later than the start date" }, 400, cors);
        }
        const statements = [];
        if (fields.length) {
          fields.push("updated_at = ?");
          values.push(new Date().toISOString(), activityId, session.user_id);
          statements.push(env.DB.prepare(
            `UPDATE activities SET ${fields.join(", ")} WHERE id = ? AND teacher_id = ?`,
          ).bind(...values));
        }
        if (body.classIds !== undefined) {
          if (!Array.isArray(body.classIds) || body.classIds.some((id) => typeof id !== "string")) {
            return json({ error: "classIds must be an array of class ids" }, 400, cors);
          }
          const classIds = [...new Set(body.classIds)];
          if (classIds.length) {
            const placeholders = classIds.map(() => "?").join(", ");
            const owned = await env.DB.prepare(
              `SELECT COUNT(*) AS count FROM classes WHERE teacher_id = ? AND id IN (${placeholders})`,
            ).bind(session.user_id, ...classIds).first();
            if (Number(owned?.count || 0) !== classIds.length) return json({ error: "One or more classes were not found" }, 404, cors);
          }
          statements.push(env.DB.prepare("DELETE FROM activity_classes WHERE activity_id = ?").bind(activityId));
          for (const classId of classIds) {
            statements.push(env.DB.prepare(
              "INSERT INTO activity_classes (activity_id, class_id) VALUES (?, ?)",
            ).bind(activityId, classId));
          }
        }
        if (body.studentIds !== undefined) {
          if (!Array.isArray(body.studentIds) || body.studentIds.some((id) => typeof id !== "string")) {
            return json({ error: "studentIds must be an array of student ids" }, 400, cors);
          }
          const studentIds = [...new Set(body.studentIds)];
          if (studentIds.length) {
            const placeholders = studentIds.map(() => "?").join(", ");
            const owned = await env.DB.prepare(
              `SELECT COUNT(*) AS count FROM students WHERE teacher_id = ? AND id IN (${placeholders})`,
            ).bind(session.user_id, ...studentIds).first();
            if (Number(owned?.count || 0) !== studentIds.length) return json({ error: "One or more students were not found" }, 404, cors);
          }
          statements.push(env.DB.prepare("DELETE FROM activity_students WHERE activity_id = ?").bind(activityId));
          for (const studentId of studentIds) {
            statements.push(env.DB.prepare(
              "INSERT INTO activity_students (activity_id, student_id) VALUES (?, ?)",
            ).bind(activityId, studentId));
          }
        }
        if (!statements.length) return json({ error: "No activity changes were supplied" }, 400, cors);
        await env.DB.batch(statements);
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname.startsWith("/api/activities/") && request.method === "DELETE") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const activityId = decodeURIComponent(url.pathname.slice("/api/activities/".length));
        const owned = await env.DB.prepare(
          "SELECT id FROM activities WHERE id = ? AND teacher_id = ?",
        ).bind(activityId, session.user_id).first();
        if (!owned) return json({ error: "Activity not found" }, 404, cors);
        await env.DB.prepare("DELETE FROM activities WHERE id = ? AND teacher_id = ?")
          .bind(activityId, session.user_id).run();
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname === "/api/questions" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const bankId = String(url.searchParams.get("bankId") || "");
        const status = String(url.searchParams.get("status") || "");
        const difficulty = String(url.searchParams.get("difficulty") || "");
        const type = String(url.searchParams.get("type") || "");
        const search = String(url.searchParams.get("search") || "").trim().toLocaleLowerCase();
        const where = [
          "(q.owner_id = ? OR q.bank_id IN (SELECT id FROM question_banks WHERE visibility = 'central') OR q.bank_id IN (SELECT bank_id FROM question_bank_collaborators WHERE teacher_id = ?))",
        ];
        const binds = [session.user_id, session.user_id];
        if (bankId) { where.push("q.bank_id = ?"); binds.push(bankId); }
        if (["draft", "active", "archived", "needs_review"].includes(status)) { where.push("q.status = ?"); binds.push(status); }
        if (["easy", "medium", "hard"].includes(difficulty)) { where.push("q.difficulty = ?"); binds.push(difficulty); }
        if (type) { where.push("q.type = ?"); binds.push(type); }
        if (search) { where.push("(LOWER(q.prompt) LIKE ? OR LOWER(COALESCE(q.code, '')) LIKE ? OR LOWER(COALESCE(q.keywords, '')) LIKE ?)"); binds.push(`%${search}%`, `%${search}%`, `%${search}%`); }
        const { page, limit, offset } = parsePagination(url);
        const count = await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM questions q WHERE ${where.join(" AND ")}`,
        ).bind(...binds).first();
        const rows = await env.DB.prepare(`
          SELECT q.id, q.code, q.bank_id, q.prompt, q.type, q.points, q.difficulty, q.category,
                 q.skill, q.status, q.review_status, q.version, q.keywords, q.subject, q.stage,
                 q.level, q.language, q.usage_count, q.ai_generated, q.created_at, q.updated_at
          FROM questions q
          WHERE ${where.join(" AND ")}
          ORDER BY q.updated_at DESC, q.created_at DESC
          LIMIT ? OFFSET ?
        `).bind(...binds, limit, offset).all();
        return json({
          questions: rows.results || [],
          pagination: paginationMeta(count?.count, page, limit),
        }, 200, cors);
      }

      if (url.pathname === "/api/questions" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const prompt = String(body.prompt || "").trim();
        const code = String(body.code || "").trim();
        if (!prompt || prompt.length > 5000 || !code || code.length > 80) return json({ error: "Question code and prompt are required and within length limits" }, 400, cors);
        if (body.activityId) {
          const owned = await env.DB.prepare("SELECT id FROM activities WHERE id = ? AND teacher_id = ?")
            .bind(String(body.activityId), session.user_id).first();
          if (!owned) return json({ error: "Activity not found" }, 404, cors);
        }
        if (body.lessonId) {
          const owned = await env.DB.prepare("SELECT id FROM lessons WHERE id = ? AND teacher_id = ?")
            .bind(String(body.lessonId), session.user_id).first();
          if (!owned) return json({ error: "Lesson not found" }, 404, cors);
        }
        let bankId = null;
        if (body.bankId) {
          bankId = String(body.bankId);
          const accessibleBank = await env.DB.prepare(`
            SELECT id FROM question_banks
            WHERE id = ? AND is_active = 1
              AND (owner_id = ? OR visibility = 'shared' OR visibility = 'central')
          `).bind(bankId, session.user_id).first();
          if (!accessibleBank) return json({ error: "Question bank not found or inaccessible" }, 404, cors);
        }
        const type = [
          "multiple_choice", "true_false", "short_answer", "long_answer",
          "fill_blank", "matching", "ordering", "translation",
          "written", "image", "file", "audio",
        ].includes(body.type)
          ? body.type
          : "written";
        const points = body.points === undefined ? 1 : Number(body.points);
        if (!Number.isInteger(points) || points < 1 || points > 1000) return json({ error: "Question points must be between 1 and 1000" }, 400, cors);
        const options = body.options === undefined ? [] : body.options;
        if (!Array.isArray(options) || options.some((option) => !option || typeof option.text !== "string" || !option.text.trim() || option.text.length > 500)) {
          return json({ error: "Question options must contain non-empty text up to 500 characters" }, 400, cors);
        }
        if (["multiple_choice", "true_false"].includes(type)
          && (options.length < 2 || options.filter((option) => option.isCorrect === true).length < 1)) {
          return json({ error: "Objective questions need at least two options and at least one correct answer" }, 400, cors);
        }
        let mediaUrl = null;
        if (typeof body.mediaUrl === "string" && body.mediaUrl.trim()) {
          try {
            const mediaUrlParsed = new URL(body.mediaUrl.trim());
            if (!["http:", "https:"].includes(mediaUrlParsed.protocol)) throw new Error();
            mediaUrl = mediaUrlParsed.toString();
          } catch {
            return json({ error: "Question mediaUrl must be a valid HTTP or HTTPS URL" }, 400, cors);
          }
        }
        const id = randomId("question-");
        const statements = [env.DB.prepare(`
          INSERT INTO questions (
            id, teacher_id, code, activity_id, lesson_id, bank_id, prompt, type, points,
            correct_answer, explanation, alternatives, source_references, media_url, sort_order,
            allow_multiple, shuffle_options, difficulty, wrong_explanation, time_limit_seconds,
            category, skill, question_data, partial_credit
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id,
          session.user_id,
          code,
          body.activityId ? String(body.activityId) : null,
          body.lessonId ? String(body.lessonId) : null,
          bankId,
          prompt,
          type,
          points,
          typeof body.correctAnswer === "string" ? body.correctAnswer : null,
          typeof body.explanation === "string" ? body.explanation : null,
          typeof body.alternatives === "string" ? body.alternatives : null,
          typeof body.references === "string" ? body.references : null,
          mediaUrl,
          Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
          body.allowMultiple === true ? 1 : 0,
          body.shuffleOptions === true ? 1 : 0,
          ["easy", "medium", "hard"].includes(body.difficulty) ? body.difficulty : "medium",
          typeof body.wrongExplanation === "string" ? body.wrongExplanation : null,
          Number.isInteger(body.timeLimitSeconds) ? Math.max(0, Math.min(7200, body.timeLimitSeconds)) : 0,
          typeof body.category === "string" ? body.category.trim().slice(0, 120) : null,
          typeof body.skill === "string" ? body.skill.trim().slice(0, 120) : null,
          typeof body.questionData === "object" ? JSON.stringify(body.questionData).slice(0, 20000) : null,
          body.partialCredit === true ? 1 : 0,
        )];
        options.forEach((option, index) => {
          statements.push(env.DB.prepare(`
            INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
            VALUES (?, ?, ?, ?, ?)
          `).bind(
            randomId("option-"),
            id,
            String(option.text).trim(),
            option.isCorrect === true ? 1 : 0,
            Number.isInteger(option.sortOrder) ? option.sortOrder : index,
          ));
        });
        try {
          await env.DB.batch(statements);
        } catch (error) {
          if (String(error.message).includes("UNIQUE")) return json({ error: "Question code already exists" }, 409, cors);
          throw error;
        }
        return json({ ok: true, question: { id, code, prompt, type } }, 201, cors);
      }

      if (/^\/api\/questions\/[^/]+$/.test(url.pathname) && ["PATCH", "DELETE"].includes(request.method)) {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const questionId = decodeURIComponent(url.pathname.slice("/api/questions/".length));
        const owned = await env.DB.prepare(
          "SELECT * FROM questions WHERE id = ? AND teacher_id = ?",
        ).bind(questionId, session.user_id).first();
        if (!owned) return json({ error: "Question not found or not owned" }, 404, cors);
        if (request.method === "DELETE") {
          await env.DB.prepare(
            "UPDATE questions SET status = 'archived', updated_at = ? WHERE id = ?",
          ).bind(new Date().toISOString(), questionId).run();
          return json({ ok: true, archived: true }, 200, cors);
        }
        const body = await readJson(request);
        const fields = [];
        const values = [];
        const addField = (column, value) => { fields.push(`${column} = ?`); values.push(value); };
        if (body.prompt !== undefined) {
          const prompt = String(body.prompt || "").trim();
          if (!prompt || prompt.length > 5000) return json({ error: "Invalid question prompt" }, 400, cors);
          addField("prompt", prompt);
        }
        if (body.category !== undefined) addField("category", String(body.category || "").trim().slice(0, 120) || null);
        if (body.skill !== undefined) addField("skill", String(body.skill || "").trim().slice(0, 120) || null);
        if (body.subject !== undefined) addField("subject", String(body.subject || "").trim().slice(0, 120) || null);
        if (body.stage !== undefined) addField("stage", String(body.stage || "").trim().slice(0, 120) || null);
        if (body.level !== undefined) addField("level", String(body.level || "").trim().slice(0, 120) || null);
        if (body.keywords !== undefined) addField("keywords", String(body.keywords || "").trim().slice(0, 1000) || null);
        if (["easy", "medium", "hard"].includes(body.difficulty)) addField("difficulty", body.difficulty);
        if (["draft", "active", "archived", "needs_review"].includes(body.status)) addField("status", body.status);
        if (["draft", "pending", "approved", "rejected"].includes(body.reviewStatus)) addField("review_status", body.reviewStatus);
        if (body.explanation !== undefined) addField("explanation", String(body.explanation || "").slice(0, 5000) || null);
        if (body.wrongExplanation !== undefined) addField("wrong_explanation", String(body.wrongExplanation || "").slice(0, 5000) || null);
        if (body.reviewNote !== undefined) addField("review_note", String(body.reviewNote || "").slice(0, 5000) || null);
        if (body.lessonId !== undefined) addField("lesson_id", String(body.lessonId || "").trim() || null);
        if (!fields.length) return json({ error: "No question changes supplied" }, 400, cors);
        const newVersion = Number(owned.version || 1) + 1;
        fields.push("version = ?", "updated_at = ?");
        values.push(newVersion, new Date().toISOString(), questionId);
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO question_versions (id, question_id, version, teacher_id, snapshot_json, change_note)
            VALUES (?, ?, ?, ?, ?, ?)
          `).bind(randomId("question-version-"), questionId, newVersion, session.user_id, JSON.stringify(owned), String(body.changeNote || "").slice(0, 1000) || null),
          env.DB.prepare(`UPDATE questions SET ${fields.join(", ")} WHERE id = ?`).bind(...values),
        ]);
        return json({ ok: true, version: newVersion }, 200, cors);
      }

      if (url.pathname === "/api/writing-questions" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url, 100);
        let rows;
        let count;
        if (session.role === "teacher") {
          rows = await env.DB.prepare(`
            SELECT q.*,
                   (SELECT COUNT(*) FROM writing_submissions ws WHERE ws.question_id = q.id) AS response_count
            FROM writing_questions q
            WHERE q.teacher_id = ? AND q.is_active = 1
            ORDER BY q.updated_at DESC LIMIT ? OFFSET ?
          `).bind(session.user_id, limit, offset).all();
          count = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM writing_questions WHERE teacher_id = ? AND is_active = 1",
          ).bind(session.user_id).first();
          return json({
            questions: (rows.results || []).map((row) => serializeWritingQuestion(row, true)),
            pagination: paginationMeta(count?.count, page, limit),
          }, 200, cors);
        }
        rows = await env.DB.prepare(`
          SELECT q.id, q.local_question_id, q.lesson_id, q.page_id, q.lesson_name, q.page_title,
                 q.prompt, q.instructions, q.response_type, q.min_words, q.max_words,
                 q.rubric_json, q.required_elements_json, q.max_attempts,
                 q.allow_resubmission, q.allow_edit_after_submit, q.is_published, q.is_active,
                 (SELECT COUNT(*) FROM writing_submissions ws
                  WHERE ws.question_id = q.id AND ws.student_id = ?) AS attempt_count,
                 latest.id AS latest_submission_id,
                 latest.attempt_number AS latest_attempt_number,
                 latest.status AS latest_status,
                 latest.score AS latest_score,
                 latest.feedback AS latest_feedback,
                 latest.response_text AS latest_response_text,
                 latest.word_count AS latest_word_count,
                 latest.submitted_at AS latest_submitted_at,
                 latest.graded_at AS latest_graded_at
          FROM writing_questions q
          JOIN teachers t ON t.id = q.teacher_id AND t.active = 1
          LEFT JOIN writing_submissions latest
            ON latest.id = (
              SELECT ws.id FROM writing_submissions ws
              WHERE ws.question_id = q.id AND ws.student_id = ?
              ORDER BY ws.attempt_number DESC LIMIT 1
            )
          WHERE q.teacher_id = ? AND q.is_active = 1 AND q.is_published = 1
          ORDER BY q.updated_at DESC LIMIT ? OFFSET ?
        `).bind(session.user_id, session.user_id, session.teacher_id, limit, offset).all();
        count = await env.DB.prepare(`
          SELECT COUNT(*) AS count FROM writing_questions q
          JOIN teachers t ON t.id = q.teacher_id AND t.active = 1
          WHERE q.teacher_id = ? AND q.is_active = 1 AND q.is_published = 1
        `).bind(session.teacher_id).first();
        return json({
          questions: (rows.results || []).map((row) => serializeWritingQuestion(row)),
          pagination: paginationMeta(count?.count, page, limit),
        }, 200, cors);
      }

      if (url.pathname === "/api/writing-questions" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const localQuestionId = String(body.localQuestionId || "").trim();
        const lessonId = String(body.lessonId || "").trim();
        const pageId = String(body.pageId || "").trim();
        const lessonName = String(body.lessonName || "").trim();
        const pageTitle = String(body.pageTitle || "").trim();
        const prompt = String(body.prompt || "").trim();
        const instructions = String(body.instructions || "").trim();
        const modelAnswer = String(body.modelAnswer || "").trim();
        const responseType = String(body.responseType || "");
        const minWords = Number(body.minWords);
        const maxWords = Number(body.maxWords);
        const maxAttempts = Number(body.maxAttempts);
        if (!localQuestionId || localQuestionId.length > 180
          || !lessonId || lessonId.length > 180 || !pageId || pageId.length > 180
          || !lessonName || lessonName.length > 200 || pageTitle.length > 200
          || !prompt || prompt.length > 2000 || instructions.length > 10000
          || modelAnswer.length > 20000
          || !["short", "long", "paragraph", "essay", "code"].includes(responseType)
          || !Number.isInteger(minWords) || minWords < 0 || minWords > 10000
          || !Number.isInteger(maxWords) || maxWords < 1 || maxWords > 20000 || maxWords < minWords
          || !Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
          return json({ error: "Writing question fields are invalid or exceed their allowed limits" }, 400, cors);
        }
        const normalizeWritingItems = (value, label) => {
          if (value === undefined) return { items: [] };
          if (!Array.isArray(value) || value.length > 30
            || value.some((item) => typeof item !== "string" || item.trim().length > 250)) {
            return { error: `${label} must contain up to 30 text items of at most 250 characters` };
          }
          const seen = new Set();
          const items = value.flatMap((item) => {
            const text = item.trim();
            const normalized = text.normalize("NFKC").toLocaleLowerCase();
            if (!text || seen.has(normalized)) return [];
            seen.add(normalized);
            return [text];
          });
          return { items };
        };
        const rubric = normalizeWritingItems(body.rubric, "rubric");
        const requiredElements = normalizeWritingItems(body.requiredElements, "requiredElements");
        if (rubric.error || requiredElements.error) {
          return json({ error: rubric.error || requiredElements.error }, 400, cors);
        }
        if (typeof body.allowResubmission !== "boolean"
          || typeof body.allowEditAfterSubmit !== "boolean"
          || typeof body.published !== "boolean") {
          return json({ error: "allowResubmission, allowEditAfterSubmit and published must be booleans" }, 400, cors);
        }
        const now = new Date().toISOString();
        await env.DB.prepare(`
          INSERT INTO writing_questions (
            id, teacher_id, local_question_id, lesson_id, page_id, lesson_name, page_title,
            prompt, instructions, response_type, min_words, max_words, model_answer,
            rubric_json, required_elements_json, max_attempts, allow_resubmission,
            allow_edit_after_submit, is_published, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
          ON CONFLICT(teacher_id, local_question_id) DO UPDATE SET
            lesson_id = excluded.lesson_id,
            page_id = excluded.page_id,
            lesson_name = excluded.lesson_name,
            page_title = excluded.page_title,
            prompt = excluded.prompt,
            instructions = excluded.instructions,
            response_type = excluded.response_type,
            min_words = excluded.min_words,
            max_words = excluded.max_words,
            model_answer = excluded.model_answer,
            rubric_json = excluded.rubric_json,
            required_elements_json = excluded.required_elements_json,
            max_attempts = excluded.max_attempts,
            allow_resubmission = excluded.allow_resubmission,
            allow_edit_after_submit = excluded.allow_edit_after_submit,
            is_published = excluded.is_published,
            is_active = 1,
            updated_at = excluded.updated_at
        `).bind(
          randomId("writing-question-"), session.user_id, localQuestionId, lessonId, pageId,
          lessonName, pageTitle || null, prompt, instructions, responseType, minWords, maxWords,
          modelAnswer, JSON.stringify(rubric.items), JSON.stringify(requiredElements.items),
          maxAttempts, body.allowResubmission ? 1 : 0, body.allowEditAfterSubmit ? 1 : 0,
          body.published ? 1 : 0, now, now,
        ).run();
        const row = await env.DB.prepare(
          "SELECT * FROM writing_questions WHERE teacher_id = ? AND local_question_id = ?",
        ).bind(session.user_id, localQuestionId).first();
        return json({ question: serializeWritingQuestion(row, true) }, 200, cors);
      }

      const writingQuestionRoute = url.pathname.match(/^\/api\/writing-questions\/([^/]+)(?:\/(submissions))?$/);
      if (writingQuestionRoute) {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const questionId = decodeURIComponent(writingQuestionRoute[1]);
        const isSubmissionsRoute = writingQuestionRoute[2] === "submissions";
        if (isSubmissionsRoute && request.method === "GET") {
          if (session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
          const question = await env.DB.prepare(
            "SELECT id FROM writing_questions WHERE id = ? AND teacher_id = ?",
          ).bind(questionId, session.user_id).first();
          if (!question) return json({ error: "Writing question not found" }, 404, cors);
          const { page, limit, offset } = parsePagination(url, 100);
          const rows = await env.DB.prepare(`
            SELECT ws.id, ws.student_id, st.name AS student_name, ws.attempt_number,
                   ws.response_text, ws.word_count, ws.status, ws.score, ws.feedback,
                   ws.submitted_at, ws.graded_at
            FROM writing_submissions ws
            JOIN students st ON st.id = ws.student_id
            WHERE ws.question_id = ?
            ORDER BY ws.submitted_at DESC LIMIT ? OFFSET ?
          `).bind(questionId, limit, offset).all();
          const count = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM writing_submissions WHERE question_id = ?",
          ).bind(questionId).first();
          return json({
            submissions: rows.results || [],
            pagination: paginationMeta(count?.count, page, limit),
          }, 200, cors);
        }
        if (isSubmissionsRoute) {
          if (request.method !== "POST" || session.role !== "student") {
            return json({ error: "Student authentication required" }, 403, cors);
          }
          const question = await env.DB.prepare(`
            SELECT id, teacher_id, max_attempts, min_words, max_words,
                   allow_resubmission, allow_edit_after_submit
            FROM writing_questions
            WHERE id = ? AND teacher_id = ? AND is_active = 1 AND is_published = 1
          `).bind(questionId, session.teacher_id).first();
          if (!question) return json({ error: "Writing question not found" }, 404, cors);
          const body = await readJson(request);
          const responseText = typeof body.response === "string" ? body.response.trim() : "";
          const clientSubmissionId = String(body.clientSubmissionId || "").trim();
          if (!responseText || responseText.length > 20000) {
            return json({ error: "Response must contain 1 to 20000 characters" }, 400, cors);
          }
          if (!clientSubmissionId || clientSubmissionId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(clientSubmissionId)) {
            return json({ error: "A valid clientSubmissionId is required" }, 400, cors);
          }
          const wordCount = countWritingWords(responseText);
          if (wordCount < question.min_words || wordCount > question.max_words) {
            return json({
              error: `Response must contain between ${question.min_words} and ${question.max_words} words`,
            }, 400, cors);
          }
          const replay = await env.DB.prepare(`
            SELECT id, attempt_number, status FROM writing_submissions
            WHERE question_id = ? AND student_id = ? AND client_submission_id = ?
          `).bind(questionId, session.user_id, clientSubmissionId).first();
          if (replay) {
            return json({
              ok: true,
              idempotentReplay: true,
              submissionId: replay.id,
              attemptNumber: Number(replay.attempt_number),
              status: replay.status,
            }, 200, cors);
          }
          const latest = await env.DB.prepare(`
            SELECT id, attempt_number, status FROM writing_submissions
            WHERE question_id = ? AND student_id = ?
            ORDER BY attempt_number DESC LIMIT 1
          `).bind(questionId, session.user_id).first();
          const timestamp = new Date().toISOString();
          const mode = body.mode === "edit" ? "edit" : "new";
          if (mode === "edit") {
            if (!question.allow_edit_after_submit || !latest || latest.status !== "submitted") {
              return json({ error: "This response can no longer be edited" }, 409, cors);
            }
            await env.DB.prepare(`
              UPDATE writing_submissions
              SET response_text = ?, word_count = ?, client_submission_id = ?,
                  submitted_at = ?, updated_at = ?
              WHERE id = ? AND student_id = ? AND status = 'submitted'
            `).bind(
              responseText, wordCount, clientSubmissionId, timestamp, timestamp,
              latest.id, session.user_id,
            ).run();
            return json({
              ok: true,
              submissionId: latest.id,
              attemptNumber: Number(latest.attempt_number),
              status: "submitted",
              edited: true,
            }, 200, cors);
          }
          const total = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM writing_submissions WHERE question_id = ? AND student_id = ?",
          ).bind(questionId, session.user_id).first();
          const attemptsUsed = Number(total?.count || 0);
          if (attemptsUsed >= question.max_attempts || (attemptsUsed > 0 && !question.allow_resubmission)) {
            return json({ error: "No writing submission attempts remain" }, 409, cors);
          }
          const submissionId = randomId("writing-submission-");
          const attemptNumber = attemptsUsed + 1;
          await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO writing_submissions (
                id, question_id, student_id, attempt_number, response_text, word_count,
                status, client_submission_id, submitted_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?)
            `).bind(
              submissionId, questionId, session.user_id, attemptNumber, responseText,
              wordCount, clientSubmissionId, timestamp, timestamp,
            ),
            env.DB.prepare(`
              INSERT INTO notifications (id, recipient_role, recipient_id, text)
              VALUES (?, 'teacher', ?, ?)
            `).bind(randomId("notice-"), question.teacher_id, "وصل تسليم جديد لسؤال كتابي."),
          ]);
          return json({
            ok: true,
            submissionId,
            attemptNumber,
            status: "submitted",
          }, 201, cors);
        }
        if (request.method === "GET") {
          const row = session.role === "teacher"
            ? await env.DB.prepare(`
                SELECT q.*,
                       (SELECT COUNT(*) FROM writing_submissions ws WHERE ws.question_id = q.id) AS response_count
                FROM writing_questions q WHERE q.id = ? AND q.teacher_id = ?
              `).bind(questionId, session.user_id).first()
            : await env.DB.prepare(`
                SELECT q.*, (
                  SELECT COUNT(*) FROM writing_submissions ws
                  WHERE ws.question_id = q.id AND ws.student_id = ?
                ) AS attempt_count
                FROM writing_questions q
                JOIN teachers t ON t.id = q.teacher_id AND t.active = 1
                WHERE q.id = ? AND q.teacher_id = ? AND q.is_active = 1 AND q.is_published = 1
              `).bind(session.user_id, questionId, session.teacher_id).first();
          if (!row) return json({ error: "Writing question not found" }, 404, cors);
          const question = serializeWritingQuestion(row, session.role === "teacher");
          if (session.role === "student") {
            const submissions = await env.DB.prepare(`
              SELECT id, attempt_number, response_text, word_count, status, score, feedback,
                     submitted_at, graded_at
              FROM writing_submissions
              WHERE question_id = ? AND student_id = ?
              ORDER BY attempt_number DESC
            `).bind(questionId, session.user_id).all();
            question.submissions = submissions.results || [];
          }
          return json({ question }, 200, cors);
        }
        if (request.method === "DELETE") {
          if (session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
          const result = await env.DB.prepare(`
            UPDATE writing_questions
            SET is_active = 0, is_published = 0, updated_at = ?
            WHERE id = ? AND teacher_id = ?
          `).bind(new Date().toISOString(), questionId, session.user_id).run();
          if (!Number(result.meta?.changes || 0)) return json({ error: "Writing question not found" }, 404, cors);
          return json({ ok: true }, 200, cors);
        }
        return json({ error: "Method not allowed" }, 405, cors);
      }

      if (url.pathname.startsWith("/api/writing-submissions/") && url.pathname.endsWith("/grade") && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const submissionId = decodeURIComponent(url.pathname.slice("/api/writing-submissions/".length, -"/grade".length));
        const body = await readJson(request);
        const score = Number(body.score);
        const feedback = String(body.feedback || "").trim();
        if (!submissionId || !Number.isFinite(score) || score < 0 || score > 100 || feedback.length > 10000) {
          return json({ error: "Score must be between 0 and 100 and feedback must be at most 10000 characters" }, 400, cors);
        }
        const submission = await env.DB.prepare(`
          SELECT ws.id, ws.student_id, q.teacher_id
          FROM writing_submissions ws
          JOIN writing_questions q ON q.id = ws.question_id
          WHERE ws.id = ? AND q.teacher_id = ?
        `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Writing submission not found" }, 404, cors);
        const timestamp = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare(`
            UPDATE writing_submissions
            SET status = 'graded', score = ?, feedback = ?, graded_at = ?, updated_at = ?
            WHERE id = ?
          `).bind(score, feedback, timestamp, timestamp, submissionId),
          env.DB.prepare(`
            INSERT INTO notifications (id, recipient_role, recipient_id, text)
            VALUES (?, 'student', ?, ?)
          `).bind(randomId("notice-"), submission.student_id, "تم تصحيح إجابتك الكتابية."),
        ]);
        return json({ ok: true }, 200, cors);
      }

      if (url.pathname.startsWith("/api/activities/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const activityId = decodeURIComponent(url.pathname.slice("/api/activities/".length));
        let activity = session.role === "teacher"
          ? await env.DB.prepare("SELECT * FROM activities WHERE id = ? AND teacher_id = ?").bind(activityId, session.user_id).first()
          : await env.DB.prepare(`
              SELECT a.* FROM activities a
              JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
              WHERE a.id = ? AND (
                  a.status = 'published'
                  OR (a.status = 'scheduled' AND a.starts_at IS NOT NULL AND a.starts_at <= ?)
                )
                AND (
                  EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = s.id)
                  OR (
                    NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                    AND (
                      NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                      OR EXISTS (
                        SELECT 1 FROM activity_classes ac
                        JOIN classes c ON c.id = ac.class_id AND c.active = 1
                        JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
                        WHERE ac.activity_id = a.id
                      )
                    )
                  )
                )
            `).bind(session.user_id, activityId, new Date().toISOString()).first();
        if (!activity) return json({ error: "Activity not found" }, 404, cors);
        if (session.role === "teacher") {
          const [classRows, studentRows] = await Promise.all([
            env.DB.prepare("SELECT class_id FROM activity_classes WHERE activity_id = ?").bind(activityId).all(),
            env.DB.prepare("SELECT student_id FROM activity_students WHERE activity_id = ?").bind(activityId).all(),
          ]);
          activity = {
            ...activity,
            classIds: (classRows.results || []).map((row) => row.class_id),
            studentIds: (studentRows.results || []).map((row) => row.student_id),
          };
        }
        const now = Date.now();
        if (session.role === "student"
          && ((activity.starts_at && now < Date.parse(activity.starts_at))
            || (activity.due_at && now > Date.parse(activity.due_at) && !activity.allow_late))) {
          return json({ error: "Activity is not currently available" }, 403, cors);
        }
        const questions = session.role === "teacher"
          ? await env.DB.prepare(`
              SELECT id, code, prompt, type, points, correct_answer, explanation, alternatives,
                     source_references, sort_order, allow_multiple, shuffle_options, difficulty,
                     wrong_explanation, time_limit_seconds
              FROM questions WHERE activity_id = ? ORDER BY sort_order
            `).bind(activityId).all()
          : await env.DB.prepare(`
              SELECT id, code, prompt, type, points, media_url, sort_order,
                     allow_multiple, shuffle_options, difficulty, time_limit_seconds
              FROM questions WHERE activity_id = ? ORDER BY sort_order
            `).bind(activityId).all();
        const safeQuestions = [];
        for (const question of questions.results || []) {
          const options = session.role === "teacher"
            ? await env.DB.prepare(
                "SELECT id, text, is_correct, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order",
              ).bind(question.id).all()
            : await env.DB.prepare(
                "SELECT id, text, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order",
              ).bind(question.id).all();
          safeQuestions.push({ ...question, options: options.results || [] });
        }
        return json({ activity, questions: safeQuestions }, 200, cors);
      }

      if (url.pathname.startsWith("/api/submissions/") && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const submissionId = decodeURIComponent(url.pathname.slice("/api/submissions/".length));
        const submission = session.role === "teacher"
          ? await env.DB.prepare(`
              SELECT s.id, s.activity_id, s.student_id, st.name AS student_name, s.attempt_number,
                     s.status, s.started_at, s.submitted_at, s.ended_at,
                     g.score, g.max_score, g.graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE s.id = ? AND a.teacher_id = ? AND s.status != 'draft'
            `).bind(submissionId, session.user_id).first()
          : await env.DB.prepare(`
              SELECT s.id, s.activity_id, s.student_id, s.attempt_number, s.status,
                     s.started_at, s.submitted_at, s.ended_at,
                     a.show_answers,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.score ELSE NULL END AS score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.max_score ELSE NULL END AS max_score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.graded_at ELSE NULL END AS graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id AND a.teacher_id = st.teacher_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE s.id = ? AND s.student_id = ?
            `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        const answers = await env.DB.prepare(`
          SELECT an.id, an.question_id, an.answer_json, an.selected_option_id, an.text_answer,
                 an.media_url, an.is_correct, an.points_awarded,
                 q.prompt, q.type, q.points, q.correct_answer
          FROM answers an
          JOIN questions q ON q.id = an.question_id
          WHERE an.submission_id = ?
          ORDER BY q.sort_order
        `).bind(submissionId).all();
        const result = (answers.results || []).map((answer) => {
          const visibleAnswer = session.role === "teacher"
            ? answer
            : submission.show_answers
              ? (({ is_correct, points_awarded, ...safe }) => safe)(answer)
            : (({ correct_answer, is_correct, points_awarded, ...safe }) => safe)(answer);
          return visibleAnswer;
        });
        if (session.role === "teacher") {
          for (const answer of result) {
            const options = await env.DB.prepare(
              "SELECT id, text, is_correct FROM question_options WHERE question_id = ? ORDER BY sort_order",
            ).bind(answer.question_id).all();
            answer.options = options.results || [];
          }
        } else {
          for (const answer of result) {
            const options = await env.DB.prepare(
              "SELECT id, text FROM question_options WHERE question_id = ? ORDER BY sort_order",
            ).bind(answer.question_id).all();
            answer.options = options.results || [];
          }
        }
        return json({ submission, answers: result }, 200, cors);
      }

      if (url.pathname === "/api/submissions/draft" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const activityId = String(body.activityId || "");
        const clientSubmissionId = String(body.clientSubmissionId || body.operationId || "").trim();
        if (clientSubmissionId && (clientSubmissionId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(clientSubmissionId))) {
          return json({ error: "clientSubmissionId contains unsupported characters or is too long" }, 400, cors);
        }
        if (!activityId || !Array.isArray(body.answers)
          || body.answers.some((answer) => !answer || typeof answer.questionId !== "string")) {
          return json({ error: "activityId and a valid answers array are required" }, 400, cors);
        }
        const now = new Date();
        const activity = await env.DB.prepare(`
          SELECT a.id, a.kind, a.teacher_id, a.max_attempts, a.starts_at, a.due_at, a.allow_late,
                 a.require_approval, a.allow_resubmission
          FROM activities a
          JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
          WHERE a.id = ? AND (
              a.status = 'published'
              OR (a.status = 'scheduled' AND a.starts_at IS NOT NULL AND a.starts_at <= ?)
            )
            AND (
              EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = s.id)
              OR (
                NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                AND (
                  NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                  OR EXISTS (
                    SELECT 1 FROM activity_classes ac
                    JOIN classes c ON c.id = ac.class_id AND c.active = 1
                    JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
                    WHERE ac.activity_id = a.id
                  )
                )
              )
            )
        `).bind(session.user_id, activityId, now.toISOString()).first();
        if (!activity) return json({ error: "Activity not found" }, 404, cors);
        if ((activity.starts_at && now.getTime() < Date.parse(activity.starts_at))
          || (activity.due_at && now.getTime() > Date.parse(activity.due_at) && !activity.allow_late)) {
          return json({ error: "Activity is not currently available" }, 409, cors);
        }

        const questionResult = await env.DB.prepare(
          "SELECT id, type FROM questions WHERE activity_id = ? ORDER BY sort_order",
        ).bind(activityId).all();
        const questionsById = new Map((questionResult.results || []).map((question) => [question.id, question]));
        const optionResult = await env.DB.prepare(`
          SELECT qo.id, qo.question_id
          FROM question_options qo
          JOIN questions q ON q.id = qo.question_id
          WHERE q.activity_id = ?
        `).bind(activityId).all();
        const optionsById = new Map((optionResult.results || []).map((option) => [option.id, option]));
        const answerMap = new Map();
        for (const answer of body.answers) {
          const question = questionsById.get(answer.questionId);
          if (!question || answerMap.has(answer.questionId)) {
            return json({ error: "An answer references an invalid or duplicate question" }, 400, cors);
          }
          const optionId = typeof answer.optionId === "string" && answer.optionId ? answer.optionId : null;
          if (optionId && optionsById.get(optionId)?.question_id !== answer.questionId) {
            return json({ error: "Selected option does not belong to its question" }, 400, cors);
          }
          const text = typeof answer.text === "string" ? answer.text : "";
          const answerJson = answer.answerJson === undefined ? null : JSON.stringify(answer.answerJson);
          if (text.length > 10000 || (answerJson && answerJson.length > 10000)) {
            return json({ error: "An answer exceeds the allowed size" }, 413, cors);
          }
          const mediaId = typeof answer.mediaId === "string" && answer.mediaId ? answer.mediaId : null;
          if (mediaId) {
            const submissionPrefix = `submissions/${session.user_id}/`;
            const ownedMedia = await env.DB.prepare(`
              SELECT id FROM media
              WHERE id = ? AND teacher_id = ? AND substr(r2_key, 1, ?) = ?
            `).bind(mediaId, session.teacher_id, submissionPrefix.length, submissionPrefix).first();
            if (!ownedMedia) return json({ error: "Answer file not found" }, 404, cors);
          }
          if (optionId || text.trim() || answerJson || mediaId) {
            answerMap.set(answer.questionId, { optionId, text, answerJson, mediaId });
          }
        }

        const existingDraft = await env.DB.prepare(`
          SELECT id, attempt_number, started_at, expires_at FROM submissions
          WHERE activity_id = ? AND student_id = ? AND status = 'draft'
          ORDER BY updated_at DESC LIMIT 1
        `).bind(activityId, session.user_id).first();
        if (existingDraft?.expires_at && now.getTime() > Date.parse(existingDraft.expires_at)) {
          await env.DB.prepare(
            "UPDATE submissions SET status = 'submitted', submitted_at = ?, ended_at = ?, updated_at = ? WHERE id = ?",
          ).bind(existingDraft.expires_at, existingDraft.expires_at, now.toISOString(), existingDraft.id).run();
          await env.DB.prepare(
            "INSERT INTO exam_attempt_events (id, exam_id, attempt_id, student_id, event_type, event_data, result) VALUES (?, ?, ?, ?, 'expired', '{}', 'auto_submitted')",
          ).bind(randomId("exam-event-"), activityId, existingDraft.id, session.user_id).run();
          return json({ error: "Exam attempt expired", expired: true }, 410, cors);
        }
        let submissionId = existingDraft?.id;
        let attemptNumber = Number(existingDraft?.attempt_number || 0);
        const statements = [];
        if (existingDraft) {
          statements.push(env.DB.prepare("DELETE FROM answers WHERE submission_id = ?").bind(submissionId));
          statements.push(env.DB.prepare(`
            UPDATE submissions SET updated_at = ?, client_submission_id = COALESCE(client_submission_id, ?)
            WHERE id = ? AND student_id = ? AND status = 'draft'
          `).bind(now.toISOString(), clientSubmissionId || null, submissionId, session.user_id));
        } else {
          const attempt = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM submissions WHERE activity_id = ? AND student_id = ?",
          ).bind(activityId, session.user_id).first();
          attemptNumber = Number(attempt?.count || 0) + 1;
          if (attemptNumber > activity.max_attempts) return json({ error: "Maximum attempts reached" }, 409, cors);
          submissionId = randomId("submission-");
          statements.push(env.DB.prepare(`
            INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, started_at, submitted_at, ended_at, updated_at, client_submission_id)
            VALUES (?, ?, ?, ?, 'draft', ?, NULL, NULL, ?, ?)
          `).bind(submissionId, activityId, session.user_id, attemptNumber, now.toISOString(), now.toISOString(), clientSubmissionId || null));
        }
        for (const question of questionResult.results || []) {
          const answer = answerMap.get(question.id);
          if (!answer) continue;
          statements.push(env.DB.prepare(`
            INSERT INTO answers (id, submission_id, question_id, answer_json, selected_option_id,
                                 text_answer, media_url, is_correct, points_awarded)
            VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)
          `).bind(
            randomId("answer-"), submissionId, question.id, answer.answerJson,
            answer.optionId, answer.text || null,
            answer.mediaId ? `/api/media/${encodeURIComponent(answer.mediaId)}` : null,
          ));
        }
        await env.DB.batch(statements);
        if (activity.kind === "exam") {
          await env.DB.prepare(
            "INSERT INTO exam_attempt_events (id, exam_id, attempt_id, student_id, event_type, event_data, result) VALUES (?, ?, ?, ?, 'answer_saved', '{}', 'processed')",
          ).bind(randomId("exam-event-"), activityId, submissionId, session.user_id).run();
        }
        return json({ ok: true, submissionId, attemptNumber, status: "draft" }, 200, cors);
      }

      if (url.pathname === "/api/submissions" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        const activityId = String(url.searchParams.get("activityId") || "");
        if (session.role === "teacher") {
          if (!activityId) return json({ error: "activityId is required" }, 400, cors);
          const owned = await env.DB.prepare("SELECT id FROM activities WHERE id = ? AND teacher_id = ?").bind(activityId, session.user_id).first();
          if (!owned) return json({ error: "Activity not found" }, 404, cors);
          const count = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id = s.activity_id WHERE s.activity_id = ? AND s.status != 'draft' AND a.teacher_id = ?",
          ).bind(activityId, session.user_id).first();
          const rows = await env.DB.prepare(`
            SELECT s.id, s.activity_id, s.student_id, st.name AS student_name, s.attempt_number,
                   s.status, s.submitted_at, s.created_at,
                   g.score, g.max_score, g.graded_at
            FROM submissions s
            JOIN students st ON st.id = s.student_id
            LEFT JOIN grades g ON g.submission_id = s.id
            WHERE s.activity_id = ? AND s.status != 'draft'
            ORDER BY s.submitted_at DESC, s.created_at DESC LIMIT ? OFFSET ?
          `).bind(activityId, limit, offset).all();
          return json({ submissions: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
        }
        const rows = activityId
          ? await env.DB.prepare(`
              SELECT s.id, s.activity_id, a.name AS activity_name, a.kind, a.due_at,
                     s.attempt_number, s.status, s.submitted_at, s.created_at,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.score ELSE NULL END AS score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.max_score ELSE NULL END AS max_score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.graded_at ELSE NULL END AS graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id
              WHERE s.activity_id = ? AND s.student_id = ? AND a.teacher_id = st.teacher_id
              ORDER BY s.attempt_number DESC LIMIT ? OFFSET ?
            `).bind(activityId, session.user_id, limit, offset).all()
          : await env.DB.prepare(`
              SELECT s.id, s.activity_id, a.name AS activity_name, a.kind, a.due_at,
                     s.attempt_number, s.status, s.submitted_at, s.created_at,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.score ELSE NULL END AS score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.max_score ELSE NULL END AS max_score,
                     CASE WHEN a.show_grades = 1 AND g.approved_at IS NOT NULL THEN g.graded_at ELSE NULL END AS graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id
              WHERE s.student_id = ? AND a.teacher_id = st.teacher_id
              ORDER BY COALESCE(s.submitted_at, s.updated_at) DESC LIMIT ? OFFSET ?
            `).bind(session.user_id, limit, offset).all();
        const count = activityId
          ? await env.DB.prepare("SELECT COUNT(*) AS count FROM submissions WHERE student_id = ? AND activity_id = ?").bind(session.user_id, activityId).first()
          : await env.DB.prepare("SELECT COUNT(*) AS count FROM submissions WHERE student_id = ?").bind(session.user_id).first();
        return json({ submissions: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (/^\/api\/exams\/[^/]+\/attempts\/[^/]+\/events$/.test(url.pathname) && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const parts = url.pathname.split("/");
        const examId = decodeURIComponent(parts[3] || "");
        const attemptId = decodeURIComponent(parts[5] || "");
        const owned = await env.DB.prepare(
          "SELECT id FROM activities WHERE id = ? AND teacher_id = ?",
        ).bind(examId, session.user_id).first();
        if (!owned) return json({ error: "Exam not found" }, 404, cors);
        const rows = await env.DB.prepare(`
          SELECT id, student_id, event_type, event_data, result, created_at
          FROM exam_attempt_events
          WHERE exam_id = ? AND attempt_id = ?
          ORDER BY created_at ASC
        `).bind(examId, attemptId).all();
        return json({ events: rows.results || [] }, 200, cors);
      }

      if (/^\/api\/exams\/[^/]+\/report$/.test(url.pathname) && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const examId = decodeURIComponent(url.pathname.split("/")[3] || "");
        const exam = await env.DB.prepare(
          "SELECT * FROM activities WHERE id = ? AND teacher_id = ? AND kind = 'exam'",
        ).bind(examId, session.user_id).first();
        if (!exam) return json({ error: "Exam not found" }, 404, cors);
        const [targets, participants, submitted, averages, questionStats] = await env.DB.batch([
          env.DB.prepare(`
            SELECT COUNT(DISTINCT st.id) AS count
            FROM students st
            WHERE st.teacher_id = ? AND st.active = 1
              AND (
                EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = ? AND ast.student_id = st.id)
                OR (
                  NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = ?)
                  AND (
                    NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = ?)
                    OR EXISTS (
                      SELECT 1 FROM activity_classes ac
                      JOIN class_students cs ON cs.class_id = ac.class_id
                      WHERE ac.activity_id = ? AND cs.student_id = st.id
                    )
                  )
                )
              )
          `).bind(session.user_id, examId, examId, examId, examId),
          env.DB.prepare("SELECT COUNT(DISTINCT student_id) AS count FROM submissions WHERE activity_id = ?").bind(examId),
          env.DB.prepare("SELECT COUNT(DISTINCT student_id) AS count FROM submissions WHERE activity_id = ? AND status != 'draft'").bind(examId),
          env.DB.prepare(`
            SELECT COUNT(g.id) AS count, AVG(100.0 * g.score / g.max_score) AS average,
                   MAX(100.0 * g.score / g.max_score) AS highest,
                   MIN(100.0 * g.score / g.max_score) AS lowest
            FROM grades g JOIN submissions s ON s.id = g.submission_id
            WHERE s.activity_id = ? AND g.approved_at IS NOT NULL
          `).bind(examId),
          env.DB.prepare(`
            SELECT q.id, q.prompt, q.type,
                   COUNT(an.id) AS answer_count,
                   SUM(CASE WHEN an.is_correct = 1 THEN 1 ELSE 0 END) AS correct_count,
                   SUM(CASE WHEN an.is_correct = 0 THEN 1 ELSE 0 END) AS incorrect_count
            FROM questions q
            LEFT JOIN answers an ON an.question_id = q.id
            JOIN submissions s ON s.id = an.submission_id
            WHERE q.activity_id = ? AND s.status != 'draft'
            GROUP BY q.id, q.prompt, q.type
            ORDER BY correct_count ASC
          `).bind(examId),
        ]);
        const targetCount = Number(targets.results?.[0]?.count || 0);
        const participantCount = Number(participants.results?.[0]?.count || 0);
        const completedCount = Number(submitted.results?.[0]?.count || 0);
        const averageRow = averages.results?.[0] || {};
        const passingMarks = Number(exam.passing_marks || 0);
        return json({
          report: {
            targetCount,
            participantCount,
            completedCount,
            absentCount: Math.max(0, targetCount - participantCount),
            participationRate: targetCount ? Math.round((participantCount / targetCount) * 100) : 0,
            approvedResultCount: Number(averageRow.count || 0),
            averagePercentage: averageRow.average == null ? null : Number(averageRow.average),
            highestPercentage: averageRow.highest == null ? null : Number(averageRow.highest),
            lowestPercentage: averageRow.lowest == null ? null : Number(averageRow.lowest),
            passingMarks,
            questions: (questionStats.results || []).map((row) => ({
              id: row.id,
              prompt: row.prompt,
              type: row.type,
              answerCount: Number(row.answer_count || 0),
              correctCount: Number(row.correct_count || 0),
              incorrectCount: Number(row.incorrect_count || 0),
            })),
          },
        }, 200, cors);
      }

      if (/^\/api\/exams\/[^/]+\/random-questions$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const examId = decodeURIComponent(url.pathname.split("/")[3] || "");
        const owned = await env.DB.prepare("SELECT id FROM activities WHERE id = ? AND teacher_id = ? AND kind = 'exam'")
          .bind(examId, session.user_id).first();
        if (!owned) return json({ error: "Exam not found" }, 404, cors);
        const body = await readJson(request);
        const bankId = String(body.bankId || "");
        const count = Number(body.count || 0);
        if (!bankId || !Number.isInteger(count) || count < 1 || count > 200) {
          return json({ error: "bankId and a valid count are required" }, 400, cors);
        }
        const bank = await env.DB.prepare(`
          SELECT id FROM question_banks
          WHERE id = ? AND is_active = 1
            AND (owner_id = ? OR visibility = 'shared' OR visibility = 'central')
        `).bind(bankId, session.user_id).first();
        if (!bank) return json({ error: "Question bank not found or inaccessible" }, 404, cors);
        let sql = "SELECT * FROM questions WHERE bank_id = ? AND teacher_id = ?";
        const binds = [bankId, session.user_id];
        if (["easy", "medium", "hard"].includes(body.difficulty)) {
          sql += " AND difficulty = ?";
          binds.push(body.difficulty);
        }
        if (typeof body.type === "string" && body.type) {
          sql += " AND type = ?";
          binds.push(body.type);
        }
        const pool = await env.DB.prepare(sql).bind(...binds).all();
        const candidates = pool.results || [];
        if (candidates.length < count) return json({ error: "Not enough questions in the selected pool" }, 409, cors);
        const selected = [...candidates];
        for (let i = selected.length - 1; i > 0; i -= 1) {
          const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
          [selected[i], selected[j]] = [selected[j], selected[i]];
        }
        const statements = [];
        for (let index = 0; index < count; index += 1) {
          const source = selected[index];
          const questionId = randomId("exam-question-");
          statements.push(env.DB.prepare(`
            INSERT INTO questions (
              id, teacher_id, code, activity_id, bank_id, prompt, type, points,
              correct_answer, explanation, alternatives, source_references, media_url,
              sort_order, allow_multiple, shuffle_options, difficulty, wrong_explanation,
              time_limit_seconds, category, skill, question_data, partial_credit
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            questionId, session.user_id, `ITQ-${randomId("").slice(0, 16)}`, examId, bankId,
            source.prompt, source.type, source.points, source.correct_answer, source.explanation,
            source.alternatives, source.source_references, source.media_url, index,
            source.allow_multiple, source.shuffle_options, source.difficulty, source.wrong_explanation,
            source.time_limit_seconds, source.category, source.skill, source.question_data, source.partial_credit,
          ));
          const sourceOptions = await env.DB.prepare(
            "SELECT text, is_correct, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order",
          ).bind(source.id).all();
          for (const option of sourceOptions.results || []) {
            statements.push(env.DB.prepare(`
              INSERT INTO question_options (id, question_id, text, is_correct, sort_order)
              VALUES (?, ?, ?, ?, ?)
            `).bind(randomId("option-"), questionId, option.text, option.is_correct, option.sort_order));
          }
        }
        await env.DB.batch(statements);
        return json({ ok: true, added: count }, 201, cors);
      }

      if (/^\/api\/exams\/[^/]+\/start$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const examId = decodeURIComponent(url.pathname.split("/")[3] || "");
        const now = new Date();
        const exam = await env.DB.prepare(`
          SELECT a.* FROM activities a
          JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
          WHERE a.id = ? AND a.kind = 'exam'
            AND (a.status = 'published' OR (a.status = 'scheduled' AND a.starts_at IS NOT NULL AND a.starts_at <= ?))
            AND (
              EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = s.id)
              OR (
                NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                AND (
                  NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                  OR EXISTS (
                    SELECT 1 FROM activity_classes ac
                    JOIN classes c ON c.id = ac.class_id AND c.active = 1
                    JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
                    WHERE ac.activity_id = a.id
                  )
                )
              )
            )
        `).bind(session.user_id, examId, now.toISOString()).first();
        if (!exam) return json({ error: "Exam not found or not available" }, 404, cors);
        if (exam.starts_at && now.getTime() < Date.parse(exam.starts_at)) return json({ error: "Exam has not started" }, 409, cors);
        if (exam.due_at && now.getTime() > Date.parse(exam.due_at) && !exam.allow_late) return json({ error: "Exam deadline has passed" }, 409, cors);

        const activeAttempt = await env.DB.prepare(`
          SELECT * FROM submissions
          WHERE activity_id = ? AND student_id = ? AND status = 'draft'
          ORDER BY updated_at DESC LIMIT 1
        `).bind(examId, session.user_id).first();
        if (activeAttempt) {
          if (activeAttempt.expires_at && now.getTime() > Date.parse(activeAttempt.expires_at)) {
            await env.DB.prepare(
              "UPDATE submissions SET status = 'submitted', submitted_at = ?, ended_at = ?, updated_at = ? WHERE id = ?",
            ).bind(activeAttempt.expires_at, activeAttempt.expires_at, now.toISOString(), activeAttempt.id).run();
            await env.DB.prepare(
              "INSERT INTO exam_attempt_events (id, exam_id, attempt_id, student_id, event_type, event_data, result) VALUES (?, ?, ?, ?, 'expired', '{}', 'auto_submitted')",
            ).bind(randomId("exam-event-"), examId, activeAttempt.id, session.user_id).run();
            return json({ error: "Active attempt expired", expired: true }, 410, cors);
          }
          return json({
            ok: true,
            restored: true,
            attemptId: activeAttempt.id,
            attemptNumber: activeAttempt.attempt_number,
            startedAt: activeAttempt.started_at,
            expiresAt: activeAttempt.expires_at,
            remainingSeconds: activeAttempt.expires_at
              ? Math.max(0, Math.ceil((Date.parse(activeAttempt.expires_at) - now.getTime()) / 1000))
              : 0,
          }, 200, cors);
        }

        const attemptCount = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM submissions WHERE activity_id = ? AND student_id = ?",
        ).bind(examId, session.user_id).first();
        const attemptNumber = Number(attemptCount?.count || 0) + 1;
        if (exam.max_attempts && attemptNumber > exam.max_attempts) return json({ error: "Maximum exam attempts reached" }, 409, cors);
        const durationMinutes = Math.max(1, Math.min(1440, Number(exam.duration_minutes || 0) || 1));
        const startedAt = now.toISOString();
        const expiresAt = new Date(now.getTime() + durationMinutes * 60_000).toISOString();
        const attemptId = randomId("exam-attempt-");

        const questionRows = await env.DB.prepare(
          "SELECT id, prompt, type, points, explanation, alternatives, source_references, media_url, sort_order FROM questions WHERE activity_id = ? ORDER BY sort_order",
        ).bind(examId).all();
        let questions = [...(questionRows.results || [])];
        if (exam.randomize_questions) {
          for (let i = questions.length - 1; i > 0; i -= 1) {
            const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
            [questions[i], questions[j]] = [questions[j], questions[i]];
          }
        }

        const statements = [env.DB.prepare(`
          INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, started_at, expires_at, submitted_at, ended_at, updated_at)
          VALUES (?, ?, ?, ?, 'draft', ?, ?, NULL, NULL, ?)
        `).bind(attemptId, examId, session.user_id, attemptNumber, startedAt, expiresAt, startedAt)];

        for (let position = 0; position < questions.length; position += 1) {
          const question = questions[position];
          const snapshot = JSON.stringify({
            prompt: question.prompt,
            type: question.type,
            points: question.points,
            mediaUrl: question.media_url,
            sortOrder: position,
          });
          statements.push(env.DB.prepare(`
            INSERT INTO exam_attempt_questions (attempt_id, question_id, displayed_position, question_snapshot)
            VALUES (?, ?, ?, ?)
          `).bind(attemptId, question.id, position + 1, snapshot));
          const options = await env.DB.prepare(
            "SELECT id, text, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order",
          ).bind(question.id).all();
          let displayedOptions = [...(options.results || [])];
          if (exam.randomize_options) {
            for (let i = displayedOptions.length - 1; i > 0; i -= 1) {
              const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
              [displayedOptions[i], displayedOptions[j]] = [displayedOptions[j], displayedOptions[i]];
            }
          }
          for (let optionPosition = 0; optionPosition < displayedOptions.length; optionPosition += 1) {
            const option = displayedOptions[optionPosition];
            statements.push(env.DB.prepare(`
              INSERT INTO exam_attempt_options (attempt_id, question_id, option_id, displayed_position)
              VALUES (?, ?, ?, ?)
            `).bind(attemptId, question.id, option.id, optionPosition + 1));
          }
        }
        statements.push(env.DB.prepare(
          "INSERT INTO exam_attempt_events (id, exam_id, attempt_id, student_id, event_type, event_data, result) VALUES (?, ?, ?, ?, 'started', '{}', 'processed')",
        ).bind(randomId("exam-event-"), examId, attemptId, session.user_id));
        await env.DB.batch(statements);
        return json({
          ok: true,
          restored: false,
          attemptId,
          attemptNumber,
          startedAt,
          expiresAt,
          remainingSeconds: durationMinutes * 60,
        }, 201, cors);
      }

      if (/^\/api\/exams\/[^/]+\/attempts\/[^/]+\/questions$/.test(url.pathname) && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const parts = url.pathname.split("/");
        const examId = decodeURIComponent(parts[3] || "");
        const attemptId = decodeURIComponent(parts[5] || "");
        const attempt = await env.DB.prepare(`
          SELECT s.*, a.duration_minutes, a.randomize_questions, a.randomize_options,
                 a.allow_navigation, a.allow_answer_change, a.show_progress,
                 a.allow_early_submit
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          WHERE s.id = ? AND s.activity_id = ? AND s.student_id = ? AND s.status = 'draft'
        `).bind(attemptId, examId, session.user_id).first();
        if (!attempt) return json({ error: "Active exam attempt not found" }, 404, cors);
        const now = Date.now();
        if (attempt.expires_at && now > Date.parse(attempt.expires_at)) {
          await env.DB.prepare(
            "UPDATE submissions SET status = 'submitted', submitted_at = ?, ended_at = ?, updated_at = ? WHERE id = ?",
          ).bind(attempt.expires_at, attempt.expires_at, new Date().toISOString(), attemptId).run();
          return json({ error: "Exam attempt expired", expired: true }, 410, cors);
        }
        const snapshots = await env.DB.prepare(`
          SELECT eaq.question_id, eaq.displayed_position, eaq.question_snapshot
          FROM exam_attempt_questions eaq
          WHERE eaq.attempt_id = ?
          ORDER BY eaq.displayed_position
        `).bind(attemptId).all();
        const questions = [];
        for (const row of snapshots.results || []) {
          const snapshot = JSON.parse(row.question_snapshot);
          const options = await env.DB.prepare(`
            SELECT qo.id, qo.text, eao.displayed_position
            FROM exam_attempt_options eao
            JOIN question_options qo ON qo.id = eao.option_id
            WHERE eao.attempt_id = ? AND eao.question_id = ?
            ORDER BY eao.displayed_position
          `).bind(attemptId, row.question_id).all();
          questions.push({
            id: row.question_id,
            position: row.displayed_position,
            prompt: snapshot.prompt,
            type: snapshot.type,
            points: snapshot.points,
            mediaUrl: snapshot.mediaUrl,
            options: options.results || [],
          });
        }
        return json({
          attemptId,
          expiresAt: attempt.expires_at,
          remainingSeconds: attempt.expires_at
            ? Math.max(0, Math.ceil((Date.parse(attempt.expires_at) - now) / 1000))
            : 0,
          allowNavigation: Boolean(attempt.allow_navigation),
          allowAnswerChange: Boolean(attempt.allow_answer_change),
          showProgress: Boolean(attempt.show_progress),
          allowEarlySubmit: Boolean(attempt.allow_early_submit),
          questions,
        }, 200, cors);
      }

      if (/^\/api\/exams\/attempts\/[^/]+\/events$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const attemptId = decodeURIComponent(url.pathname.split("/")[4] || "");
        const body = await readJson(request);
        const allowed = new Set([
          "restored", "answer_saved", "connection_lost", "connection_restored",
          "submit_attempt", "submitted", "expired", "page_leave", "page_return", "unauthorized_access",
        ]);
        const eventType = allowed.has(String(body.eventType || "")) ? String(body.eventType) : "monitoring";
        const attempt = await env.DB.prepare(`
          SELECT s.activity_id, s.student_id
          FROM submissions s WHERE s.id = ? AND s.student_id = ?
        `).bind(attemptId, session.user_id).first();
        if (!attempt) return json({ error: "Attempt not found" }, 404, cors);
        let eventData = {};
        if (body.metadata && typeof body.metadata === "object") {
          for (const [key, value] of Object.entries(body.metadata).slice(0, 10)) {
            if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
              eventData[key] = typeof value === "string" ? value.slice(0, 300) : value;
            }
          }
        }
        await env.DB.prepare(`
          INSERT INTO exam_attempt_events (id, exam_id, attempt_id, student_id, event_type, event_data, result)
          VALUES (?, ?, ?, ?, ?, ?, 'processed')
        `).bind(randomId("exam-event-"), attempt.activity_id, attemptId, session.user_id, eventType, JSON.stringify(eventData)).run();
        return json({ ok: true }, 201, cors);
      }

      if (url.pathname === "/api/submissions" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "student") return json({ error: "Student authentication required" }, 403, cors);
        const body = await readJson(request);
        const activityId = String(body.activityId || "");
        if (!activityId) return json({ error: "activityId is required" }, 400, cors);
        const clientSubmissionId = String(body.clientSubmissionId || body.operationId || "").trim();
        if (clientSubmissionId && (clientSubmissionId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(clientSubmissionId))) {
          return json({ error: "clientSubmissionId contains unsupported characters or is too long" }, 400, cors);
        }
        if (clientSubmissionId) {
          const existingSubmission = await env.DB.prepare(`
            SELECT s.id, s.attempt_number, s.status, g.score, g.max_score, g.approved_at, a.show_grades
            FROM submissions s
            JOIN activities a ON a.id = s.activity_id
            LEFT JOIN grades g ON g.submission_id = s.id
            WHERE s.activity_id = ? AND s.student_id = ? AND s.client_submission_id = ?
              AND s.status != 'draft'
          `).bind(activityId, session.user_id, clientSubmissionId).first();
          if (existingSubmission) {
            return json({
              ok: true,
              idempotentReplay: true,
              submissionId: existingSubmission.id,
              attemptNumber: existingSubmission.attempt_number,
              status: existingSubmission.status,
              autoGraded: existingSubmission.status === "graded",
              score: existingSubmission.status === "graded" && existingSubmission.show_grades && existingSubmission.approved_at ? existingSubmission.score : null,
            }, 200, cors);
          }
        }
        const activity = await env.DB.prepare(`
          SELECT a.id, a.teacher_id, a.max_attempts, a.starts_at, a.due_at, a.allow_late, a.show_grades,
                 a.require_approval, a.allow_resubmission FROM activities a
          JOIN students s ON s.id = ? AND s.teacher_id = a.teacher_id
          WHERE a.id = ? AND (
              a.status = 'published'
              OR (a.status = 'scheduled' AND a.starts_at IS NOT NULL AND a.starts_at <= ?)
            )
            AND (
              EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = s.id)
              OR (
                NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                AND (
                  NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                  OR EXISTS (
                    SELECT 1 FROM activity_classes ac
                    JOIN classes c ON c.id = ac.class_id AND c.active = 1
                    JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = s.id
                    WHERE ac.activity_id = a.id
                  )
                )
              )
            )
        `).bind(session.user_id, activityId, new Date().toISOString()).first();
        if (!activity) return json({ error: "Activity not found" }, 404, cors);
        const now = Date.now();
        if (activity.starts_at && now < Date.parse(activity.starts_at)) {
          return json({ error: "Activity has not started yet" }, 409, cors);
        }
        if (activity.due_at && now > Date.parse(activity.due_at) && !activity.allow_late) {
          return json({ error: "The submission deadline has passed" }, 409, cors);
        }
        const existingDraft = await env.DB.prepare(`
          SELECT id, attempt_number, expires_at FROM submissions
          WHERE activity_id = ? AND student_id = ? AND status = 'draft'
          ORDER BY updated_at DESC LIMIT 1
        `).bind(activityId, session.user_id).first();
        const examTimeoutAt = existingDraft?.expires_at
          && Date.parse(existingDraft.expires_at) < Date.now()
          ? existingDraft.expires_at
          : null;
        const attempt = existingDraft ? null : await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM submissions WHERE activity_id = ? AND student_id = ?",
        ).bind(activityId, session.user_id).first();
        const attemptNumber = existingDraft
          ? Number(existingDraft.attempt_number)
          : Number(attempt?.count || 0) + 1;
        if (attemptNumber > activity.max_attempts) return json({ error: "Maximum attempts reached" }, 409, cors);
        const submissionId = existingDraft?.id || randomId("submission-");
        const answerRows = Array.isArray(body.answers) ? body.answers : [];
        if (!Array.isArray(body.answers) || answerRows.some((answer) => !answer || typeof answer.questionId !== "string")) {
          return json({ error: "answers must be an array of valid answers" }, 400, cors);
        }
        const questionResult = await env.DB.prepare(
          "SELECT id, type, points, correct_answer, alternatives, allow_multiple FROM questions WHERE activity_id = ? ORDER BY sort_order",
        ).bind(activityId).all();
        const questions = questionResult.results || [];
        const questionsById = new Map(questions.map((question) => [question.id, question]));
        const optionsResult = await env.DB.prepare(`
          SELECT qo.id, qo.question_id, qo.is_correct
          FROM question_options qo
          JOIN questions q ON q.id = qo.question_id
          WHERE q.activity_id = ?
        `).bind(activityId).all();
        const optionsById = new Map((optionsResult.results || []).map((option) => [option.id, option]));
        const submittedByQuestion = new Map();
        for (const answer of answerRows) {
          if (submittedByQuestion.has(answer.questionId) || !questionsById.has(answer.questionId)) {
            return json({ error: "An answer references an invalid or duplicate question" }, 400, cors);
          }
          const selectedOptionId = typeof answer.optionId === "string" && answer.optionId ? answer.optionId : null;
          if (selectedOptionId && optionsById.get(selectedOptionId)?.question_id !== answer.questionId) {
            return json({ error: "Selected option does not belong to its question" }, 400, cors);
          }
          const text = typeof answer.text === "string" ? answer.text : "";
          const answerJson = answer.answerJson === undefined ? null : JSON.stringify(answer.answerJson);
          if (text.length > 10000 || (answerJson && answerJson.length > 10000)) {
            return json({ error: "An answer exceeds the allowed size" }, 413, cors);
          }
          const mediaId = typeof answer.mediaId === "string" ? answer.mediaId : null;
          if (mediaId) {
            const submissionPrefix = `submissions/${session.user_id}/`;
            const ownedMedia = await env.DB.prepare(`
              SELECT id FROM media
              WHERE id = ? AND teacher_id = ?
                AND substr(r2_key, 1, ?) = ?
            `).bind(mediaId, session.teacher_id, submissionPrefix.length, submissionPrefix).first();
            if (!ownedMedia) return json({ error: "Answer file not found" }, 404, cors);
          }
          const optionIds = Array.isArray(answer.optionIds)
            ? answer.optionIds.filter((optionId) => typeof optionId === "string" && optionsById.get(optionId)?.question_id === answer.questionId)
            : [];
          const storedAnswerJson = answerJson || (optionIds.length ? JSON.stringify(optionIds) : null);
          submittedByQuestion.set(answer.questionId, { selectedOptionId, optionIds, text, answerJson: storedAnswerJson, mediaId });
        }
        const objectiveTypes = ["multiple_choice", "true_false", "short_answer", "fill_blank", "translation", "matching", "ordering"];
        const objectiveOnly = questions.length > 0
          && questions.every((question) => objectiveTypes.includes(question.type));
        let score = 0;
        const timestamp = new Date().toISOString();
        const effectiveExamTimestamp = examTimeoutAt || timestamp;
        const statements = existingDraft
          ? [
              env.DB.prepare("DELETE FROM answers WHERE submission_id = ?").bind(submissionId),
              env.DB.prepare(`
                UPDATE submissions SET status = ?, submitted_at = ?, ended_at = ?, updated_at = ?, client_submission_id = COALESCE(client_submission_id, ?)
                WHERE id = ? AND student_id = ? AND status = 'draft'
              `              ).bind(objectiveOnly && !activity.require_approval ? "graded" : "submitted", effectiveExamTimestamp, effectiveExamTimestamp, timestamp, clientSubmissionId || null, submissionId, session.user_id),
            ]
          : [env.DB.prepare(`
              INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, started_at, submitted_at, ended_at, updated_at, client_submission_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              submissionId, activityId, session.user_id, attemptNumber,
              objectiveOnly && !activity.require_approval ? "graded" : "submitted", timestamp, effectiveExamTimestamp, effectiveExamTimestamp, timestamp, clientSubmissionId || null,
            )];
        for (const question of questions) {
          const answer = submittedByQuestion.get(question.id);
          let correct = null;
          let pointsAwarded = null;
          if (["multiple_choice", "true_false"].includes(question.type)) {
            const selectedIds = question.allow_multiple
              ? [...new Set(answer?.optionIds || [])]
              : (answer?.selectedOptionId ? [answer.selectedOptionId] : []);
            const correctIds = [...optionsById.entries()]
              .filter(([id, option]) => option.question_id === question.id && option.is_correct)
              .map(([id]) => id);
            correct = selectedIds.length > 0
              && selectedIds.length === correctIds.length
              && selectedIds.every((id) => correctIds.includes(id));
            pointsAwarded = correct ? question.points : 0;
            score += pointsAwarded;
          }
          if (["short_answer", "fill_blank", "translation"].includes(question.type)) {
            const submitted = normalizedAnswerText(answer?.text);
            let accepted = [];
            try {
              const parsed = JSON.parse(question.correct_answer || "[]");
              if (Array.isArray(parsed)) accepted = parsed.map(normalizedAnswerText);
            } catch {
              accepted = String(question.correct_answer || "").split(/\r?\n/)
                .map(normalizedAnswerText)
                .filter(Boolean);
            }
            if (!accepted.length && question.alternatives) {
              accepted = String(question.alternatives).split(/\r?\n/)
                .map(normalizedAnswerText)
                .filter(Boolean);
            }
            correct = submitted && accepted.includes(submitted);
            pointsAwarded = correct ? question.points : 0;
            score += pointsAwarded;
          }
          if (["matching", "ordering"].includes(question.type)) {
            let submittedAnswer = null;
            try {
              submittedAnswer = answer?.answerJson ? JSON.parse(answer.answerJson) : null;
            } catch {
              submittedAnswer = null;
            }
            let acceptedAnswer = null;
            try {
              acceptedAnswer = question.correct_answer ? JSON.parse(question.correct_answer) : null;
            } catch {
              acceptedAnswer = null;
            }
            correct = Array.isArray(submittedAnswer) && Array.isArray(acceptedAnswer)
              && JSON.stringify(submittedAnswer) === JSON.stringify(acceptedAnswer);
            pointsAwarded = correct ? question.points : 0;
            score += pointsAwarded;
          }
          if (answer) {
            statements.push(env.DB.prepare(`
              INSERT INTO answers (id, submission_id, question_id, answer_json, selected_option_id,
                                   text_answer, media_url, is_correct, points_awarded)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              randomId("answer-"), submissionId, question.id, answer.answerJson,
              answer.selectedOptionId, answer.text || null,
              answer.mediaId ? `/api/media/${encodeURIComponent(answer.mediaId)}` : null,
              correct === null ? null : correct ? 1 : 0, pointsAwarded,
            ));
          }
        }
        if (objectiveOnly) {
          const maxScore = questions.reduce((total, question) => total + question.points, 0);
          statements.push(env.DB.prepare(`
            INSERT INTO grades (id, submission_id, teacher_id, score, max_score, graded_at, updated_at, approved_at, approved_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            randomId("grade-"), submissionId, activity.teacher_id, score, maxScore, timestamp, timestamp,
            activity.require_approval ? null : timestamp,
            activity.require_approval ? null : activity.teacher_id,
          ));
          statements.push(env.DB.prepare("UPDATE submissions SET status = ? WHERE id = ?")
            .bind(activity.require_approval ? "submitted" : "graded", submissionId));
          statements.push(env.DB.prepare(
            "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)",
          ).bind(
            randomId("notice-"),
            session.user_id,
            activity.require_approval ? "تم تصحيح الإجابات وينتظر المعلم اعتماد النتيجة." : "تم تصحيح الاختبار تلقائيًا واعتماد النتيجة.",
          ));
        }
        statements.push(env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) SELECT ?, 'teacher', teacher_id, ? FROM activities WHERE id = ?",
        ).bind(randomId("notice-"), "تسليم جديد من طالب للنشاط", activityId));
        await env.DB.batch(statements);
        return json({
          ok: true,
          submissionId,
          attemptNumber,
          autoGraded: objectiveOnly,
          score: objectiveOnly && activity.show_grades ? score : null,
        }, 201, cors);
      }

      if (url.pathname === "/api/reports" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const now = new Date().toISOString();
        const requestedStudentId = String(url.searchParams.get("studentId") || "");
        const requestedClassId = String(url.searchParams.get("classId") || "");

        if (session.role === "student") {
          const studentId = session.user_id;
          const [gradeRows, progressRows, activityRows, overdueRows, feedbackRows] = await Promise.all([
            env.DB.prepare(`
              SELECT a.id AS activity_id, a.name AS activity_name, a.kind,
                     a.total_points, MAX(g.score) AS score, g.max_score,
                     COUNT(DISTINCT s.id) AS attempts,
                     MAX(s.submitted_at) AS submitted_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE s.student_id = ? AND s.status != 'draft'
              GROUP BY a.id
              ORDER BY submitted_at DESC
            `).bind(studentId).all(),
            env.DB.prepare(`
              SELECT l.id AS lesson_id, l.name AS lesson_name, lp.status,
                     lp.progress_percent, lp.updated_at
              FROM lesson_progress lp
              JOIN lessons l ON l.id = lp.lesson_id
              WHERE lp.student_id = ? AND l.teacher_id = ?
              ORDER BY lp.updated_at DESC
            `).bind(studentId, session.teacher_id).all(),
            env.DB.prepare(`
              SELECT COUNT(*) AS count
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id
              WHERE s.student_id = ? AND s.status != 'draft' AND a.teacher_id = st.teacher_id
            `).bind(studentId).first(),
            env.DB.prepare(`
              SELECT COUNT(*) AS count
              FROM activities a
              JOIN students st ON st.id = ?
              WHERE a.teacher_id = st.teacher_id
                AND a.status IN ('published', 'scheduled')
                AND a.due_at IS NOT NULL AND a.due_at < ?
                AND (
                  EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = st.id)
                  OR (
                    NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                    AND (
                      NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                      OR EXISTS (
                        SELECT 1 FROM activity_classes ac
                        JOIN classes c ON c.id = ac.class_id AND c.active = 1
                        JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = st.id
                        WHERE ac.activity_id = a.id
                      )
                    )
                  )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM submissions s
                  WHERE s.activity_id = a.id AND s.student_id = ? AND s.status != 'draft'
                )
            `).bind(studentId, now, studentId).first(),
            env.DB.prepare(`
              SELECT f.id, f.content, f.created_at, a.name AS activity_name
              FROM feedback f
              JOIN submissions s ON s.id = f.submission_id
              JOIN activities a ON a.id = s.activity_id
              WHERE s.student_id = ? AND f.private = 0
              ORDER BY f.created_at DESC LIMIT 20
            `).bind(studentId).all(),
          ]);

          const grades = (gradeRows.results || []).filter((grade) => grade.score !== null);
          const percentages = grades.map((grade) => {
            const maxScore = Number(grade.max_score || grade.total_points || 0);
            return maxScore > 0 ? (Number(grade.score) / maxScore) * 100 : 0;
          });
          const averagePercentage = percentages.length
            ? Math.round(percentages.reduce((sum, value) => sum + value, 0) / percentages.length)
            : 0;
          const totalScore = grades.reduce((sum, grade) => sum + Number(grade.score || 0), 0);
          const totalMaxScore = grades.reduce((sum, grade) => sum + Number(grade.max_score || grade.total_points || 0), 0);
          return json({
            report: {
              scope: "student",
              studentId,
              totalScore,
              totalMaxScore,
              averagePercentage,
              completedActivities: Number(activityRows?.count || 0),
              overdueActivities: Number(overdueRows?.count || 0),
              grades: (gradeRows.results || []).map((grade) => ({
                ...grade,
                percentage: grade.max_score
                  ? Math.round((Number(grade.score || 0) / Number(grade.max_score)) * 100)
                  : null,
              })),
              lessonProgress: progressRows.results || [],
              feedback: feedbackRows.results || [],
            },
          }, 200, cors);
        }

        if (session.role !== "teacher") return json({ error: "Insufficient permissions" }, 403, cors);

        if (requestedStudentId) {
          const student = await env.DB.prepare(
            "SELECT id, name, stage, level FROM students WHERE id = ? AND teacher_id = ?",
          ).bind(requestedStudentId, session.user_id).first();
          if (!student) return json({ error: "Student not found" }, 404, cors);
          const [grades, progress, submissions, overdue, feedback] = await Promise.all([
            env.DB.prepare(`
              SELECT a.id AS activity_id, a.name AS activity_name, a.kind,
                     a.total_points, MAX(g.score) AS score, g.max_score,
                     COUNT(DISTINCT s.id) AS attempts,
                     MAX(s.submitted_at) AS submitted_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
              GROUP BY a.id ORDER BY submitted_at DESC
            `).bind(requestedStudentId, session.user_id).all(),
            env.DB.prepare(`
              SELECT l.id AS lesson_id, l.name AS lesson_name, lp.status, lp.progress_percent, lp.updated_at
              FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id
              WHERE lp.student_id = ? AND l.teacher_id = ? ORDER BY lp.updated_at DESC
            `).bind(requestedStudentId, session.user_id).all(),
            env.DB.prepare(`
              SELECT COUNT(*) AS count FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
            `).bind(requestedStudentId, session.user_id).first(),
            env.DB.prepare(`
              SELECT COUNT(*) AS count
              FROM activities a
              JOIN students st ON st.id = ?
              WHERE a.teacher_id = ? AND a.due_at IS NOT NULL AND a.due_at < ?
                AND (
                  EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id AND ast.student_id = st.id)
                  OR (
                    NOT EXISTS (SELECT 1 FROM activity_students ast WHERE ast.activity_id = a.id)
                    AND (
                      NOT EXISTS (SELECT 1 FROM activity_classes ac WHERE ac.activity_id = a.id)
                      OR EXISTS (
                        SELECT 1 FROM activity_classes ac
                        JOIN classes c ON c.id = ac.class_id AND c.active = 1
                        JOIN class_students cs ON cs.class_id = ac.class_id AND cs.student_id = st.id
                        WHERE ac.activity_id = a.id
                      )
                    )
                  )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM submissions s
                  WHERE s.activity_id = a.id AND s.student_id = ? AND s.status != 'draft'
                )
            `).bind(requestedStudentId, session.user_id, now, requestedStudentId).first(),
            env.DB.prepare(`
              SELECT f.id, f.content, f.private, f.created_at, a.name AS activity_name
              FROM feedback f JOIN submissions s ON s.id = f.submission_id
              JOIN activities a ON a.id = s.activity_id
              WHERE s.student_id = ? AND a.teacher_id = ?
              ORDER BY f.created_at DESC LIMIT 50
            `).bind(requestedStudentId, session.user_id).all(),
          ]);
          const scored = (grades.results || []).filter((grade) => grade.score !== null);
          const percentages = scored.map((grade) => {
            const maxScore = Number(grade.max_score || grade.total_points || 0);
            return maxScore > 0 ? (Number(grade.score) / maxScore) * 100 : 0;
          });
          const averagePercentage = percentages.length
            ? Math.round(percentages.reduce((sum, value) => sum + value, 0) / percentages.length)
            : 0;
          const totalScore = scored.reduce((sum, grade) => sum + Number(grade.score || 0), 0);
          const totalMaxScore = scored.reduce((sum, grade) => sum + Number(grade.max_score || grade.total_points || 0), 0);
          return json({
            report: {
              scope: "student",
              student,
              totalScore,
              totalMaxScore,
              averagePercentage,
              completedActivities: Number(submissions?.count || 0),
              overdueActivities: Number(overdue?.count || 0),
              grades: (grades.results || []).map((grade) => ({
                ...grade,
                percentage: grade.max_score
                  ? Math.round((Number(grade.score || 0) / Number(grade.max_score)) * 100)
                  : null,
              })),
              lessonProgress: progress.results || [],
              feedback: feedback.results || [],
            },
          }, 200, cors);
        }

        if (requestedClassId) {
          const classroom = await env.DB.prepare(
            "SELECT id, name FROM classes WHERE id = ? AND teacher_id = ?",
          ).bind(requestedClassId, session.user_id).first();
          if (!classroom) return json({ error: "Class not found" }, 404, cors);
          const students = await env.DB.prepare(`
            WITH class_members AS (
              SELECT st.id, st.name
              FROM class_students cs
              JOIN students st ON st.id = cs.student_id
              WHERE cs.class_id = ? AND st.teacher_id = ? AND st.active = 1
            ),
            student_scores AS (
              SELECT s.student_id,
                     AVG(100.0 * g.score / g.max_score) AS average_percentage
              FROM class_members cm
              JOIN submissions s ON s.student_id = cm.id AND s.status != 'draft'
              JOIN activities a ON a.id = s.activity_id AND a.teacher_id = ?
              JOIN grades g ON g.submission_id = s.id AND g.max_score > 0
              GROUP BY s.student_id
            )
            SELECT cm.id, cm.name,
                   ROUND(COALESCE(ss.average_percentage, 0)) AS averagePercentage
            FROM class_members cm
            LEFT JOIN student_scores ss ON ss.student_id = cm.id
            ORDER BY cm.name
          `).bind(requestedClassId, session.user_id, session.user_id).all();
          const studentReports = students.results || [];
          const classAverage = studentReports.length
            ? Math.round(studentReports.reduce((sum, row) => sum + Number(row.averagePercentage || 0), 0) / studentReports.length)
            : 0;
          return json({
            report: {
              scope: "class",
              class: classroom,
              classAverage,
              students: studentReports,
            },
          }, 200, cors);
        }

        const [counts, classReports] = await env.DB.batch([
          env.DB.prepare(`
            SELECT
              (SELECT COUNT(*) FROM students WHERE teacher_id = ? AND active = 1) AS student_count,
              (SELECT COUNT(*) FROM classes WHERE teacher_id = ? AND active = 1) AS class_count
          `).bind(session.user_id, session.user_id),
          env.DB.prepare(`
            WITH student_scores AS (
              SELECT st.id AS student_id,
                     AVG(100.0 * g.score / g.max_score) AS average_percentage
              FROM students st
              JOIN submissions s ON s.student_id = st.id AND s.status != 'draft'
              JOIN activities a ON a.id = s.activity_id AND a.teacher_id = ?
              JOIN grades g ON g.submission_id = s.id AND g.max_score > 0
              WHERE st.teacher_id = ? AND st.active = 1
              GROUP BY st.id
            )
            SELECT c.id, c.name, ROUND(AVG(ss.average_percentage)) AS averagePercentage
            FROM classes c
            LEFT JOIN class_students cs ON cs.class_id = c.id
            LEFT JOIN students st ON st.id = cs.student_id
              AND st.teacher_id = c.teacher_id AND st.active = 1
            LEFT JOIN student_scores ss ON ss.student_id = st.id
            WHERE c.teacher_id = ? AND c.active = 1
            GROUP BY c.id, c.name
            ORDER BY c.name
          `).bind(session.user_id, session.user_id, session.user_id),
        ]);
        const countRows = counts.results?.[0] || {};
        return json({
          report: {
            scope: "overview",
            studentCount: Number(countRows.student_count || 0),
            classCount: Number(countRows.class_count || 0),
            classComparison: (classReports.results || []).map((classroom) => ({
              ...classroom,
              averagePercentage: Number(classroom.averagePercentage || 0),
            })),
          },
        }, 200, cors);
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
          SELECT s.id, s.student_id, a.require_approval FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          WHERE s.id = ? AND a.teacher_id = ? AND s.status != 'draft'
        `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        const gradedAt = new Date().toISOString();
        await env.DB.prepare(`
          INSERT INTO grades (id, submission_id, teacher_id, score, max_score, graded_at, updated_at, approved_at, approved_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(submission_id) DO UPDATE SET
            teacher_id = excluded.teacher_id,
            score = excluded.score,
            max_score = excluded.max_score,
            graded_at = excluded.graded_at,
            updated_at = excluded.updated_at,
            approved_at = excluded.approved_at,
            approved_by = excluded.approved_by
        `).bind(
          randomId("grade-"), submissionId, session.user_id, score, maxScore, gradedAt, gradedAt,
          submission.require_approval ? null : gradedAt,
          submission.require_approval ? null : session.user_id,
        ).run();
        await env.DB.prepare("UPDATE submissions SET status = ?, updated_at = ? WHERE id = ?")
          .bind(submission.require_approval ? "submitted" : "graded", new Date().toISOString(), submissionId).run();
        await env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)",
        ).bind(
          randomId("notice-"),
          submission.student_id,
          submission.require_approval ? "تم تصحيح تسليمك وينتظر اعتماد النتيجة." : "تم اعتماد درجة لتسليمك.",
        ).run();
        return json({ ok: true }, 200, cors);
      }

      if (/^\/api\/submissions\/[^/]+\/approve$/.test(url.pathname) && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const submissionId = decodeURIComponent(url.pathname.split("/")[3] || "");
        const submission = await env.DB.prepare(`
          SELECT s.id, s.student_id, g.id AS grade_id
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          LEFT JOIN grades g ON g.submission_id = s.id
          WHERE s.id = ? AND a.teacher_id = ? AND s.status != 'draft'
        `).bind(submissionId, session.user_id).first();
        if (!submission || !submission.grade_id) return json({ error: "Submission or grade not found" }, 404, cors);
        const approvedAt = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare("UPDATE grades SET approved_at = ?, approved_by = ?, updated_at = ? WHERE submission_id = ?")
            .bind(approvedAt, session.user_id, approvedAt, submissionId),
          env.DB.prepare("UPDATE submissions SET status = 'graded', updated_at = ? WHERE id = ?")
            .bind(approvedAt, submissionId),
          env.DB.prepare(
            "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)",
          ).bind(randomId("notice-"), submission.student_id, "اعتمد المعلم نتيجة تسليمك."),
        ]);
        return json({ ok: true, approvedAt }, 200, cors);
      }

      if (url.pathname === "/api/grades/export.csv" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const rows = await env.DB.prepare(`
          SELECT st.name AS student_name, a.name AS activity_name, a.kind,
                 s.attempt_number, s.status, g.score, g.max_score, g.graded_at,
                 s.started_at, s.submitted_at, s.ended_at
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          JOIN students st ON st.id = s.student_id
          LEFT JOIN grades g ON g.submission_id = s.id
          WHERE a.teacher_id = ? AND s.status != 'draft'
          ORDER BY st.name, a.name, s.attempt_number
        `).bind(session.user_id).all();
        const headings = ["اسم الطالب", "النشاط", "النوع", "المحاولة", "الحالة", "الدرجة", "الدرجة القصوى", "تاريخ التصحيح", "وقت البداية", "وقت التسليم", "وقت النهاية"];
        const lines = [
          headings,
          ...(rows.results || []).map((row) => [
            row.student_name, row.activity_name, row.kind, row.attempt_number, row.status,
            row.score, row.max_score, row.graded_at, row.started_at, row.submitted_at, row.ended_at,
          ]),
        ].map((line) => line.map(csvCell).join(","));
        return new Response(`\uFEFF${lines.join("\r\n")}`, {
          headers: {
            ...cors,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="itqan-results.csv"',
            "Cache-Control": "no-store",
          },
        });
      }

      if (url.pathname === "/api/grades" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        const studentId = session.role === "teacher"
          ? String(url.searchParams.get("studentId") || "")
          : session.user_id;
        if (session.role === "teacher") {
          if (studentId) {
            const owned = await env.DB.prepare("SELECT id FROM students WHERE id = ? AND teacher_id = ?")
              .bind(studentId, session.user_id).first();
            if (!owned) return json({ error: "Student not found" }, 404, cors);
          }
        }
        const rows = studentId && session.role === "teacher"
          ? await env.DB.prepare(`
              SELECT a.id AS activity_id, a.name AS activity_name, a.kind, a.total_points,
                     s.id AS submission_id, s.status, g.score, g.max_score, g.graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
              ORDER BY g.graded_at DESC, s.submitted_at DESC LIMIT ? OFFSET ?
            `).bind(studentId, session.user_id, limit, offset).all()
          : studentId
          ? await env.DB.prepare(`
          SELECT a.id AS activity_id, a.name AS activity_name, a.kind, a.total_points,
                 s.id AS submission_id, s.status,
                 CASE WHEN a.show_grades = 1 THEN g.score ELSE NULL END AS score,
                 CASE WHEN a.show_grades = 1 THEN g.max_score ELSE NULL END AS max_score,
                 CASE WHEN a.show_grades = 1 THEN g.graded_at ELSE NULL END AS graded_at
          FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          LEFT JOIN grades g ON g.submission_id = s.id
          WHERE s.student_id = ? AND s.status != 'draft' AND a.show_grades = 1
          ORDER BY g.graded_at DESC, s.submitted_at DESC LIMIT ? OFFSET ?
        `).bind(studentId, limit, offset).all()
          : await env.DB.prepare(`
              SELECT a.id AS activity_id, a.name AS activity_name, a.kind, a.total_points,
                     s.id AS submission_id, st.id AS student_id, st.name AS student_name,
                     s.status, g.score, g.max_score, g.graded_at
              FROM submissions s
              JOIN activities a ON a.id = s.activity_id
              JOIN students st ON st.id = s.student_id
              LEFT JOIN grades g ON g.submission_id = s.id
              WHERE a.teacher_id = ?
              ORDER BY g.graded_at DESC, s.submitted_at DESC LIMIT ? OFFSET ?
            `).bind(session.user_id, limit, offset).all();
        const count = session.role === "teacher" && studentId
          ? await env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id=s.activity_id WHERE s.student_id=? AND a.teacher_id=? AND s.status!='draft'").bind(studentId, session.user_id).first()
          : session.role === "student"
            ? await env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id=s.activity_id WHERE s.student_id=? AND s.status!='draft' AND a.show_grades=1").bind(studentId).first()
            : await env.DB.prepare("SELECT COUNT(*) AS count FROM submissions s JOIN activities a ON a.id=s.activity_id WHERE a.teacher_id=?").bind(session.user_id).first();
        return json({ grades: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/feedback" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session || session.role !== "teacher") return json({ error: "Teacher authentication required" }, 403, cors);
        const body = await readJson(request);
        const submissionId = String(body.submissionId || "");
        const content = String(body.content || "").trim();
        if (!submissionId || !content) return json({ error: "submissionId and content are required" }, 400, cors);
        if (content.length > 10000) return json({ error: "Feedback is too long" }, 413, cors);
        const submission = await env.DB.prepare(`
          SELECT s.id, s.student_id FROM submissions s
          JOIN activities a ON a.id = s.activity_id
          WHERE s.id = ? AND a.teacher_id = ? AND s.status != 'draft'
        `).bind(submissionId, session.user_id).first();
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        await env.DB.prepare(
          "INSERT INTO feedback (id, submission_id, teacher_id, content, private) VALUES (?, ?, ?, ?, ?)",
        ).bind(randomId("feedback-"), submissionId, session.user_id, content, body.private === false ? 0 : 1).run();
        await env.DB.prepare(
          "INSERT INTO notifications (id, recipient_role, recipient_id, text) VALUES (?, 'student', ?, ?)",
        ).bind(randomId("notice-"), submission.student_id, "تمت إضافة تغذية راجعة جديدة لتسليمك").run();
        return json({ ok: true }, 201, cors);
      }

      if (url.pathname === "/api/feedback" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url);
        const submissionId = String(url.searchParams.get("submissionId") || "");
        if (!submissionId && session.role === "student") {
          const count = await env.DB.prepare(`
            SELECT COUNT(*) AS count FROM feedback f
            JOIN submissions s ON s.id = f.submission_id
            WHERE s.student_id = ? AND f.private = 0
          `).bind(session.user_id).first();
          const rows = await env.DB.prepare(`
            SELECT f.id, f.submission_id, f.content, f.created_at, a.name AS activity_name
            FROM feedback f
            JOIN submissions s ON s.id = f.submission_id
            JOIN activities a ON a.id = s.activity_id
            WHERE s.student_id = ? AND f.private = 0
            ORDER BY f.created_at DESC LIMIT ? OFFSET ?
          `).bind(session.user_id, limit, offset).all();
          return json({ feedback: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
        }
        if (!submissionId) return json({ error: "submissionId is required" }, 400, cors);
        let submission;
        if (session.role === "teacher") {
          submission = await env.DB.prepare(`
            SELECT s.id FROM submissions s
            JOIN activities a ON a.id = s.activity_id
            WHERE s.id = ? AND a.teacher_id = ? AND s.status != 'draft'
          `).bind(submissionId, session.user_id).first();
        } else {
          submission = await env.DB.prepare(
            "SELECT id FROM submissions WHERE id = ? AND student_id = ?",
          ).bind(submissionId, session.user_id).first();
        }
        if (!submission) return json({ error: "Submission not found" }, 404, cors);
        const rows = await env.DB.prepare(`
          SELECT id, content, private, created_at FROM feedback
          WHERE submission_id = ? AND (? = 'teacher' OR private = 0)
          ORDER BY created_at DESC LIMIT ? OFFSET ?
        `).bind(submissionId, session.role, limit, offset).all();
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM feedback WHERE submission_id = ? AND (? = 'teacher' OR private = 0)",
        ).bind(submissionId, session.role).first();
        return json({ feedback: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/notifications" && request.method === "GET") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        const { page, limit, offset } = parsePagination(url, 50);
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM notifications WHERE recipient_role = ? AND recipient_id = ?",
        ).bind(session.role, session.user_id).first();
        const rows = await env.DB.prepare(`
          SELECT id,
                 CASE
                   WHEN recipient_role = 'student' AND text LIKE 'تم اعتماد درجة تسليمك:%'
                     THEN 'تم اعتماد درجة لتسليمك.'
                   WHEN recipient_role = 'student' AND text LIKE 'تم تصحيح الاختبار تلقائيًا:%'
                     THEN 'تم تصحيح الاختبار تلقائيًا.'
                   ELSE text
                 END AS text,
                 read, created_at
          FROM notifications
          WHERE recipient_role = ? AND recipient_id = ?
          ORDER BY created_at DESC LIMIT ? OFFSET ?
        `).bind(session.role, session.user_id, limit, offset).all();
        return json({ notifications: rows.results || [], pagination: paginationMeta(count?.count, page, limit) }, 200, cors);
      }

      if (url.pathname === "/api/notifications/read" && request.method === "POST") {
        const session = await getSession(env, request);
        if (!session) return json({ error: "Authentication required" }, 401, cors);
        await env.DB.prepare(
          "UPDATE notifications SET read = 1 WHERE recipient_role = ? AND recipient_id = ?",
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
  },
};