const WRITING_RESPONSE_TYPES = {
  short: "إجابة قصيرة",
  long: "إجابة طويلة",
  paragraph: "فقرة",
  essay: "مقال",
  code: "إجابة برمجية",
};

function renderEditorWritingQuestions(page) {
  const questions = page.writtenQuestions || [];
  return `<section class="editor-writing-questions">
    <div class="editor-writing-heading">
      <div><h3>الأسئلة الكتابية</h3><p>أعدّ مهمة تحريرية، وحدد معاييرها، ثم راجع إجابات الطلاب وصححها سحابيًا.</p></div>
      <button class="button small" data-action="add-page-writing-question" data-page-id="${escapeHTML(page.id)}">＋ إضافة سؤال كتابي</button>
    </div>
    <div class="editor-writing-list">${questions.map((question, index) => `<article class="editor-writing-item">
      <div><strong>${index + 1}. ${escapeHTML(question.prompt)}</strong><span>${question.manualGrading ? `تصحيح المعلم · ${WRITING_RESPONSE_TYPES[question.responseType] || WRITING_RESPONSE_TYPES.short} · ${question.minWords}–${question.maxWords} كلمة${question.published ? " · منشور" : " · مسودة"}` : `${question.answers.length} إجابات مقبولة${question.hint ? " · تلميح متاح" : ""}`}</span></div>
      <div class="card-actions">
        ${question.manualGrading && question.cloudId && state.sessionActive ? `<button class="button small secondary" data-action="review-cloud-writing-responses" data-id="${escapeHTML(question.cloudId)}">إجابات الطلاب</button>` : ""}
        <button class="button small secondary" data-action="edit-page-writing-question" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">تعديل</button>
        <button class="button small danger" data-action="delete-page-writing-question" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">حذف</button>
      </div>
    </article>`).join("") || `<p class="editor-media-empty">لم تتم إضافة أسئلة كتابية لهذه الصفحة بعد.</p>`}</div>
  </section>`;
}

function renderLessonPageWritingQuestions(page) {
  const questions = page.writtenQuestions || [];
  if (!questions.length) return "";
  return `<section class="lesson-page-writing" aria-label="أسئلة كتابية">
    <h2>أسئلة كتابية</h2>
    ${questions.map((question) => {
      const hintId = `${question.id}-hint`;
      if (question.manualGrading) {
        return `<article class="page-writing-question manual-writing-question" data-question-id="${escapeHTML(question.id)}" data-page-id="${escapeHTML(page.id)}">
          <h3>${escapeHTML(question.prompt)}</h3>
          ${question.instructions ? `<p>${escapeHTML(question.instructions)}</p>` : ""}
          <p class="page-writing-meta">${WRITING_RESPONSE_TYPES[question.responseType] || WRITING_RESPONSE_TYPES.short} · ${question.minWords}–${question.maxWords} كلمة</p>
          ${question.rubric.length ? `<div class="page-writing-rubric"><strong>معايير التصحيح</strong><ul>${question.rubric.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul></div>` : ""}
          <p class="page-writing-feedback" role="status">تُسلّم هذه المهمة من صفحة الواجبات بالحساب السحابي، وتُراجع من المعلم.</p>
          ${question.cloudId && state.sessionActive && state.role === "student" ? `<button type="button" class="button small" data-action="solve-cloud-writing-question" data-id="${escapeHTML(question.cloudId)}">فتح مهمة الكتابة</button>` : ""}
        </article>`;
      }
      return `<article class="page-writing-question" data-question-id="${escapeHTML(question.id)}" data-page-id="${escapeHTML(page.id)}">
        <h3>${escapeHTML(question.prompt)}</h3>
        <label class="field"><span>اكتب إجابتك</span><textarea data-writing-answer maxlength="1000" rows="3" placeholder="اكتب الإجابة هنا"></textarea></label>
        <div class="page-writing-actions">
          <button type="button" class="button small" data-action="check-page-writing-question">تحقق من الإجابة</button>
          <button type="button" class="button small secondary" data-action="retry-page-writing-question" hidden>إعادة السؤال</button>
          ${question.hint ? `<button type="button" class="button small secondary" data-action="toggle-page-writing-hint" aria-expanded="false" aria-controls="${escapeHTML(hintId)}">عرض التلميح</button>` : ""}
        </div>
        ${question.hint ? `<p class="page-writing-hint" id="${escapeHTML(hintId)}" hidden>${escapeHTML(question.hint)}</p>` : ""}
        <p class="page-writing-feedback" role="status" aria-live="polite"></p>
      </article>`;
    }).join("")}
  </section>`;
}

function openLessonPageWritingQuestionForm(pageId, questionId = "") {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة السؤال الكتابي.");
    return;
  }
  const currentQuestion = (page.writtenQuestions || []).find((item) => item.id === questionId) || null;
  if (questionId && !currentQuestion) {
    notify("تعذر العثور على السؤال الكتابي المطلوب.");
    return;
  }
  const editing = Boolean(currentQuestion);
  openModal(editing ? "تعديل السؤال الكتابي" : "إضافة سؤال كتابي", `<form>
    <div class="form-grid">
      <label class="field full"><span>السؤال</span><textarea name="prompt" maxlength="2000" rows="3" required>${escapeHTML(currentQuestion?.prompt || "")}</textarea></label>
      <label class="field full"><span>الوصف والتعليمات</span><textarea name="instructions" maxlength="10000" rows="3">${escapeHTML(currentQuestion?.instructions || "")}</textarea></label>
      <label class="field"><span>نوع الإجابة</span><select name="responseType">${Object.entries(WRITING_RESPONSE_TYPES).map(([value, label]) => `<option value="${value}" ${(currentQuestion?.responseType || "short") === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <label class="field"><span>نمط التصحيح</span><select name="gradingMode"><option value="manual" ${!currentQuestion || currentQuestion.manualGrading ? "selected" : ""}>تصحيح يدوي من المعلم</option><option value="practice" ${currentQuestion && !currentQuestion.manualGrading ? "selected" : ""}>تدريب بإجابات مقبولة</option></select></label>
      <label class="field"><span>الحد الأدنى للكلمات</span><input name="minWords" type="number" min="0" max="10000" value="${Number(currentQuestion?.minWords || 0)}"></label>
      <label class="field"><span>الحد الأعلى للكلمات</span><input name="maxWords" type="number" min="1" max="20000" value="${Number(currentQuestion?.maxWords || 1000)}"></label>
      <label class="field"><span>عدد المحاولات</span><input name="maxAttempts" type="number" min="1" max="20" value="${Number(currentQuestion?.maxAttempts || 1)}"></label>
      <label class="writing-form-option"><input name="published" type="checkbox" ${currentQuestion?.published !== false ? "checked" : ""}><span>إتاحة المهمة للطلاب بعد الحفظ</span></label>
      <label class="writing-form-option"><input name="allowResubmission" type="checkbox" ${currentQuestion?.allowResubmission ? "checked" : ""}><span>السماح بمحاولات إعادة التسليم</span></label>
      <label class="writing-form-option"><input name="allowEditAfterSubmit" type="checkbox" ${currentQuestion?.allowEditAfterSubmit ? "checked" : ""}><span>السماح بتعديل الإجابة قبل تصحيحها</span></label>
      <div class="field full" data-manual-writing-fields>
        <label><span>نموذج الإجابة (للمعلم فقط)</span><textarea name="modelAnswer" maxlength="20000" rows="4">${escapeHTML(currentQuestion?.modelAnswer || "")}</textarea></label>
        <label><span>معايير التصحيح (كل معيار في سطر)</span><textarea name="rubric" maxlength="8000" rows="4">${escapeHTML((currentQuestion?.rubric || []).join("\n"))}</textarea></label>
        <label><span>الكلمات أو العناصر المطلوبة (كل عنصر في سطر)</span><textarea name="requiredElements" maxlength="8000" rows="3">${escapeHTML((currentQuestion?.requiredElements || []).join("\n"))}</textarea></label>
      </div>
      <div class="field full" data-practice-writing-fields>
        <label><span>الإجابات المقبولة (كل إجابة في سطر)</span><textarea name="answers" maxlength="5000" rows="4">${escapeHTML((currentQuestion?.answers || []).join("\n"))}</textarea>
          <small class="help-text">يُقبل أي جواب من القائمة، مع تجاهل اختلاف حالة الأحرف والمسافات الزائدة.</small></label>
        <label><span>تلميح اختياري</span><textarea name="hint" maxlength="500" rows="2">${escapeHTML(currentQuestion?.hint || "")}</textarea></label>
      </div>
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ السؤال" : "إضافة السؤال"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, async (formData, form) => {
    const prompt = String(formData.get("prompt") || "").trim();
    const instructions = String(formData.get("instructions") || "").trim();
    const responseType = String(formData.get("responseType") || "short");
    const manualGrading = formData.get("gradingMode") === "manual";
    const minWords = Number(formData.get("minWords"));
    const maxWords = Number(formData.get("maxWords"));
    const maxAttempts = Number(formData.get("maxAttempts"));
    const seenAnswers = new Set();
    const answers = String(formData.get("answers") || "").split(/\r?\n/).flatMap((line) => {
      const answer = line.trim();
      const normalized = normalizeLearningAnswer(answer);
      if (!answer || seenAnswers.has(normalized)) return [];
      seenAnswers.add(normalized);
      return [answer.slice(0, 500)];
    });
    const hint = String(formData.get("hint") || "").trim();
    const toWritingItems = (value) => [...new Set(String(value || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean))]
      .map((item) => item.slice(0, 250)).slice(0, 30);
    const rubric = toWritingItems(formData.get("rubric"));
    const requiredElements = toWritingItems(formData.get("requiredElements"));
    if (!prompt || prompt.length > 2000) {
      notify("اكتب نص السؤال.");
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(WRITING_RESPONSE_TYPES, responseType)) {
      notify("اختر نوعًا صالحًا للإجابة.");
      return;
    }
    if (!Number.isInteger(minWords) || minWords < 0 || minWords > 10000
      || !Number.isInteger(maxWords) || maxWords < 1 || maxWords > 20000 || maxWords < minWords) {
      notify("تحقق من حدود الكلمات؛ الحد الأعلى يجب أن يكون أكبر من أو مساويًا للحد الأدنى.");
      return;
    }
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
      notify("يجب أن يكون عدد المحاولات بين 1 و20.");
      return;
    }
    if (!manualGrading && !answers.length) {
      notify("أدخل إجابة صحيحة واحدة على الأقل، كل إجابة في سطر.");
      return;
    }
    const nextQuestion = {
      id: currentQuestion?.id || `${page.id}-written-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      cloudId: currentQuestion?.cloudId || "",
      prompt: prompt.slice(0, 2000),
      instructions: instructions.slice(0, 10000),
      responseType,
      minWords,
      maxWords,
      modelAnswer: String(formData.get("modelAnswer") || "").trim().slice(0, 20000),
      rubric,
      requiredElements,
      maxAttempts,
      allowResubmission: formData.get("allowResubmission") === "on",
      allowEditAfterSubmit: formData.get("allowEditAfterSubmit") === "on",
      published: formData.get("published") === "on",
      manualGrading,
      answers,
      hint: hint.slice(0, 500),
    };
    if (manualGrading) {
      if (!state.sessionActive || state.role !== "teacher") {
        notify("سجّل الدخول بحساب المعلم السحابي قبل إنشاء مهمة تحتاج إلى تسليم وتصحيح.");
        return;
      }
      try {
        const result = await cloudflareSaveWritingQuestion({
          localQuestionId: nextQuestion.id,
          lessonId: lesson.id,
          pageId: page.id,
          lessonName: lesson.name,
          pageTitle: page.title || "",
          prompt: nextQuestion.prompt,
          instructions: nextQuestion.instructions,
          responseType,
          minWords,
          maxWords,
          modelAnswer: nextQuestion.modelAnswer,
          rubric,
          requiredElements,
          maxAttempts,
          allowResubmission: nextQuestion.allowResubmission,
          allowEditAfterSubmit: nextQuestion.allowEditAfterSubmit,
          published: nextQuestion.published,
        });
        nextQuestion.cloudId = result.question.id;
      } catch (error) {
        notify(error.message || "تعذر مزامنة السؤال الكتابي سحابيًا.");
        return;
      }
    } else if (currentQuestion?.manualGrading && currentQuestion.cloudId && state.sessionActive && state.role === "teacher") {
      try {
        await cloudflareDeleteWritingQuestion(currentQuestion.cloudId);
      } catch (error) {
        notify(error.message || "تعذر إيقاف المهمة السحابية قبل تحويلها إلى تدريب.");
        return;
      }
    }
    const previousQuestions = [...(page.writtenQuestions || [])];
    if (!Array.isArray(page.writtenQuestions)) page.writtenQuestions = [];
    if (editing) page.writtenQuestions = page.writtenQuestions.map((item) => item.id === currentQuestion.id ? nextQuestion : item);
    else page.writtenQuestions.push(nextQuestion);
    if (!save()) {
      page.writtenQuestions = previousQuestions;
      notify("تعذر حفظ السؤال محليًا بعد مزامنته؛ أعد المحاولة قبل إغلاق المحرر.");
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث السؤال الكتابي." : "تمت إضافة السؤال الكتابي إلى الصفحة.");
  });
  const form = $(".modal form");
  const updateMode = () => {
    const manual = form.elements.namedItem("gradingMode").value === "manual";
    $("[data-manual-writing-fields]", form).hidden = !manual;
    $("[data-practice-writing-fields]", form).hidden = manual;
  };
  form.addEventListener("change", (event) => {
    if (event.target.name === "gradingMode") updateMode();
  });
  updateMode();
}

async function deleteLessonPageWritingQuestion(pageId, questionId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  const question = page?.writtenQuestions?.find((item) => item.id === questionId);
  if (!page || !question || !window.confirm(`حذف السؤال الكتابي «${question.prompt}» من الصفحة؟`)) return;
  if (question.manualGrading && question.cloudId) {
    if (!state.sessionActive) {
      notify("سجّل الدخول بحساب المعلم السحابي قبل حذف المهمة ومزامنة إيقافها.");
      return;
    }
    try {
      await cloudflareDeleteWritingQuestion(question.cloudId);
    } catch (error) {
      notify(error.message || "تعذر إيقاف المهمة الكتابية سحابيًا.");
      return;
    }
  }
  const previousQuestions = [...page.writtenQuestions];
  page.writtenQuestions = page.writtenQuestions.filter((item) => item.id !== questionId);
  if (!save()) {
    page.writtenQuestions = previousQuestions;
    return;
  }
  render();
  notify("تم حذف السؤال الكتابي.");
}

function checkLessonPageWritingAnswer(target) {
  const questionElement = target.closest(".page-writing-question");
  const answerField = questionElement?.querySelector("[data-writing-answer]");
  const feedback = questionElement?.querySelector(".page-writing-feedback");
  const retryButton = questionElement?.querySelector('[data-action="retry-page-writing-question"]');
  if (!questionElement || !answerField || !feedback || !retryButton) return;
  const answer = normalizeLearningAnswer(answerField.value);
  if (!answer) {
    feedback.className = "page-writing-feedback incorrect";
    feedback.textContent = "اكتب إجابتك قبل التحقق.";
    answerField.setAttribute("aria-invalid", "true");
    retryButton.hidden = false;
    return;
  }
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && ensureLessonPages(lesson).find((item) => item.id === questionElement.dataset.pageId);
  const question = page?.writtenQuestions?.find((item) => item.id === questionElement.dataset.questionId);
  if (!question) {
    notify("تعذر العثور على السؤال الكتابي.");
    return;
  }
  const correct = question.answers.some((possibleAnswer) => normalizeLearningAnswer(possibleAnswer) === answer);
  feedback.className = `page-writing-feedback ${correct ? "correct" : "incorrect"}`;
  feedback.textContent = correct ? "إجابة صحيحة، أحسنت!" : "الإجابة غير صحيحة. راجع التلميح أو حاول مرة أخرى.";
  answerField.setAttribute("aria-invalid", String(!correct));
  retryButton.hidden = false;
}

function retryLessonPageWritingQuestion(target) {
  const question = target.closest(".page-writing-question");
  const answerField = question?.querySelector("[data-writing-answer]");
  const feedback = question?.querySelector(".page-writing-feedback");
  if (!question || !answerField || !feedback) return;
  answerField.value = "";
  answerField.removeAttribute("aria-invalid");
  feedback.className = "page-writing-feedback";
  feedback.textContent = "";
  target.hidden = true;
  const hint = question.querySelector(".page-writing-hint");
  const hintButton = question.querySelector('[data-action="toggle-page-writing-hint"]');
  if (hint && hintButton) {
    hint.hidden = true;
    hintButton.setAttribute("aria-expanded", "false");
    hintButton.textContent = "عرض التلميح";
  }
  answerField.focus();
}

function toggleLessonPageWritingHint(target) {
  const question = target.closest(".page-writing-question");
  const hint = question?.querySelector(".page-writing-hint");
  if (!hint) return;
  hint.hidden = !hint.hidden;
  target.setAttribute("aria-expanded", String(!hint.hidden));
  target.textContent = hint.hidden ? "عرض التلميح" : "إخفاء التلميح";
}

function renderCloudWritingQuestions(questions) {
  const entries = (questions || []).map((question) => {
    const latest = question.latestSubmission;
    const attemptsUsed = Number(question.attemptCount || 0);
    const attemptsLeft = Math.max(0, Number(question.maxAttempts || 1) - attemptsUsed);
    const status = !latest
      ? "لم تُرسل الإجابة"
      : latest.status === "graded"
        ? `تم التصحيح · ${latest.score} / 100`
        : "تم التسليم · بانتظار التصحيح";
    const actions = [
      latest?.status === "submitted" && question.allowEditAfterSubmit
        ? `<button class="button small secondary" data-action="solve-cloud-writing-question" data-id="${escapeHTML(question.id)}" data-writing-mode="edit">تعديل الإجابة</button>`
        : "",
      attemptsLeft > 0 && (!latest || question.allowResubmission)
        ? `<button class="button small" data-action="solve-cloud-writing-question" data-id="${escapeHTML(question.id)}" data-writing-mode="new">${latest ? "إعادة التسليم" : "ابدأ الإجابة"}</button>`
        : "",
      latest ? `<button class="text-link" data-action="solve-cloud-writing-question" data-id="${escapeHTML(question.id)}" data-writing-mode="view">التسليم والملاحظات</button>` : "",
    ].filter(Boolean).join("");
    return `<article class="cloud-writing-question-card">
      <div><strong>${escapeHTML(question.prompt)}</strong><p>${escapeHTML(question.lessonName)}${question.pageTitle ? ` · ${escapeHTML(question.pageTitle)}` : ""}</p>
        <small>${WRITING_RESPONSE_TYPES[question.responseType] || WRITING_RESPONSE_TYPES.short} · ${Number(question.minWords)}–${Number(question.maxWords)} كلمة · المحاولات المتبقية ${attemptsLeft}</small>
        <p class="cloud-writing-status">${status}</p>
        ${latest?.feedback ? `<p class="cloud-writing-feedback">${escapeHTML(latest.feedback)}</p>` : ""}
      </div><div class="card-actions">${actions || `<span class="status closed">انتهت المحاولات</span>`}</div>
    </article>`;
  }).join("");
  return `<div class="panel-header"><h2>مهام الكتابة</h2></div>
    <div class="cloud-writing-question-list">${entries || `<div class="empty-state">لا توجد مهام كتابة منشورة حاليًا.</div>`}</div>`;
}

function writingResponseHistoryMarkup(submissions, readOnly = true) {
  return (submissions || []).map((submission) => `<article class="writing-response-history">
    <div class="writing-response-heading"><strong>المحاولة ${Number(submission.attempt_number)}</strong><span>${submission.status === "graded" ? `تم التصحيح · ${submission.score} / 100` : "بانتظار التصحيح"}</span></div>
    <pre>${escapeHTML(submission.response_text || "")}</pre>
    <small>${Number(submission.word_count || 0)} كلمة · ${escapeHTML(submission.submitted_at || "")}</small>
    ${submission.feedback ? `<p class="cloud-writing-feedback">${escapeHTML(submission.feedback)}</p>` : ""}
    ${!readOnly && submission.status !== "graded" ? `<button type="button" class="button small secondary" data-action="grade-cloud-writing-response" data-id="${escapeHTML(submission.id)}" data-question-id="${escapeHTML(submission.question_id || "")}">تصحيح هذه الإجابة</button>` : ""}
  </article>`).join("");
}

async function solveCloudWritingQuestion(questionId, mode = "new") {
  if (!state.sessionActive || state.role !== "student") {
    notify("يجب تسجيل الدخول بحساب الطالب لفتح مهمة الكتابة.");
    return;
  }
  try {
    const { question } = await cloudflareWritingQuestion(questionId);
    const submissions = question.submissions || [];
    const latest = submissions[0] || null;
    const responseMode = ["new", "edit", "view"].includes(mode) ? mode : "new";
    const editable = responseMode === "edit" || responseMode === "new";
    const initialResponse = responseMode === "edit" ? latest?.response_text || "" : "";
    const rubric = question.rubric?.length
      ? `<section class="writing-student-criteria"><strong>معايير المهمة</strong><ul>${question.rubric.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul></section>`
      : "";
    const required = question.requiredElements?.length
      ? `<section class="writing-student-criteria"><strong>عناصر مطلوبة في الإجابة</strong><ul>${question.requiredElements.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul></section>`
      : "";
    const history = `<section class="writing-submission-history"><h3>سجل المحاولات</h3>${writingResponseHistoryMarkup(submissions) || `<p class="help-text">لم تُرسل إجابة بعد.</p>`}</section>`;
    const answerField = editable
      ? `<label class="field full"><span>اكتب إجابتك</span><textarea name="response" data-writing-response maxlength="20000" rows="${question.responseType === "essay" || question.responseType === "long" ? 12 : 7}" ${question.responseType === "code" ? 'dir="ltr" spellcheck="false"' : 'dir="auto"'} required>${escapeHTML(initialResponse)}</textarea></label>`
      : "";
    const responseLabel = responseMode === "edit" ? "حفظ التعديل" : "إرسال الإجابة";
    const attemptsUsed = Number(question.attemptCount || submissions.length);
    const remaining = Math.max(0, Number(question.maxAttempts || 1) - attemptsUsed);
    openModal(lessonHeading(question.prompt), `<p class="cloud-writing-source">${escapeHTML(question.lessonName)}${question.pageTitle ? ` · ${escapeHTML(question.pageTitle)}` : ""}</p>
      ${question.instructions ? `<p class="cloud-writing-instructions">${escapeHTML(question.instructions)}</p>` : ""}
      <p class="cloud-writing-limits">المطلوب ${Number(question.minWords)}–${Number(question.maxWords)} كلمة · متبقي ${remaining} من ${Number(question.maxAttempts)} محاولات</p>
      ${required}${rubric}
      ${editable ? `<form data-writing-question-id="${escapeHTML(question.id)}" data-writing-mode="${responseMode}"><div class="form-grid">${answerField}</div>
        <p class="writing-word-counter" data-writing-word-count role="status"></p>
        <div class="form-actions"><button class="button" type="submit">${responseLabel}</button><button class="button ghost" type="button" data-action="close-modal">إغلاق</button></div></form>` : `<p class="help-text">لا توجد محاولة متاحة للتعديل أو إعادة التسليم.</p>`}
      ${history}`, async (formData, form) => {
      const response = String(formData.get("response") || "").trim();
      const wordCount = response ? response.split(/\s+/u).length : 0;
      if (wordCount < Number(question.minWords) || wordCount > Number(question.maxWords)) {
        notify(`يجب أن تتكون الإجابة من ${Number(question.minWords)} إلى ${Number(question.maxWords)} كلمة.`);
        return;
      }
      if (!window.confirm(responseMode === "edit" ? "تأكيد حفظ التعديل على إجابتك؟" : "تأكيد إرسال إجابتك للمعلم؟")) return;
      const submit = $('button[type="submit"]', form);
      if (submit) submit.disabled = true;
      try {
        await cloudflareSubmitWritingResponse(
          question.id,
          response,
          responseMode,
          `writing-${crypto.randomUUID()}`,
        );
        closeModal();
        render();
        notify(responseMode === "edit" ? "تم تحديث الإجابة المرسلة." : "تم استلام إجابتك وإرسالها للمعلم.");
      } catch (error) {
        if (submit?.isConnected) submit.disabled = false;
        notify(error.message || "تعذر إرسال الإجابة الكتابية.");
      }
    });
    const form = $(".modal form[data-writing-question-id]");
    const field = $("[data-writing-response]", form);
    const counter = $("[data-writing-word-count]", form);
    if (form && field && counter) {
      const updateCount = () => {
        const words = field.value.trim() ? field.value.trim().split(/\s+/u).length : 0;
        counter.textContent = `${words} كلمة · المطلوب ${Number(question.minWords)}–${Number(question.maxWords)}`;
        counter.classList.toggle("is-out-of-range", words < Number(question.minWords) || words > Number(question.maxWords));
      };
      field.addEventListener("input", updateCount);
      updateCount();
    }
  } catch (error) {
    notify(error.message || "تعذر تحميل مهمة الكتابة.");
  }
}

async function reviewCloudWritingResponses(questionId) {
  if (!state.sessionActive || state.role !== "teacher") {
    notify("سجّل الدخول بحساب المعلم السحابي لمراجعة إجابات الطلاب.");
    return;
  }
  try {
    const [{ submissions }, { question }] = await Promise.all([
      cloudflareWritingQuestionSubmissions(questionId),
      cloudflareWritingQuestion(questionId),
    ]);
    const entries = (submissions || []).map((submission) => `<article class="writing-response-review">
      <header><div><strong>${escapeHTML(submission.student_name)}</strong><span>المحاولة ${Number(submission.attempt_number)} · ${Number(submission.word_count)} كلمة · ${escapeHTML(submission.submitted_at)}</span></div>
        <span class="status ${submission.status === "graded" ? "done" : "open"}">${submission.status === "graded" ? `تم التصحيح · ${submission.score} / 100` : "بانتظار التصحيح"}</span></header>
      <pre>${escapeHTML(submission.response_text)}</pre>
      ${submission.feedback ? `<p class="cloud-writing-feedback">${escapeHTML(submission.feedback)}</p>` : ""}
      <button type="button" class="button small secondary" data-action="grade-cloud-writing-response" data-id="${escapeHTML(submission.id)}" data-question-id="${escapeHTML(questionId)}">مراجعة وتصحيح</button>
    </article>`).join("");
    openModal("إجابات الطلاب", `<div class="writing-review-context"><h3>${escapeHTML(question.prompt)}</h3>
      ${question.modelAnswer ? `<p><strong>نموذج الإجابة</strong><br>${escapeHTML(question.modelAnswer)}</p>` : ""}
      ${question.rubric?.length ? `<p><strong>معايير التصحيح</strong><br>${question.rubric.map(escapeHTML).join(" · ")}</p>` : ""}
      ${question.requiredElements?.length ? `<p><strong>عناصر مطلوبة</strong><br>${question.requiredElements.map(escapeHTML).join(" · ")}</p>` : ""}
    </div><div class="writing-response-review-list">${entries || `<p class="help-text">لم تصل إجابات بعد.</p>`}</div>`);
  } catch (error) {
    notify(error.message || "تعذر تحميل إجابات الطلاب.");
  }
}

async function gradeCloudWritingResponse(submissionId, questionId) {
  if (!state.sessionActive || state.role !== "teacher") {
    notify("سجّل الدخول بحساب المعلم السحابي لتصحيح الإجابات.");
    return;
  }
  try {
    const { submissions } = await cloudflareWritingQuestionSubmissions(questionId);
    const submission = (submissions || []).find((item) => item.id === submissionId);
    if (!submission) throw new Error("تعذر العثور على إجابة الطالب.");
    openModal(`تصحيح إجابة ${submission.student_name}`, `<div class="writing-grade-response"><strong>المحاولة ${Number(submission.attempt_number)} · ${Number(submission.word_count)} كلمة</strong><pre>${escapeHTML(submission.response_text)}</pre></div>
      <form><div class="form-grid">
        <label class="field"><span>الدرجة من 100</span><input name="score" type="number" min="0" max="100" step="0.5" value="${submission.score === null ? "" : Number(submission.score)}" required></label>
        <label class="field full"><span>ملاحظات المعلم</span><textarea name="feedback" maxlength="10000" rows="4">${escapeHTML(submission.feedback || "")}</textarea></label>
      </div><div class="form-actions"><button class="button" type="submit">حفظ التصحيح</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (formData) => {
      const score = Number(formData.get("score"));
      if (!Number.isFinite(score) || score < 0 || score > 100) {
        notify("أدخل درجة بين 0 و100.");
        return;
      }
      try {
        await cloudflareGradeWritingSubmission(submissionId, score, String(formData.get("feedback") || "").trim());
        closeModal();
        notify("تم حفظ الدرجة وملاحظات المعلم.");
        await reviewCloudWritingResponses(questionId);
      } catch (error) {
        notify(error.message || "تعذر حفظ التصحيح.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر فتح نموذج التصحيح.");
  }
}
