import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerPackage = JSON.parse(readFileSync(join(root, "node_modules", "wrangler", "package.json"), "utf8"));
const wranglerBin = join(root, "node_modules", "wrangler", wranglerPackage.bin.wrangler);
const origin = "http://localhost:8000";
const teacherPassword = "QA-Teacher-Password-2026!";
const studentCodes = {
  alice: "QA-Student-Alice-2026",
  bob: "QA-Student-Bob-2026",
  carol: "QA-Student-Carol-2026",
};

let server;
let serverOutput = "";
let serverError = "";
let baseUrl = "";
let tempRoot = "";
let persistencePath = "";
let testConfigPath = "";
let teacherCookie = "";
let aliceCookie = "";
let aliceRememberCookie = "";
let bobCookie = "";
let carolCookie = "";
let classId = "";
let aliceId = "";
let bobId = "";
let carolId = "";
let lessonId = "";
let bookId = "";
let courseId = "";
let legacyLessonId = "";
let mediaId = "";
let orphanMediaId = "";
let publicMediaId = "";
let objectiveActivityId = "";
let objectiveQuestionId = "";
let manualActivityId = "";
let manualQuestionId = "";
let concurrentActivityId = "";
let targetedActivityId = "";
let objectiveSubmissionId = "";
let manualSubmissionId = "";

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

async function unusedPort() {
  const socket = createServer();
  await new Promise((resolveListen, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolveListen);
  });
  const { port } = socket.address();
  await new Promise((resolveClose, reject) => socket.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

function runWrangler(args, timeout = 120_000) {
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout,
    env: { ...process.env, CI: "1", NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" },
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Wrangler failed (${result.status}):\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}

async function waitForWorker() {
  const deadline = Date.now() + 45_000;
  let lastError = "";
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Local Worker exited before becoming ready.\n${serverOutput}\n${serverError}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
      lastError = `Health check returned ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await delay(200);
  }
  throw new Error(`Local Worker did not become ready: ${lastError}\n${serverOutput}\n${serverError}`);
}

before(async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "itqan-qa-"));
  persistencePath = join(tempRoot, "wrangler-state");
  testConfigPath = join(root, `wrangler.qa-${process.pid}-${randomUUID().slice(0, 8)}.toml`);
  const config = `name = "itqan-api-qa"
main = "src/worker.js"
compatibility_date = "2026-11-28"

[[d1_databases]]
binding = "DB"
database_name = "itqan_qa"
database_id = "00000000-0000-4000-8000-000000000001"
migrations_dir = "migrations"
remote = false

[[r2_buckets]]
binding = "itqan_media"
bucket_name = "itqan-qa-media"
`;

  try {
    writeFileSync(testConfigPath, config, { flag: "wx" });
    runWrangler([
      "d1", "migrations", "apply", "itqan_qa",
      "--local", "--persist-to", persistencePath,
      "--config", testConfigPath, "--force",
    ]);

    const port = await unusedPort();
    baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [
      wranglerBin, "dev", "--local", "--ip", "127.0.0.1",
      "--port", String(port), "--persist-to", persistencePath,
      "--config", testConfigPath, "--log-level", "error",
    ], {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, CI: "1", NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.setEncoding("utf8").on("data", (chunk) => { serverOutput += chunk; });
    server.stderr.setEncoding("utf8").on("data", (chunk) => { serverError += chunk; });
    await waitForWorker();
  } catch (error) {
    if (server && server.exitCode === null) server.kill();
    if (testConfigPath) rmSync(testConfigPath, { force: true });
    if (tempRoot) rmSync(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
    throw error;
  }
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await Promise.race([exited, delay(5000)]);
  }
  if (testConfigPath) rmSync(testConfigPath, { force: true });
  if (tempRoot) rmSync(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
});

async function api(path, {
  method = "GET",
  body,
  cookie = "",
  originHeader = origin,
  headers: extraHeaders = {},
} = {}) {
  const headers = new Headers({ Origin: originHeader, ...extraHeaders });
  const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  if (mutating && !headers.has("X-Itqan-Client")) headers.set("X-Itqan-Client", "1");
  let requestBody = body;
  if (body !== undefined && typeof body === "object" && !(body instanceof Uint8Array) && !(body instanceof ArrayBuffer)) {
    headers.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }
  if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(requestBody === undefined ? {} : { body: requestBody }),
  });
  const data = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : new Uint8Array(await response.arrayBuffer());
  return { response, data };
}

function sessionCookie(response) {
  const value = response.headers.get("set-cookie");
  assert.ok(value, "login response must set the session cookie");
  assert.match(value, /HttpOnly/i, "session cookie must be HttpOnly");
  return value.split(";", 1)[0];
}

function responseCookies(response) {
  return typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];
}

function namedCookie(response, name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = responseCookies(response)
    .map((cookie) => cookie.match(new RegExp(`(?:^|[,;]\\s*)${escapedName}=([^;,]*)`)))
    .find(Boolean);
  assert.ok(match, `response must set ${name}`);
  return `${name}=${match[1]}`;
}

test("local Worker integration QA", { timeout: 180_000 }, async (t) => {
  await t.test("health, request guards, and teacher authentication", async () => {
    const health = await api("/api/health");
    assert.equal(health.response.status, 200);
    assert.equal(health.data.service, "itqan-api");

    const unauthenticated = await api("/api/students");
    assert.equal(unauthenticated.response.status, 401);
    assert.equal(unauthenticated.data.error.code, "UNAUTHENTICATED");

    const blockedOrigin = await api("/api/auth/bootstrap-teacher", {
      method: "POST",
      originHeader: "https://not-allowed.example",
      body: { name: "QA Teacher", email: "teacher@example.test", password: teacherPassword },
    });
    assert.equal(blockedOrigin.response.status, 403);

    const bootstrap = await api("/api/auth/bootstrap-teacher", {
      method: "POST",
      body: { name: "QA Teacher", email: "teacher@example.test", password: teacherPassword },
    });
    assert.equal(bootstrap.response.status, 201);
    assert.equal(bootstrap.data.user.role, "teacher");
    teacherCookie = sessionCookie(bootstrap.response);
    assert.equal(bootstrap.response.headers.get("access-control-allow-origin"), origin);

    const duplicateBootstrap = await api("/api/auth/bootstrap-teacher", {
      method: "POST",
      body: { name: "Second Teacher", email: "second@example.test", password: teacherPassword },
    });
    assert.equal(duplicateBootstrap.response.status, 409);

    const wrongPassword = await api("/api/auth/teacher/login", {
      method: "POST",
      body: { email: "teacher@example.test", password: "wrong-password-2026" },
    });
    assert.equal(wrongPassword.response.status, 401);

    const teacherLogin = await api("/api/auth/teacher/login", {
      method: "POST",
      body: { email: "teacher@example.test", password: teacherPassword },
    });
    assert.equal(teacherLogin.response.status, 200);
    teacherCookie = sessionCookie(teacherLogin.response);
    assert.equal(teacherLogin.data.user.role, "teacher");
    assert.equal(Object.hasOwn(teacherLogin.data.user, "password_hash"), false);

    const me = await api("/api/auth/me", { cookie: teacherCookie });
    assert.equal(me.response.status, 200);
    assert.equal(me.data.user.id, teacherLogin.data.user.id);
  });

  await t.test("teacher creates students, class, lesson, questions, and media", async () => {
    const createStudent = async (name, code) => {
      const result = await api("/api/students", {
        method: "POST",
        cookie: teacherCookie,
        body: { name, code, stage: "middle", level: "A1" },
      });
      assert.equal(result.response.status, 201);
      return result.data.student.id;
    };
    aliceId = await createStudent("QA Alice", studentCodes.alice);
    bobId = await createStudent("QA Bob", studentCodes.bob);
    carolId = await createStudent("QA Carol", studentCodes.carol);

    const classroom = await api("/api/classes", {
      method: "POST",
      cookie: teacherCookie,
      body: { name: "QA class", studentIds: [aliceId, bobId] },
    });
    assert.equal(classroom.response.status, 201);
    classId = classroom.data.class.id;

    const invalidUpload = await api("/api/media", {
      method: "PUT",
      cookie: teacherCookie,
      headers: { "Content-Type": "application/pdf", "X-Itqan-Filename": "invalid.pdf" },
      body: new TextEncoder().encode("not a PDF"),
    });
    assert.equal(invalidUpload.response.status, 415);

    const pngBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const upload = await api("/api/media?alt=QA%20image&visibility=private", {
      method: "PUT",
      cookie: teacherCookie,
      headers: { "Content-Type": "image/png", "X-Itqan-Filename": "qa.png" },
      body: pngBytes,
    });
    assert.equal(upload.response.status, 201);
    mediaId = upload.data.media.id;

    for (const [mimeType, filename] of [["audio/mp4", "recording.m4a"], ["audio/webm", "recording.webm"]]) {
      const audioUpload = await api("/api/media?visibility=public", {
        method: "PUT",
        cookie: teacherCookie,
        headers: { "Content-Type": mimeType, "X-Itqan-Filename": filename },
        body: new Uint8Array(16).fill(1),
      });
      assert.equal(audioUpload.response.status, 201, `${mimeType} uploads should be accepted`);
    }

    const orphanUpload = await api("/api/media?visibility=private", {
      method: "PUT",
      cookie: teacherCookie,
      headers: { "Content-Type": "image/png", "X-Itqan-Filename": "private-unattached.png" },
      body: pngBytes,
    });
    assert.equal(orphanUpload.response.status, 201);
    orphanMediaId = orphanUpload.data.media.id;

    const publicUpload = await api("/api/media?visibility=public", {
      method: "PUT",
      cookie: teacherCookie,
      headers: { "Content-Type": "image/png", "X-Itqan-Filename": "public.png" },
      body: pngBytes,
    });
    assert.equal(publicUpload.response.status, 201);
    publicMediaId = publicUpload.data.media.id;

    const download = await api(`/api/media/${encodeURIComponent(mediaId)}`, { cookie: teacherCookie });
    assert.equal(download.response.status, 200);
    assert.deepEqual(download.data, pngBytes);

    const book = await api("/api/books", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        name: "QA textbook",
        status: "published",
        subject: "English",
        bookUrl: "https://example.com/qa-textbook",
        summaryPath: `/api/media/${publicMediaId}`,
      },
    });
    assert.equal(book.response.status, 201);
    bookId = book.data.book.id;

    const course = await api("/api/courses", {
      method: "POST",
      cookie: teacherCookie,
      body: { name: "QA unit", bookId, status: "published", unitNumber: 1 },
    });
    assert.equal(course.response.status, 201);
    courseId = course.data.course.id;

    const lesson = await api("/api/lessons", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        name: "QA published lesson",
        description: "Integration fixture",
        courseId,
        status: "published",
        content: "<p>Lesson is visible to assigned students.</p>",
        pages: [
          { id: "cloud-page-html", title: "HTML page", pageType: "html", html: "<h2>Cloud page</h2><p>Editable content</p>" },
          { id: "cloud-page-video", title: "Video page", pageType: "youtube", youtubeUrl: "https://youtu.be/abcdefghijk" },
        ],
        summary: { concepts: "Cloud summary" },
        book: { title: "Cloud book" },
        blocks: [{ type: "vocabulary", word: "lesson", translation: "درس" }],
        classIds: [classId],
        mediaIds: [mediaId],
      },
    });
    assert.equal(lesson.response.status, 201);
    lessonId = lesson.data.lesson.id;
    const cloudLessonUpdate = await api(`/api/lessons/${encodeURIComponent(lessonId)}`, {
      method: "PATCH",
      cookie: teacherCookie,
      body: { blocks: [] },
    });
    assert.equal(cloudLessonUpdate.response.status, 200);
    const savedCloudLesson = await api(`/api/lessons/${encodeURIComponent(lessonId)}`, { cookie: teacherCookie });
    const savedCloudPages = savedCloudLesson.data.blocks.find((block) => block.type === "legacy_pages");
    assert.equal(savedCloudPages.pages.length, 2, "updating standard blocks must preserve cloud lesson pages");
    assert.equal(savedCloudPages.pages[0].pageType, "html");
    assert.equal(savedCloudPages.pages[1].pageType, "youtube");
    assert.equal(savedCloudPages.summary.concepts, "Cloud summary");
    assert.deepEqual(savedCloudLesson.data.blocks.filter((block) => block.type === "vocabulary"), []);
    const updatedPages = savedCloudPages.pages.map((page, index) => index === 0
      ? { ...page, html: "<h2>Updated cloud page</h2>" }
      : page);
    const cloudPagesUpdate = await api(`/api/lessons/${encodeURIComponent(lessonId)}`, {
      method: "PATCH",
      cookie: teacherCookie,
      body: { pages: updatedPages, summary: savedCloudPages.summary, book: savedCloudPages.book },
    });
    assert.equal(cloudPagesUpdate.response.status, 200);
    const updatedCloudLesson = await api(`/api/lessons/${encodeURIComponent(lessonId)}`, { cookie: teacherCookie });
    assert.equal(updatedCloudLesson.data.blocks.find((block) => block.type === "legacy_pages").pages[0].html, "<h2>Updated cloud page</h2>");
    assert.match(updatedCloudLesson.data.sections[0].content_html, /Updated cloud page/);

    const localSync = await api("/api/lessons/sync-local", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        lessons: [{
          id: "legacy-qa-lesson",
          name: "QA legacy lesson",
          description: "Imported local lesson",
          date: new Date().toISOString().slice(0, 10),
          pages: [
            { id: "legacy-page-visible", title: "Visible page", pageType: "text", text: "Legacy lesson content" },
            { id: "legacy-page-hidden", title: "Hidden page", pageType: "text", text: "Teacher-only content", hidden: true },
          ],
        }],
      },
    });
    assert.equal(localSync.response.status, 200);
    legacyLessonId = localSync.data.lessons[0].id;
    const localSyncReplay = await api("/api/lessons/sync-local", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        lessons: [{
          id: "legacy-qa-lesson",
          name: "QA legacy lesson",
          description: "Imported local lesson",
          date: new Date().toISOString().slice(0, 10),
          pages: [
            { id: "legacy-page-visible", title: "Visible page", pageType: "text", text: "Updated legacy lesson content" },
            { id: "legacy-page-hidden", title: "Hidden page", pageType: "text", text: "Teacher-only content", hidden: true },
          ],
        }],
      },
    });
    assert.equal(localSyncReplay.response.status, 200);
    assert.equal(localSyncReplay.data.lessons[0].id, legacyLessonId);

    const objective = await api("/api/activities", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        lessonId,
        classIds: [classId],
        name: "QA objective quiz",
        kind: "exam",
        status: "published",
        maxAttempts: 3,
        totalPoints: 10,
        showGrades: false,
        showAnswers: false,
      },
    });
    assert.equal(objective.response.status, 201);
    objectiveActivityId = objective.data.activity.id;

    const objectiveQuestion = await api("/api/questions", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        activityId: objectiveActivityId,
        code: "QA-OBJECTIVE-1",
        prompt: "Choose the correct answer",
        type: "multiple_choice",
        points: 10,
        options: [
          { text: "Correct option", isCorrect: true },
          { text: "Incorrect option", isCorrect: false },
        ],
      },
    });
    assert.equal(objectiveQuestion.response.status, 201);
    objectiveQuestionId = objectiveQuestion.data.question.id;

    const manual = await api("/api/activities", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        lessonId,
        classIds: [classId],
        name: "QA written assignment",
        kind: "homework",
        status: "published",
        maxAttempts: 1,
        totalPoints: 5,
        showGrades: true,
        showAnswers: false,
      },
    });
    assert.equal(manual.response.status, 201);
    manualActivityId = manual.data.activity.id;

    const manualQuestion = await api("/api/questions", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        activityId: manualActivityId,
        code: "QA-WRITTEN-1",
        prompt: "Write a short response",
        type: "long_answer",
        points: 5,
        correctAnswer: "teacher-only model answer",
      },
    });
    assert.equal(manualQuestion.response.status, 201);
    manualQuestionId = manualQuestion.data.question.id;

    const concurrent = await api("/api/activities", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        name: "QA concurrent quiz",
        kind: "exam",
        status: "published",
        maxAttempts: 3,
        totalPoints: 1,
      },
    });
    assert.equal(concurrent.response.status, 201);
    concurrentActivityId = concurrent.data.activity.id;
    const concurrentQuestion = await api("/api/questions", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        activityId: concurrentActivityId,
        code: "QA-CONCURRENT-1",
        prompt: "Concurrent retry question",
        type: "multiple_choice",
        points: 1,
        options: [
          { text: "Right", isCorrect: true },
          { text: "Wrong", isCorrect: false },
        ],
      },
    });
    assert.equal(concurrentQuestion.response.status, 201);

    const targeted = await api("/api/activities", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        classIds: [classId],
        studentIds: [carolId],
        name: "QA directly targeted homework",
        kind: "homework",
        status: "published",
      },
    });
    assert.equal(targeted.response.status, 201);
    targetedActivityId = targeted.data.activity.id;
    const targetedDetails = await api(`/api/activities/${encodeURIComponent(targetedActivityId)}`, { cookie: teacherCookie });
    assert.deepEqual(targetedDetails.data.activity.classIds, [classId]);
    assert.deepEqual(targetedDetails.data.activity.studentIds, [carolId]);
  });

  await t.test("student login, class scope, private media, and answer redaction", async () => {
    const wrongCode = await api("/api/auth/student/login", {
      method: "POST",
      body: { name: "QA Alice", code: "incorrect-code" },
    });
    assert.equal(wrongCode.response.status, 401);

    const login = async (name, code) => {
      const result = await api("/api/auth/student/login", {
        method: "POST",
        body: { name, code },
      });
      assert.equal(result.response.status, 200);
      return sessionCookie(result.response);
    };
    const rememberedLogin = await api("/api/auth/student/login", {
      method: "POST",
      body: { name: "QA Alice", code: studentCodes.alice, remember: true },
    });
    assert.equal(rememberedLogin.response.status, 200);
    aliceCookie = sessionCookie(rememberedLogin.response);
    aliceRememberCookie = namedCookie(rememberedLogin.response, `itqan_student_${aliceId}`);
    const rememberedCookieHeader = responseCookies(rememberedLogin.response)
      .find((cookie) => cookie.includes(`itqan_student_${aliceId}=`));
    assert.match(rememberedCookieHeader, /HttpOnly/i);
    assert.match(rememberedCookieHeader, /Max-Age=2592000/i);

    const oldRememberCookie = aliceRememberCookie;
    const restoredLogin = await api("/api/auth/student/account/restore", {
      method: "POST",
      cookie: aliceRememberCookie,
      body: { studentId: aliceId },
    });
    assert.equal(restoredLogin.response.status, 200);
    assert.equal(restoredLogin.data.user.id, aliceId);
    aliceCookie = sessionCookie(restoredLogin.response);
    aliceRememberCookie = namedCookie(restoredLogin.response, `itqan_student_${aliceId}`);
    assert.notEqual(aliceRememberCookie, oldRememberCookie, "restoring an account must rotate its remembered cookie");

    const revokedRememberCookie = await api("/api/auth/student/account/restore", {
      method: "POST",
      cookie: oldRememberCookie,
      body: { studentId: aliceId },
    });
    assert.equal(revokedRememberCookie.response.status, 401, "the previous remembered cookie must be revoked");

    bobCookie = await login("QA Bob", studentCodes.bob);
    carolCookie = await login("QA Carol", studentCodes.carol);

    const aliceMe = await api("/api/auth/me", { cookie: aliceCookie });
    assert.equal(aliceMe.response.status, 200);
    assert.equal(aliceMe.data.user.role, "student");
    assert.equal(aliceMe.data.user.id, aliceId);

    const aliceClasses = await api("/api/classes", { cookie: aliceCookie });
    assert.equal(aliceClasses.response.status, 200);
    assert.deepEqual(aliceClasses.data.classes.map((item) => item.id), [classId]);
    const carolClasses = await api("/api/classes", { cookie: carolCookie });
    assert.deepEqual(carolClasses.data.classes, []);

    const aliceLessons = await api("/api/lessons", { cookie: aliceCookie });
    assert.ok(aliceLessons.data.lessons.some((item) => item.id === lessonId));
    const aliceBooks = await api("/api/books", { cookie: aliceCookie });
    const aliceBook = aliceBooks.data.books.find((item) => item.id === bookId);
    assert.ok(aliceBook);
    assert.equal(aliceBook.book_url, "https://example.com/qa-textbook");
    assert.equal(aliceBook.summary_path, `/api/media/${publicMediaId}`);
    const aliceCourses = await api("/api/courses", { cookie: aliceCookie });
    assert.ok(aliceCourses.data.courses.some((item) => item.id === courseId));
    const aliceLegacyLesson = await api(`/api/lessons/${encodeURIComponent(legacyLessonId)}`, { cookie: aliceCookie });
    assert.equal(aliceLegacyLesson.response.status, 200);
    const studentLegacyPages = aliceLegacyLesson.data.blocks.find((block) => block.type === "legacy_pages").pages;
    assert.equal(studentLegacyPages.length, 1);
    assert.equal(studentLegacyPages[0].text, "Updated legacy lesson content");
    const teacherLegacyLesson = await api(`/api/lessons/${encodeURIComponent(legacyLessonId)}`, { cookie: teacherCookie });
    assert.equal(teacherLegacyLesson.data.blocks.find((block) => block.type === "legacy_pages").pages.length, 2);
    const carolLessons = await api("/api/lessons", { cookie: carolCookie });
    assert.equal(carolLessons.data.lessons.some((item) => item.id === lessonId), false);
    const carolBooks = await api("/api/books", { cookie: carolCookie });
    assert.ok(carolBooks.data.books.some((item) => item.id === bookId));

    const studentClassCreate = await api("/api/classes", {
      method: "POST",
      cookie: aliceCookie,
      body: { name: "forbidden class" },
    });
    assert.equal(studentClassCreate.response.status, 403);
    const studentQuestionCreate = await api("/api/questions", {
      method: "POST",
      cookie: aliceCookie,
      body: { code: "FORBIDDEN", prompt: "No", type: "written" },
    });
    assert.equal(studentQuestionCreate.response.status, 403);

    const privateMediaBeforeLesson = await api(`/api/media/${encodeURIComponent(orphanMediaId)}`, { cookie: aliceCookie });
    assert.equal(privateMediaBeforeLesson.response.status, 404);

    const aliceMedia = await api(`/api/media/${encodeURIComponent(mediaId)}`, { cookie: aliceCookie });
    assert.equal(aliceMedia.response.status, 200);
    assert.deepEqual(aliceMedia.data, Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const carolMedia = await api(`/api/media/${encodeURIComponent(mediaId)}`, { cookie: carolCookie });
    assert.equal(carolMedia.response.status, 404);
    const publicMedia = await api(`/api/media/${encodeURIComponent(publicMediaId)}`, { cookie: carolCookie });
    assert.equal(publicMedia.response.status, 200);

    const studentActivity = await api(`/api/activities/${encodeURIComponent(objectiveActivityId)}`, { cookie: aliceCookie });
    assert.equal(studentActivity.response.status, 200);
    const studentQuestion = studentActivity.data.questions.find((item) => item.id === objectiveQuestionId);
    assert.ok(studentQuestion);
    assert.equal(Object.hasOwn(studentQuestion, "correct_answer"), false);
    assert.equal(Object.hasOwn(studentQuestion.options[0], "is_correct"), false);

    const unavailableActivity = await api(`/api/activities/${encodeURIComponent(objectiveActivityId)}`, { cookie: carolCookie });
    assert.equal(unavailableActivity.response.status, 404);

    const carolActivities = await api("/api/activities", { cookie: carolCookie });
    assert.ok(carolActivities.data.activities.some((item) => item.id === targetedActivityId));
    const aliceActivities = await api("/api/activities", { cookie: aliceCookie });
    assert.equal(aliceActivities.data.activities.some((item) => item.id === targetedActivityId), false);
    const carolTargetedActivity = await api(`/api/activities/${encodeURIComponent(targetedActivityId)}`, { cookie: carolCookie });
    assert.equal(carolTargetedActivity.response.status, 200);
    const unavailableTargetedActivity = await api(`/api/activities/${encodeURIComponent(targetedActivityId)}`, { cookie: aliceCookie });
    assert.equal(unavailableTargetedActivity.response.status, 404);
  });

  await t.test("submission, auto/manual grading, privacy, and duplicate retries", async () => {
    const teacherActivity = await api(`/api/activities/${encodeURIComponent(objectiveActivityId)}`, { cookie: teacherCookie });
    const teacherQuestion = teacherActivity.data.questions.find((item) => item.id === objectiveQuestionId);
    const correctOption = teacherQuestion.options.find((item) => item.is_correct);
    assert.ok(correctOption);

    const operationId = `qa-${randomUUID()}`;
    const answerBody = {
      activityId: objectiveActivityId,
      clientSubmissionId: operationId,
      answers: [{ questionId: objectiveQuestionId, optionId: correctOption.id }],
    };
    const submitted = await api("/api/submissions", { method: "POST", cookie: aliceCookie, body: answerBody });
    assert.equal(submitted.response.status, 201);
    assert.equal(submitted.data.autoGraded, true);
    assert.equal(submitted.data.score, null);
    objectiveSubmissionId = submitted.data.submissionId;

    const replay = await api("/api/submissions", { method: "POST", cookie: aliceCookie, body: answerBody });
    assert.equal(replay.response.status, 200);
    assert.equal(replay.data.idempotentReplay, true);
    assert.equal(replay.data.submissionId, objectiveSubmissionId);

    const hiddenSubmission = await api(`/api/submissions/${encodeURIComponent(objectiveSubmissionId)}`, { cookie: aliceCookie });
    assert.equal(hiddenSubmission.response.status, 200);
    assert.equal(Object.hasOwn(hiddenSubmission.data.answers[0], "correct_answer"), false);
    assert.equal(Object.hasOwn(hiddenSubmission.data.answers[0], "is_correct"), false);
    assert.equal(Object.hasOwn(hiddenSubmission.data.answers[0], "points_awarded"), false);

    const otherStudentSubmission = await api(`/api/submissions/${encodeURIComponent(objectiveSubmissionId)}`, { cookie: bobCookie });
    assert.equal(otherStudentSubmission.response.status, 404);
    const studentGradeMutation = await api("/api/grades", {
      method: "POST",
      cookie: aliceCookie,
      body: { submissionId: objectiveSubmissionId, score: 10, maxScore: 10 },
    });
    assert.equal(studentGradeMutation.response.status, 403);
    const hiddenGrades = await api("/api/grades", { cookie: aliceCookie });
    assert.equal(hiddenGrades.response.status, 200);
    assert.equal(hiddenGrades.data.grades.some((item) => item.submission_id === objectiveSubmissionId), false);

    const manualSubmit = await api("/api/submissions", {
      method: "POST",
      cookie: aliceCookie,
      body: {
        activityId: manualActivityId,
        clientSubmissionId: `qa-${randomUUID()}`,
        answers: [{ questionId: manualQuestionId, text: "student response" }],
      },
    });
    assert.equal(manualSubmit.response.status, 201);
    assert.equal(manualSubmit.data.autoGraded, false);
    manualSubmissionId = manualSubmit.data.submissionId;

    const teacherAnswers = await api(`/api/submissions/${encodeURIComponent(manualSubmissionId)}`, { cookie: teacherCookie });
    assert.equal(teacherAnswers.response.status, 200);
    assert.equal(teacherAnswers.data.answers[0].text_answer, "student response");
    assert.equal(teacherAnswers.data.answers[0].correct_answer, "teacher-only model answer");

    const manualHidden = await api(`/api/submissions/${encodeURIComponent(manualSubmissionId)}`, { cookie: aliceCookie });
    assert.equal(Object.hasOwn(manualHidden.data.answers[0], "correct_answer"), false);

    const grade = await api("/api/grades", {
      method: "POST",
      cookie: teacherCookie,
      body: { submissionId: manualSubmissionId, score: 4, maxScore: 5 },
    });
    assert.equal(grade.response.status, 200);
    const studentGrades = await api("/api/grades", { cookie: aliceCookie });
    const visibleGrade = studentGrades.data.grades.find((item) => item.submission_id === manualSubmissionId);
    assert.equal(visibleGrade.score, 4);
    assert.equal(visibleGrade.max_score, 5);

    const releaseAnswers = await api(`/api/activities/${encodeURIComponent(manualActivityId)}`, {
      method: "PATCH",
      cookie: teacherCookie,
      body: { showAnswers: true },
    });
    assert.equal(releaseAnswers.response.status, 200);
    const disclosed = await api(`/api/submissions/${encodeURIComponent(manualSubmissionId)}`, { cookie: aliceCookie });
    assert.equal(disclosed.data.answers[0].correct_answer, "teacher-only model answer");

    const concurrentActivity = await api(`/api/activities/${encodeURIComponent(concurrentActivityId)}`, { cookie: aliceCookie });
    const concurrentQuestion = concurrentActivity.data.questions[0];
    const concurrentOption = concurrentQuestion.options[0];
    const concurrentBody = {
      activityId: concurrentActivityId,
      clientSubmissionId: `qa-concurrent-${randomUUID()}`,
      answers: [{ questionId: concurrentQuestion.id, optionId: concurrentOption.id }],
    };
    const [first, second] = await Promise.all([
      api("/api/submissions", { method: "POST", cookie: aliceCookie, body: concurrentBody }),
      api("/api/submissions", { method: "POST", cookie: aliceCookie, body: concurrentBody }),
    ]);
    assert.ok([200, 201].includes(first.response.status));
    assert.ok([200, 201].includes(second.response.status));
    assert.equal(first.data.submissionId, second.data.submissionId);

    const bobActivity = await api(`/api/activities/${encodeURIComponent(objectiveActivityId)}`, { cookie: bobCookie });
    const bobQuestion = bobActivity.data.questions.find((item) => item.id === objectiveQuestionId);
    const clientSubmissionId = `qa-offline-${randomUUID()}`;
    const draftBody = {
      activityId: objectiveActivityId,
      clientSubmissionId,
      answers: [{ questionId: objectiveQuestionId, optionId: bobQuestion.options[0].id }],
    };
    const savedDraft = await api("/api/submissions/draft", {
      method: "POST",
      cookie: bobCookie,
      body: draftBody,
    });
    assert.equal(savedDraft.response.status, 200);
    assert.equal(savedDraft.data.status, "draft");
    const updatedDraft = await api("/api/submissions/draft", {
      method: "POST",
      cookie: bobCookie,
      body: { ...draftBody, answers: [{ questionId: objectiveQuestionId, optionId: bobQuestion.options[1].id }] },
    });
    assert.equal(updatedDraft.response.status, 200);
    assert.equal(updatedDraft.data.submissionId, savedDraft.data.submissionId);

    const reconnectedSubmit = await api("/api/submissions", {
      method: "POST",
      cookie: bobCookie,
      body: { ...draftBody, answers: [{ questionId: objectiveQuestionId, optionId: bobQuestion.options[1].id }] },
    });
    assert.equal(reconnectedSubmit.response.status, 201);
    assert.equal(reconnectedSubmit.data.submissionId, savedDraft.data.submissionId);
    const retryAfterLostResponse = await api("/api/submissions", {
      method: "POST",
      cookie: bobCookie,
      body: { ...draftBody, answers: [{ questionId: objectiveQuestionId, optionId: bobQuestion.options[1].id }] },
    });
    assert.equal(retryAfterLostResponse.response.status, 200);
    assert.equal(retryAfterLostResponse.data.idempotentReplay, true);
    assert.equal(retryAfterLostResponse.data.submissionId, savedDraft.data.submissionId);
  });

  await t.test("cloud writing questions, word limits, attempts, privacy, and teacher grading", async () => {
    const savedQuestion = await api("/api/writing-questions", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        localQuestionId: "local-writing-question-1",
        lessonId: "local-lesson-1",
        pageId: "local-page-1",
        lessonName: "Writing lesson",
        pageTitle: "Essay page",
        prompt: "Write about your favorite book",
        instructions: "Use complete sentences.",
        responseType: "essay",
        minWords: 2,
        maxWords: 10,
        modelAnswer: "This model answer is private to the teacher.",
        rubric: ["Clear ideas", "Correct grammar"],
        requiredElements: ["book title"],
        maxAttempts: 2,
        allowResubmission: true,
        allowEditAfterSubmit: true,
        published: true,
      },
    });
    assert.equal(savedQuestion.response.status, 200);
    const writingQuestionId = savedQuestion.data.question.id;

    const studentQuestions = await api("/api/writing-questions", { cookie: aliceCookie });
    const visibleQuestion = studentQuestions.data.questions.find((item) => item.id === writingQuestionId);
    assert.ok(visibleQuestion);
    assert.deepEqual(visibleQuestion.rubric, ["Clear ideas", "Correct grammar"]);
    assert.equal(Object.hasOwn(visibleQuestion, "modelAnswer"), false);

    const invalidLength = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "too",
        mode: "new",
        clientSubmissionId: `writing-${randomUUID()}`,
      },
    });
    assert.equal(invalidLength.response.status, 400);

    const firstClientId = `writing-${randomUUID()}`;
    const firstResponse = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "My favorite book is The Hobbit.",
        mode: "new",
        clientSubmissionId: firstClientId,
      },
    });
    assert.equal(firstResponse.response.status, 201);
    assert.equal(firstResponse.data.attemptNumber, 1);
    const replay = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "My favorite book is The Hobbit.",
        mode: "new",
        clientSubmissionId: firstClientId,
      },
    });
    assert.equal(replay.data.idempotentReplay, true);
    assert.equal(replay.data.submissionId, firstResponse.data.submissionId);

    const edited = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "My favorite book is The Hobbit, a wonderful story.",
        mode: "edit",
        clientSubmissionId: `writing-${randomUUID()}`,
      },
    });
    assert.equal(edited.response.status, 200);
    assert.equal(edited.data.submissionId, firstResponse.data.submissionId);
    assert.equal(edited.data.attemptNumber, 1);

    const teacherQuestion = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}`, { cookie: teacherCookie });
    assert.equal(teacherQuestion.data.question.modelAnswer, "This model answer is private to the teacher.");
    const responses = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, { cookie: teacherCookie });
    assert.equal(responses.data.submissions.length, 1);
    assert.equal(responses.data.submissions[0].response_text, "My favorite book is The Hobbit, a wonderful story.");

    const studentView = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}`, { cookie: aliceCookie });
    assert.equal(Object.hasOwn(studentView.data.question, "modelAnswer"), false);
    assert.equal(studentView.data.question.submissions[0].response_text, "My favorite book is The Hobbit, a wonderful story.");

    const graded = await api(`/api/writing-submissions/${encodeURIComponent(firstResponse.data.submissionId)}/grade`, {
      method: "POST",
      cookie: teacherCookie,
      body: { score: 88.5, feedback: "Clear ideas; check punctuation." },
    });
    assert.equal(graded.response.status, 200);
    const afterGrade = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}`, { cookie: aliceCookie });
    assert.equal(afterGrade.data.question.submissions[0].score, 88.5);
    assert.equal(afterGrade.data.question.submissions[0].feedback, "Clear ideas; check punctuation.");

    const secondAttempt = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "Another answer with enough words for this writing task.",
        mode: "new",
        clientSubmissionId: `writing-${randomUUID()}`,
      },
    });
    assert.equal(secondAttempt.response.status, 201);
    assert.equal(secondAttempt.data.attemptNumber, 2);

    const thirdAttempt = await api(`/api/writing-questions/${encodeURIComponent(writingQuestionId)}/submissions`, {
      method: "POST",
      cookie: aliceCookie,
      body: {
        response: "One more answer with enough words for a third submission.",
        mode: "new",
        clientSubmissionId: `writing-${randomUUID()}`,
      },
    });
    assert.equal(thirdAttempt.response.status, 409);

    const studentGradeMutation = await api(`/api/writing-submissions/${encodeURIComponent(secondAttempt.data.submissionId)}/grade`, {
      method: "POST",
      cookie: aliceCookie,
      body: { score: 100, feedback: "" },
    });
    assert.equal(studentGradeMutation.response.status, 403);
  });

  await t.test("student code, upload validation, and session revocation", async () => {
    const badCode = await api("/api/auth/student/login", {
      method: "POST",
      body: { name: "QA Alice", code: "wrong-code-again" },
    });
    assert.equal(badCode.response.status, 401);

    const logout = await api("/api/auth/logout", { method: "POST", cookie: aliceCookie, body: {} });
    assert.equal(logout.response.status, 200);
    const revoked = await api("/api/classes", { cookie: aliceCookie });
    assert.equal(revoked.response.status, 401);

    const forget = await api("/api/auth/student/account/forget", {
      method: "POST",
      cookie: aliceRememberCookie,
      body: { studentId: aliceId },
    });
    assert.equal(forget.response.status, 200);
    assert.match(responseCookies(forget.response).join(","), new RegExp(`itqan_student_${aliceId}=;.*Max-Age=0`));
    const forgottenRestore = await api("/api/auth/student/account/restore", {
      method: "POST",
      cookie: aliceRememberCookie,
      body: { studentId: aliceId },
    });
    assert.equal(forgottenRestore.response.status, 401, "forgetting an account must revoke its remembered cookie");
  });

  await t.test("legacy local content appears in the cloud student account", async () => {
    const imported = await api("/api/migration/import", {
      method: "POST",
      cookie: teacherCookie,
      body: {
        state: {
          students: [{ id: "legacy-student", name: "Legacy QA Student" }],
          lessons: [{
            id: "legacy-cloud-lesson",
            name: "Legacy QA Lesson",
            date: new Date().toISOString().slice(0, 10),
            pages: [{ id: "legacy-cloud-page", title: "Imported page", pageType: "text", text: "Old lesson content" }],
          }],
          questions: [{
            id: "legacy-cloud-question",
            code: "MIGRATION-QA",
            lessonId: "legacy-cloud-lesson",
            prompt: "Choose the correct answer",
            type: "اختيار من متعدد",
            answers: ["Correct", "Incorrect"],
            correct: "Correct",
          }],
          homework: [{
            id: "legacy-cloud-homework",
            name: "Legacy QA Homework",
            date: new Date().toISOString().slice(0, 10),
            type: "اختيار من متعدد",
            assignment: {
              choice: {
                prompt: "Pick the migrated answer",
                mode: "quiz",
                options: [{ id: "legacy-choice-a", text: "Right" }, { id: "legacy-choice-b", text: "Wrong" }],
                correctOptionIds: ["legacy-choice-a"],
                multipleAnswers: false,
              },
            },
          }],
          exams: [{
            id: "legacy-cloud-exam",
            name: "Legacy QA Exam",
            date: new Date().toISOString().slice(0, 10),
            questionIds: ["legacy-cloud-question"],
          }],
        },
      },
    });
    assert.equal(imported.response.status, 200);
    assert.equal(imported.data.migrated.students, 1);
    assert.equal(imported.data.migrated.lessons, 1);
    assert.equal(imported.data.migrated.activities, 2);

    const credential = imported.data.credentials.find((item) => item.name === "Legacy QA Student");
    assert.ok(credential?.loginCode);
    const studentLogin = await api("/api/auth/student/login", {
      method: "POST",
      body: { name: credential.name, code: credential.loginCode },
    });
    assert.equal(studentLogin.response.status, 200);
    const importedStudentCookie = sessionCookie(studentLogin.response);

    const studentLessons = await api("/api/lessons", { cookie: importedStudentCookie });
    const importedLesson = studentLessons.data.lessons.find((item) => item.name === "Legacy QA Lesson");
    assert.ok(importedLesson, "the imported lesson should be available to its new student account");
    const lessonDetail = await api(`/api/lessons/${encodeURIComponent(importedLesson.id)}`, { cookie: importedStudentCookie });
    assert.equal(lessonDetail.data.blocks.find((block) => block.type === "legacy_pages").pages[0].text, "Old lesson content");

    const studentActivities = await api("/api/activities", { cookie: importedStudentCookie });
    const importedExam = studentActivities.data.activities.find((item) => item.name === "Legacy QA Exam");
    const importedHomework = studentActivities.data.activities.find((item) => item.name === "Legacy QA Homework");
    assert.ok(importedExam, "the imported activity should be available to its new student account");
    assert.ok(importedHomework, "the imported homework should be available to its new student account");
    const examDetail = await api(`/api/activities/${encodeURIComponent(importedExam.id)}`, { cookie: importedStudentCookie });
    assert.equal(examDetail.data.questions.length, 1, "selected legacy question should be linked to the imported exam");
    assert.equal(examDetail.data.questions[0].options.length, 2);
    const homeworkDetail = await api(`/api/activities/${encodeURIComponent(importedHomework.id)}`, { cookie: importedStudentCookie });
    assert.equal(homeworkDetail.data.questions[0].prompt, "Pick the migrated answer");
    assert.equal(homeworkDetail.data.questions[0].options.length, 2);
  });
});
