let modalInvoker = null;
let modalFieldId = 0;

function openModal(title, body, onSubmit) {
  const root = $("#modal-root");
  if (!$(".modal", root)) modalInvoker = document.activeElement;
  root.innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1"><div class="modal-header"><h2 id="modal-title">${escapeHTML(title)}</h2><button type="button" class="modal-close" data-action="close-modal" aria-label="إغلاق">×</button></div>${body}</section></div>`;
  $$(".field", root).forEach((field) => {
    const label = [...field.children].find((child) => child.tagName === "LABEL");
    const controls = [...field.children].filter((child) => ["INPUT", "SELECT", "TEXTAREA"].includes(child.tagName));
    if (!label || label.htmlFor || label.querySelector("input, select, textarea") || controls.length !== 1) return;
    const control = controls[0];
    if (!control.id) {
      let id;
      do {
        id = `modal-field-${++modalFieldId}`;
      } while (document.getElementById(id));
      control.id = id;
    }
    label.htmlFor = control.id;
  });
  const form = $(".modal form", root);
  if (form && onSubmit) form.addEventListener("submit", (event) => {
    event.preventDefault();
    onSubmit(new FormData(form), form);
  });
  $(".modal-backdrop", root).addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeModal();
  });
  const modal = $(".modal", root);
  const firstVisible = (selector) => [...modal.querySelectorAll(selector)]
    .find((element) => !element.hidden && !element.matches(":disabled") && element.getClientRects().length > 0);
  const initialFocus = firstVisible("[autofocus]")
    || firstVisible("form input:not([type='hidden']):not([disabled])")
    || firstVisible("form select:not([disabled])")
    || firstVisible("form textarea:not([disabled])")
    || firstVisible("form button:not([disabled]), a[href]")
    || firstVisible(".modal-close")
    || modal;
  initialFocus.focus();
}

function closeModal() {
  if (typeof cleanupLessonAudioRecorder === "function") cleanupLessonAudioRecorder();
  if ($(".task-audio-question", $("#modal-root"))) resetTaskRecording();
  $("#modal-root").innerHTML = "";
  const invoker = modalInvoker;
  modalInvoker = null;
  if (invoker?.isConnected) invoker.focus();
}

document.addEventListener("keydown", (event) => {
  const modal = $(".modal", $("#modal-root"));
  if (!modal) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeModal();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = [...modal.querySelectorAll(
    "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
  )].filter((element) => !element.hidden && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    modal.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});

function readSmallFile(file, limit = 1_500_000) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (file.size > limit) return reject(new Error("الحد الأقصى لحجم الملف في نسخة العرض 1.5 ميغابايت."));
    if (!/^(?:application\/(?:pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)|text\/plain|image\/(?:png|jpeg|gif|webp)|audio\/[a-z0-9.+-]+)$/i.test(file.type)) {
      return reject(new Error("نوع الملف غير مدعوم في نسخة العرض."));
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("تعذر قراءة الملف."));
    reader.readAsDataURL(file);
  });
}

function newLessonModal(lesson = null, duplicate = false) {
  const editing = Boolean(lesson) && !duplicate;
  const today = todayISO();
  const mode = "html";
  const visibility = lesson?.visibility || (lesson?.hidden ? "draft" : lesson?.date > today ? "scheduled" : "published");
  openModal(editing ? "تعديل الدرس" : duplicate ? "نسخ الدرس" : "إنشاء درس جديد", `<form><div class="form-grid">
    <div class="field full"><label>اسم الدرس</label><input name="name" value="${escapeHTML(duplicate ? `${lesson.name} - نسخة` : lesson?.name || "")}" required maxlength="100"></div>
    <div class="field full"><label>وصف الدرس (اختياري)</label><textarea name="description" maxlength="350">${escapeHTML(lesson?.description || "")}</textarea></div>
    <div class="field"><label>تاريخ الدرس</label><input name="date" type="date" value="${escapeHTML(duplicate ? today : lesson?.date || today)}" required></div>
    <div class="field"><label>حالة النشر</label><select name="visibility"><option value="published" ${visibility === "published" ? "selected" : ""}>منشور</option><option value="scheduled" ${visibility === "scheduled" ? "selected" : ""}>مجدول</option><option value="draft" ${visibility === "draft" ? "selected" : ""}>مسودة / مخفي</option></select></div>
    <div class="field full"><label>كود HTML للدرس</label><div class="lesson-editor-break"><button class="button small secondary" type="button" data-editor-action="insert-lesson-page-break">إدراج فاصل صفحة A4</button><span class="help-text">قسّم الدرس إلى صفحات بإدراج الفاصل في موضع الانتقال.</span></div><textarea name="html" placeholder="<h1>عنوان الدرس</h1>">${escapeHTML(lesson?.html || "")}</textarea></div>
    <div class="field"><label>اسم الكتاب (اختياري)</label><input name="bookName" value="${escapeHTML(lesson?.bookName || "")}"></div>
    <div class="field"><label>رابط الكتاب (اختياري)</label><input name="bookUrl" type="url" value="${escapeHTML(lesson?.bookUrl || "")}"></div>
    <div class="field full"><label>ملخص الدرس ${lesson?.summaryName ? `الحالي: ${escapeHTML(lesson.summaryName)}` : "(اختياري)"}</label><input name="summary" type="file" accept=".pdf,.txt,.doc,.docx,image/*"><p class="help-text">اتركه فارغًا للاحتفاظ بالملخص الحالي. ملف جديد بحد 1.5 ميغابايت.</p></div>
    ${lesson?.summaryName ? `<label class="field full"><span><input name="removeSummary" type="checkbox"> حذف الملخص الحالي</span></label>` : ""}
    </div><div class="form-actions"><button class="button" type="submit">${editing ? "حفظ التعديلات" : duplicate ? "إنشاء نسخة" : "نشر الدرس"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData) => {
    const summaryFile = formData.get("summary");
    let summaryUrl = formData.get("removeSummary") ? "" : lesson?.summaryUrl || "";
    try {
      if (summaryFile?.size) summaryUrl = await readSmallFile(summaryFile);
    } catch (error) {
      notify(error.message);
      return;
    }
    const duplicateBase = duplicate ? cloneLessonForPaste(lesson, {
      name: formData.get("name").trim(),
      date: formData.get("date"),
      visibility: "draft",
    }) : (lesson || {});
    const updatedLesson = {
      ...duplicateBase, id: editing ? lesson.id : duplicate ? duplicateBase.id : createLessonId(),
      name: formData.get("name").trim(), description: formData.get("description").trim(),
      date: formData.get("date"), visibility: duplicate ? "draft" : formData.get("visibility"),
      hidden: false, mode, html: formData.get("html"),
      bookName: formData.get("bookName").trim(), bookUrl: formData.get("bookUrl").trim(),
      summaryName: formData.get("removeSummary") ? "" : summaryFile?.name || lesson?.summaryName || "", summaryUrl,
    };
    delete updatedLesson.video;
    if (editing && Array.isArray(lesson.pages)) {
      const contentChanged = mode !== lesson.mode
        || updatedLesson.html !== lesson.html;
      if (contentChanged) updatedLesson.pages = createLegacyLessonPages(updatedLesson);
    }
    const previousLessons = [...state.lessons];
    if (editing) state.lessons = state.lessons.map((item) => item.id === lesson.id ? updatedLesson : item);
    else state.lessons.unshift(updatedLesson);
    if (!save()) {
      state.lessons = previousLessons;
      return;
    }
    closeModal(); render(); notify(editing ? "تم تحديث الدرس." : duplicate ? "تم إنشاء نسخة من الدرس كمسودة." : "تم نشر الدرس.");
  });
  $(".modal [data-editor-action=insert-lesson-page-break]").addEventListener("click", () => {
    const textarea = $(".modal [name=html]");
    const marker = `\n${LESSON_PAGE_BREAK_MARKER}\n`;
    textarea.setRangeText(marker, textarea.selectionStart, textarea.selectionEnd, "end");
    textarea.focus();
  });
}

function renameLessonModal(lesson) {
  if (!lesson) {
    notify("تعذر العثور على الدرس.");
    return;
  }
  openModal("إعادة تسمية الدرس", `<form>
    <label class="field"><span>الاسم الجديد</span><input name="name" value="${escapeHTML(lesson.name)}" maxlength="100" required></label>
    <p class="help-text">إذا كان عنوان الغلاف مطابقًا للاسم الحالي فسيُحدّث معه.</p>
    <div class="form-actions"><button class="button" type="submit">حفظ الاسم</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const name = String(formData.get("name") || "").trim();
    if (!name) {
      notify("اكتب اسمًا صالحًا للدرس.");
      return;
    }
    if (name === lesson.name) {
      closeModal();
      return;
    }
    const previousLessons = [...state.lessons];
    const updated = { ...lesson, name };
    if (updated.book?.title === lesson.name) updated.book = { ...updated.book, title: name };
    state.lessons = state.lessons.map((item) => item.id === lesson.id ? updated : item);
    if (!save()) {
      state.lessons = previousLessons;
      return;
    }
    closeModal();
    render();
    notify("تمت إعادة تسمية الدرس.");
  });
}

function newTaskModal(kind, task = null, duplicate = false) {
  const isExam = kind === "exam";
  const editing = Boolean(task) && !duplicate;
  const today = todayISO();
  const configuredTypes = isExam
    ? [...new Set([...QUESTION_TYPES, ...(task ? [task.type] : [])])]
    : ["اختيار من متعدد", "مزاوجة", "كتابة نص", "رفع ملف", "تسجيل صوت"].filter((_, index) =>
      [state.settings["assignment.type.choice"], state.settings["assignment.type.matching"], state.settings["assignment.type.text"], state.settings["assignment.type.file"], state.settings["assignment.type.audio"]][index] !== false
    );
  if (!isExam && task && !configuredTypes.includes(task.type)) configuredTypes.unshift(task.type);
  const questionPicker = `<div class="field full"><label>إضافة أسئلة من بنك الأسئلة (اختياري)</label><select name="questionIds" multiple size="4">${(state.questions || []).map((question) => `<option value="${question.id}" ${(task?.questionIds || []).includes(question.id) ? "selected" : ""}>${escapeHTML(question.prompt)}</option>`).join("")}</select><p class="help-text">استخدم Ctrl أو ⌘ لاختيار أسئلة متعددة. تُعرض الأسئلة المختارة للطالب عند الحل.</p></div>`;
  const assignmentTypeFields = !isExam ? renderAssignmentTypeFields(task, task?.type || configuredTypes[0] || "كتابة نص") : "";
  const startAt = duplicate ? "" : task?.startAt || state.settings[isExam ? "exam.startAt" : "assignment.startAt"] || "";
  const endAt = duplicate ? "" : task?.endAt || state.settings[isExam ? "exam.endAt" : "assignment.endAt"] || "";
  const taskName = isExam ? "الاختبار" : "الواجب";
  const detailsSection = `<section class="task-form-section task-form-details">
    <div class="task-form-section-heading"><span class="task-form-step">١</span><div><h3>تفاصيل ${taskName}</h3><p>العنوان والنوع والموعد وعدد المحاولات.</p></div></div>
    <div class="task-form-fields task-form-details-grid">
      <div class="field full"><label>اسم ${taskName}</label><input name="name" value="${escapeHTML(duplicate ? `${task.name} - نسخة` : task?.name || "")}" required maxlength="100" placeholder="مثال: مراجعة الوحدة الأولى"></div>
      <div class="field"><label>نوع الأسئلة</label><select name="type" ${isExam ? "" : "data-assignment-type-select"}>${(configuredTypes.length ? configuredTypes : ["كتابة نص"]).map((type) => `<option ${task?.type === type ? "selected" : ""}>${type}</option>`).join("")}</select></div>
      <div class="field"><label>تاريخ ${taskName}</label><input name="date" type="date" value="${escapeHTML(duplicate ? today : task?.date || today)}" required></div>
      <div class="field"><label>عدد المحاولات</label><input name="attempts" type="number" min="1" max="20" value="${Number(task?.maxAttempts || state.settings[isExam ? "exam.defaultAttempts" : "assignment.defaultAttempts"]) || (isExam ? 1 : 3)}" required></div>
      <div class="field"><label>الإتاحة للطلاب</label><select name="visibility"><option value="visible" ${task?.hidden ? "" : "selected"}>ظاهر</option><option value="hidden" ${task?.hidden && !duplicate ? "selected" : ""}>مخفي</option></select></div>
    </div>
  </section>`;
  const scheduleSection = `<section class="task-form-section">
    <div class="task-form-section-heading"><span class="task-form-step">٢</span><div><h3>المواعيد والتعليمات</h3><p>حدد فترة النشاط وأضف تعليمات واضحة للطلاب.</p></div></div>
    <div class="task-form-fields">
      <div class="field"><label>موعد البدء ${isExam ? "للاختبار" : "للتسليم (اختياري)"}</label><input name="startAt" type="datetime-local" value="${escapeHTML(startAt)}"></div>
      <div class="field"><label>موعد الانتهاء / التسليم</label><input name="endAt" type="datetime-local" value="${escapeHTML(endAt)}"></div>
      <div class="field full"><label>تعليمات ${taskName} (اختياري)</label><textarea name="content" placeholder="اكتب تعليمات أو محتوى النشاط">${escapeHTML(task?.content || "")}</textarea></div>
    </div>
  </section>`;
  const questionSection = `<section class="task-form-section task-form-question-section">
    <div class="task-form-section-heading"><span class="task-form-step">٣</span><div><h3>${isExam ? "أسئلة الاختبار" : "إعداد السؤال"}</h3><p>${isExam ? "اختر أسئلة من بنك الأسئلة أو أضفها لاحقًا." : "تظهر أدوات النوع المحدد هنا؛ يمكنك تعديل الخيارات والإعدادات."}</p></div></div>
    ${isExam ? questionPicker : assignmentTypeFields}
  </section>`;
  const attachmentSection = `<section class="task-form-section task-form-attachment-section">
    <div class="task-form-section-heading"><span class="task-form-step">٤</span><div><h3>مرفق إضافي</h3><p>أرفق ملفًا أو صورة مساعدة (اختياري).</p></div></div>
    <div class="task-form-fields"><div class="field full"><label>${task?.attachmentName ? `الملف الحالي: ${escapeHTML(task.attachmentName)} — إضافة ملف بديل` : "اختيار ملف"}</label><input name="file" type="file" accept="image/*,.pdf,.doc,.docx,.txt"><p class="help-text">اتركه فارغًا للاحتفاظ بالملف الحالي. الحد الأقصى 1.5 ميغابايت.</p></div></div>
  </section>`;
  openModal(editing ? `تعديل ${taskName}` : duplicate ? `نسخ ${taskName}` : `إنشاء ${isExam ? "اختبار" : "واجب"} جديد`, `<form class="task-form"><div class="task-form-layout">
    ${detailsSection}
    ${scheduleSection}
    ${questionSection}
    ${attachmentSection}
    </div><div class="form-actions"><button class="button" type="submit">${editing ? "حفظ التعديلات" : duplicate ? "إنشاء نسخة" : `إنشاء ${isExam ? "الاختبار" : "الواجب"}`}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData, form) => {
    const key = isExam ? "exams" : "homework";
    const startAt = formData.get("startAt") || "";
    const endAt = formData.get("endAt") || "";
    if (startAt && endAt && new Date(endAt) <= new Date(startAt)) {
      notify("يجب أن يكون موعد الانتهاء بعد موعد البدء.");
      return;
    }
    const type = String(formData.get("type") || "");
    const assignmentData = isExam ? null : await serializeAssignmentTaskData(form, type, task);
    if (!isExam && !assignmentData) return;
    const file = formData.get("file");
    let attachmentUrl = "";
    try {
      if (file?.size) attachmentUrl = await readSmallFile(file);
    } catch (error) {
      notify(error.message);
      return;
    }
    const nextTask = {
      ...(task || {}),
      id: editing ? task.id : `${kind}-${Date.now()}`, name: String(formData.get("name") || "").trim(), date: formData.get("date"),
      type, content: String(formData.get("content") || "").trim(),
      startAt, endAt, questionIds: isExam ? formData.getAll("questionIds") : task?.questionIds || [],
      hidden: duplicate ? false : formData.get("visibility") === "hidden",
      attachmentName: file?.name || task?.attachmentName || "", attachmentUrl: file?.size ? attachmentUrl : task?.attachmentUrl || "",
      maxAttempts: Number(formData.get("attempts")),
    };
    if (assignmentData) nextTask.assignment = { ...(task?.assignment || {}), ...assignmentData };
    const previousTasks = [...state[key]];
    state[key] = editing
      ? [nextTask, ...state[key].filter((item) => item.id !== task.id)]
      : [nextTask, ...state[key]];
    if (!save()) {
      state[key] = previousTasks;
      return;
    }
    closeModal(); render(); notify(editing ? "تم حفظ تعديلات الواجب." : "تم إنشاء العنصر.");
  });
  $(".modal").classList.add("task-modal");
  if (!isExam) updateAssignmentTaskTypePanels($("#modal-root form"));
}

function solveTaskModal(task, kind) {
  if (!task) return;
  const attemptKey = `${state.currentStudentId}:${task.id}`;
  const attempts = state.attempts[attemptKey] || 0;
  const remaining = Number(task.maxAttempts || 1) - attempts;
  if (getTaskStatus(task) !== "open" || remaining <= 0) {
    notify(remaining <= 0 ? "انتهت جميع محاولاتك." : "هذا النشاط غير متاح الآن.");
    return;
  }
  const questions = (task.questionIds || []).map((id) => state.questions.find((item) => item.id === id)).filter(Boolean);
  const assignmentField = kind === "homework" ? assignmentTaskAnswerMarkup(task) : "";
  const needsFile = !assignmentField && !questions.length && task.type === "رفع ملف";
  const needsRecording = !assignmentField && task.type === "تسجيل صوت";
  const questionFields = questions.map((question) => {
    const name = `answer-${question.id}`;
    if (question.type === "اختيار من متعدد" || question.type === "صح أو خطأ") {
      return `<div class="field full"><label>${escapeHTML(question.prompt)}</label><select name="${escapeHTML(name)}" required><option value="">اختر الإجابة</option>${question.answers.map((answer) => `<option>${escapeHTML(answer)}</option>`).join("")}</select></div>`;
    }
    return `<div class="field full"><label>${escapeHTML(question.prompt)}</label><textarea name="${escapeHTML(name)}" required></textarea></div>`;
  }).join("");
  const field = assignmentField || (questions.length ? questionFields : needsFile || needsRecording
    ? `<div class="field full"><label>${needsRecording ? "ملف التسجيل الصوتي" : "الإجابة المرفقة"}</label><input name="answerFile" type="file" ${needsRecording ? 'accept="audio/*"' : ""} required></div>`
    : `<div class="field full"><label>إجابتك</label><textarea name="answer" required placeholder="${task.type === "اختيار من متعدد" ? "اكتب الخيار الذي اخترته" : task.type === "مزاوجة" ? "اكتب الإجابات المتزاوجة" : "اكتب إجابتك هنا"}"></textarea></div>`);
  const choice = getAssignmentTypeData(task, "اختيار من متعدد");
  const canWithdraw = kind === "homework" && ["poll", "survey"].includes(choice.mode) && choice.allowWithdrawal && currentStudentTaskSubmission(task);
  resetTaskRecording();
  openModal(`حل: ${task.name}`, `<p class="card-description">${escapeHTML(task.content || "أجب عن النشاط ثم أرسل إجابتك.")}</p><p class="help-text">المحاولات المتبقية بعد الإرسال: ${remaining - 1}</p>
    <form><div class="form-grid" style="margin-top:12px">${field}</div><div class="form-actions"><button class="button" type="submit">إرسال الحل</button>${canWithdraw ? `<button class="button secondary" type="button" data-action="withdraw-task-response" data-id="${escapeHTML(task.id)}">سحب المشاركة</button>` : ""}<button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData, form) => {
    const taskResponse = kind === "homework" ? getTaskAssignmentResponse(task, formData, form) : null;
    if (taskResponse?.retry || taskResponse?.invalid) return;
    let fileUrl = "";
    const legacyFile = formData.get("answerFile");
    const submittedFiles = taskResponse?.files
      || (legacyFile?.size ? [legacyFile] : []);
    const submittedAudio = taskResponse?.audio
      || (needsRecording && legacyFile?.size ? legacyFile : null);
    const filesToSave = submittedAudio
      ? [submittedAudio]
      : submittedFiles;
    let savedFiles = [];
    try {
      const totalSize = filesToSave.reduce((total, file) => total + file.size, 0);
      if (totalSize > 1_500_000) {
        notify("يتجاوز مجموع الملفات الحد المتاح في النسخة المحلية (1.5 ميغابايت).");
        return;
      }
      for (const file of filesToSave) {
        const url = await readSmallFile(file, 1_500_000);
        savedFiles.push({ name: file.name, url });
      }
    } catch (error) {
      notify(error.message);
      return;
    }
    fileUrl = savedFiles[0]?.url || "";
    const previousCompletions = [...(state.completions[task.id] || [])];
    const previousRecords = [...(state.submissions[task.id] || [])];
    const previousAttempts = state.attempts[attemptKey];
    const previousNotifications = [...state.notifications];
    const submissions = previousCompletions;
    if (!submissions.includes(state.currentStudentId)) submissions.push(state.currentStudentId);
    state.completions[task.id] = submissions;
    state.attempts[attemptKey] = attempts + 1;
    const records = previousRecords;
    const answer = taskResponse?.answer || (questions.length
      ? questions.map((question) => `${question.prompt}: ${formData.get(`answer-${question.id}`) || ""}`).join("\n")
      : formData.get("answer")?.trim() || (legacyFile?.name ? `ملف مرفق: ${legacyFile.name}` : ""));
    records.push({
      studentId: state.currentStudentId, answer,
      fileName: savedFiles[0]?.name || "", fileUrl, files: savedFiles,
      ...(taskResponse && Object.prototype.hasOwnProperty.call(taskResponse, "correct") ? { correct: taskResponse.correct } : {}),
      ...(taskResponse?.mode ? { mode: taskResponse.mode } : {}),
      ...(taskResponse?.responseOptionIds ? { responseOptionIds: taskResponse.responseOptionIds } : {}),
      ...(taskResponse?.matchingAnswers ? { matchingAnswers: taskResponse.matchingAnswers } : {}),
      ...(taskResponse?.correctAnswer ? { correctAnswer: taskResponse.correctAnswer } : {}),
      attempt: attempts + 1, date: todayISO(),
    });
    state.submissions[task.id] = records;
    const student = currentStudent();
    state.notifications.unshift({ id: `notice-${Date.now()}`, text: `${student?.name || "طالب"} أكمل ${kind === "exam" ? "اختبار" : "واجب"} ${task.name}.`, time: "الآن", read: false });
    if (!save()) {
      state.completions[task.id] = previousCompletions;
      state.submissions[task.id] = previousRecords;
      if (previousAttempts === undefined) delete state.attempts[attemptKey];
      else state.attempts[attemptKey] = previousAttempts;
      state.notifications = previousNotifications;
      return;
    }
    if (taskResponse) {
      if (taskResponse.mode && taskResponse.mode !== "quiz") {
        showTaskAssignmentFeedback(form, "تم تسجيل مشاركتك.", true);
        const feedback = $("[data-task-answer-feedback]", form);
        if (feedback) feedback.className = "task-answer-feedback submitted";
      }
      else if (taskResponse.files?.length || taskResponse.audio) showTaskAssignmentFeedback(form, "تم رفع الملف وإرساله.", true);
      else if (taskResponse.correct === null) showTaskAssignmentFeedback(form, "تم تسجيل إجابتك للمراجعة.", true);
      $$("input, textarea, select", form).forEach((input) => { input.disabled = true; });
      $$('[data-action="start-task-recording"], [data-action="stop-task-recording"], [data-action="clear-task-recording"]', form)
        .forEach((button) => { button.disabled = true; });
      const submit = $('button[type="submit"]', form);
      if (submit) {
        submit.disabled = true;
        submit.textContent = "تم الإرسال";
      }
      const cancel = $('[data-action="close-modal"]', form);
      if (cancel) cancel.textContent = "إغلاق";
      render();
      notify(taskResponse.correct === false ? "تم تسجيل الإجابة للمراجعة." : "تم تسجيل إجابتك بنجاح.");
      return;
    }
    closeModal(); render(); notify("تم تسجيل إجابتك بنجاح.");
  });
}

function newStudentModal() {
  openModal("إضافة طالب/ة", `<form><div class="form-grid">
    <div class="field"><label for="new-student-first-name">الاسم الأول</label><input id="new-student-first-name" name="firstName" required maxlength="40" autocomplete="given-name"></div>
    <div class="field"><label for="new-student-last-name">اسم العائلة</label><input id="new-student-last-name" name="lastName" required maxlength="39" autocomplete="family-name"></div>
    <div class="field"><label for="new-student-stage">المرحلة</label><select id="new-student-stage" name="stage"><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
    <div class="field"><label for="new-student-level">المستوى</label><select id="new-student-level" name="level"><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
    <div class="field full"><label for="new-student-code">رمز دخول الطالب</label><input id="new-student-code" name="code" type="password" minlength="6" maxlength="64" required autocomplete="new-password"></div>
    </div><p class="help-text" style="margin-top:10px">سيُنشأ حساب الطالب في السحابة ويُستخدم الرمز لتسجيل الدخول.</p><div class="form-actions"><button class="button" type="submit">إضافة الطالب/ة</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData) => {
    const name = [formData.get("firstName"), formData.get("lastName")]
      .map((part) => String(part || "").trim())
      .filter(Boolean)
      .join(" ");
    if (!name) {
      notify("أدخل اسم الطالب/ة.");
      return;
    }
    const code = String(formData.get("code") || "");
    if (code.length < 6) {
      notify("يجب ألا يقل رمز دخول الطالب عن 6 أحرف.");
      return;
    }
    let cloudStudent;
    try {
      cloudStudent = await itqanApi("/api/students", {
        method: "POST",
        body: JSON.stringify({
          name,
          code,
          stage: String(formData.get("stage") || ""),
          level: String(formData.get("level") || ""),
        }),
      });
    } catch (error) {
      notify(error.message || "تعذر إنشاء حساب الطالب على الخادم.");
      return;
    }
    const student = {
      id: cloudStudent.student.id,
      name,
      stage: String(formData.get("stage") || ""),
      level: String(formData.get("level") || ""),
      avatar: "",
      canPrint: false,
    };
    state.students.push(student);
    state.scores[student.id] = getReportItemsFlat().map(() => 0);
    state.currentStudentId = student.id;
    closeModal();
    save();
    render();
    notify("تم إنشاء حساب الطالب ورمز دخوله بنجاح.");
  });
}

async function editStudentModal(id) {
  let student = state.students.find((item) => item.id === id);
  if (state.sessionActive && state.role === "teacher") {
    try {
      const { students } = await cloudflareStudents();
      const cloudStudent = (students || []).find((item) => item.id === id);
      if (cloudStudent) {
        const values = {
          ...cloudStudent,
          canPrint: Boolean(cloudStudent.can_print),
          active: Boolean(cloudStudent.active),
          classIds: cloudStudent.classIds || [],
        };
        if (student) Object.assign(student, values);
        else {
          student = values;
          state.students.push(student);
        }
      }
    } catch (error) {
      notify(error.message || "تعذر تحميل بيانات الطالب من السحابة.");
      return;
    }
  }
  if (!student) {
    notify("تعذر العثور على الطالب.");
    return;
  }
  let classes = [];
  try {
    ({ classes } = await cloudflareClasses(id));
  } catch (error) {
    notify(error.message || "تعذر تحميل فصول الطالب من السحابة.");
    return;
  }
  const stages = ["المرحلة الابتدائية", "المرحلة المتوسطة", "المرحلة الثانوية"];
  const levels = ["المستوى الأول", "المستوى الثاني", "المستوى الثالث", "المستوى الرابع"];
  const options = (values, selected) => values.map((value) => `<option ${value === selected ? "selected" : ""}>${escapeHTML(value)}</option>`).join("");
  openModal("تعديل بيانات الطالب/ة", `<form><div class="form-grid">
    <div class="field full"><label for="edit-student-name">الاسم</label><input id="edit-student-name" name="name" value="${escapeHTML(student.name)}" required maxlength="80"></div>
    <div class="field"><label for="edit-student-stage">المرحلة</label><select id="edit-student-stage" name="stage">${options(stages, student.stage)}</select></div>
    <div class="field"><label for="edit-student-level">المستوى</label><select id="edit-student-level" name="level">${options(levels, student.level)}</select></div>
    <div class="field"><label for="edit-student-can-print">طباعة الشهادة</label><select id="edit-student-can-print" name="canPrint"><option value="true" ${student.canPrint ? "selected" : ""}>مسموح</option><option value="false" ${!student.canPrint ? "selected" : ""}>غير مسموح</option></select></div>
    <div class="field"><label for="edit-student-active">حالة الحساب</label><select id="edit-student-active" name="active"><option value="true" ${student.active !== false ? "selected" : ""}>نشط</option><option value="false" ${student.active === false ? "selected" : ""}>معطّل</option></select></div>
    <div class="field full"><label for="edit-student-code">تعيين رمز دخول جديد (اختياري)</label><input id="edit-student-code" name="code" type="password" minlength="6" maxlength="64" autocomplete="new-password"></div>
    <div class="field full"><span class="field-label">الفصول المسموح بها</span><div class="checkbox-list">${classes.map((item) => `<label><input type="checkbox" name="classIds" value="${escapeHTML(item.id)}" ${item.assigned ? "checked" : ""}> ${escapeHTML(item.name)}</label>`).join("") || `<span class="help-text">أنشئ فصلًا أولًا من إدارة الفصول.</span>`}</div></div>
    </div><div class="form-actions"><button class="button" type="submit">حفظ التعديلات</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData, form) => {
    const name = String(formData.get("name") || "").trim();
    const updates = {
      name,
      stage: String(formData.get("stage") || ""),
      level: String(formData.get("level") || ""),
      canPrint: formData.get("canPrint") === "true",
      active: formData.get("active") === "true",
    };
    if (!name) {
      notify("أدخل اسم الطالب/ة.");
      return;
    }
    const code = String(formData.get("code") || "");
    if (code && code.length < 6) {
      notify("يجب ألا يقل رمز الدخول الجديد عن 6 أحرف.");
      return;
    }
    try {
      await cloudflareUpdateStudent({
        id,
        name,
        stage: updates.stage,
        level: updates.level,
        canPrint: updates.canPrint,
        active: formData.get("active") === "true",
        code: code || undefined,
        classIds: formData.getAll("classIds").map(String),
      });
    } catch (error) {
      notify(error.message || "تعذر تحديث حساب الطالب على الخادم.");
      return;
    }
    const submitButton = form.querySelector("button[type='submit']");
    if (submitButton) submitButton.disabled = true;
    Object.assign(student, updates);
    save();
    closeModal();
    render();
    notify("تم تحديث بيانات الطالب/ة.");
  });
}

async function deleteStudent(id) {
  const student = state.students.find((item) => item.id === id);
  if (!student || !window.confirm(`حذف سجل الطالب ${student.name} وجميع بياناته المرتبطة من هذا الجهاز؟ لا يمكن التراجع عن ذلك.`)) return;
  if (state.sessionActive && state.role === "teacher") {
    try {
      await cloudflareDeleteStudent(id);
    } catch (error) {
      notify(error.message || "تعذر حذف الطالب من الخادم.");
      return;
    }
  }
  state.students = state.students.filter((item) => item.id !== id);
  delete state.scores[id];
  Object.keys(state.completions).forEach((key) => { state.completions[key] = state.completions[key].filter((studentId) => studentId !== id); });
  Object.keys(state.submissions).forEach((key) => {
    state.submissions[key] = state.submissions[key].filter((submission) => submission.studentId !== id);
    if (!state.submissions[key].length) delete state.submissions[key];
  });
  Object.keys(state.attempts).forEach((key) => { if (key.startsWith(`${id}:`)) delete state.attempts[key]; });
  state.currentStudentId = state.students[0]?.id || "";
  save();
  render();
  notify("تم حذف سجل الطالب من هذا الجهاز.");
}

function deleteTask(kind, id) {
  const key = kind === "exam" ? "exams" : "homework";
  const task = state[key].find((item) => item.id === id);
  if (!task || !window.confirm(`حذف ${task.name}؟`)) return;
  state[key] = state[key].filter((item) => item.id !== id);
  delete state.completions[id];
  delete state.submissions[id];
  save(); render(); notify("تم حذف العنصر.");
}

