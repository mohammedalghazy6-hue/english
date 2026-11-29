function renderEditorWritingQuestions(page) {
  const questions = page.writtenQuestions || [];
  return `<section class="editor-writing-questions">
    <div class="editor-writing-heading">
      <div><h3>الأسئلة الكتابية التفاعلية</h3><p>أضف سؤالًا وإجابات مقبولة، ويمكنك إضافة تلميح وإعادة المحاولة.</p></div>
      <button class="button small" data-action="add-page-writing-question" data-page-id="${escapeHTML(page.id)}">＋ إضافة سؤال كتابي</button>
    </div>
    <div class="editor-writing-list">${questions.map((question, index) => `<article class="editor-writing-item">
      <div><strong>${index + 1}. ${escapeHTML(question.prompt)}</strong><span>${question.answers.length} إجابات مقبولة${question.hint ? " · تلميح متاح" : ""}</span></div>
      <div class="card-actions">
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
      <label class="field full"><span>نص السؤال</span><textarea name="prompt" maxlength="500" rows="3" required>${escapeHTML(currentQuestion?.prompt || "")}</textarea></label>
      <label class="field full"><span>الإجابات المقبولة (كل إجابة في سطر)</span><textarea name="answers" maxlength="5000" rows="4" placeholder="إجابة صحيحة&#10;صيغة أخرى مقبولة" required>${escapeHTML((currentQuestion?.answers || []).join("\n"))}</textarea>
        <small class="help-text">يُقبل أي جواب من القائمة، مع تجاهل اختلاف حالة الأحرف والمسافات الزائدة.</small></label>
      <label class="field full"><span>تلميح اختياري</span><textarea name="hint" maxlength="500" rows="2">${escapeHTML(currentQuestion?.hint || "")}</textarea></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ السؤال" : "إضافة السؤال"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const prompt = String(formData.get("prompt") || "").trim();
    const seenAnswers = new Set();
    const answers = String(formData.get("answers") || "").split(/\r?\n/).flatMap((line) => {
      const answer = line.trim();
      const normalized = normalizeLearningAnswer(answer);
      if (!answer || seenAnswers.has(normalized)) return [];
      seenAnswers.add(normalized);
      return [answer.slice(0, 500)];
    });
    const hint = String(formData.get("hint") || "").trim();
    if (!prompt) {
      notify("اكتب نص السؤال.");
      return;
    }
    if (!answers.length) {
      notify("أدخل إجابة صحيحة واحدة على الأقل، كل إجابة في سطر.");
      return;
    }
    const nextQuestion = {
      id: currentQuestion?.id || `${page.id}-written-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: prompt.slice(0, 500),
      answers,
      hint: hint.slice(0, 500),
    };
    const previousQuestions = [...(page.writtenQuestions || [])];
    if (!Array.isArray(page.writtenQuestions)) page.writtenQuestions = [];
    if (editing) page.writtenQuestions = page.writtenQuestions.map((item) => item.id === currentQuestion.id ? nextQuestion : item);
    else page.writtenQuestions.push(nextQuestion);
    if (!save()) {
      page.writtenQuestions = previousQuestions;
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث السؤال الكتابي." : "تمت إضافة السؤال الكتابي إلى الصفحة.");
  });
}

function deleteLessonPageWritingQuestion(pageId, questionId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  const question = page?.writtenQuestions?.find((item) => item.id === questionId);
  if (!page || !question || !window.confirm(`حذف السؤال الكتابي «${question.prompt}» من الصفحة؟`)) return;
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
