function createQuestionCode(reservedCodes = []) {
  let code;
  const existing = new Set([
    ...(state.questions || []).map((question) => String(question?.code || "").toUpperCase()),
    ...reservedCodes,
  ]);
  do {
    code = `Q-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  } while (existing.has(code));
  return code;
}

let questionsMigrated = false;
const validQuestionRecords = state.questions.filter((question) => question && typeof question === "object" && !Array.isArray(question));
if (validQuestionRecords.length !== state.questions.length) {
  state.questions = validQuestionRecords;
  questionsMigrated = true;
}
(state.questions || []).forEach((question) => {
  if (!question || typeof question !== "object") return;
  if (typeof question.prompt !== "string") {
    question.prompt = "";
    questionsMigrated = true;
  }
  if (!Array.isArray(question.answers) || !question.answers.every((answer) => typeof answer === "string")) {
    question.answers = [];
    questionsMigrated = true;
  }
});
const assignedQuestionCodes = new Set();
(state.questions || []).forEach((question) => {
  if (!question || typeof question !== "object") return;
  const normalizedCode = String(question.code || "").toUpperCase();
  if (!/^Q-[A-Z0-9-]{6,24}$/.test(normalizedCode) || assignedQuestionCodes.has(normalizedCode)) {
    question.code = createQuestionCode();
    questionsMigrated = true;
  }
  assignedQuestionCodes.add(question.code.toUpperCase());
  if (!QUESTION_BANK_TYPES.includes(question.type)) {
    question.type = question.type === "كتابة نص" ? "كتابة جواب" : "اختيار من متعدد";
    questionsMigrated = true;
  }
  if (typeof question.category !== "string") {
    question.category = "";
    questionsMigrated = true;
  }
  if (typeof question.lessonId !== "string") {
    question.lessonId = "";
    questionsMigrated = true;
  }
  if (typeof question.contentRef !== "string") {
    question.contentRef = "";
    questionsMigrated = true;
  }
  ["correct", "alternatives", "explanation"].forEach((key) => {
    if (typeof question[key] !== "string") {
      question[key] = "";
      questionsMigrated = true;
    }
  });
});
if (!state.lessonLearning || typeof state.lessonLearning !== "object") state.lessonLearning = {};
if (!state.lessonLearning.responses || typeof state.lessonLearning.responses !== "object") state.lessonLearning.responses = {};
if (questionsMigrated) save();

function renderQuestionBankPage() {
  if (state.role !== "teacher") {
    return `${pageHeading("بنك الأسئلة", "إدارة الأسئلة متاحة للمعلم فقط.")}<div class="empty-state">يمكنك التدرب على أسئلة الدرس من خلال قارئ الدرس.</div>`;
  }
  const categories = [...new Set(state.questions.map((question) => question.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
  const lessons = new Map(state.lessons.map((lesson) => [lesson.id, lesson.name]));
  const cards = state.questions.map((question, index) => {
    const lessonName = lessons.get(question.lessonId);
    const searchable = `${question.code} ${question.prompt} ${question.category || ""} ${question.type} ${question.contentRef || ""} ${lessonName || ""}`;
    return `<article class="question-card learning-question-card" data-question-card data-category="${escapeHTML(question.category || "")}" data-search="${escapeHTML(searchable.toLocaleLowerCase())}">
      <span class="question-index">${index + 1}</span>
      <div class="question-copy">
        <strong>${escapeHTML(question.prompt || "سؤال دون عنوان")}</strong>
        <span>${escapeHTML(question.type)} · ${escapeHTML(question.category || "غير مصنف")}</span>
        <span>الرمز: <code>${escapeHTML(question.code)}</code>${lessonName ? ` · مرتبط بدرس: ${escapeHTML(lessonName)}` : ""}${question.contentRef ? ` · ${escapeHTML(question.contentRef)}` : ""}</span>
      </div>
      <div class="question-actions">
        <button class="button small secondary" data-action="copy-question-code" data-code="${escapeHTML(question.code)}">نسخ الرمز</button>
        <button class="button small secondary" data-action="edit-question" data-id="${escapeHTML(question.id)}">تعديل</button>
        <button class="button small ghost" data-action="duplicate-question" data-id="${escapeHTML(question.id)}">نسخ</button>
        <button class="button small danger" data-action="delete-question" data-id="${escapeHTML(question.id)}">حذف</button>
      </div>
    </article>`;
  }).join("");
  return `${demoNote()}${pageHeading("بنك الأسئلة", "أنشئ أسئلة مصنفة واربطها بالدرس أو بمحتوى محدد. لكل سؤال رمز فريد لإضافته إلى الدروس.", `<button class="button" data-action="new-question">＋ سؤال جديد</button>`)}
    <section class="question-bank-tools">
      <label class="field"><span>البحث في البنك</span><input type="search" data-question-search placeholder="ابحث بالرمز أو السؤال أو الدرس"></label>
      <label class="field"><span>التصنيف</span><select data-question-category><option value="">كل التصنيفات</option>${categories.map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join("")}</select></label>
      <div class="card-actions"><button class="button small secondary" data-action="import-questions">استيراد JSON</button><button class="button small secondary" data-action="export-questions">تصدير JSON</button><span class="question-bank-count">${state.questions.length} سؤالًا</span></div>
    </section>
    <input id="question-import" type="file" accept=".json,application/json" hidden>
    <div class="question-list" data-question-list>${cards || `<div class="empty-state">لا توجد أسئلة في البنك. أضف سؤالًا جديدًا للبدء.</div>`}</div>
    <p class="empty-state question-bank-no-results" data-question-empty hidden>لا توجد نتائج مطابقة.</p>`;
}

function filterQuestionBank() {
  const input = $("[data-question-search]");
  const category = $("[data-question-category]")?.value || "";
  if (!input) return;
  const query = input.value.trim().toLocaleLowerCase();
  let visible = 0;
  $$("[data-question-card]").forEach((card) => {
    const matches = card.dataset.search.includes(query)
      && (!category || card.dataset.category === category);
    card.hidden = !matches;
    if (matches) visible += 1;
  });
  const empty = $("[data-question-empty]");
  if (empty) empty.hidden = visible > 0;
}

function ensureLessonLearningData(lesson) {
  if (!Array.isArray(lesson.questionCodes)) lesson.questionCodes = [];
  lesson.questionCodes = [...new Set(lesson.questionCodes.filter((code) =>
    typeof code === "string" && state.questions.some((question) => question.code === code)
  ))];
  if (!Array.isArray(lesson.flashcards)) lesson.flashcards = [];
  lesson.flashcards = lesson.flashcards.filter((card) =>
    card && typeof card.id === "string" && typeof card.front === "string" && typeof card.back === "string"
  );
  return lesson;
}

function normalizeLearningAnswer(value) {
  return String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function matchingQuestionPairs(question) {
  return question.answers.map((line) => {
    const pair = line.split(/\s*(?:=|→|\|)\s*/);
    return pair.length === 2 ? { left: pair[0].trim(), right: pair[1].trim() } : null;
  }).filter((pair) => pair && pair.left && pair.right);
}

function renderLessonQuestion(lesson, question) {
  const responseKey = `${state.currentStudentId}:${lesson.id}:${question.code}`;
  const response = state.lessonLearning.responses[responseKey];
  const name = `answer-${question.code}`;
  let field = "";
  if (["اختيار من متعدد", "صح أو خطأ"].includes(question.type)) {
    field = `<div class="learning-choice-list">${question.answers.map((answer, index) => `
      <label><input type="radio" name="answer" value="${escapeHTML(answer)}" required ${response?.answer === answer ? "checked" : ""}><span>${escapeHTML(answer)}</span></label>`).join("")}</div>`;
  } else if (question.type === "مزاوجة") {
    const pairs = matchingQuestionPairs(question);
    const choices = [...new Set(pairs.map((pair) => pair.right))];
    field = `<div class="learning-matching-list">${pairs.map((pair, index) => `
      <label><span>${escapeHTML(pair.left)}</span><select name="${escapeHTML(name)}-${index}" data-match-answer required><option value="">اختر المطابقة</option>${choices.map((choice) => `<option value="${escapeHTML(choice)}">${escapeHTML(choice)}</option>`).join("")}</select></label>`).join("")}</div>`;
  } else {
    field = `<label class="field"><span>إجابتك</span><textarea name="answer" maxlength="1000" required>${escapeHTML(response?.answer || "")}</textarea></label>`;
  }
  const previousResult = response
    ? `<div class="learning-feedback ${response.correct === true ? "correct" : response.correct === false ? "incorrect" : "pending"}" role="status">
        <strong>${response.correct === true ? "إجابة صحيحة" : response.correct === false ? "حاول مرة أخرى" : "تم حفظ الإجابة للمراجعة"}</strong>
        ${response.correct === false && question.correct ? `<span>الإجابة الصحيحة: ${escapeHTML(question.correct)}</span>` : ""}
        ${question.explanation ? `<span>${escapeHTML(question.explanation)}</span>` : ""}
      </div>`
    : "";
  return `<article class="learning-question">
    <div class="learning-question-meta"><span>${escapeHTML(question.type)}</span><code>${escapeHTML(question.code)}</code></div>
    <h3>${escapeHTML(question.prompt)}</h3>
    ${question.contentRef ? `<p class="help-text">المحتوى المرتبط: ${escapeHTML(question.contentRef)}</p>` : ""}
    <form data-lesson-question-form data-question-code="${escapeHTML(question.code)}" data-question-type="${escapeHTML(question.type)}">
      ${field}<button class="button small" type="submit">تحقق من الإجابة</button>
    </form>
    ${previousResult}
    ${state.role === "teacher" ? `<button class="button small danger" data-action="remove-lesson-question" data-code="${escapeHTML(question.code)}">إزالة من الدرس</button>` : ""}
  </article>`;
}

function renderLessonLearningPanel(lesson) {
  ensureLessonLearningData(lesson);
  const questions = lesson.questionCodes.map((code) => state.questions.find((item) => item.code === code)).filter(Boolean);
  const studentPrefix = `${state.currentStudentId}:${lesson.id}:`;
  const responses = questions.map((question) => state.lessonLearning.responses[`${studentPrefix}${question.code}`]).filter(Boolean);
  const correctCount = responses.filter((response) => response.correct === true).length;
  const progress = questions.length ? Math.round((responses.length / questions.length) * 100) : 0;
  const mastery = questions.length ? Math.round((correctCount / questions.length) * 100) : 0;
  const flashcards = lesson.flashcards.map((card) => `<article class="lesson-flashcard" data-flashcard-id="${escapeHTML(card.id)}">
    <div class="lesson-flashcard-inner"><div class="lesson-flashcard-face lesson-flashcard-front"><span>السؤال</span><p>${escapeHTML(card.front)}</p></div>
      <div class="lesson-flashcard-face lesson-flashcard-back"><span>الإجابة</span><p>${escapeHTML(card.back)}</p></div></div>
    <div class="card-actions"><button class="button small secondary" data-action="flip-lesson-flashcard" aria-pressed="false">إظهار الإجابة</button>
      ${state.role === "teacher" ? `<button class="button small danger" data-action="delete-lesson-flashcard" data-card-id="${escapeHTML(card.id)}">حذف البطاقة</button>` : ""}</div>
  </article>`).join("");
  const teacherActions = state.role === "teacher" ? `<div class="card-actions learning-management-actions">
    <button class="button small" data-action="add-lesson-question-by-code">إضافة سؤال برمزه</button>
    <button class="button small secondary" data-action="new-lesson-flashcard">＋ بطاقة تعليمية</button>
  </div>` : "";
  return `<aside class="reader-panel learning-panel"><div class="reader-panel-heading"><h2>التدريبات والبطاقات</h2><button class="icon-button" data-action="close-reader-panel" aria-label="إغلاق">×</button></div>
    ${teacherActions}
    <div class="learning-progress"><div><strong>تقدمك في الأسئلة</strong><span>${responses.length} من ${questions.length} · إتقان ${mastery}%</span></div><progress max="100" value="${progress}"></progress></div>
    <h3 class="learning-section-title">أسئلة الدرس</h3>
    <div class="learning-question-list">${questions.map((question) => renderLessonQuestion(lesson, question)).join("") || `<p class="reader-panel-empty">لم تُضف أسئلة لهذا الدرس بعد.</p>`}</div>
    <h3 class="learning-section-title">البطاقات التعليمية</h3>
    <div class="learning-flashcard-list">${flashcards || `<p class="reader-panel-empty">لم تُضف بطاقات تعليمية لهذا الدرس بعد.</p>`}</div>
  </aside>`;
}

function openAddLessonQuestionByCode() {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher") return;
  ensureLessonLearningData(lesson);
  openModal("إضافة سؤال من البنك", `<form>
    <label class="field"><span>رمز السؤال</span><input name="code" maxlength="32" required placeholder="مثال: Q-MDXX1234-ABCD"></label>
    <p class="help-text">يمكنك نسخ الرمز من صفحة بنك الأسئلة. السؤال سيظهر في تدريبات هذا الدرس.</p>
    <div class="form-actions"><button class="button" type="submit">إضافة إلى الدرس</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const code = String(formData.get("code") || "").trim().toUpperCase();
    const question = state.questions.find((item) => item.code.toUpperCase() === code);
    if (!question) {
      notify("لم يُعثر على سؤال بهذا الرمز في البنك.");
      return;
    }
    if (lesson.questionCodes.includes(question.code)) {
      notify("هذا السؤال مضاف بالفعل إلى الدرس.");
      return;
    }
    lesson.questionCodes.push(question.code);
    if (!save()) {
      lesson.questionCodes.pop();
      return;
    }
    closeModal();
    readerPanel = "learning";
    render();
    notify("تمت إضافة السؤال إلى تدريبات الدرس.");
  });
}

function removeQuestionFromLesson(code) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher") return;
  ensureLessonLearningData(lesson);
  const previous = [...lesson.questionCodes];
  lesson.questionCodes = lesson.questionCodes.filter((item) => item !== code);
  if (!save()) {
    lesson.questionCodes = previous;
    return;
  }
  render();
  notify("تمت إزالة السؤال من الدرس، وبقي في بنك الأسئلة.");
}

function openLessonFlashcardForm() {
  if (state.role !== "teacher" || !state.lessons.some((item) => item.id === activeLessonId)) return;
  openModal("إضافة بطاقة تعليمية", `<form><div class="form-grid">
    <label class="field full"><span>وجه السؤال</span><textarea name="front" maxlength="500" required></textarea></label>
    <label class="field full"><span>وجه الإجابة</span><textarea name="back" maxlength="1000" required></textarea></label>
    </div><div class="form-actions"><button class="button" type="submit">حفظ البطاقة</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (!lesson) return;
    ensureLessonLearningData(lesson);
    const card = {
      id: `flashcard-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      front: String(formData.get("front") || "").trim(),
      back: String(formData.get("back") || "").trim(),
    };
    if (!card.front || !card.back) {
      notify("أدخل نص السؤال والإجابة للبطاقة.");
      return;
    }
    lesson.flashcards.push(card);
    if (!save()) {
      lesson.flashcards.pop();
      return;
    }
    closeModal();
    readerPanel = "learning";
    render();
    notify("تمت إضافة البطاقة التعليمية.");
  });
}

function deleteLessonFlashcard(cardId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher") return;
  ensureLessonLearningData(lesson);
  const previous = [...lesson.flashcards];
  lesson.flashcards = lesson.flashcards.filter((card) => card.id !== cardId);
  if (previous.length === lesson.flashcards.length) return;
  if (!save()) {
    lesson.flashcards = previous;
    return;
  }
  render();
  notify("تم حذف البطاقة التعليمية.");
}

function submitLessonQuestion(form) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const code = form.dataset.questionCode;
  const question = state.questions.find((item) => item.code === code);
  if (!lesson || !question || !ensureLessonLearningData(lesson).questionCodes.includes(code)) return;
  let answer;
  if (question.type === "مزاوجة") {
    answer = $$("[data-match-answer]", form).map((select) => select.value);
  } else if (["اختيار من متعدد", "صح أو خطأ"].includes(question.type)) {
    answer = $('input[name="answer"]:checked', form)?.value || "";
  } else {
    answer = $('textarea[name="answer"]', form)?.value.trim() || "";
  }
  if ((Array.isArray(answer) && answer.some((item) => !item)) || (!Array.isArray(answer) && !answer)) {
    notify("أكمل الإجابة قبل التحقق.");
    return;
  }
  let correct = null;
  if (question.type === "مزاوجة") {
    const pairs = matchingQuestionPairs(question);
    if (pairs.length) correct = answer.every((value, index) => normalizeLearningAnswer(value) === normalizeLearningAnswer(pairs[index].right));
  } else if (question.correct) {
    const accepted = [question.correct, ...(question.alternatives || "").split(/\r?\n/)]
      .map(normalizeLearningAnswer).filter(Boolean);
    correct = accepted.includes(normalizeLearningAnswer(answer));
  }
  const key = `${state.currentStudentId}:${lesson.id}:${code}`;
  const previous = state.lessonLearning.responses[key];
  state.lessonLearning.responses[key] = { answer, correct, date: new Date().toISOString() };
  if (!save()) {
    if (previous) state.lessonLearning.responses[key] = previous;
    else delete state.lessonLearning.responses[key];
    return;
  }
  render();
  notify(correct === true ? "إجابة صحيحة، أحسنت!" : correct === false ? "الإجابة غير صحيحة؛ راجع الشرح وحاول مجددًا." : "تم حفظ إجابتك للمراجعة.");
}

function copyQuestionCode(code) {
  if (!code) return;
  const fallbackCopy = () => {
    const input = document.createElement("textarea");
    input.value = code;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    let copied = false;
    try { copied = document.execCommand("copy"); }
    catch (error) { console.error("تعذر نسخ رمز السؤال:", error); }
    input.remove();
    notify(copied ? "تم نسخ رمز السؤال." : `انسخ الرمز يدويًا: ${code}`);
  };
  if (!navigator.clipboard?.writeText) {
    fallbackCopy();
    return;
  }
  navigator.clipboard.writeText(code).then(
    () => notify("تم نسخ رمز السؤال."),
    (error) => {
      console.error("تعذر نسخ رمز السؤال:", error);
      fallbackCopy();
    },
  );
}
