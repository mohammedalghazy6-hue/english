function pageMultipleChoiceModeName(mode) {
  return ({ quiz: "اختبار", poll: "تصويت", survey: "استبانة" })[mode] || "اختبار";
}

function getPageMultipleChoiceResponses() {
  if (!state.lessonLearning || typeof state.lessonLearning !== "object") state.lessonLearning = {};
  if (!state.lessonLearning.pageChoiceResponses || typeof state.lessonLearning.pageChoiceResponses !== "object") {
    state.lessonLearning.pageChoiceResponses = {};
  }
  return state.lessonLearning.pageChoiceResponses;
}

function getPageTrueFalseAttempts() {
  if (!state.lessonLearning || typeof state.lessonLearning !== "object") state.lessonLearning = {};
  if (!state.lessonLearning.pageTrueFalseAttempts || typeof state.lessonLearning.pageTrueFalseAttempts !== "object") {
    state.lessonLearning.pageTrueFalseAttempts = {};
  }
  return state.lessonLearning.pageTrueFalseAttempts;
}

function pageMultipleChoiceResponseKey(lesson, question) {
  const respondentId = state.role === "student"
    ? (currentStudent()?.id || state.currentStudentId || "student")
    : "teacher-preview";
  return `${respondentId}:${lesson.id}:${question.id}:${question.version || 1}`;
}

function renderEditorMultipleChoiceQuestions(page, trueFalse = false) {
  const questions = page.multipleChoiceQuestions || [];
  return `<section class="editor-multiple-choice">
    <div class="editor-multiple-choice-heading">
      <div><h3>${trueFalse ? "أسئلة صح وخطأ" : "أسئلة الاختيار من متعدد"}</h3><p>${trueFalse ? "أضف عبارة وحدد ما إذا كانت صحيحة أو خاطئة." : "أنشئ اختبارًا أو تصويتًا أو استبانة، وأضف من خيارين إلى عشرة خيارات لكل سؤال."}</p></div>
      <div class="editor-multiple-choice-heading-actions">
        ${trueFalse ? '<button type="button" class="button small secondary" data-action="settings-page-true-false" data-page-id="' + escapeHTML(page.id) + '">إعدادات الاختبار</button>' : ""}
        ${!trueFalse ? `<button type="button" class="button small secondary" data-action="settings-page-multiple-choice" data-page-id="${escapeHTML(page.id)}">إعدادات الاختبار</button>` : ""}
        <button type="button" class="button small" data-action="${trueFalse ? "add-page-true-false" : "add-page-multiple-choice"}" data-page-id="${escapeHTML(page.id)}">＋ إضافة سؤال</button>
      </div>
    </div>
    <div class="editor-multiple-choice-list">${questions.map((question) => `<article class="editor-multiple-choice-item">
      <div><strong>السؤال ${question.number}: ${escapeHTML(question.prompt)}</strong><span>${trueFalse ? `الإجابة الصحيحة: ${question.correctOptions[0] === 0 ? "صح" : "خطأ"}` : `${pageMultipleChoiceModeName(question.mode)} · ${question.options.length} خيارات${question.mode === "quiz" ? ` · ${question.correctOptions.length} إجابة صحيحة` : ""}`}${question.explanation ? " · شرح مضاف" : ""}${question.imageUrl ? " · صورة" : ""}${question.audioUrl ? " · صوت" : ""}${question.youtubeUrl ? " · فيديو" : ""}</span></div>
      <div class="card-actions">
        <button type="button" class="button small secondary" data-action="${trueFalse ? "edit-page-true-false" : "edit-page-multiple-choice"}" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">تعديل</button>
        <button type="button" class="button small danger" data-action="delete-page-multiple-choice" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">حذف</button>
      </div>
    </article>`).join("") || '<p class="editor-multiple-choice-empty">لم تتم إضافة أسئلة اختيار من متعدد لهذه الصفحة بعد.</p>'}</div>
  </section>`;
}

function renderMultipleChoiceOptionEditor(option, index, mode, correctOptions) {
  const nonQuiz = mode !== "quiz";
  return `<div class="mcq-form-option" data-mcq-option-row>
    <label class="field"><span data-mcq-option-label>الخيار ${index + 1}</span><input type="text" name="option" maxlength="300" value="${escapeHTML(option || "")}" required></label>
    <label class="mcq-correct-control" data-mcq-correct-control ${nonQuiz ? "hidden" : ""}><input type="checkbox" name="correct" value="${index}" ${correctOptions.includes(index) ? "checked" : ""} ${nonQuiz ? "disabled" : ""}> إجابة صحيحة</label>
    <button type="button" class="button small danger" data-action="remove-page-multiple-choice-option" aria-label="حذف الخيار ${index + 1}">حذف</button>
  </div>`;
}

function updatePageMultipleChoiceFormMode() {
  const form = $("#modal-root form");
  const mode = $(".mcq-form-mode", form)?.value || "quiz";
  const isQuiz = mode === "quiz";
  $$("[data-mcq-correct-control]", form).forEach((label) => {
    label.hidden = !isQuiz;
    const input = $("input", label);
    if (input) input.disabled = !isQuiz;
  });
  const explanation = $("[data-mcq-explanation]", form);
  if (explanation) explanation.hidden = !isQuiz;
}

function reindexPageMultipleChoiceOptions() {
  const list = $("[data-mcq-option-list]");
  if (!list) return;
  const rows = $$(".mcq-form-option", list);
  rows.forEach((row, index) => {
    const label = $("[data-mcq-option-label]", row);
    const input = $('input[name="option"]', row);
    const correct = $('input[name="correct"]', row);
    const remove = $('[data-action="remove-page-multiple-choice-option"]', row);
    if (label) label.textContent = `الخيار ${index + 1}`;
    if (correct) correct.value = String(index);
    if (remove) {
      remove.disabled = rows.length <= 2;
      remove.setAttribute("aria-label", `حذف الخيار ${index + 1}`);
    }
  });
}

function addPageMultipleChoiceOption() {
  const list = $("[data-mcq-option-list]");
  if (!list) return;
  const count = $$(".mcq-form-option", list).length;
  if (count >= 100) {
    notify("بلغت الصفحة الحد العملي البالغ 100 خيار.");
    return;
  }
  const mode = $(".mcq-form-mode", $("#modal-root"))?.value || "quiz";
  list.insertAdjacentHTML("beforeend", renderMultipleChoiceOptionEditor("", count, mode, []));
  reindexPageMultipleChoiceOptions();
}

function removePageMultipleChoiceOption(target) {
  const list = $("[data-mcq-option-list]");
  const row = target.closest("[data-mcq-option-row]");
  if (!list || !row) return;
  if ($$(".mcq-form-option", list).length <= 2) {
    notify("يجب إبقاء خيارين على الأقل.");
    return;
  }
  row.remove();
  reindexPageMultipleChoiceOptions();
}

function openLessonPageTrueFalseForm(pageId, questionId = "") {
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة السؤال.");
    return;
  }
  const currentQuestion = (page.multipleChoiceQuestions || []).find((item) => item.id === questionId) || null;
  const editing = Boolean(currentQuestion);
  const nextNumber = currentQuestion?.number || Math.max(0, ...(page.multipleChoiceQuestions || []).map((item) => item.number)) + 1;
  openModal(editing ? "تعديل سؤال صح وخطأ" : "إضافة سؤال صح وخطأ", `<form>
    <div class="form-grid">
      <label class="field"><span>رقم السؤال</span><input name="number" type="number" min="1" max="9999" value="${nextNumber}" required></label>
      <label class="field"><span>الإجابة الصحيحة</span><select name="answer"><option value="0" ${currentQuestion?.correctOptions?.[0] === 0 ? "selected" : ""}>صح</option><option value="1" ${currentQuestion?.correctOptions?.[0] === 1 ? "selected" : ""}>خطأ</option></select></label>
      <label class="field full"><span>نص العبارة</span><textarea name="prompt" maxlength="500" rows="3" required>${escapeHTML(currentQuestion?.prompt || "")}</textarea></label>
      <label class="field full"><span>رابط صورة (اختياري)</span><input name="imageUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.imageUrl || "")}" placeholder="https://example.com/image.jpg"></label>
      <label class="field full"><span>رابط صوت (اختياري)</span><input name="audioUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.audioUrl || "")}" placeholder="https://example.com/audio.mp3"></label>
      <label class="field full"><span>رابط فيديو يوتيوب (اختياري)</span><input name="youtubeUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.youtubeUrl || "")}" placeholder="https://youtu.be/..."></label>
      <label class="field full"><span>توضيح الإجابة (اختياري)</span><textarea name="explanation" maxlength="1000" rows="2">${escapeHTML(currentQuestion?.explanation || "")}</textarea></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ السؤال" : "إضافة السؤال"}</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const prompt = String(data.get("prompt") || "").trim();
    const number = Number(data.get("number"));
    if (!prompt || !Number.isInteger(number) || number < 1 || number > 9999) {
      notify("أدخل نصًا ورقم سؤال صحيحًا.");
      return;
    }
    if ((page.multipleChoiceQuestions || []).some((item) => item.id !== currentQuestion?.id && item.number === number)) {
      notify("رقم السؤال مستخدم بالفعل في هذه الصفحة.");
      return;
    }
    const imageUrlValue = String(data.get("imageUrl") || "").trim();
    const audioUrlValue = String(data.get("audioUrl") || "").trim();
    const youtubeUrlValue = String(data.get("youtubeUrl") || "").trim();
    const imageUrl = imageUrlValue ? safeWebUrl(imageUrlValue) : "";
    const audioUrl = audioUrlValue ? safeWebUrl(audioUrlValue) : "";
    const youtubeUrl = youtubeUrlValue ? safeWebUrl(youtubeUrlValue) : "";
    if ((imageUrlValue && !imageUrl) || (audioUrlValue && !audioUrl) || (youtubeUrlValue && !youtubeUrl)) {
      notify("أدخل روابط HTTPS أو HTTP صالحة للوسائط.");
      return;
    }
    if (youtubeUrl && !youtubeVideoIdFromUrl(youtubeUrl)) {
      notify("رابط يوتيوب غير صالح.");
      return;
    }
    const previous = [...(page.multipleChoiceQuestions || [])];
    const responses = getPageMultipleChoiceResponses();
    const previousResponses = { ...responses };
    const nextQuestion = {
      id: currentQuestion?.id || `${page.id}-true-false-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      number,
      version: currentQuestion ? currentQuestion.version + 1 : 1,
      prompt: prompt.slice(0, 500),
      mode: "quiz",
      options: ["صح", "خطأ"],
      correctOptions: [Number(data.get("answer"))],
      allowMultiple: false,
      explanation: String(data.get("explanation") || "").trim().slice(0, 1000),
      imageUrl,
      audioUrl,
      youtubeUrl,
    };
    if (!Array.isArray(page.multipleChoiceQuestions)) page.multipleChoiceQuestions = [];
    if (editing) {
      page.multipleChoiceQuestions = page.multipleChoiceQuestions.map((item) => item.id === currentQuestion.id ? nextQuestion : item);
      Object.keys(responses).forEach((key) => {
        const response = responses[key];
        if (response?.lessonId === lesson.id && response.questionId === currentQuestion.id) delete responses[key];
      });
    } else {
      page.multipleChoiceQuestions.push(nextQuestion);
    }
    if (!save()) {
      page.multipleChoiceQuestions = previous;
      state.lessonLearning.pageChoiceResponses = previousResponses;
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث سؤال صح وخطأ." : "تمت إضافة سؤال صح وخطأ.");
  });
}

function openLessonPageTrueFalseSettings(pageId) {
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) return;
  openModal("إعدادات أسئلة صح وخطأ", `<form>
    <div class="form-grid">
      <label class="field full"><span><input type="checkbox" name="shuffleQuestions" ${page.shuffleQuestions ? "checked" : ""}> ترتيب الأسئلة عشوائيًا لكل محاولة</span></label>
      <label class="field"><span>عدد المحاولات</span><input name="maxAttempts" type="number" min="1" max="20" value="${page.maxAttempts || 1}" required></label>
      <label class="field"><span>طريقة التصحيح</span><select name="correctionMode"><option value="automatic" ${page.correctionMode !== "manual" ? "selected" : ""}>تصحيح تلقائي</option><option value="manual" ${page.correctionMode === "manual" ? "selected" : ""}>تصحيح يدوي</option></select></label>
      <label class="field full"><span>إظهار الإجابة</span><select name="feedbackTiming"><option value="afterQuestion" ${page.feedbackTiming !== "afterFinish" ? "selected" : ""}>بعد كل سؤال</option><option value="afterFinish" ${page.feedbackTiming === "afterFinish" ? "selected" : ""}>بعد انتهاء الاختبار</option></select></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">حفظ الإعدادات</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const maxAttempts = Number(data.get("maxAttempts"));
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
      notify("أدخل عدد محاولات من 1 إلى 20.");
      return;
    }
    page.shuffleQuestions = data.has("shuffleQuestions");
    page.maxAttempts = maxAttempts;
    page.correctionMode = data.get("correctionMode") === "manual" ? "manual" : "automatic";
    page.feedbackTiming = data.get("feedbackTiming") === "afterFinish" ? "afterFinish" : "afterQuestion";
    if (!save()) return;
    closeModal();
    render();
    notify("تم حفظ إعدادات صح وخطأ.");
  });
}

function openLessonPageMultipleChoiceSettings(pageId) {
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) return;
  openModal("إعدادات الاختيار من متعدد", `<form>
    <div class="form-grid">
      <label class="field"><span>عدد المحاولات</span><input name="maxAttempts" type="number" min="1" max="20" value="${page.maxAttempts || 1}" required></label>
      <label class="field"><span>وقت الإجابة لكل صفحة (ثوانٍ)</span><input name="answerTimeSeconds" type="number" min="0" max="7200" value="${page.answerTimeSeconds || 0}"><small>0 يعني بلا حد زمني.</small></label>
      <label class="field full"><span>طريقة التصحيح</span><select name="correctionMode"><option value="automatic" ${page.correctionMode !== "manual" ? "selected" : ""}>تصحيح تلقائي وحساب الدرجة</option><option value="manual" ${page.correctionMode === "manual" ? "selected" : ""}>تصحيح يدوي</option></select></label>
      <label class="field full"><span>إظهار النتيجة</span><select name="feedbackTiming"><option value="afterQuestion" ${page.feedbackTiming !== "afterFinish" ? "selected" : ""}>تصحيح فوري بعد كل سؤال</option><option value="afterFinish" ${page.feedbackTiming === "afterFinish" ? "selected" : ""}>بعد انتهاء الاختبار</option></select></label>
      <label class="field full"><span><input type="checkbox" name="allowRetry" ${page.allowRetry !== false ? "checked" : ""}> السماح بإعادة الاختبار</span></label>
      <label class="field full"><span><input type="checkbox" name="reviewPrevious" ${page.reviewPrevious ? "checked" : ""}> السماح بمراجعة الأسئلة السابقة وتعديل الإجابات</span></label>
      <label class="field full"><span><input type="checkbox" name="shuffleQuestions" ${page.shuffleQuestions ? "checked" : ""}> ترتيب الأسئلة عشوائيًا</span></label>
      <label class="field full"><span><input type="checkbox" name="shuffleOptions" ${page.shuffleOptions ? "checked" : ""}> ترتيب خيارات كل سؤال عشوائيًا افتراضيًا</span></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">حفظ الإعدادات</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const maxAttempts = Number(data.get("maxAttempts"));
    const answerTimeSeconds = Number(data.get("answerTimeSeconds"));
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
      notify("أدخل عدد محاولات من 1 إلى 20.");
      return;
    }
    if (!Number.isInteger(answerTimeSeconds) || answerTimeSeconds < 0 || answerTimeSeconds > 7200) {
      notify("أدخل وقتًا من 0 إلى 7200 ثانية.");
      return;
    }
    page.maxAttempts = maxAttempts;
    page.answerTimeSeconds = answerTimeSeconds;
    page.correctionMode = data.get("correctionMode") === "manual" ? "manual" : "automatic";
    page.feedbackTiming = data.get("feedbackTiming") === "afterFinish" ? "afterFinish" : "afterQuestion";
    page.allowRetry = data.has("allowRetry");
    page.reviewPrevious = data.has("reviewPrevious");
    page.shuffleQuestions = data.has("shuffleQuestions");
    page.shuffleOptions = data.has("shuffleOptions");
    if (!save()) return;
    closeModal();
    render();
    notify("تم حفظ إعدادات الاختيار من متعدد.");
  });
}

function openLessonPageMultipleChoiceForm(pageId, questionId = "") {
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة السؤال.");
    return;
  }
  const currentQuestion = (page.multipleChoiceQuestions || []).find((item) => item.id === questionId) || null;
  if (questionId && !currentQuestion) {
    notify("تعذر العثور على السؤال المطلوب.");
    return;
  }
  const editing = Boolean(currentQuestion);
  const mode = currentQuestion?.mode || "quiz";
  const options = currentQuestion?.options || ["", ""];
  const nextNumber = currentQuestion?.number || Math.max(0, ...(page.multipleChoiceQuestions || []).map((item) => item.number)) + 1;
  openModal(editing ? "تعديل سؤال اختيار من متعدد" : "إضافة سؤال اختيار من متعدد", `<form>
    <div class="form-grid">
      <label class="field"><span>رقم السؤال</span><input type="number" name="number" min="1" max="9999" value="${nextNumber}" required></label>
      <label class="field"><span>نوع النشاط</span><select name="mode" class="mcq-form-mode">
        <option value="quiz" ${mode === "quiz" ? "selected" : ""}>اختبار</option>
        <option value="poll" ${mode === "poll" ? "selected" : ""}>تصويت</option>
        <option value="survey" ${mode === "survey" ? "selected" : ""}>استبانة</option>
      </select></label>
      <label class="field"><span>درجة السؤال</span><input type="number" name="points" min="0" max="1000" step="0.5" value="${currentQuestion?.points ?? 1}" required></label>
      <label class="field"><span>مستوى الصعوبة</span><select name="difficulty"><option value="easy" ${currentQuestion?.difficulty === "easy" ? "selected" : ""}>سهل</option><option value="medium" ${currentQuestion?.difficulty !== "hard" && currentQuestion?.difficulty !== "easy" ? "selected" : ""}>متوسط</option><option value="hard" ${currentQuestion?.difficulty === "hard" ? "selected" : ""}>صعب</option></select></label>
      <label class="field full"><span>نص السؤال</span><textarea name="prompt" maxlength="500" rows="3" required>${escapeHTML(currentQuestion?.prompt || "")}</textarea></label>
      <label class="field full"><span>رابط صورة السؤال (اختياري)</span><input name="imageUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.imageUrl || "")}" placeholder="https://example.com/question.jpg"></label>
      <label class="field full"><span>رابط صوت السؤال (اختياري)</span><input name="audioUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.audioUrl || "")}" placeholder="https://example.com/question.mp3"></label>
      <label class="field full"><span>رابط فيديو السؤال (اختياري)</span><input name="youtubeUrl" type="url" maxlength="2048" value="${escapeHTML(currentQuestion?.youtubeUrl || "")}" placeholder="https://youtu.be/..."></label>
      <label class="mcq-multiple-control field full"><span><input type="checkbox" name="allowMultiple" ${currentQuestion?.allowMultiple ? "checked" : ""}> السماح باختيار أكثر من خيار</span></label>
      <label class="mcq-multiple-control field full"><span><input type="checkbox" name="shuffleOptions" ${currentQuestion?.shuffleOptions ? "checked" : ""}> ترتيب الخيارات عشوائيًا في كل محاولة</span></label>
      <div class="mcq-options-field full"><div class="mcq-options-heading"><strong>الخيارات</strong><button type="button" class="button small secondary" data-action="add-page-multiple-choice-option">＋ إضافة خيار</button></div>
        <div class="mcq-form-options" data-mcq-option-list>${options.map((option, index) => renderMultipleChoiceOptionEditor(option, index, mode, currentQuestion?.correctOptions || [])).join("")}</div>
        <small class="help-text">أضف من خيارين إلى 100 خيار. في وضع الاختبار، حدد كل الإجابات الصحيحة.</small>
      </div>
      <label class="field full" data-mcq-explanation ${mode !== "quiz" ? "hidden" : ""}><span>شرح الإجابة الصحيحة</span><textarea name="explanation" maxlength="1000" rows="3">${escapeHTML(currentQuestion?.explanation || "")}</textarea></label>
      <label class="field full" data-mcq-explanation ${mode !== "quiz" ? "hidden" : ""}><span>تفسير الإجابات الخاطئة (اختياري)</span><textarea name="wrongExplanation" maxlength="1000" rows="3">${escapeHTML(currentQuestion?.wrongExplanation || "")}</textarea></label>
      <label class="mcq-multiple-control field full"><span><input type="checkbox" name="addToBank" ${currentQuestion?.bankCode ? "checked" : ""}> حفظ السؤال في بنك الأسئلة</span></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ السؤال" : "إضافة السؤال"}</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const prompt = String(formData.get("prompt") || "").trim();
    const number = Number(formData.get("number"));
    const questionMode = String(formData.get("mode") || "quiz");
    const questionOptions = formData.getAll("option").map((option) => String(option || "").trim());
    const correctOptions = formData.getAll("correct").map(Number).filter((index) => Number.isInteger(index));
    const allowMultiple = formData.has("allowMultiple") || correctOptions.length > 1;
    const explanation = String(formData.get("explanation") || "").trim();
    const wrongExplanation = String(formData.get("wrongExplanation") || "").trim();
    const points = Number(formData.get("points"));
    const difficulty = String(formData.get("difficulty") || "medium");
    const imageUrlValue = String(formData.get("imageUrl") || "").trim();
    const audioUrlValue = String(formData.get("audioUrl") || "").trim();
    const youtubeUrlValue = String(formData.get("youtubeUrl") || "").trim();
    const imageUrl = imageUrlValue ? safeWebUrl(imageUrlValue) : "";
    const audioUrl = audioUrlValue ? safeWebUrl(audioUrlValue) : "";
    const youtubeUrl = youtubeUrlValue ? safeWebUrl(youtubeUrlValue) : "";
    if (!prompt) {
      notify("اكتب نص السؤال.");
      return;
    }
    if (!Number.isInteger(number) || number < 1 || number > 9999) {
      notify("أدخل رقم سؤال صحيحًا.");
      return;
    }
    if (!Number.isFinite(points) || points < 0 || points > 1000) {
      notify("أدخل درجة صالحة للسؤال.");
      return;
    }
    if (!["easy", "medium", "hard"].includes(difficulty)) {
      notify("اختر مستوى صعوبة صالحًا.");
      return;
    }
    if ((imageUrlValue && !imageUrl) || (audioUrlValue && !audioUrl) || (youtubeUrlValue && !youtubeUrl)) {
      notify("أدخل روابط HTTP أو HTTPS صالحة للوسائط.");
      return;
    }
    if (youtubeUrl && !youtubeVideoIdFromUrl(youtubeUrl)) {
      notify("رابط فيديو يوتيوب غير صالح.");
      return;
    }
    if ((page.multipleChoiceQuestions || []).some((item) => item.id !== currentQuestion?.id && item.number === number)) {
      notify("رقم السؤال مستخدم بالفعل في هذه الصفحة.");
      return;
    }
    if (!["quiz", "poll", "survey"].includes(questionMode)) {
      notify("اختر نوع نشاط صالحًا.");
      return;
    }
    if (questionOptions.length < 2 || questionOptions.length > 100 || questionOptions.some((option) => !option)) {
      notify("أدخل من خيارين إلى 100 خيار، دون ترك خيار فارغ.");
      return;
    }
    const normalizedOptions = questionOptions.map((option) => option.normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase());
    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
      notify("احذف الخيارات المكررة أو غيّر نصها.");
      return;
    }
    if (questionMode === "quiz" && (!correctOptions.length || correctOptions.some((index) => index < 0 || index >= questionOptions.length))) {
      notify("حدد إجابة صحيحة واحدة على الأقل.");
      return;
    }
    const previousQuestions = [...(page.multipleChoiceQuestions || [])];
    const responses = getPageMultipleChoiceResponses();
    const previousResponses = { ...responses };
    const nextQuestion = {
      id: currentQuestion?.id || `${page.id}-mcq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      number,
      version: currentQuestion ? currentQuestion.version + 1 : 1,
      prompt: prompt.slice(0, 500),
      mode: questionMode,
      options: questionOptions.map((option) => option.slice(0, 300)),
      correctOptions: questionMode === "quiz" ? [...new Set(correctOptions)] : [],
      allowMultiple,
      explanation: questionMode === "quiz" ? explanation.slice(0, 1000) : "",
      wrongExplanation: questionMode === "quiz" ? wrongExplanation.slice(0, 1000) : "",
      points: questionMode === "quiz" ? points : 0,
      difficulty,
      shuffleOptions: formData.has("shuffleOptions"),
      imageUrl,
      audioUrl,
      youtubeUrl,
      bankCode: formData.has("addToBank") ? (currentQuestion?.bankCode || `Q-MCQ-${Date.now().toString(36).toUpperCase()}`) : "",
    };
    if (!Array.isArray(page.multipleChoiceQuestions)) page.multipleChoiceQuestions = [];
    if (editing) {
      page.multipleChoiceQuestions = page.multipleChoiceQuestions.map((item) => item.id === currentQuestion.id ? nextQuestion : item);
      Object.keys(responses).forEach((key) => {
        const response = responses[key];
        if (response?.lessonId === lesson.id && response.questionId === currentQuestion.id) delete responses[key];
      });
    } else {
      page.multipleChoiceQuestions.push(nextQuestion);
    }
    if (!save()) {
      page.multipleChoiceQuestions = previousQuestions;
      state.lessonLearning.pageChoiceResponses = previousResponses;
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث السؤال." : "تمت إضافة السؤال إلى الصفحة.");
  });
  reindexPageMultipleChoiceOptions();
}

function deleteLessonPageMultipleChoiceQuestion(pageId, questionId) {
  const lesson = getActiveLesson();
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  const question = page?.multipleChoiceQuestions?.find((item) => item.id === questionId);
  if (!page || !question || !window.confirm(`حذف السؤال «${question.prompt}»؟`)) return;
  const previousQuestions = [...page.multipleChoiceQuestions];
  const responses = getPageMultipleChoiceResponses();
  const previousResponses = { ...responses };
  page.multipleChoiceQuestions = page.multipleChoiceQuestions.filter((item) => item.id !== questionId);
  Object.keys(responses).forEach((key) => {
    const response = responses[key];
    if (response?.lessonId === lesson.id && response.questionId === questionId) delete responses[key];
  });
  if (!save()) {
    page.multipleChoiceQuestions = previousQuestions;
    state.lessonLearning.pageChoiceResponses = previousResponses;
    notify("تعذر حفظ حذف السؤال.");
    return;
  }
  render();
  notify("تم حذف السؤال.");
}

function renderLessonPageMultipleChoiceQuestions(lesson, page) {
  let questions = [...(page.multipleChoiceQuestions || [])];
  if (!questions.length) return "";
  const isTrueFalsePage = page.pageType === "true-false";
  if ((isTrueFalsePage || page.pageType === "multiple-choice") && page.shuffleQuestions) {
    const seedText = `${lesson.id}:${page.id}:${state.currentStudentId || ""}`;
    let seed = 0;
    for (let index = 0; index < seedText.length; index += 1) seed = ((seed * 31) + seedText.charCodeAt(index)) >>> 0;
    questions = questions.map((question) => ({ question, sort: ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) }))
      .sort((a, b) => a.sort - b.sort)
      .map((item) => item.question);
  }
  const responses = getPageMultipleChoiceResponses();
  return `<section class="lesson-page-multiple-choice" aria-label="أسئلة اختيار من متعدد">
    <h2>أسئلة اختيار من متعدد</h2>
    ${questions.map((question) => {
      const responseKey = pageMultipleChoiceResponseKey(lesson, question);
      const response = responses[responseKey];
      const questionResponses = Object.values(responses).filter((item) =>
        item && item.lessonId === lesson.id && item.questionId === question.id
        && item.version === question.version && Array.isArray(item.answers)
      );
      const counts = question.options.map((_, index) =>
        questionResponses.filter((item) => item.answers.includes(index)).length
      );
      const totalResponses = questionResponses.length;
      const questionName = `page-mcq-${question.id}-${question.version}`;
      const isQuiz = question.mode === "quiz";
      const modeLabel = pageMultipleChoiceModeName(question.mode);
      const actionLabel = isQuiz ? "تحقق من الإجابة" : question.mode === "poll" ? "إرسال التصويت" : "إرسال الإجابة";
      const withdrawalLabel = isQuiz ? "إعادة السؤال" : question.mode === "poll" ? "سحب التصويت" : "سحب الإجابة";
      const allAnswered = (isTrueFalsePage || page.pageType === "multiple-choice") && questions.every((item) =>
        Boolean(responses[pageMultipleChoiceResponseKey(lesson, item)])
      );
      const showQuizFeedback = (page.pageType !== "true-false" && page.pageType !== "multiple-choice")
        || page.feedbackTiming !== "afterFinish"
        || allAnswered
        || isQuiz === false;
      const showTrueFalseFeedback = showQuizFeedback;
      const feedback = response
        ? isQuiz
          ? showTrueFalseFeedback
            ? response.correct === null
              ? '<p class="page-mcq-feedback submitted" role="status">تم إرسال الإجابة وهي بانتظار التصحيح.</p>'
              : `<p class="page-mcq-feedback ${response.correct ? "correct" : "incorrect"}" role="status">${response.correct
                ? `إجابة صحيحة، أحسنت! حصلت على ${response.pointsEarned || 0} من ${question.points || 1} درجة.`
                : isTrueFalsePage
                  ? `إجابة غير صحيحة. الإجابة الصحيحة: ${question.correctOptions[0] === 0 ? "صح" : "خطأ"}.`
                  : `إجابة غير صحيحة. حصلت على ${response.pointsEarned || 0} من ${question.points || 1} درجة.`}</p>`
            : ""
          : `<p class="page-mcq-feedback submitted" role="status">${question.mode === "poll" ? "تم تسجيل تصويتك." : "تم تسجيل إجابتك."} ${totalResponses} مشاركة حتى الآن.</p>`
        : "";
      const media = (question.imageUrl || question.audioUrl || question.youtubeUrl) ? `<div class="page-mcq-media">
        ${question.imageUrl ? `<img src="${escapeHTML(question.imageUrl)}" alt="">` : ""}
        ${question.audioUrl ? `<audio controls preload="metadata" src="${escapeHTML(question.audioUrl)}"></audio>` : ""}
        ${question.youtubeUrl ? (() => {
          const videoId = youtubeVideoIdFromUrl(question.youtubeUrl);
          return videoId ? `<iframe title="فيديو السؤال" src="https://www.youtube.com/embed/${escapeHTML(videoId)}" loading="lazy" allowfullscreen></iframe>` : "";
        })() : ""}
      </div>` : "";
      const quizStats = isQuiz && totalResponses
        ? `<div class="page-mcq-results" aria-label="إحصائيات إجابات السؤال">
            <strong>إحصائيات الإجابات (${totalResponses})</strong>
            ${question.options.map((option, index) => {
              const percentage = Math.round((counts[index] / totalResponses) * 100);
              return `<div class="page-mcq-result"><div><span>${escapeHTML(option)}${question.correctOptions.includes(index) ? " · الإجابة الصحيحة" : ""}</span><strong>${percentage}%</strong></div><span class="page-mcq-result-track"><i style="width:${percentage}%"></i></span></div>`;
            }).join("")}
          </div>`
        : "";
      const results = !isQuiz && totalResponses
        ? `<div class="page-mcq-results" aria-label="نتائج ${modeLabel}">
            <strong>${question.mode === "poll" ? "نتائج التصويت" : "ملخص الإجابات"} (${totalResponses})</strong>
            ${question.options.map((option, index) => {
              const percentage = totalResponses ? Math.round((counts[index] / totalResponses) * 100) : 0;
              return `<div class="page-mcq-result"><div><span>${escapeHTML(option)}</span><strong>${counts[index]} · ${percentage}%</strong></div><span class="page-mcq-result-track"><i style="width:${percentage}%"></i></span></div>`;
            }).join("")}
          </div>`
        : "";
      return `<article class="page-mcq-question" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">
        <div class="page-mcq-heading"><span class="page-mcq-number">السؤال ${question.number}</span><span class="page-mcq-mode">${modeLabel}</span></div>
        <h3>${escapeHTML(question.prompt)}</h3>
        ${media}
        <p class="page-mcq-instructions">${isQuiz ? "اختر الإجابة الصحيحة." : question.mode === "poll" ? "شارك برأيك في التصويت." : "اختر ما يناسبك في هذه الاستبانة."}${question.allowMultiple ? " يمكنك اختيار أكثر من خيار." : ""}</p>
        <div class="page-mcq-options" role="group" aria-label="خيارات السؤال ${question.number}">${(() => {
          let optionEntries = question.options.map((option, index) => ({ option, index }));
          if ((question.shuffleOptions || page.shuffleOptions) && !response) {
            const seedText = `${lesson.id}:${question.id}:${state.currentStudentId || ""}`;
            let seed = 0;
            for (let index = 0; index < seedText.length; index += 1) seed = ((seed * 31) + seedText.charCodeAt(index)) >>> 0;
            optionEntries = optionEntries.map((entry) => ({ entry, sort: ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) }))
              .sort((a, b) => a.sort - b.sort)
              .map((item) => item.entry);
          }
          return optionEntries.map(({ option, index }) => {
          const selected = Boolean(response?.answers?.includes(index));
          const correct = isQuiz && Boolean(response) && question.correctOptions.includes(index);
          const incorrect = isQuiz && Boolean(response) && selected && !correct;
          const stateClass = correct ? "is-correct" : incorrect ? "is-incorrect" : "";
          return `<label class="page-mcq-option ${stateClass}">
            <input type="${question.allowMultiple ? "checkbox" : "radio"}" name="${escapeHTML(questionName)}" value="${index}" ${selected ? "checked" : ""} ${response ? "disabled" : ""}>
            <span class="page-mcq-option-marker">${String.fromCharCode(65 + index)}</span><span class="page-mcq-option-text">${escapeHTML(option)}</span>
          </label>`;
          }).join("");
        })()}</div>
        ${feedback}
        ${isQuiz && response && showTrueFalseFeedback && question.explanation ? `<p class="page-mcq-explanation"><strong>الشرح:</strong> ${escapeHTML(question.explanation)}</p>` : ""}
        ${isQuiz && response && !response.correct && showTrueFalseFeedback && question.wrongExplanation ? `<p class="page-mcq-explanation"><strong>تفسير الخطأ:</strong> ${escapeHTML(question.wrongExplanation)}</p>` : ""}
        ${results}
        ${quizStats}
        <div class="page-mcq-actions">
          ${isTrueFalsePage || page.pageType === "multiple-choice"
            ? response
              ? page.allowRetry !== false && (response.attempt || 1) < (page.maxAttempts || 1)
                ? '<button type="button" class="button small page-mcq-action" data-action="withdraw-page-multiple-choice">محاولة أخرى</button>'
                : '<span class="page-mcq-attempt-limit">استهلكت المحاولات المتاحة.</span>'
              : `<button type="button" class="button small page-mcq-action" data-action="submit-page-multiple-choice">${actionLabel}</button>`
            : response
              ? `<button type="button" class="button small page-mcq-action" data-action="withdraw-page-multiple-choice">${withdrawalLabel}</button>`
              : `<button type="button" class="button small page-mcq-action" data-action="submit-page-multiple-choice">${actionLabel}</button>`}
        </div>
      </article>`;
    }).join("")}
  </section>`;
}

function submitLessonPageMultipleChoiceQuestion(target) {
  const questionElement = target.closest(".page-mcq-question");
  const lesson = getActiveLesson();
  const page = lesson && ensureLessonPages(lesson).find((item) => item.id === questionElement?.dataset.pageId);
  const question = page?.multipleChoiceQuestions?.find((item) => item.id === questionElement?.dataset.questionId);
  if (!lesson || !page || !question || !questionElement) {
    notify("تعذر العثور على السؤال.");
    return;
  }
  const answers = $$('input[name^="page-mcq-"]:checked', questionElement)
    .map((input) => Number(input.value))
    .filter((index) => Number.isInteger(index) && index >= 0 && index < question.options.length);
  if (!answers.length) {
    notify("اختر إجابة واحدة على الأقل.");
    return;
  }
  const uniqueAnswers = [...new Set(answers)];
  if (!question.allowMultiple && uniqueAnswers.length > 1) {
    notify("اختر خيارًا واحدًا فقط.");
    return;
  }
  const responses = getPageMultipleChoiceResponses();
  const key = pageMultipleChoiceResponseKey(lesson, question);
  const existingResponse = responses[key];
  if (existingResponse) {
    notify("تم احتساب هذا السؤال مرة واحدة.");
    return;
  }
  const automaticCorrection = page.correctionMode !== "manual";
  const correct = question.mode === "quiz" && automaticCorrection
    && uniqueAnswers.length === question.correctOptions.length
    && uniqueAnswers.every((index) => question.correctOptions.includes(index));
  const attempts = getPageTrueFalseAttempts();
  const previousAttempt = attempts[key] || existingResponse?.attempt || 0;
  if (previousAttempt >= (page.maxAttempts || 1) && page.allowRetry === false) {
    notify("تم استنفاد عدد المحاولات المسموح.");
    return;
  }
  const pointsEarned = correct ? (question.points || 1) : 0;
  const response = {
    lessonId: lesson.id,
    questionId: question.id,
    version: question.version,
    answers: uniqueAnswers,
    attempt: previousAttempt + 1,
    pointsEarned,
    maxPoints: question.points || 1,
    ...(question.mode === "quiz" ? { correct: automaticCorrection ? correct : null } : {}),
    submittedAt: new Date().toISOString(),
  };
  const previous = responses[key];
  responses[key] = response;
  if (page.pageType === "true-false" || page.pageType === "multiple-choice") getPageTrueFalseAttempts()[key] = response.attempt;
  if (!save()) {
    if (previous) responses[key] = previous;
    else delete responses[key];
    notify("تعذر حفظ الإجابة محليًا.");
    return;
  }
  render();
}

function withdrawLessonPageMultipleChoiceResponse(target) {
  const questionElement = target.closest(".page-mcq-question");
  const lesson = getActiveLesson();
  const page = lesson && ensureLessonPages(lesson).find((item) => item.id === questionElement?.dataset.pageId);
  const question = page?.multipleChoiceQuestions?.find((item) => item.id === questionElement?.dataset.questionId);
  if (!lesson || !question || !questionElement) {
    notify("تعذر العثور على السؤال.");
    return;
  }
  const responses = getPageMultipleChoiceResponses();
  const key = pageMultipleChoiceResponseKey(lesson, question);
  const previous = responses[key];
  if (!previous) return;
  delete responses[key];
  if (page?.pageType === "true-false") {
    getPageTrueFalseAttempts()[key] = previous.attempt || 1;
  }
  if (!save()) {
    responses[key] = previous;
    notify("تعذر سحب الإجابة محليًا.");
    return;
  }
  render();
  notify(question.mode === "poll" ? "تم سحب تصويتك." : question.mode === "survey" ? "تم سحب إجابتك." : "تمت إعادة السؤال.");
}
