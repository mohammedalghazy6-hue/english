const inFlightApiReads = new Map();
let apiReadSessionVersion = 0;

function invalidateApiReads() {
  apiReadSessionVersion += 1;
  inFlightApiReads.clear();
}

async function itqanApi(path, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const requestKey = method === "GET" ? `${apiReadSessionVersion}:${path}` : "";
  if (requestKey && inFlightApiReads.has(requestKey)) return inFlightApiReads.get(requestKey);

  const request = (async () => {
    const response = await fetch(`${ITQAN_API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Itqan-Client": "1",
        ...(options.headers || {}),
      },
    });
    const responseText = await response.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { error: responseText.trim() || "تعذر قراءة استجابة الخادم." };
    }
    if (!response.ok) {
      const message = typeof data.error === "object"
        ? data.error.message
        : data.error;
      const missingRoute = response.status === 404 && /^not found$/i.test(String(message || "").trim());
      const error = new Error(missingRoute
        ? "واجهة إدارة الدروس غير متوفرة على الخادم الحالي. أعد نشر Worker ثم طبّق ترحيلات D1."
        : message || "تعذر إكمال الطلب.");
      error.status = response.status;
      throw error;
    }
    return data;
  })();

  if (!requestKey) return request;
  inFlightApiReads.set(requestKey, request);
  try {
    return await request;
  } finally {
    if (inFlightApiReads.get(requestKey) === request) inFlightApiReads.delete(requestKey);
  }
}

async function cloudflareMe() {
  return itqanApi("/api/auth/me", { method: "GET" });
}

async function cloudflareLogout() {
  invalidateApiReads();
  try {
    await itqanApi("/api/auth/logout", { method: "POST", body: "{}" });
  } catch (error) {
    console.error("تعذر إنهاء الجلسة على الخادم:", error);
  }
}

async function cloudflareDashboard() {
  return itqanApi("/api/dashboard", { method: "GET" });
}

async function cloudflareLessons() {
  return itqanApi("/api/lessons", { method: "GET" });
}

async function cloudflareLesson(id) {
  return itqanApi(`/api/lessons/${encodeURIComponent(id)}`, { method: "GET" });
}

async function cloudflareActivities() {
  return itqanApi("/api/activities", { method: "GET" });
}

async function cloudflareMedia() {
  return itqanApi("/api/media", { method: "GET" });
}

async function cloudflareDeleteMedia(id) {
  return itqanApi(`/api/media/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareReplaceMedia(id, file) {
  if (!(file instanceof Blob)) throw new Error("يجب اختيار ملف صالح للاستبدال.");
  if (file.size > 10 * 1024 * 1024) throw new Error("حجم الملف يتجاوز 10 ميغابايت.");
  const response = await fetch(`${ITQAN_API_URL}/api/media/${encodeURIComponent(id)}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": file.type,
      "X-Itqan-Client": "1",
      "X-Itqan-Filename": file.name || "replacement",
    },
    body: file,
  });
  const data = await response.json().catch(() => ({ error: "تعذر قراءة استجابة الخادم." }));
  if (!response.ok) throw new Error(data.error || "تعذر استبدال الملف.");
  return data;
}

async function cloudflareNotifications() {
  return itqanApi("/api/notifications", { method: "GET" });
}

async function cloudflareActivity(id) {
  return itqanApi(`/api/activities/${encodeURIComponent(id)}`, { method: "GET" });
}

async function cloudflareSubmitActivity(activityId, answers, clientSubmissionId = "") {
  return itqanApi("/api/submissions", {
    method: "POST",
    body: JSON.stringify({ activityId, answers, clientSubmissionId }),
  });
}

async function cloudflareStudentSubmissions(activityId = "") {
  const suffix = activityId ? `?activityId=${encodeURIComponent(activityId)}` : "";
  return itqanApi(`/api/submissions${suffix}`, { method: "GET" });
}

async function cloudflareSaveLessonProgress(lessonId, progressPercent, lastPage, status = "started") {
  return itqanApi("/api/lesson-progress", {
    method: "PATCH",
    body: JSON.stringify({ lessonId, progressPercent, lastPage, status }),
  });
}

async function cloudflareLessonProgress() {
  return itqanApi("/api/lesson-progress", { method: "GET" });
}

async function cloudflareSaveSubmissionDraft(activityId, answers, clientSubmissionId = "") {
  return itqanApi("/api/submissions/draft", {
    method: "POST",
    body: JSON.stringify({ activityId, answers, clientSubmissionId }),
  });
}

async function cloudflareFeedback(submissionId = "") {
  const suffix = submissionId ? `?submissionId=${encodeURIComponent(submissionId)}` : "";
  return itqanApi(`/api/feedback${suffix}`, { method: "GET" });
}

async function cloudflareReadNotifications() {
  return itqanApi("/api/notifications/read", { method: "POST", body: "{}" });
}

async function cloudflareUploadMedia(file, altText = "", visibility = "private") {
  if (!(file instanceof Blob)) throw new Error("يجب اختيار ملف صالح.");
  if (file.size > 10 * 1024 * 1024) throw new Error("حجم الملف يتجاوز 10 ميغابايت.");
  const visibilityParam = visibility === "public" ? "public" : "private";
  const response = await fetch(`${ITQAN_API_URL}/api/media?alt=${encodeURIComponent(altText)}&visibility=${visibilityParam}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": file.type,
      "X-Itqan-Client": "1",
      "X-Itqan-Filename": file.name || "media",
    },
    body: file,
  });
  const data = await response.json().catch(() => ({ error: "تعذر قراءة استجابة الخادم." }));
  if (!response.ok) throw new Error(data.error || "تعذر رفع الملف.");
  return data;
}

async function cloudflareUploadSubmissionMedia(file) {
  if (!(file instanceof Blob)) throw new Error("يجب اختيار ملف صالح.");
  if (file.size > 5 * 1024 * 1024) throw new Error("حجم ملف الإجابة يتجاوز 5 ميغابايت.");
  const response = await fetch(`${ITQAN_API_URL}/api/submission-media`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": file.type,
      "X-Itqan-Client": "1",
      "X-Itqan-Filename": file.name || "answer",
    },
    body: file,
  });
  const data = await response.json().catch(() => ({ error: "تعذر قراءة استجابة الخادم." }));
  if (!response.ok) throw new Error(data.error || "تعذر رفع ملف الإجابة.");
  return data;
}

async function cloudflareReport(studentId = "", classId = "") {
  const params = new URLSearchParams();
  if (studentId) params.set("studentId", studentId);
  if (classId) params.set("classId", classId);
  const suffix = params.size ? `?${params.toString()}` : "";
  return itqanApi(`/api/reports${suffix}`, { method: "GET" });
}

async function cloudflareGrades(studentId = "") {
  const suffix = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  return itqanApi(`/api/grades${suffix}`, { method: "GET" });
}

async function cloudflareChangeTeacherPassword(currentPassword, newPassword) {
  return itqanApi("/api/auth/password/change", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

async function cloudflareChangeStudentCode(currentCode, newCode) {
  return itqanApi("/api/auth/student/code/change", {
    method: "POST",
    body: JSON.stringify({ currentCode, newCode }),
  });
}

async function cloudflareUpdateTeacherProfile(profile) {
  return itqanApi("/api/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(profile),
  });
}

async function cloudflareStudents() {
  return itqanApi("/api/students", { method: "GET" });
}

async function cloudflareStudentActivity(studentId) {
  return itqanApi(`/api/students/${encodeURIComponent(studentId)}/activity`, { method: "GET" });
}

async function cloudflareClasses(studentId = "") {
  const suffix = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  return itqanApi(`/api/classes${suffix}`, { method: "GET" });
}

async function cloudflareCourses() {
  return itqanApi("/api/courses", { method: "GET" });
}

async function cloudflareBooks() {
  return itqanApi("/api/books", { method: "GET" });
}

async function cloudflareCreateBook(book) {
  return itqanApi("/api/books", { method: "POST", body: JSON.stringify(book) });
}

async function cloudflareUpdateBook(id, changes) {
  return itqanApi(`/api/books/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareCopyBook(id) {
  return itqanApi(`/api/books/${encodeURIComponent(id)}/copy`, { method: "POST", body: "{}" });
}

async function cloudflareCopyCourse(id) {
  return itqanApi(`/api/courses/${encodeURIComponent(id)}/copy`, { method: "POST", body: "{}" });
}

async function cloudflareCopyLesson(id) {
  return itqanApi(`/api/lessons/${encodeURIComponent(id)}/copy`, { method: "POST", body: "{}" });
}

async function cloudflareDeleteBook(id) {
  return itqanApi(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareDeleteCourse(id) {
  return itqanApi(`/api/courses/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareDeleteLesson(id) {
  return itqanApi(`/api/lessons/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareDeleteActivity(id) {
  return itqanApi(`/api/activities/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareCreateCourse(course) {
  return itqanApi("/api/courses", { method: "POST", body: JSON.stringify(course) });
}

async function cloudflareUpdateCourse(id, changes) {
  return itqanApi(`/api/courses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareUpdateStudent(student) {
  return itqanApi("/api/students", {
    method: "PATCH",
    body: JSON.stringify(student),
  });
}

async function cloudflareDeleteStudent(id) {
  return itqanApi("/api/students", {
    method: "DELETE",
    body: JSON.stringify({ id }),
  });
}

async function cloudflareCreateClass(name, studentIds) {
  return itqanApi("/api/classes", {
    method: "POST",
    body: JSON.stringify({ name, studentIds }),
  });
}

async function cloudflareUpdateClass(id, changes) {
  return itqanApi(`/api/classes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareDeleteClass(id) {
  return itqanApi(`/api/classes/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareCreateLesson(lesson) {
  return itqanApi("/api/lessons", { method: "POST", body: JSON.stringify(lesson) });
}

async function cloudflareUpdateLesson(id, changes) {
  return itqanApi(`/api/lessons/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareCreateActivity(activity) {
  return itqanApi("/api/activities", { method: "POST", body: JSON.stringify(activity) });
}

async function cloudflareUpdateActivity(id, changes) {
  return itqanApi(`/api/activities/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareCreateQuestion(question) {
  return itqanApi("/api/questions", { method: "POST", body: JSON.stringify(question) });
}

async function cloudflareQuestionBankStats() {
  return itqanApi("/api/question-banks/stats", { method: "GET" });
}

async function cloudflareQuestions(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  });
  const suffix = params.size ? `?${params.toString()}` : "";
  return itqanApi(`/api/questions${suffix}`, { method: "GET" });
}

async function cloudflareUpdateQuestion(id, changes) {
  return itqanApi(`/api/questions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

async function cloudflareArchiveQuestion(id) {
  return itqanApi(`/api/questions/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
}

async function cloudflareRecordQuestionUsage(bankId, questionId, targetType, targetId) {
  return itqanApi(`/api/question-banks/${encodeURIComponent(bankId)}/usage`, {
    method: "POST",
    body: JSON.stringify({ questionId, targetType, targetId }),
  });
}

async function cloudflareAiGenerate(action, input) {
  return itqanApi("/api/ai/generate", {
    method: "POST",
    body: JSON.stringify({ action, input }),
  });
}

async function cloudflareWritingQuestions() {
  return itqanApi("/api/writing-questions", { method: "GET" });
}

async function cloudflareSaveWritingQuestion(question) {
  return itqanApi("/api/writing-questions", {
    method: "POST",
    body: JSON.stringify(question),
  });
}

async function cloudflareDeleteWritingQuestion(questionId) {
  return itqanApi(`/api/writing-questions/${encodeURIComponent(questionId)}`, {
    method: "DELETE",
    body: "{}",
  });
}

async function cloudflareWritingQuestion(questionId) {
  return itqanApi(`/api/writing-questions/${encodeURIComponent(questionId)}`, { method: "GET" });
}

async function cloudflareWritingQuestionSubmissions(questionId) {
  return itqanApi(`/api/writing-questions/${encodeURIComponent(questionId)}/submissions`, { method: "GET" });
}

async function cloudflareSubmitWritingResponse(questionId, response, mode, clientSubmissionId) {
  return itqanApi(`/api/writing-questions/${encodeURIComponent(questionId)}/submissions`, {
    method: "POST",
    body: JSON.stringify({ response, mode, clientSubmissionId }),
  });
}

async function cloudflareGradeWritingSubmission(submissionId, score, feedback) {
  return itqanApi(`/api/writing-submissions/${encodeURIComponent(submissionId)}/grade`, {
    method: "POST",
    body: JSON.stringify({ score, feedback }),
  });
}

async function cloudflareActivitySubmissions(activityId) {
  return itqanApi(`/api/submissions?activityId=${encodeURIComponent(activityId)}`, { method: "GET" });
}

async function cloudflareSubmission(submissionId) {
  return itqanApi(`/api/submissions/${encodeURIComponent(submissionId)}`, { method: "GET" });
}

async function cloudflareGradeSubmission(submissionId, score, maxScore) {
  return itqanApi("/api/grades", {
    method: "POST",
    body: JSON.stringify({ submissionId, score, maxScore }),
  });
}

async function cloudflareApproveSubmission(submissionId) {
  return itqanApi(`/api/submissions/${encodeURIComponent(submissionId)}/approve`, {
    method: "POST",
    body: "{}",
  });
}

async function cloudflareAddFeedback(submissionId, content) {
  return itqanApi("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ submissionId, content, private: false }),
  });
}

async function cloudflareExportGrades() {
  const response = await fetch(`${ITQAN_API_URL}/api/grades/export.csv`, {
    credentials: "include",
    headers: { "X-Itqan-Client": "1" },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "تعذر تصدير النتائج.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `itqan-results-${todayISO()}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportItqanLocalBackup() {
  const backup = {
    exportedAt: new Date().toISOString(),
    app: "ITQAN",
    state,
    eventSettings: (() => {
      try {
        return JSON.parse(localStorage.getItem("itqan-events-v1") || "null");
      } catch {
        return null;
      }
    })(),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `itqan-local-backup-${todayISO()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function syncItqanLocalStateToCloud() {
  const backup = {
    state,
    eventSettings: (() => {
      try {
        return JSON.parse(localStorage.getItem("itqan-events-v1") || "null");
      } catch {
        return null;
      }
    })(),
  };
  return itqanApi("/api/migration/import", {
    method: "POST",
    body: JSON.stringify(backup),
  });
}

async function cloudflareSyncLocalLessons(lessons) {
  return itqanApi("/api/lessons/sync-local", {
    method: "POST",
    body: JSON.stringify({ lessons }),
  });
}
