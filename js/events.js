function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#sidebar-scrim").classList.remove("open");
}

$("#menu-button").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#sidebar-scrim").classList.add("open");
});
$("#sidebar-close").addEventListener("click", closeSidebar);
$("#sidebar-scrim").addEventListener("click", closeSidebar);
$("#notification-button").addEventListener("click", () => {
  const panel = $("#notification-panel");
  panel.hidden = !panel.hidden;
  $("#notification-button").setAttribute("aria-expanded", String(!panel.hidden));
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("#notification-panel, #notification-button")) {
    $("#notification-panel").hidden = true;
    $("#notification-button").setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches("[data-assignment-type-select]")) {
    updateAssignmentTaskTypePanels(event.target.form);
    return;
  }
  if (event.target.matches("[data-assignment-choice-mode]")) {
    updateAssignmentChoiceMode(event.target.closest("form"));
    return;
  }
  if (event.target.matches(".mcq-form-mode")) {
    updatePageMultipleChoiceFormMode();
    return;
  }
  if (event.target.matches("[data-reader-background]")) {
    if (!Object.prototype.hasOwnProperty.call(READER_BACKGROUNDS, event.target.value)) return;
    setReaderPreference("background", event.target.value);
    return;
  }
  if (event.target.matches("[data-reader-page-input]")) {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (!lesson) return;
    const totalPages = getLessonPages(lesson).length + 1;
    event.target.value = Math.max(1, Math.min(totalPages, Number(event.target.value) || 1));
    return;
  }
  if (event.target.matches("[data-question-category]")) {
    filterQuestionBank();
    return;
  }
  if (event.target.matches("[data-lesson-font-enabled]")) {
    updateLessonFontEnabled(event.target);
    return;
  }
  if (event.target.matches("[data-font-binding]")) {
    updateLessonFontBinding(event.target);
    return;
  }
  if (event.target.matches("[data-add-lesson-image]")) {
    addLessonManagedImage(event.target.files?.[0], $("#lesson-image-add-page")?.value);
    event.target.value = "";
    return;
  }
  if (event.target.matches("[data-replace-lesson-image]")) {
    replaceLessonManagedImage(event.target.files?.[0], event.target.dataset);
    event.target.value = "";
    return;
  }
  if (event.target.matches("[data-image-alt]")) {
    updateLessonImageAlt(event.target);
    return;
  }
  if (event.target.matches("[data-book-cover-image]")) {
    updateBookCoverImage(event.target.files?.[0], event.target.dataset.bookCoverImage);
    event.target.value = "";
    return;
  }
  if (event.target.matches("[data-book-field]")) {
    updateBookBuilderField(event.target);
    return;
  }
  if (event.target.matches("[data-book-prelim-enabled]")) {
    updateBookPreliminaryEnabled(event.target);
    return;
  }
  if (event.target.matches("[data-book-prelim-field]")) {
    updateBookPreliminary(event.target);
    return;
  }
  if (event.target.matches("[data-book-page-structure]")) {
    updateBookPageSection(event.target);
    return;
  }
  if (event.target.matches("#lesson-page-image")) {
    addLessonPageImage(event.target.files?.[0], event.target.dataset.pageId);
    event.target.value = "";
    return;
  }
  if (event.target.matches("#lesson-rich-image")) {
    insertLessonRichImage(event.target.files?.[0], event.target.dataset.pageId);
    event.target.value = "";
    return;
  }
  if (event.target.matches("[data-editor-format]")) {
    const format = event.target.dataset.editorFormat;
    if (format === "fontFamily") {
      const font = LESSON_EDITOR_FONTS.find((item) => item.value === event.target.value);
      if (font && isLessonFontEnabled(font.value)) applyEditorInlineStyle("font-family", `"${font.value}"`);
    }
    else if (format === "fontSize") applyEditorInlineStyle("font-size", `${Math.max(12, Math.min(36, Number(event.target.value)))}px`);
    else if (format === "color" && /^#[\da-f]{6}$/i.test(event.target.value)) applyEditorInlineStyle("color", event.target.value);
    return;
  }
  if (event.target.matches("[data-editor-block]")) {
    applyEditorBlock(event.target.value);
    return;
  }
  if (event.target.matches("[data-editor-image-size]")) {
    if (event.target.value) applyEditorImageSize(event.target.value);
    event.target.value = "";
    return;
  }
  if (event.target.matches("[data-editor-layout]")) {
    const page = editorPage();
    if (!page) return;
    const key = event.target.dataset.editorLayout;
    if (key === "fontFamily" && !isLessonFontEnabled(event.target.value)) {
      notify("اختر خطًا مفعّلًا.");
      return;
    }
    const value = key === "fontFamily" ? event.target.value : Number(event.target.value);
    page.layout = normalizeLessonPageLayout({ ...page.layout, [key]: value });
    updateEditorLayoutStyles(page.layout);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
    return;
  }
  if (event.target.matches("[data-editor-page-speech]")) {
    const page = editorPage();
    if (!page || state.role !== "teacher" || readerMode !== "edit") return;
    const previousValue = page.textToSpeechEnabled === true;
    page.textToSpeechEnabled = event.target.checked;
    const saved = save();
    if (!saved) {
      page.textToSpeechEnabled = previousValue;
      event.target.checked = previousValue;
    }
    const status = $(".editor-save-state");
    if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
    return;
  }
  if (event.target.matches("[data-setting-key]")) {
    const key = event.target.dataset.settingKey;
    const value = event.target.type === "checkbox"
      ? event.target.checked
      : event.target.type === "number" ? Number(event.target.value) : event.target.value;
    state.settings[key] = value;
    save();
    if (key === "ai.enabled") render();
    notify("تم حفظ الإعداد.");
    return;
  }
  if (event.target.matches("#question-import")) {
    importQuestions(event.target.files?.[0]);
    event.target.value = "";
    return;
  }
  if (event.target.matches("#report-student")) {
    state.currentStudentId = event.target.value; save(); render(); return;
  }
  if (event.target.matches("[data-student-field]")) {
    if (state.role !== "teacher") return;
    const student = state.students.find((item) => item.id === state.currentStudentId);
    if (!student) return;
    const field = event.target.dataset.studentField;
    const value = field === "canPrint" ? event.target.value === "true" : event.target.value;
    const previousValue = student[field];
    const control = event.target;
    control.disabled = true;
    window.ItqanFirebase.updateStudentProfile(student.id, field, value)
      .then(() => {
        student[field] = value;
        render();
        notify("تم تحديث بيانات الطالب.");
      })
      .catch((error) => {
        control.value = String(previousValue);
        notify(window.ItqanFirebase.getErrorMessage(error));
      })
      .finally(() => {
        if (control.isConnected) control.disabled = false;
      });
    return;
  }
  if (event.target.matches(".report-max-score-input[data-report-max-score]")) {
    updateReportMaxScore(event.target.dataset.category, event.target.value);
    return;
  }
  if (event.target.matches(".report-score-input[data-score-index]")) {
    if (state.role !== "teacher") return;
    const studentId = state.currentStudentId;
    const scores = state.scores[studentId];
    const index = Number(event.target.dataset.scoreIndex);
    const categoryKey = event.target.dataset.category;
    if (!scores || !REPORT_CATEGORIES.some((category) => category.key === categoryKey) || !Number.isInteger(index) || index < 0 || index >= scores.length) return;
    const previousScore = scores[index];
    const score = Math.max(0, Math.min(getReportMaxScore(categoryKey), Number(event.target.value) || 0));
    scores[index] = score;
    if (!save()) {
      scores[index] = previousScore;
      return;
    }
    render(); notify("تم تحديث الدرجة.");
  }
  if (event.target.matches("#avatar-upload")) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type)) {
      notify("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
      return;
    }
    readSmallFile(file).then((avatar) => {
      currentUser().avatar = avatar;
      save(); render(); notify("تم تحديث صورة الملف الشخصي.");
    }).catch((error) => notify(error.message));
  }
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-question-search]")) {
    filterQuestionBank();
    return;
  }
  if (event.target.matches("[data-book-field]") && ["text", "color"].includes(event.target.type)) {
    updateBookBuilderField(event.target);
    return;
  }
  if (event.target.matches("[data-book-prelim-field]")) {
    updateBookPreliminary(event.target);
    return;
  }
  if (event.target.matches("[data-editor-page-title]")) {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (!lesson || readerMode !== "edit") return;
    const page = ensureLessonPages(lesson).find((item) => item.id === event.target.dataset.pageId);
    if (!page) return;
    page.title = event.target.value;
    const pageIndex = Number(event.target.dataset.pageIndex);
    const pageName = $$(".editor-page-select").find((button) => Number(button.dataset.pageIndex) === pageIndex)?.querySelector("span");
    if (pageName) pageName.textContent = page.title || `صفحة ${pageIndex + 1}`;
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
    return;
  }
  if (event.target.matches("[data-editor-youtube-url]")) {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (!lesson || readerMode !== "edit") return;
    const page = ensureLessonPages(lesson).find((item) => item.id === event.target.dataset.pageId);
    if (!page || page.pageType !== "youtube") return;
    page.youtubeUrl = event.target.value.slice(0, 2048);
    page.videoId = youtubeVideoIdFromUrl(page.youtubeUrl);
    const preview = $(".editor-youtube-preview-wrap");
    if (preview) preview.innerHTML = renderYoutubePagePreview(page);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
    return;
  }
  if (event.target.matches(".lesson-editor-content")) {
    persistRichEditor();
    return;
  }
  if (event.target.matches("[data-editor-layout]")) {
    const page = editorPage();
    if (!page) return;
    const key = event.target.dataset.editorLayout;
    const value = key === "fontFamily" ? event.target.value : Number(event.target.value);
    page.layout = normalizeLessonPageLayout({ ...page.layout, [key]: value });
    updateEditorLayoutStyles(page.layout);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
    return;
  }
  if (event.target.matches("[data-reader-note]")) {
    const lessonId = event.target.dataset.lessonId;
    const pageIndex = Number(event.target.dataset.pageIndex);
    if (!lessonId || !Number.isInteger(pageIndex) || pageIndex < 0) return;
    if (!state.lessonReader.notes[lessonId] || typeof state.lessonReader.notes[lessonId] !== "object") {
      state.lessonReader.notes[lessonId] = {};
    }
    if (event.target.value.trim()) state.lessonReader.notes[lessonId][pageIndex] = event.target.value;
    else {
      delete state.lessonReader.notes[lessonId][pageIndex];
      if (!Object.keys(state.lessonReader.notes[lessonId]).length) delete state.lessonReader.notes[lessonId];
    }
    save();
    return;
  }
  if (!event.target.matches("[data-search-list]")) return;
  const scope = event.target.dataset.searchList;
  const query = event.target.value.trim().toLocaleLowerCase();
  const cards = $$(".searchable-card", $("#page-content"));
  cards.forEach((card) => {
    if (card.classList.contains("lesson-card") && scope !== "lessons") return;
    if (card.classList.contains("task-card") && !card.classList.contains("teacher-task-card") && state.role !== "teacher") return;
    const list = card.closest(".card-list");
    const scopedList = scope === "lessons" ? card.classList.contains("lesson-card") : card.classList.contains("task-card");
    if (!scopedList || (scope !== "lessons" && !card.closest(`[data-task-list="${scope}"]`) && !card.classList.contains("teacher-task-card"))) return;
    const matches = String(card.dataset.search || "").toLocaleLowerCase().includes(query);
    card.hidden = !matches;
    let empty = list?.querySelector(".search-empty");
    if (list && !empty) {
      empty = document.createElement("div");
      empty.className = "empty-state search-empty";
      empty.textContent = "لا توجد نتائج مطابقة.";
      empty.hidden = true;
      list.append(empty);
    }
    if (list && empty) empty.hidden = !query || list.querySelectorAll(".searchable-card:not([hidden])").length > 0;
  });

});

document.addEventListener("selectionchange", rememberEditorSelection);
document.addEventListener("mousedown", (event) => {
  if (event.target.closest(".editor-toolbar button")) event.preventDefault();
  if (event.target.closest(".reader-annotation-toolbar button")) event.preventDefault();
});
document.addEventListener("click", (event) => {
  const editor = event.target.closest(".lesson-editor-content");
  if (!editor) return;
  const marginNote = event.target.closest("[data-lesson-margin-note]");
  if (marginNote && editor.contains(marginNote)) {
    openEditorMarginNoteForm(marginNote);
    return;
  }
  const image = event.target.closest("img");
  if (editorSelectedImage) editorSelectedImage.classList.remove("editor-image-selected");
  editorSelectedImage = image && editor.contains(image) ? image : null;
  editorSelectedImage?.classList.add("editor-image-selected");
  const cell = event.target.closest("td, th");
  editorSelectedCell = cell && editor.contains(cell) ? cell : null;
});
document.addEventListener("paste", (event) => {
  if (!event.target.matches(".lesson-editor-content")) return;
  event.preventDefault();
  const html = event.clipboardData?.getData("text/html");
  const text = event.clipboardData?.getData("text/plain") || "";
  const content = html ? sanitizeLessonEditorHtml(html) : `<p>${escapeHTML(text).replace(/\r?\n/g, "<br>")}</p>`;
  insertEditorHtml(content);
});
document.addEventListener("drop", (event) => {
  if (event.target.closest(".lesson-editor-content")) event.preventDefault();
});

document.addEventListener("fullscreenchange", () => {
  const button = $('[data-action="toggle-reader-fullscreen"]');
  if (!button) return;
  const fullscreen = Boolean(document.fullscreenElement);
  button.textContent = fullscreen ? "إنهاء ملء الشاشة" : "ملء الشاشة";
  button.setAttribute("aria-pressed", String(fullscreen));
});

document.addEventListener("submit", (event) => {
  if (event.target.matches("[data-event-edit-form]")) {
    event.preventDefault();
    if (state.role !== "teacher") {
      notify("إدارة الفعاليات متاحة للمعلم فقط.");
      return;
    }
    const events = getEventSettings();
    const activity = events.find((item) => item.id === event.target.dataset.eventId);
    if (!activity) return;
    const formData = new FormData(event.target);
    const title = String(formData.get("title") || "").trim();
    if (!title) {
      notify("أدخل اسمًا للفعالية.");
      return;
    }
    activity.title = title.slice(0, 100);
    activity.description = String(formData.get("description") || "").trim().slice(0, 500);
    if (saveEventSettings(events)) {
      render();
      notify("تم حفظ تعديلات الفعالية.");
    }
    return;
  }
  if (event.target.matches("[data-lesson-question-form]")) {
    event.preventDefault();
    submitLessonQuestion(event.target);
    return;
  }
  if (event.target.id === "login-form") {
    event.preventDefault();
    const client = window.ItqanFirebase;
    const submit = $('button[type="submit"]', event.target);
    if (!client || !window.itqanFirebaseAuthReady) {
      notify(window.itqanFirebaseAuthError || "خدمة تسجيل الدخول غير جاهزة.");
      return;
    }
    window.itqanFirebaseAuthError = "";
    const status = $("#login-form [role='status']");
    if (status) status.textContent = "";
    if (submit) submit.disabled = true;
    const loginRole = state.loginRole;
    const studentName = loginRole === "student" ? $("#login-student-name").value.trim() : "";
    const studentCode = loginRole === "student" ? client.normalizeStudentCode($("#login-code").value) : "";
    const rememberStudent = loginRole === "student" && $("#remember-student-login").checked;
    const credentials = loginRole === "teacher"
      ? client.signInTeacher($("#login-email").value.trim(), $("#login-password").value)
      : client.signInStudent(studentName, studentCode);
    credentials
      .then(() => {
        if (rememberStudent) rememberStudentLogin(studentName, studentCode);
      })
      .catch((error) => notify(client.getErrorMessage(error)))
      .finally(() => {
        if (submit?.isConnected) submit.disabled = false;
      });
    return;
  }
  if (event.target.id === "profile-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const client = window.ItqanFirebase;
    const form = event.target;
    const submit = $('button[type="submit"]', form);
    if (!client) {
      notify("خدمة الحساب غير متاحة.");
      return;
    }
    if (submit) submit.disabled = true;
    client.updateMyProfile({
      name: String(data.get("name") || "").trim(),
      specialization: String(data.get("specialization") || "").trim(),
    })
      .then((profile) => {
        if (state.role === "teacher") Object.assign(state.teacher, profile);
        else if (currentStudent()) currentStudent().name = profile.name;
        render();
        notify("تم حفظ بيانات الملف الشخصي.");
      })
      .catch((error) => notify(client.getErrorMessage(error)))
      .finally(() => {
        if (submit?.isConnected) submit.disabled = false;
      });
    return;
  }
});

render();
