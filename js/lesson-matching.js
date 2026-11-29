function createMatchingId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function renderEditorMatchingQuestions(page) {
  const questions = page.matchingQuestions || [];
  return `<section class="editor-matching">
    <div class="editor-matching-heading">
      <div><h3>أسئلة المزاوجة التفاعلية</h3><p>أنشئ قسمين واربط كل بطاقة في A بالبطاقة المناسبة في B.</p></div>
      <button class="button small" data-action="add-page-matching" data-page-id="${escapeHTML(page.id)}">＋ إنشاء سؤال مزاوجة</button>
    </div>
    <div class="editor-matching-list">${questions.map((question, index) => `<article class="editor-matching-item">
      <div><strong>${index + 1}. ${escapeHTML(question.title)}</strong><span>${question.sectionA.length} زوجًا · ${question.sectionB.length - question.sectionA.length} عناصر مشتتة · ${Number(question.pairPoints || 1)} درجة لكل زوج</span></div>
      <div class="card-actions">
        <button class="button small secondary" data-action="edit-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">تحرير</button>
        ${question.sectionB.length > 1 ? `<button class="button small secondary" data-action="shuffle-page-matching-editor" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">ترتيب B عشوائيًا</button>` : ""}
        <button class="button small danger" data-action="delete-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">حذف</button>
      </div>
    </article>`).join("") || `<p class="editor-media-empty">لم تتم إضافة أسئلة مزاوجة لهذه الصفحة بعد.</p>`}</div>
  </section>`;
}

const MATCHING_PAIR_TYPES = {
  general: { title: "مزاوجة عامة", left: "العمود الأول", right: "العمود الثاني" },
  "image-word": { title: "صورة مع كلمة", left: "الصور", right: "الكلمات" },
  "word-translation": { title: "كلمة مع ترجمتها", left: "الكلمات", right: "الترجمات" },
  "question-answer": { title: "سؤال مع إجابته", left: "الأسئلة", right: "الإجابات" },
  "term-definition": { title: "مصطلح مع تعريفه", left: "المصطلحات", right: "التعريفات" },
};

const matchingSessions = new Map();

function shuffleMatchingIds(ids) {
  const shuffled = [...ids];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

function matchingSessionKey(pageId, questionId) {
  const userId = state.currentStudentId || state.cloudUser?.id || "local";
  return `${state.role}:${userId}:${activeLessonId}:${pageId}:${questionId}`;
}

function getMatchingSession(page, question, reset = false) {
  const key = matchingSessionKey(page.id, question.id);
  const signature = JSON.stringify([
    question.sectionA.map((card) => card.id),
    question.sectionB.map((card) => card.id),
    question.matches,
    question.answerMode,
    question.pairType,
    question.pairPoints,
    question.immediateFeedback,
    question.randomizeOnAttempt,
  ]);
  let session = matchingSessions.get(key);
  if (reset || !session || session.signature !== signature) {
    const idsA = question.sectionA.map((card) => card.id);
    const idsB = question.sectionB.map((card) => card.id);
    session = {
      signature,
      answers: {},
      selectedA: "",
      submitted: false,
      result: null,
      feedback: "ابدأ باختيار عنصر من العمود الأول ثم العنصر المطابق.",
      attempt: session?.attempt || 1,
      orderA: question.randomizeOnAttempt ? shuffleMatchingIds(idsA) : idsA,
      orderB: question.randomizeOnAttempt ? shuffleMatchingIds(idsB) : idsB,
    };
    matchingSessions.set(key, session);
  }
  return session;
}

function matchingQuestionData(element) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === element.dataset.pageId);
  const question = page?.matchingQuestions.find((item) => item.id === element.dataset.questionId);
  return lesson && page && question ? { lesson, page, question } : null;
}

function gradeLessonMatchingAnswers(question, answers) {
  const results = {};
  let correctCount = 0;
  question.sectionA.forEach((card) => {
    const selectedId = answers[card.id] || "";
    const correct = selectedId === question.matches[card.id];
    if (correct) correctCount += 1;
    results[card.id] = { selectedId, correct };
  });
  const pairPoints = Math.max(0.1, Math.min(100, Number(question.pairPoints) || 1));
  return {
    results,
    correctCount,
    incorrectCount: question.sectionA.length - correctCount,
    pointsEarned: Number((correctCount * pairPoints).toFixed(2)),
    maxPoints: Number((question.sectionA.length * pairPoints).toFixed(2)),
  };
}

function renderMatchingCardRow(question, card, side, session) {
  const isA = side === "a";
  const answerMode = question.answerMode || "select";
  const assigned = Object.values(session.answers).includes(card.id);
  const canDrag = isA && answerMode === "drag" && !session.submitted;
  return `<div class="matching-card-row">
    <button type="button" class="matching-card ${isA ? "matching-card-a" : "matching-card-b"}"
      data-action="matching-card" data-side="${side}" data-card-id="${escapeHTML(card.id)}"
      ${canDrag ? `draggable="true" aria-grabbed="false"` : ""}
      ${session.submitted ? "disabled" : ""}>
      ${card.image ? `<img src="${escapeHTML(card.image)}" alt="" loading="lazy">` : ""}
      <span>${escapeHTML(card.text)}</span>
      ${isA && session.answers[card.id] ? `<small data-matching-assignment-label>${escapeHTML(question.sectionB.find((item) => item.id === session.answers[card.id])?.text || "")}</small>` : ""}
    </button>
    ${card.audio ? `<button type="button" class="matching-card-audio" data-action="play-matching-card-audio" aria-label="تشغيل صوت ${escapeHTML(card.text)}">🔊</button><audio preload="none" src="${escapeHTML(card.audio)}"></audio>` : ""}
    ${isA && answerMode === "drag" && !session.submitted ? `<span class="matching-drag-hint" aria-hidden="true">اسحب</span>` : ""}
  </div>`;
}

function renderLessonMatchingQuestion(page, question) {
  const session = getMatchingSession(page, question);
  const type = MATCHING_PAIR_TYPES[question.pairType] || MATCHING_PAIR_TYPES.general;
  const sideA = new Map(question.sectionA.map((card) => [card.id, card]));
  const sideB = new Map(question.sectionB.map((card) => [card.id, card]));
  const orderedA = session.orderA.map((id) => sideA.get(id)).filter(Boolean);
  const orderedB = session.orderB.map((id) => sideB.get(id)).filter(Boolean);
  const answerMode = question.answerMode || "select";
  const instructions = answerMode === "drag"
    ? "اسحب عنصرًا من العمود الأول إلى العنصر المطابق في العمود الثاني، أو المس العنصرين بالتتابع."
    : answerMode === "lines"
      ? "اختر عنصرًا من العمود الأول ثم العنصر المطابق لرسم خط التوصيل."
      : "اختر عنصرًا من العمود الأول ثم اختر ما يناسبه من العمود الثاني.";
  return `<article class="page-matching-question" data-question-id="${escapeHTML(question.id)}" data-page-id="${escapeHTML(page.id)}" data-answer-mode="${answerMode}" data-immediate-feedback="${question.immediateFeedback}">
    <div class="page-matching-question-heading"><div><h3>${escapeHTML(question.title)}</h3><span>${escapeHTML(type.title)} · ${Number(question.pairPoints || 1)} درجة لكل زوج</span></div>
      <button type="button" class="button small secondary" data-action="shuffle-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">خلط العناصر</button>
    </div>
    <p class="page-matching-instructions">${instructions}</p>
    <div class="page-matching-sections">
      ${answerMode === "lines" ? `<svg class="matching-connections" aria-hidden="true"></svg>` : ""}
      <section class="page-matching-side" aria-label="${escapeHTML(type.left)}"><h4>${escapeHTML(type.left)}</h4>
        <div class="matching-card-list" data-side="a">${orderedA.map((card) => renderMatchingCardRow(question, card, "a", session)).join("")}</div>
      </section>
      <section class="page-matching-side" aria-label="${escapeHTML(type.right)}"><h4>${escapeHTML(type.right)}</h4>
        <div class="matching-card-list" data-side="b">${orderedB.map((card) => renderMatchingCardRow(question, card, "b", session)).join("")}</div>
      </section>
    </div>
    <p class="page-matching-feedback" role="status" aria-live="polite" data-matching-feedback>${escapeHTML(session.feedback)}</p>
    <div class="page-matching-submit">
      <button type="button" class="button" data-action="submit-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}" ${session.submitted ? "hidden" : ""}>إرسال الحل</button>
      <button type="button" class="button secondary" data-action="retry-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}" ${session.submitted ? "" : "hidden"}>محاولة جديدة</button>
    </div>
  </article>`;
}

function renderLessonPageMatching(page) {
  const questions = (page.matchingQuestions || []).filter((question) =>
    question.sectionA.length >= 1 && question.sectionB.length >= question.sectionA.length
  );
  if (!questions.length) return "";
  return `<section class="lesson-page-matching" aria-label="أسئلة المزاوجة">
    <h2>أسئلة المزاوجة</h2>
    ${questions.map((question) => renderLessonMatchingQuestion(page, question)).join("")}
  </section>`;
}

function updateMatchingConnections(questionElement, data, session) {
  const svg = $(".matching-connections", questionElement);
  const overlay = $(".page-matching-sections", questionElement);
  if (!svg || !overlay) return;
  const bounds = overlay.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${Math.max(1, bounds.width)} ${Math.max(1, bounds.height)}`);
  svg.replaceChildren();
  Object.entries(session.answers).forEach(([cardAId, cardBId]) => {
    const cardA = $$(".matching-card-a", questionElement).find((item) => item.dataset.cardId === cardAId);
    const cardB = $$(".matching-card-b", questionElement).find((item) => item.dataset.cardId === cardBId);
    if (!cardA || !cardB) return;
    const rectA = cardA.getBoundingClientRect();
    const rectB = cardB.getBoundingClientRect();
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", String(rectA.left + rectA.width / 2 - bounds.left));
    line.setAttribute("y1", String(rectA.top + rectA.height / 2 - bounds.top));
    line.setAttribute("x2", String(rectB.left + rectB.width / 2 - bounds.left));
    line.setAttribute("y2", String(rectB.top + rectB.height / 2 - bounds.top));
    const correct = data.question.matches[cardAId] === cardBId;
    line.classList.add("matching-connector");
    if (session.submitted || data.question.immediateFeedback) line.classList.add(correct ? "is-correct" : "is-wrong");
    svg.append(line);
  });
}

function updateMatchingQuestionUI(questionElement, data) {
  const session = getMatchingSession(data.page, data.question);
  $$(".matching-card-a", questionElement).forEach((button) => {
    const cardId = button.dataset.cardId;
    const selectedId = session.answers[cardId] || "";
    const correct = selectedId === data.question.matches[cardId];
    button.classList.toggle("is-selected", session.selectedA === cardId);
    button.classList.toggle("is-assigned", Boolean(selectedId));
    button.classList.toggle("is-correct", Boolean(selectedId) && correct && (session.submitted || data.question.immediateFeedback));
    button.classList.toggle("is-wrong", !correct && (session.submitted || (Boolean(selectedId) && data.question.immediateFeedback)));
    button.disabled = session.submitted;
    button.setAttribute("aria-grabbed", String(session.selectedA === cardId));
    const assigned = data.question.sectionB.find((item) => item.id === selectedId);
    let label = $("[data-matching-assignment-label]", button);
    if (assigned && !label) {
      label = document.createElement("small");
      label.dataset.matchingAssignmentLabel = "true";
      button.append(label);
    }
    if (label) {
      if (assigned) label.textContent = `إجابتك: ${assigned.text}`;
      else label.remove();
    }
    let correction = $("[data-matching-correction]", button);
    if (session.submitted && !correct) {
      if (!correction) {
        correction = document.createElement("small");
        correction.dataset.matchingCorrection = "true";
        button.append(correction);
      }
      const correctCard = data.question.sectionB.find((item) => item.id === data.question.matches[cardId]);
      correction.textContent = `الإجابة الصحيحة: ${correctCard?.text || ""}`;
    } else correction?.remove();
  });
  $$(".matching-card-b", questionElement).forEach((button) => {
    const assigned = Object.values(session.answers).includes(button.dataset.cardId);
    button.classList.toggle("is-assigned", assigned);
    button.disabled = session.submitted;
  });
  const feedback = $("[data-matching-feedback]", questionElement);
  if (feedback) {
    if (session.submitted && session.result) {
      feedback.textContent = `النتيجة: ${session.result.correctCount} صحيحة و${session.result.incorrectCount} خاطئة · ${session.result.pointsEarned} من ${session.result.maxPoints} درجة.`;
      feedback.classList.add("has-result");
    } else {
      feedback.classList.remove("has-result");
      const assignedCount = Object.keys(session.answers).length;
      if (data.question.immediateFeedback && assignedCount) {
        const partial = gradeLessonMatchingAnswers(data.question, session.answers);
        const wrongCount = partial.incorrectCount - (data.question.sectionA.length - assignedCount);
        feedback.textContent = `حتى الآن: ${partial.correctCount} صحيحة و${wrongCount} خاطئة. ${session.feedback}`;
      } else feedback.textContent = session.feedback;
    }
  }
  const submit = $('[data-action="submit-page-matching"]', questionElement);
  const retry = $('[data-action="retry-page-matching"]', questionElement);
  if (submit) submit.hidden = session.submitted;
  if (retry) retry.hidden = !session.submitted;
  updateMatchingConnections(questionElement, data, session);
}

function assignMatchingPair(questionElement, data, cardAId, cardBId) {
  const { question } = data;
  const session = getMatchingSession(data.page, question);
  if (session.submitted) return;
  if (!question.sectionA.some((card) => card.id === cardAId) || !question.sectionB.some((card) => card.id === cardBId)) return;
  const previousOwner = Object.entries(session.answers).find(([owner, assigned]) => assigned === cardBId && owner !== cardAId)?.[0];
  if (previousOwner) delete session.answers[previousOwner];
  session.answers[cardAId] = cardBId;
  session.selectedA = "";
  const correct = question.matches[cardAId] === cardBId;
  session.feedback = question.immediateFeedback
    ? correct ? "مطابقة صحيحة. يمكنك المتابعة أو تغيير الإجابة قبل الإرسال." : "المطابقة غير صحيحة؛ غيّر الاختيار أو تابع."
    : "تم تسجيل الاختيار. أكمل الأزواج ثم أرسل الحل.";
  updateMatchingQuestionUI(questionElement, data);
}

function selectMatchingCard(target) {
  const questionElement = target.closest(".page-matching-question");
  const data = questionElement && matchingQuestionData(questionElement);
  if (!data) return;
  const session = getMatchingSession(data.page, data.question);
  if (session.submitted) return;
  if (target.dataset.side === "a") {
    session.selectedA = target.dataset.cardId;
    session.feedback = "اختر العنصر المطابق من العمود الثاني. يمكنك تغيير هذا الاختيار قبل الإرسال.";
    updateMatchingQuestionUI(questionElement, data);
    return;
  }
  if (!session.selectedA) {
    session.feedback = "اختر عنصرًا من العمود الأول أولًا.";
    updateMatchingQuestionUI(questionElement, data);
    return;
  }
  assignMatchingPair(questionElement, data, session.selectedA, target.dataset.cardId);
}

function submitLessonPageMatching(pageId, questionId) {
  const questionElement = $$(".page-matching-question").find((item) =>
    item.dataset.pageId === pageId && item.dataset.questionId === questionId);
  const data = questionElement && matchingQuestionData(questionElement);
  if (!data) return;
  const session = getMatchingSession(data.page, data.question);
  session.result = gradeLessonMatchingAnswers(data.question, session.answers);
  session.submitted = true;
  session.selectedA = "";
  updateMatchingQuestionUI(questionElement, data);
}

function resetLessonPageMatching(questionElement, randomize = false) {
  const data = questionElement && matchingQuestionData(questionElement);
  if (!data) return;
  const session = getMatchingSession(data.page, data.question);
  const nextAttempt = session.attempt + 1;
  session.answers = {};
  session.selectedA = "";
  session.submitted = false;
  session.result = null;
  session.attempt = nextAttempt;
  session.feedback = `المحاولة ${nextAttempt}: ابدأ باختيار عنصر من العمود الأول.`;
  const shuffle = randomize || data.question.randomizeOnAttempt;
  session.orderA = shuffle
    ? shuffleMatchingIds(data.question.sectionA.map((card) => card.id))
    : [...session.orderA];
  session.orderB = shuffle
    ? shuffleMatchingIds(data.question.sectionB.map((card) => card.id))
    : [...session.orderB];
  render();
}

function shuffleLessonMatchingAttempt(pageId, questionId) {
  const questionElement = $$(".page-matching-question").find((item) =>
    item.dataset.pageId === pageId && item.dataset.questionId === questionId);
  if (questionElement) resetLessonPageMatching(questionElement, true);
}

function matchingCardDragged(event) {
  const card = event.target.closest(".matching-card-a[draggable='true']");
  const questionElement = card?.closest(".page-matching-question");
  if (!card || !questionElement) return;
  const data = matchingQuestionData(questionElement);
  if (!data) return;
  const session = getMatchingSession(data.page, data.question);
  session.selectedA = card.dataset.cardId;
  card.setAttribute("aria-grabbed", "true");
  event.dataTransfer?.setData("text/plain", card.dataset.cardId);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
}

document.addEventListener("dragstart", matchingCardDragged);
document.addEventListener("dragend", (event) => {
  const card = event.target.closest(".matching-card-a[draggable='true']");
  const questionElement = card?.closest(".page-matching-question");
  if (!card || !questionElement) return;
  card.setAttribute("aria-grabbed", "false");
  $$(".is-drop-target", questionElement).forEach((item) => item.classList.remove("is-drop-target"));
});
document.addEventListener("dragover", (event) => {
  const target = event.target.closest(".page-matching-question .matching-card-b");
  if (!target || target.disabled) return;
  event.preventDefault();
  target.classList.add("is-drop-target");
});
document.addEventListener("dragleave", (event) => {
  event.target.closest(".matching-card-b")?.classList.remove("is-drop-target");
});
document.addEventListener("drop", (event) => {
  const target = event.target.closest(".page-matching-question .matching-card-b");
  if (!target || target.disabled) return;
  event.preventDefault();
  $$(".is-drop-target", target.closest(".page-matching-question")).forEach((item) => item.classList.remove("is-drop-target"));
  const questionElement = target.closest(".page-matching-question");
  const data = questionElement && matchingQuestionData(questionElement);
  const transferredId = event.dataTransfer?.getData("text/plain");
  const session = data && getMatchingSession(data.page, data.question);
  const cardAId = transferredId || session?.selectedA;
  if (data && cardAId) assignMatchingPair(questionElement, data, cardAId, target.dataset.cardId);
});
window.addEventListener("resize", () => {
  $$(".page-matching-question").forEach((questionElement) => {
    const data = matchingQuestionData(questionElement);
    if (data) updateMatchingConnections(questionElement, data, getMatchingSession(data.page, data.question));
  });
});

function renderMatchingFormCard(side, card) {
  const sectionName = side === "a" ? "A" : "B";
  return `<article class="matching-form-card" data-matching-form-card data-card-id="${escapeHTML(card.id)}">
    <div class="matching-form-card-heading"><strong>بطاقة ${sectionName}</strong><button type="button" class="button small danger" data-action="remove-matching-form-card" aria-label="حذف البطاقة من القسم ${sectionName}">حذف البطاقة</button></div>
    <label class="field"><span>نص البطاقة</span><input data-matching-card-text maxlength="300" value="${escapeHTML(card.text || "")}" required></label>
    <label class="field"><span>صورة البطاقة (اختياري)</span><input type="file" data-matching-card-image accept="image/png,image/jpeg,image/gif,image/webp">
      ${card.image ? `<img class="matching-form-image-preview" src="${escapeHTML(card.image)}" alt="الصورة الحالية للبطاقة">` : ""}
      ${card.image ? `<label class="matching-form-option"><input type="checkbox" data-matching-remove-image><span>إزالة الصورة الحالية</span></label>` : ""}
      <small class="help-text">${card.imageName ? `الصورة الحالية: ${escapeHTML(card.imageName)}. ` : ""}PNG أو JPEG أو GIF أو WebP، بحد أقصى 1 ميغابايت.</small>
    </label>
    <label class="field"><span>صوت البطاقة (اختياري)</span><input type="file" data-matching-card-audio accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/ogg,audio/webm,audio/aac,audio/mp4,audio/m4a,audio/x-m4a,audio/flac">
      ${card.audio ? `<audio class="matching-form-audio-preview" controls preload="none" src="${escapeHTML(card.audio)}"></audio><label class="matching-form-option"><input type="checkbox" data-matching-remove-audio><span>إزالة الصوت الحالي</span></label>` : ""}
      <small class="help-text">${card.audioName ? `الصوت الحالي: ${escapeHTML(card.audioName)}. ` : ""}الحد الأقصى 1.5 ميغابايت.</small>
    </label>
    ${side === "a" ? `<label class="field"><span>المطابقة في القسم B</span><select data-matching-card-link required><option value="">اختر البطاقة المناسبة</option></select></label>` : ""}
  </article>`;
}

function matchingFormSideMarkup(side, cards) {
  const title = side === "a" ? "القسم A" : "القسم B";
  return `<section class="matching-form-side" data-matching-side="${side}">
    <div class="matching-form-side-heading"><div><h3>${title}</h3>${side === "b" ? `<small>اترك بعض بطاقات B بلا ربط لتظهر كعناصر مشتتة.</small>` : ""}</div><button type="button" class="button small secondary" data-action="add-matching-form-card" data-side="${side}">＋ إضافة عنصر</button></div>
    <div class="matching-form-cards">${cards.map((card) => renderMatchingFormCard(side, card)).join("")}</div>
  </section>`;
}

function refreshMatchingFormLinks(form) {
  const choices = [...form.querySelectorAll('[data-matching-side="b"] [data-matching-form-card]')]
    .map((card) => ({
      id: card.dataset.cardId,
      text: card.querySelector("[data-matching-card-text]").value.trim() || "بطاقة دون نص",
    }));
  form.querySelectorAll('[data-matching-side="a"] [data-matching-form-card]').forEach((card) => {
    const select = card.querySelector("[data-matching-card-link]");
    if (!select) return;
    const selected = select.value;
    select.innerHTML = `<option value="">اختر البطاقة المناسبة</option>${choices.map((choice) =>
      `<option value="${escapeHTML(choice.id)}">${escapeHTML(choice.text)}</option>`
    ).join("")}`;
    if (choices.some((choice) => choice.id === selected)) select.value = selected;
  });
}

function addMatchingFormCard(side) {
  if (!["a", "b"].includes(side)) return;
  const form = $(".modal form");
  const cards = form?.querySelector(`[data-matching-side="${side}"] .matching-form-cards`);
  if (!cards) return;
  const sectionName = side === "a" ? "A" : "B";
  cards.insertAdjacentHTML("beforeend", renderMatchingFormCard(side, {
    id: createMatchingId(`matching-${side}`),
    text: "",
    image: "",
    imageName: "",
  }));
  refreshMatchingFormLinks(form);
  cards.lastElementChild?.querySelector("[data-matching-card-text]")?.focus();
  notify(`أضيفت بطاقة جديدة إلى القسم ${sectionName}.`);
}

function removeMatchingFormCard(target) {
  const card = target.closest("[data-matching-form-card]");
  const form = target.closest("form");
  const side = card?.closest("[data-matching-side]")?.dataset.matchingSide;
  if (!card || !form || !side) return;
  const cards = form.querySelectorAll(`[data-matching-side="${side}"] [data-matching-form-card]`);
  if (cards.length <= 1) {
    notify(`يجب الإبقاء على بطاقة واحدة على الأقل في القسم ${side.toUpperCase()}.`);
    return;
  }
  card.remove();
  refreshMatchingFormLinks(form);
}

function openLessonPageMatchingForm(pageId, questionId = "") {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة سؤال المزاوجة.");
    return;
  }
  const currentQuestion = (page.matchingQuestions || []).find((item) => item.id === questionId) || null;
  if (questionId && !currentQuestion) {
    notify("تعذر العثور على سؤال المزاوجة المطلوب.");
    return;
  }
  const editing = Boolean(currentQuestion);
  const sectionA = currentQuestion?.sectionA || [1, 2].map(() => ({ id: createMatchingId("matching-a"), text: "", image: "", imageName: "" }));
  const sectionB = currentQuestion?.sectionB || [1, 2].map(() => ({ id: createMatchingId("matching-b"), text: "", image: "", imageName: "" }));
  openModal(editing ? "تحرير سؤال المزاوجة" : "إنشاء سؤال مزاوجة تفاعلي", `<form>
    <label class="field"><span>عنوان السؤال</span><input name="title" maxlength="120" value="${escapeHTML(currentQuestion?.title || "")}" placeholder="صِل كل بطاقة بما يناسبها" required></label>
    <div class="matching-question-settings">
      <label class="field"><span>نوع المزاوجة</span><select name="pairType">${Object.entries(MATCHING_PAIR_TYPES).map(([value, item]) => `<option value="${value}" ${(currentQuestion?.pairType || "general") === value ? "selected" : ""}>${item.title}</option>`).join("")}</select></label>
      <label class="field"><span>طريقة الإجابة</span><select name="answerMode">
        <option value="select" ${(currentQuestion?.answerMode || "select") === "select" ? "selected" : ""}>اختيار عنصر ثم العنصر المطابق</option>
        <option value="drag" ${currentQuestion?.answerMode === "drag" ? "selected" : ""}>السحب والإفلات (واللمس بديلًا)</option>
        <option value="lines" ${currentQuestion?.answerMode === "lines" ? "selected" : ""}>توصيل بخطوط</option>
      </select></label>
      <label class="field"><span>درجة كل زوج</span><input name="pairPoints" type="number" min="0.1" max="100" step="0.1" value="${Number(currentQuestion?.pairPoints || 1)}" required></label>
      <label class="matching-form-option"><input name="immediateFeedback" type="checkbox" ${currentQuestion?.immediateFeedback !== false ? "checked" : ""}><span>إظهار التصحيح الفوري</span></label>
      <label class="matching-form-option"><input name="randomizeOnAttempt" type="checkbox" ${currentQuestion?.randomizeOnAttempt !== false ? "checked" : ""}><span>خلط العناصر في كل محاولة</span></label>
    </div>
    <p class="help-text">أضف عناصر نصية أو صورًا أو أصواتًا في العمودين، ثم اربط كل عنصر من A بعنصر مختلف في B. أي عنصر إضافي غير مرتبط في B سيظهر كمشتت. لا يوجد حد لعدد العناصر.</p>
    <div class="matching-form-sections">
      ${matchingFormSideMarkup("a", sectionA)}
      ${matchingFormSideMarkup("b", sectionB)}
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ السؤال" : "إضافة السؤال"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, async (formData, form) => {
    const rowsBySide = ["a", "b"].map((side) => [...form.querySelectorAll(`[data-matching-side="${side}"] [data-matching-form-card]`)]);
    if (!rowsBySide[0].length || !rowsBySide[1].length || rowsBySide[0].length > rowsBySide[1].length) {
      notify("أضف بطاقة واحدة على الأقل إلى كل قسم، واجعل عدد بطاقات B مساويًا لعدد A أو أكبر.");
      return;
    }
    const cardIdsB = new Set(rowsBySide[1].map((row) => row.dataset.cardId));
    const matches = {};
    for (const row of rowsBySide[0]) {
      const cardId = row.dataset.cardId;
      const matchId = row.querySelector("[data-matching-card-link]")?.value || "";
      if (!matchId || !cardIdsB.has(matchId) || Object.values(matches).includes(matchId)) {
        notify("اربط كل بطاقة في القسم A ببطاقة مختلفة في القسم B.");
        return;
      }
      matches[cardId] = matchId;
    }
    if (Object.keys(matches).length !== rowsBySide[0].length) {
      notify("يجب ربط كل بطاقة في القسم A ببطاقة مختلفة في B.");
      return;
    }
    const existingCards = new Map([
      ...(currentQuestion?.sectionA || []),
      ...(currentQuestion?.sectionB || []),
    ].map((card) => [card.id, card]));
    const normalizeFormCards = async (rows) => Promise.all(rows.map(async (row) => {
      const cardId = row.dataset.cardId;
      const text = row.querySelector("[data-matching-card-text]").value.trim();
      const imageFile = row.querySelector("[data-matching-card-image]").files?.[0];
      const audioFile = row.querySelector("[data-matching-card-audio]").files?.[0];
      const previous = existingCards.get(cardId);
      if (!text) throw new Error("اكتب نصًا لكل بطاقة.");
      let image = row.querySelector("[data-matching-remove-image]")?.checked ? "" : previous?.image || "";
      let imageName = image ? previous?.imageName || "" : "";
      if (imageFile?.size) {
        if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(imageFile.type)) throw new Error("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
        if (imageFile.size > 1_000_000) throw new Error("الحد الأقصى لحجم صورة البطاقة 1 ميغابايت.");
        image = await readSmallFile(imageFile, 1_000_000);
        imageName = imageFile.name;
      }
      let audio = row.querySelector("[data-matching-remove-audio]")?.checked ? "" : previous?.audio || "";
      let audioName = audio ? previous?.audioName || "" : "";
      if (audioFile?.size) {
        if (!/^audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4|m4a|x-m4a|flac)$/i.test(audioFile.type)) {
          throw new Error("اختر ملفًا صوتيًا بصيغة MP3 أو WAV أو M4A أو OGG أو صيغة صوتية مدعومة.");
        }
        if (audioFile.size > 1_500_000) throw new Error("الحد الأقصى لحجم صوت البطاقة 1.5 ميغابايت.");
        audio = await readSmallFile(audioFile, 1_500_000);
        if (!isLessonAudioDataUrl(audio)) throw new Error("تعذر قراءة الملف الصوتي المحدد.");
        audioName = audioFile.name;
      }
      return { id: cardId, text: text.slice(0, 300), image, imageName, audio, audioName };
    }));
    let sectionCards;
    try {
      sectionCards = await Promise.all(rowsBySide.map(normalizeFormCards));
    } catch (error) {
      notify(error.message);
      return;
    }
    const nextQuestion = {
      id: currentQuestion?.id || createMatchingId(`${page.id}-matching`),
      title: String(formData.get("title") || "").trim(),
      sectionA: sectionCards[0],
      sectionB: sectionCards[1],
      matches,
      answerMode: ["select", "drag", "lines"].includes(formData.get("answerMode")) ? formData.get("answerMode") : "select",
      pairType: Object.prototype.hasOwnProperty.call(MATCHING_PAIR_TYPES, formData.get("pairType")) ? formData.get("pairType") : "general",
      pairPoints: Number(formData.get("pairPoints")),
      immediateFeedback: formData.get("immediateFeedback") === "on",
      randomizeOnAttempt: formData.get("randomizeOnAttempt") === "on",
    };
    if (!Number.isFinite(nextQuestion.pairPoints) || nextQuestion.pairPoints < 0.1 || nextQuestion.pairPoints > 100) {
      notify("يجب أن تكون درجة الزوج بين 0.1 و100.");
      return;
    }
    const previousQuestions = [...(page.matchingQuestions || [])];
    if (!Array.isArray(page.matchingQuestions)) page.matchingQuestions = [];
    if (editing) page.matchingQuestions = page.matchingQuestions.map((item) => item.id === currentQuestion.id ? nextQuestion : item);
    else page.matchingQuestions.push(nextQuestion);
    if (!save()) {
      page.matchingQuestions = previousQuestions;
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث سؤال المزاوجة." : "تمت إضافة سؤال المزاوجة إلى الصفحة.");
  });
  refreshMatchingFormLinks($(".modal form"));
  if (currentQuestion) {
    $(".modal form").querySelectorAll('[data-matching-side="a"] [data-matching-form-card]').forEach((card) => {
      const selected = currentQuestion.matches[card.dataset.cardId];
      const select = card.querySelector("[data-matching-card-link]");
      if (selected) select.value = selected;
    });
  }
  $(".modal form").addEventListener("input", (event) => {
    if (event.target.matches('[data-matching-side="b"] [data-matching-card-text]')) refreshMatchingFormLinks($(".modal form"));
  });
}

function deleteLessonPageMatching(pageId, questionId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page || !Array.isArray(page.matchingQuestions)) return;
  const question = page.matchingQuestions.find((item) => item.id === questionId);
  if (!question || !window.confirm(`حذف سؤال المزاوجة «${question.title}» من الصفحة؟`)) return;
  const previousQuestions = [...page.matchingQuestions];
  page.matchingQuestions = page.matchingQuestions.filter((item) => item.id !== questionId);
  if (!save()) {
    page.matchingQuestions = previousQuestions;
    return;
  }
  render();
  notify("تم حذف سؤال المزاوجة.");
}

function shuffleLessonPageMatching(pageId, questionId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  const question = page?.matchingQuestions?.find((item) => item.id === questionId);
  if (!question || question.sectionB.length < 2) return;
  const previousCards = [...question.sectionB];
  for (let index = question.sectionB.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [question.sectionB[index], question.sectionB[randomIndex]] = [question.sectionB[randomIndex], question.sectionB[index]];
  }
  if (question.sectionB.every((card, index) => card.id === previousCards[index].id)) {
    question.sectionB.push(question.sectionB.shift());
  }
  if (!save()) {
    question.sectionB = previousCards;
    return;
  }
  render();
  notify("تم ترتيب بطاقات القسم B عشوائيًا.");
}
