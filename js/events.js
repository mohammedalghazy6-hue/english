const sidebarBreakpoint = window.matchMedia("(max-width: 760px)");

function setSidebarOpen(open) {
  const sidebar = $("#sidebar");
  sidebar.classList.toggle("open", open);
  $("#sidebar-scrim").classList.toggle("open", open);
  $("#menu-button").setAttribute("aria-expanded", String(open));
  if ("inert" in sidebar) sidebar.inert = sidebarBreakpoint.matches && !open;
}

function closeSidebar(restoreFocus = false) {
  setSidebarOpen(false);
  if (restoreFocus && !$("#menu-button").hidden) $("#menu-button").focus();
}

$("#menu-button").addEventListener("click", () => {
  setSidebarOpen(true);
  $("#sidebar-close").focus();
});
$("#sidebar-close").addEventListener("click", () => closeSidebar(true));
$("#sidebar-scrim").addEventListener("click", () => closeSidebar(true));
sidebarBreakpoint.addEventListener("change", () => {
  const sidebar = $("#sidebar");
  if ("inert" in sidebar) sidebar.inert = sidebarBreakpoint.matches && !sidebar.classList.contains("open");
});
setSidebarOpen(false);

function filterCloudStudents() {
  const list = $("#cloud-student-list");
  if (!list) return;
  const query = String($('[data-search-list="cloud-students"]')?.value || "").trim().toLocaleLowerCase();
  const status = String($("[data-cloud-student-filter]")?.value || "all");
  $$(".searchable-card", list).forEach((card) => {
    const matchesText = String(card.dataset.search || "").toLocaleLowerCase().includes(query);
    const matchesStatus = status === "all" || card.dataset.active === status;
    card.hidden = !matchesText || !matchesStatus;
  });
}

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
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented || $(".modal", $("#modal-root"))) return;
  if ($("#sidebar").classList.contains("open")) {
    closeSidebar(true);
    return;
  }
  const panel = $("#notification-panel");
  if (!panel.hidden) {
    panel.hidden = true;
    $("#notification-button").setAttribute("aria-expanded", "false");
    $("#notification-button").focus();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches("[data-cloud-html-import], [data-editor-html-import]")) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!/\.html?$/i.test(file.name) || file.size > 1_000_000) {
      notify("اختر ملف HTML لا يتجاوز حجمه 1 ميغابايت.");
      return;
    }
    file.text()
      .then((html) => {
        if (input.matches("[data-cloud-html-import]")) {
          const content = input.closest("form, .modal")?.querySelector('[name="content"]');
          if (!content) throw new Error("تعذر العثور على حقل محتوى الدرس.");
          content.value = sanitizeImportedLessonHtml(html);
        } else {
          const page = editorPage();
          if (!page || page.pageType !== "html") throw new Error("اختر صفحة HTML لاستيراد محتواها.");
          const parsed = new DOMParser().parseFromString(html, "text/html");
          page.html = sanitizeLessonEditorHtml(parsed.body.innerHTML);
          page.richContent = true;
          const editor = $(".lesson-editor-content");
          if (editor) editor.innerHTML = page.html;
          const saved = save();
          const status = $(".editor-save-state");
          if (status) status.textContent = lessonSaveStatusText(saved);
          if (!saved) return;
        }
        notify("تم استيراد ملف HTML وتنظيفه.");
      })
      .catch((error) => {
        console.error("تعذر قراءة ملف HTML:", error);
        notify("تعذر قراءة ملف HTML.");
      });
    return;
  }
  if (event.target.matches("[data-cloud-student-filter]")) {
    filterCloudStudents();
    return;
  }
  if (event.target.matches("[data-flashcard-group]")) {
    updateLessonFlashcardGroup(event.target);
    return;
  }
  if (event.target.matches("[data-flashcard-page-setting]")) {
    updateLessonFlashcardPageSetting(event.target);
    return;
  }
  if (event.target.matches("[data-import-page-flashcards]")) {
    const file = event.target.files?.[0];
    const pageId = event.target.dataset.importPageFlashcards;
    event.target.value = "";
    if (file) importLessonPageFlashcards(file, pageId);
    return;
  }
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
  if (event.target.matches("[data-audio-source-mode]")) {
    updateAudioRecordingSourcePanels(event.target);
    return;
  }
  if (event.target.matches("[data-audio-speed]")) {
    const audio = $("audio[data-lesson-audio]", event.target.closest("[data-audio-card]"));
    if (audio) audio.playbackRate = Math.max(0.5, Math.min(2, Number(event.target.value) || 1));
    return;
  }
  if (event.target.matches("[data-audio-loop]")) {
    const audio = $("audio[data-lesson-audio]", event.target.closest("[data-audio-card]"));
    if (audio) audio.loop = event.target.checked;
    return;
  }
  if (event.target.matches("[data-audio-background]") && event.target.checked) {
    const audio = $("audio[data-lesson-audio]", event.target.closest("[data-audio-card]"));
    const card = event.target.closest("[data-audio-card]");
    if (audio && navigator.mediaSession && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: $("h2", card)?.textContent || "تسجيل الدرس",
        artist: "منصة إتقان",
      });
    }
    return;
  }
  if (event.target.matches("[data-reader-page-input]")) {
    const lesson = getActiveLesson();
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
    else if (format === "backgroundColor" && /^#[\da-f]{6}$/i.test(event.target.value)) applyEditorInlineStyle("background-color", event.target.value);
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
  if (event.target.matches("[data-summary-field]")) {
    const lesson = getActiveLesson();
    if (!lesson) return;
    lesson.summary = lesson.summary && typeof lesson.summary === "object" ? lesson.summary : { concepts: "", definitions: "", rules: "", notes: "" };
    lesson.summary[event.target.dataset.summaryField] = event.target.value.slice(0, 5000);
    save();
    return;
  }
  if (event.target.matches("[data-editor-page-description]")) {
    const page = editorPage();
    if (page) { page.description = event.target.value.slice(0, 500); save(); }
    return;
  }
  if (event.target.matches("[data-editor-page-footer]")) {
    const page = editorPage();
    if (page) { page.layout = normalizeLessonPageLayout({ ...page.layout, footer: event.target.value }); save(); }
    return;
  }
  if (event.target.matches("[data-editor-page-type]")) {
    const page = editorPage();
    if (page) { page.pageType = event.target.value; save(); render(); }
    return;
  }
  if (event.target.matches("[data-editor-page-hidden],[data-editor-page-locked]")) {
    const page = editorPage();
    if (!page) return;
    if (event.target.matches("[data-editor-page-hidden]")) page.hidden = event.target.checked;
    if (event.target.matches("[data-editor-page-locked]")) page.locked = event.target.checked;
    save();
    return;
  }
  if (event.target.matches("[data-editor-page-available]")) {
    const page = editorPage();
    if (page) { page.availableAt = event.target.value ? new Date(event.target.value).toISOString() : ""; save(); }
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
    const value = ["fontFamily", "orientation", "backgroundColor", "borderColor"].includes(key)
      ? event.target.value
      : Number(event.target.value);
    page.layout = normalizeLessonPageLayout({ ...page.layout, [key]: value });
    updateEditorLayoutStyles(page.layout);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = lessonSaveStatusText(saved);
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
    if (status) status.textContent = lessonSaveStatusText(saved);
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
    student[field] = value;
    save();
    render();
    notify("تم تحديث بيانات الطالب.");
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
    readSmallFile(file).then(async (avatar) => {
      if (state.role === "teacher" && state.sessionActive) {
        const uploaded = await cloudflareUploadMedia(file, "صورة الملف الشخصي");
        const avatarPath = `/api/media/${uploaded.media.id}`;
        await cloudflareUpdateTeacherProfile({
          name: state.teacher.name,
          specialization: state.teacher.specialization || "",
          avatarUrl: avatarPath,
        });
        currentUser().avatar = `${ITQAN_API_URL}${avatarPath}`;
      } else {
        currentUser().avatar = avatar;
      }
      if (!save()) {
        notify("تم رفع الصورة لكن تعذر حفظ تغييرات الملف على هذا الجهاز.");
        return;
      }
      render(); notify("تم تحديث صورة الملف الشخصي.");
    }).catch((error) => notify(error.message || "تعذر تحديث صورة الملف الشخصي."));
  }
});

document.addEventListener("input", (event) => {
  if (event.target.matches('[data-search-list="cloud-students"]')) {
    filterCloudStudents();
    return;
  }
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
    const lesson = getActiveLesson();
    if (!lesson || readerMode !== "edit") return;
    const page = ensureLessonPages(lesson).find((item) => item.id === event.target.dataset.pageId);
    if (!page) return;
    page.title = event.target.value;
    const pageIndex = Number(event.target.dataset.pageIndex);
    const pageName = $$(".editor-page-select").find((button) => Number(button.dataset.pageIndex) === pageIndex)?.querySelector("span");
    if (pageName) pageName.textContent = page.title || `صفحة ${pageIndex + 1}`;
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = lessonSaveStatusText(saved);
    return;
  }
  if (event.target.matches("[data-editor-youtube-url]")) {
    const lesson = getActiveLesson();
    if (!lesson || readerMode !== "edit") return;
    const page = ensureLessonPages(lesson).find((item) => item.id === event.target.dataset.pageId);
    if (!page || page.pageType !== "youtube") return;
    page.youtubeUrl = event.target.value.slice(0, 2048);
    page.videoId = youtubeVideoIdFromUrl(page.youtubeUrl);
    const preview = $(".editor-youtube-preview-wrap");
    if (preview) preview.innerHTML = renderYoutubePagePreview(page);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = lessonSaveStatusText(saved);
    return;
  }
  if (event.target.matches("[data-editor-html-source]")) {
    const page = editorPage();
    if (!page || page.pageType !== "html") return;
    page.html = sanitizeLessonEditorHtml(event.target.value);
    page.richContent = true;
    const visualEditor = $(".lesson-editor-content");
    if (visualEditor && visualEditor !== event.target) visualEditor.innerHTML = page.html;
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = lessonSaveStatusText(saved);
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
    const value = ["fontFamily", "orientation", "backgroundColor", "borderColor"].includes(key)
      ? event.target.value
      : Number(event.target.value);
    page.layout = normalizeLessonPageLayout({ ...page.layout, [key]: value });
    updateEditorLayoutStyles(page.layout);
    const saved = save();
    const status = $(".editor-save-state");
    if (status) status.textContent = lessonSaveStatusText(saved);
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
    const list = scope === "cloud-students"
      ? card.closest("#cloud-student-list")
      : card.closest(".card-list");
    const scopedList = scope === "lessons"
      ? card.classList.contains("lesson-card")
      : scope === "cloud-students"
        ? Boolean(list)
        : card.classList.contains("task-card");
    if (!scopedList || (scope !== "lessons" && scope !== "cloud-students" && !card.closest(`[data-task-list="${scope}"]`) && !card.classList.contains("teacher-task-card"))) return;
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

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-audio-seek]")) {
    const card = event.target.closest("[data-audio-card]");
    const audio = $("audio[data-lesson-audio]", card);
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.min(audio.duration, Math.max(0, Number(event.target.value) || 0));
    const label = $("[data-audio-time]", card);
    if (label) label.textContent = `${formatLessonAudioTime(audio.currentTime)} / ${formatLessonAudioTime(audio.duration)}`;
    return;
  }
  if (event.target.matches("[data-audio-volume]")) {
    const audio = $("audio[data-lesson-audio]", event.target.closest("[data-audio-card]"));
    if (audio) audio.volume = Math.max(0, Math.min(1, Number(event.target.value)));
  }
});

["loadedmetadata", "play", "timeupdate", "pause", "ended"].forEach((eventName) => {
  document.addEventListener(eventName, (event) => {
    const audio = event.target;
    if (!(audio instanceof HTMLAudioElement) || !audio.matches("[data-lesson-audio]")) return;
    const card = audio.closest("[data-audio-card]");
    if (eventName === "loadedmetadata") {
      audio.playbackRate = Math.max(0.5, Math.min(2, Number(audio.dataset.defaultSpeed) || 1));
      const speed = $("[data-audio-speed]", card);
      if (speed) speed.value = String(audio.playbackRate);
      const seek = $("[data-audio-seek]", card);
      if (seek) {
        seek.max = String(audio.duration || 0);
        const resumePosition = Math.min(Math.max(0, Number(audio.dataset.resumePosition) || 0), Math.max(0, audio.duration - 0.1));
        if (resumePosition) audio.currentTime = resumePosition;
      }
      lessonAudioLastPositions.set(audio, audio.currentTime);
    }
    if (eventName === "play" && audio.currentTime === 0) lessonAudioLastPositions.set(audio, 0);
    if (eventName === "play" && $("[data-audio-background]", card)?.checked && navigator.mediaSession && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: $("h2", card)?.textContent || "تسجيل الدرس",
        artist: "منصة إتقان",
      });
    }
    if (eventName === "timeupdate") {
      const segmentEnd = lessonAudioSegmentEnds.get(audio);
      if (Number.isFinite(segmentEnd) && audio.currentTime >= segmentEnd) {
        lessonAudioSegmentEnds.delete(audio);
        audio.pause();
        audio.currentTime = segmentEnd;
      }
    }
    const seek = $("[data-audio-seek]", card);
    if (seek && eventName !== "loadedmetadata") seek.value = String(audio.currentTime || 0);
    const timeLabel = $("[data-audio-time]", card);
    if (timeLabel) timeLabel.textContent = `${formatLessonAudioTime(audio.currentTime)} / ${formatLessonAudioTime(audio.duration)}`;
    saveLessonAudioProgress(audio, ["pause", "ended"].includes(eventName));
  }, true);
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

document.addEventListener("submit", async (event) => {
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
  if (event.target.id === "teacher-cloud-form") {
    event.preventDefault();
    const formData = new FormData(event.target);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");
    const name = String(formData.get("name") || "").trim();
    const submit = async () => {
      const button = event.target.querySelector("button[type='submit']");
      if (button) button.disabled = true;
      try {
        let result;
        if (name) {
          try {
            result = await itqanApi("/api/auth/bootstrap-teacher", {
              method: "POST",
              body: JSON.stringify({ email, password, name }),
            });
          } catch (error) {
            if (error.status !== 409) throw error;
          }
        }
        result = result || await itqanApi("/api/auth/teacher/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        invalidateApiReads();
        Object.assign(state.teacher, {
          name: result.user.name,
          specialization: result.user.specialization || "",
          avatar: result.user.avatar_url?.startsWith("/api/")
            ? `${ITQAN_API_URL}${result.user.avatar_url}`
            : result.user.avatar_url || "",
        });
        state.cloudUser = null;
        state.sessionActive = true;
        state.role = "teacher";
        state.currentStudentId = state.students[0]?.id || "";
        state.page = "home";
        save();
        render();
      } catch (error) {
        notify(error.message || "تعذر تسجيل دخول المعلم.");
      } finally {
        if (button) button.disabled = false;
      }
    };
    submit();
    return;
  }
  if (event.target.id === "student-cloud-form") {
    event.preventDefault();
    const formData = new FormData(event.target);
    const name = String(formData.get("name") || "").trim();
    const code = String(formData.get("code") || "");
    const rememberAccount = formData.get("remember") === "on";
    const submit = async () => {
      const button = event.target.querySelector("button[type='submit']");
      if (button) button.disabled = true;
      try {
        const result = await itqanApi("/api/auth/student/login", {
          method: "POST",
          body: JSON.stringify({ name, code, remember: rememberAccount }),
        });
        if (rememberAccount) saveStudentAccount(result.user.id, result.user.name || name);
        activateStudentSession(result.user);
      } catch (error) {
        notify(error.message || "تعذر تسجيل دخول الطالب.");
      } finally {
        if (button) button.disabled = false;
      }
    };
    submit();
    return;
  }
  if (event.target.id === "credential-change-form") {
    event.preventDefault();
    const formData = new FormData(event.target);
    const currentCredential = String(formData.get("current") || "");
    const newCredential = String(formData.get("new") || "");
    const submit = async () => {
      try {
        if (state.role === "teacher") {
          await cloudflareChangeTeacherPassword(currentCredential, newCredential);
        } else {
          await cloudflareChangeStudentCode(currentCredential, newCredential);
        }
        state.sessionActive = false;
        state.currentStudentId = "";
        state.cloudUser = null;
        state.role = "student";
        state.page = "home";
        save();
        render();
        notify("تم تحديث بيانات الدخول. سجّل الدخول باستخدام بياناتك الجديدة.");
      } catch (error) {
        notify(error.message || "تعذر تحديث بيانات الدخول.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-class-form") {
    event.preventDefault();
    const formData = new FormData(event.target);
    const name = String(formData.get("name") || "").trim();
    const studentIds = formData.getAll("studentIds").map(String);
    const submit = async () => {
      try {
        await cloudflareCreateClass(name, studentIds);
        notify("تم إنشاء الفصل وربط الطلاب.");
        render();
      } catch (error) {
        notify(error.message || "تعذر إنشاء الفصل السحابي.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-lesson-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const submit = async () => {
      try {
        await cloudflareCreateLesson({
          name: String(data.get("name") || "").trim(),
          courseId: String(data.get("courseId") || ""),
          description: String(data.get("description") || "").trim(),
          ...(() => {
            const content = sanitizeImportedLessonHtml(String(data.get("content") || ""));
            const pages = createLessonPagesFromHtml(`cloud-${Date.now()}`, content);
            return {
              ...(content.length <= 50000 ? { content } : {}),
              pages,
              summary: {
                concepts: String(data.get("summaryText") || ""),
                definitions: "",
                rules: "",
                notes: "",
              },
              book: {},
            };
          })(),
          status: String(data.get("status") || "draft"),
          publishAt: data.get("publishAt") ? new Date(String(data.get("publishAt"))).toISOString() : "",
          sortOrder: Number(data.get("sortOrder")),
          coverPath: String(data.get("coverPath") || ""),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
          lessonNumber: data.get("lessonNumber") === null ? null : Number(data.get("lessonNumber")),
          durationMinutes: data.get("durationMinutes") === null ? null : Number(data.get("durationMinutes")),
          difficulty: String(data.get("difficulty") || "medium"),
          objectives: String(data.get("objectives") || ""),
          prerequisites: String(data.get("prerequisites") || ""),
          availableAt: data.get("availableAt") ? new Date(String(data.get("availableAt"))).toISOString() : "",
          summaryText: String(data.get("summaryText") || ""),
          referenceName: String(data.get("referenceName") || ""),
          referenceUrl: String(data.get("referenceUrl") || ""),
          classIds: data.getAll("classIds").map(String),
          mediaIds: data.getAll("mediaIds").map(String),
          blocks: [
            ...parseCloudLessonPairs(data.get("vocabulary"), "vocabulary"),
            ...parseCloudLessonPairs(data.get("flashcards"), "flashcard"),
          ],
          resources: parseCloudLessonResources(data.get("externalResources")),
        });
        if (event.target.closest(".modal")) closeModal();
        else event.target.reset();
        render();
        notify("تم إنشاء الدرس السحابي.");
      } catch (error) {
        notify(error.message || "تعذر إنشاء الدرس السحابي.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-book-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const submit = async () => {
      const uploadedMediaIds = [];
      try {
        let summaryPath = String(data.get("summaryPath") || "");
        let coverPath = String(data.get("coverPath") || "");
        const enabledField = event.target.elements.namedItem("enabled");
        const coverFile = data.get("coverFile");
        const summaryFile = data.get("summaryFile");
        if (coverFile?.size) {
          const uploaded = await uploadOptionalBookFile(coverFile, `غلاف ${String(data.get("name") || "الكتاب")}`);
          coverPath = uploaded.path;
          uploadedMediaIds.push(uploaded.id);
        }
        if (summaryFile?.size) {
          const uploaded = await uploadOptionalBookFile(summaryFile, `ملخص ${String(data.get("name") || "الكتاب")}`);
          summaryPath = uploaded.path;
          uploadedMediaIds.push(uploaded.id);
        }
        await cloudflareCreateBook({
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || "").trim(),
          subject: String(data.get("subject") || ""),
          coverPath,
          unitCount: Number(data.get("unitCount")),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
          bookUrl: String(data.get("bookUrl") || ""),
          summaryPath,
          status: enabledField
            ? data.get("enabled") === "on" ? "published" : "archived"
            : String(data.get("status") || "draft"),
          sortOrder: Number(data.get("sortOrder")),
        });
        if (event.target.closest(".modal")) closeModal();
        else event.target.reset();
        render();
        notify("تم إنشاء الكتاب.");
      } catch (error) {
        if (uploadedMediaIds.length) await cleanupUploadedCloudMedia(uploadedMediaIds);
        notify(error.message || "تعذر إنشاء الكتاب.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-course-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const submit = async () => {
      try {
        await cloudflareCreateCourse({
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || "").trim(),
          unitNumber: Number(data.get("unitNumber")),
          objectives: String(data.get("objectives") || ""),
          status: String(data.get("status") || "published"),
          sortOrder: Number(data.get("sortOrder")),
          bookId: String(data.get("bookId") || ""),
          coverPath: String(data.get("coverPath") || ""),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
        });
        if (event.target.closest(".modal")) closeModal();
        else event.target.reset();
        render();
        notify("تم إنشاء الوحدة التعليمية.");
      } catch (error) {
        notify(error.message || "تعذر إنشاء الوحدة.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-activity-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const toIso = (value) => value ? new Date(value).toISOString() : "";
    const submit = async () => {
      try {
        await cloudflareCreateActivity({
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || "").trim(),
          kind: String(data.get("kind") || "homework"),
          status: String(data.get("status") || "draft"),
          startsAt: toIso(String(data.get("startsAt") || "")),
          dueAt: toIso(String(data.get("dueAt") || "")),
          maxAttempts: Number(data.get("maxAttempts")),
          totalPoints: Number(data.get("totalPoints")),
          lessonId: String(data.get("lessonId") || ""),
          allowLate: data.get("allowLate") === "on",
          showGrades: data.get("showGrades") === "on",
          showAnswers: data.get("showAnswers") === "on",
          classIds: data.getAll("classIds").map(String),
          studentIds: data.getAll("studentIds").map(String),
          requireApproval: data.get("requireApproval") === "on",
          allowResubmission: data.get("allowResubmission") === "on",
        });
        event.target.reset();
        render();
        notify("تم إنشاء النشاط السحابي.");
      } catch (error) {
        notify(error.message || "تعذر إنشاء النشاط السحابي.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "cloud-media-form") {
    event.preventDefault();
    const data = new FormData(event.target);
    const file = data.get("file");
    const submit = async () => {
      try {
        await cloudflareUploadMedia(file, String(data.get("alt") || "").trim(), String(data.get("visibility") || "private"));
        event.target.reset();
        render();
        notify("تم رفع الملف إلى مكتبة الوسائط.");
      } catch (error) {
        notify(error.message || "تعذر رفع الملف.");
      }
    };
    submit();
    return;
  }
  if (event.target.id === "profile-form") {
    event.preventDefault();
    if (state.sessionActive && state.role === "student") {
      notify("يمكن للمعلم تعديل بيانات هذا الحساب.");
      return;
    }
    const data = new FormData(event.target);
    const name = String(data.get("name") || "").trim();
    if (!name || name.length > 80) {
      notify("أدخل اسمًا صحيحًا لا يتجاوز 80 حرفًا.");
      return;
    }
    const specialization = String(data.get("specialization") || "").trim();
    if (state.role === "teacher") {
      if (specialization.length > 100) {
        notify("التخصص أطول من الحد المسموح.");
        return;
      }
      if (state.sessionActive) {
        try {
          await cloudflareUpdateTeacherProfile({ name, specialization });
        } catch (error) {
          notify(error.message || "تعذر تحديث الملف الشخصي على الخادم.");
          return;
        }
      }
      Object.assign(state.teacher, { name, specialization });
    } else if (currentStudent()) {
      currentStudent().name = name;
    }
    save();
    render();
    notify("تم حفظ بيانات الملف الشخصي.");
    return;
  }
});

document.addEventListener("dragstart", (event) => {
  const row = event.target.closest("[data-editor-page-drag]");
  if (!row) return;
  event.dataTransfer?.setData("text/plain", row.dataset.editorPageDrag);
});

document.addEventListener("dragover", (event) => {
  if (event.target.closest("[data-editor-page-drag]")) event.preventDefault();
});

document.addEventListener("drop", (event) => {
  const row = event.target.closest("[data-editor-page-drag]");
  if (!row) return;
  event.preventDefault();
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const pages = ensureLessonPages(lesson);
  const from = Number(event.dataTransfer?.getData("text/plain"));
  const to = Number(row.dataset.editorPageDrag);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= pages.length || to >= pages.length || from === to) return;
  pushLessonEditorHistory();
  const [moved] = pages.splice(from, 1);
  pages.splice(to, 0, moved);
  remapLessonReaderReferences(lesson.id, (pageIndex) => {
    if (pageIndex === 0) return 0;
    const contentIndex = pageIndex - 1;
    if (contentIndex === from) return to + 1;
    if (from < to && contentIndex > from && contentIndex <= to) return pageIndex - 1;
    if (from > to && contentIndex >= to && contentIndex < from) return pageIndex + 1;
    return pageIndex;
  });
  readerPageIndex = to + 1;
  save(); render();
});

function activateStudentSession(user) {
  invalidateApiReads();
  state.sessionActive = true;
  state.role = "student";
  state.currentStudentId = user.id;
  state.cloudUser = {
    id: user.id,
    role: "student",
    name: user.name || "",
    stage: user.stage || "",
    level: user.level || "",
  };
  state.localAccessRole = "student";
  state.page = "home";
  save();
  render();
  syncOfflineCloudDrafts().catch((error) => {
    console.error("تعذرت مزامنة مسودات الطالب بعد تسجيل الدخول:", error);
    notify(error.message || "تعذرت مزامنة مسودات الطالب.");
  });
}

async function restoreSavedStudentAccount(studentId, button) {
  try {
    const result = await itqanApi("/api/auth/student/account/restore", {
      method: "POST",
      body: JSON.stringify({ studentId }),
    });
    activateStudentSession(result.user);
  } catch (error) {
    if (error.status === 401) {
      removeSavedStudentAccount(studentId);
      renderLocalAccess("student");
      notify("انتهت صلاحية الحساب المحفوظ. أدخل الاسم والرمز مرة أخرى لحفظه مجددًا.");
      return;
    }
    if (button) button.disabled = false;
    notify(error.message || "تعذر تسجيل الدخول بالحساب المحفوظ.");
  }
}

async function forgetSavedStudentAccount(studentId) {
  try {
    await itqanApi("/api/auth/student/account/forget", {
      method: "POST",
      body: JSON.stringify({ studentId }),
    });
    if (removeSavedStudentAccount(studentId)) {
      renderLocalAccess("student");
      notify("تمت إزالة الحساب المحفوظ من هذا الجهاز.");
    } else {
      const button = $$("[data-remove-saved-student]").find((item) => item.dataset.removeSavedStudent === studentId);
      if (button) button.disabled = false;
    }
  } catch (error) {
    const button = $$("[data-remove-saved-student]").find((item) => item.dataset.removeSavedStudent === studentId);
    if (button) button.disabled = false;
    notify(error.message || "تعذر إزالة الحساب المحفوظ.");
  }
}

render();

cloudflareMe()
  .then((result) => {
    if (!result.authenticated) return;
    state.sessionActive = true;
    state.role = result.user.role;
    state.currentStudentId = result.user.role === "student" ? result.user.id : "";
    if (result.user.role === "student") {
      state.cloudUser = {
        id: result.user.id,
        role: "student",
        name: result.user.name || "",
        stage: result.user.stage || "",
        level: result.user.level || "",
      };
      state.currentStudentId = result.user.id;
    } else {
      state.cloudUser = null;
      Object.assign(state.teacher, {
        name: result.user.name || "",
        specialization: result.user.specialization || "",
        avatar: result.user.avatar_url?.startsWith("/api/")
          ? `${ITQAN_API_URL}${result.user.avatar_url}`
          : result.user.avatar_url || "",
      });
    }
    save();
    render();
    if (state.role === "student") {
      syncOfflineCloudDrafts().catch((error) => {
        console.error("تعذرت مزامنة مسودات الطالب بعد استعادة الجلسة:", error);
      });
    }
  })
  .catch(() => {});
