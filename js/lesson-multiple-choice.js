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
      <button type="button" class="button small" data-action="${trueFalse ? "add-page-true-false" : "add-page-multiple-choice"}" data-page-id="${escapeHTML(page.id)}">＋ إضافة سؤال</button>
    </div>
    <div class="editor-multiple-choice-list">${questions.map((question) => `<article class="editor-multiple-choice-item">
      <div><strong>السؤال ${question.number}: ${escapeHTML(question.prompt)}</strong><span>${pageMultipleChoiceModeName(question.mode)} · ${question.options.length} خيارات${question.mode === "quiz" ? ` · ${question.correctOptions.length} إجابة صحيحة` : ""}${question.explanation ? " · شرح مضاف" : ""}</span></div>
      <div class="card-actions">
        <button type="button" class="button small secondary" data-action="edit-page-multiple-choice" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">تعديل</button>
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
  if (count >= 10) {
    notify("لا يمكن إضافة أكثر من 10 خيارات.");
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

function openLessonPageTrueFalseForm(pageId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة السؤال.");
    return;
  }
  const nextNumber = Math.max(0, ...(page.multipleChoiceQuestions || []).map((item) => item.number)) + 1;
  openModal("إضافة سؤال صح وخطأ", `<form>
    <div class="field"><label>رقم السؤال</label><input name="number" type="number" min="1" max="9999" value="${nextNumber}" required></div>
    <div class="field"><label>نص العبارة</label><textarea name="prompt" maxlength="500" rows="3" required></textarea></div>
    <div class="field"><label>الإجابة الصحيحة</label><select name="answer"><option value="0">صح</option><option value="1">خطأ</option></select></div>
    <div class="field"><label>توضيح الإجابة (اختياري)</label><textarea name="explanation" maxlength="1000" rows="2"></textarea></div>
    <div class="form-actions"><button class="button" type="submit">إضافة السؤال</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const prompt = String(data.get("prompt") || "").trim();
    const number = Number(data.get("number"));
    if (!prompt || !Number.isInteger(number) || number < 1 || number > 9999) {
      notify("أدخل نصًا ورقم سؤال صحيحًا.");
      return;
    }
    if ((page.multipleChoiceQuestions || []).some((item) => item.number === number)) {
      notify("رقم السؤال مستخدم بالفعل في هذه الصفحة.");
      return;
    }
    const previous = [...(page.multipleChoiceQuestions || [])];
    page.multipleChoiceQuestions = [...previous, {
      id: `${page.id}-true-false-${Date.now()}`,
      number,
      version: 1,
      prompt: prompt.slice(0, 500),
      mode: "quiz",
      options: ["صح", "خطأ"],
      correctOptions: [Number(data.get("answer"))],
      allowMultiple: false,
      explanation: String(data.get("explanation") || "").trim().slice(0, 1000),
    }];
    if (!save()) {
      page.multipleChoiceQuestions = previous;
      return;
    }
    closeModal();
    render();
    notify("تمت إضافة سؤال صح وخطأ.");
  });
}

function openLessonPageMultipleChoiceForm(pageId, questionId = "") {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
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
      <label class="field full"><span>نص السؤال</span><textarea name="prompt" maxlength="500" rows="3" required>${escapeHTML(currentQuestion?.prompt || "")}</textarea></label>
      <label class="mcq-multiple-control field full"><span><input type="checkbox" name="allowMultiple" ${currentQuestion?.allowMultiple ? "checked" : ""}> السماح باختيار أكثر من خيار</span></label>
      <div class="mcq-options-field full"><div class="mcq-options-heading"><strong>الخيارات</strong><button type="button" class="button small secondary" data-action="add-page-multiple-choice-option">＋ إضافة خيار</button></div>
        <div class="mcq-form-options" data-mcq-option-list>${options.map((option, index) => renderMultipleChoiceOptionEditor(option, index, mode, currentQuestion?.correctOptions || [])).join("")}</div>
        <small class="help-text">أضف من خيارين إلى 10 خيارات. في وضع الاختبار، حدد كل الإجابات الصحيحة.</small>
      </div>
      <label class="field full" data-mcq-explanation ${mode !== "quiz" ? "hidden" : ""}><span>شرح الإجابة الصحيحة</span><textarea name="explanation" maxlength="1000" rows="3">${escapeHTML(currentQuestion?.explanation || "")}</textarea></label>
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
    if (!prompt) {
      notify("اكتب نص السؤال.");
      return;
    }
    if (!Number.isInteger(number) || number < 1 || number > 9999) {
      notify("أدخل رقم سؤال صحيحًا.");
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
    if (questionOptions.length < 2 || questionOptions.length > 10 || questionOptions.some((option) => !option)) {
      notify("أدخل من خيارين إلى 10 خيارات، دون ترك خيار فارغ.");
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
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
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
  const questions = page.multipleChoiceQuestions || [];
  if (!questions.length) return "";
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
      const feedback = response
        ? isQuiz
          ? `<p class="page-mcq-feedback ${response.correct ? "correct" : "incorrect"}" role="status">${response.correct ? "إجابة صحيحة، أحسنت!" : "إجابة غير صحيحة. راجع الإجابة الصحيحة والشرح."}</p>`
          : `<p class="page-mcq-feedback submitted" role="status">${question.mode === "poll" ? "تم تسجيل تصويتك." : "تم تسجيل إجابتك."} ${totalResponses} مشاركة حتى الآن.</p>`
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
        <p class="page-mcq-instructions">${isQuiz ? "اختر الإجابة الصحيحة." : question.mode === "poll" ? "شارك برأيك في التصويت." : "اختر ما يناسبك في هذه الاستبانة."}${question.allowMultiple ? " يمكنك اختيار أكثر من خيار." : ""}</p>
        <div class="page-mcq-options" role="group" aria-label="خيارات السؤال ${question.number}">${question.options.map((option, index) => {
          const selected = Boolean(response?.answers?.includes(index));
          const correct = isQuiz && Boolean(response) && question.correctOptions.includes(index);
          const incorrect = isQuiz && Boolean(response) && selected && !correct;
          const stateClass = correct ? "is-correct" : incorrect ? "is-incorrect" : "";
          return `<label class="page-mcq-option ${stateClass}">
            <input type="${question.allowMultiple ? "checkbox" : "radio"}" name="${escapeHTML(questionName)}" value="${index}" ${selected ? "checked" : ""} ${response ? "disabled" : ""}>
            <span class="page-mcq-option-marker">${String.fromCharCode(65 + index)}</span><span class="page-mcq-option-text">${escapeHTML(option)}</span>
          </label>`;
        }).join("")}</div>
        ${feedback}
        ${isQuiz && response && question.explanation ? `<p class="page-mcq-explanation"><strong>الشرح:</strong> ${escapeHTML(question.explanation)}</p>` : ""}
        ${results}
        <div class="page-mcq-actions">
          ${response
            ? `<button type="button" class="button small page-mcq-action" data-action="withdraw-page-multiple-choice">${withdrawalLabel}</button>`
            : `<button type="button" class="button small page-mcq-action" data-action="submit-page-multiple-choice">${actionLabel}</button>`}
        </div>
      </article>`;
    }).join("")}
  </section>`;
}

function submitLessonPageMultipleChoiceQuestion(target) {
  const questionElement = target.closest(".page-mcq-question");
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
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
  const correct = question.mode === "quiz"
    && uniqueAnswers.length === question.correctOptions.length
    && uniqueAnswers.every((index) => question.correctOptions.includes(index));
  const response = {
    lessonId: lesson.id,
    questionId: question.id,
    version: question.version,
    answers: uniqueAnswers,
    ...(question.mode === "quiz" ? { correct } : {}),
    submittedAt: new Date().toISOString(),
  };
  const responses = getPageMultipleChoiceResponses();
  const key = pageMultipleChoiceResponseKey(lesson, question);
  const previous = responses[key];
  responses[key] = response;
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
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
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
  if (!save()) {
    responses[key] = previous;
    notify("تعذر سحب الإجابة محليًا.");
    return;
  }
  render();
  notify(question.mode === "poll" ? "تم سحب تصويتك." : question.mode === "survey" ? "تم سحب إجابتك." : "تمت إعادة السؤال.");
}
