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
      <div><strong>${index + 1}. ${escapeHTML(question.title)}</strong><span>${question.sectionA.length} بطاقات في A و${question.sectionB.length} في B</span></div>
      <div class="card-actions">
        <button class="button small secondary" data-action="edit-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">تحرير</button>
        ${question.sectionB.length > 1 ? `<button class="button small secondary" data-action="shuffle-page-matching-editor" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">ترتيب B عشوائيًا</button>` : ""}
        <button class="button small danger" data-action="delete-page-matching" data-page-id="${escapeHTML(page.id)}" data-question-id="${escapeHTML(question.id)}">حذف</button>
      </div>
    </article>`).join("") || `<p class="editor-media-empty">لم تتم إضافة أسئلة مزاوجة لهذه الصفحة بعد.</p>`}</div>
  </section>`;
}

function renderLessonPageMatching(page) {
  const questions = (page.matchingQuestions || []).filter((question) =>
    question.sectionA.length >= 1 && question.sectionB.length >= 1
  );
  if (!questions.length) return "";
  return `<section class="lesson-page-matching" aria-label="أسئلة المزاوجة">
    <h2>أسئلة المزاوجة</h2>
    ${questions.map((question) => `<article class="page-matching-question" data-question-id="${escapeHTML(question.id)}">
      <h3>${escapeHTML(question.title)}</h3>
      <p class="page-matching-instructions">اختر بطاقة من القسم A، ثم اختر ما يناسبها من القسم B.</p>
      <div class="page-matching-sections">
        <section class="page-matching-side" aria-label="القسم A"><h4>القسم A</h4>
          <div class="matching-card-list" data-side="a">${question.sectionA.map((card) => `<button type="button" class="matching-card matching-card-a" data-action="matching-card" data-side="a" data-card-id="${escapeHTML(card.id)}" data-match-id="${escapeHTML(question.matches[card.id])}">
            ${card.image ? `<img src="${escapeHTML(card.image)}" alt="">` : ""}<span>${escapeHTML(card.text)}</span>
          </button>`).join("")}</div>
        </section>
        <section class="page-matching-side" aria-label="القسم B"><div class="page-matching-side-heading"><h4>القسم B</h4>${question.sectionB.length > 1 ? `<button type="button" class="button small secondary" data-action="shuffle-page-matching">ترتيب عشوائي</button>` : ""}</div>
          <div class="matching-card-list" data-side="b">${question.sectionB.map((card) => `<button type="button" class="matching-card" data-action="matching-card" data-side="b" data-card-id="${escapeHTML(card.id)}">
            ${card.image ? `<img src="${escapeHTML(card.image)}" alt="">` : ""}<span>${escapeHTML(card.text)}</span>
          </button>`).join("")}</div>
        </section>
      </div>
      <p class="page-matching-feedback" role="status" aria-live="polite">ابدأ باختيار بطاقة من القسم A.</p>
    </article>`).join("")}
  </section>`;
}

function renderMatchingFormCard(side, card) {
  const sectionName = side === "a" ? "A" : "B";
  return `<article class="matching-form-card" data-matching-form-card data-card-id="${escapeHTML(card.id)}">
    <div class="matching-form-card-heading"><strong>بطاقة ${sectionName}</strong><button type="button" class="button small danger" data-action="remove-matching-form-card" aria-label="حذف البطاقة من القسم ${sectionName}">حذف البطاقة</button></div>
    <label class="field"><span>نص البطاقة</span><input data-matching-card-text maxlength="300" value="${escapeHTML(card.text || "")}" required></label>
    <label class="field"><span>صورة البطاقة (اختياري)</span><input type="file" data-matching-card-image accept="image/png,image/jpeg,image/gif,image/webp">
      ${card.image ? `<img class="matching-form-image-preview" src="${escapeHTML(card.image)}" alt="الصورة الحالية للبطاقة">` : ""}
      <small class="help-text">${card.imageName ? `الصورة الحالية: ${escapeHTML(card.imageName)}. ` : ""}PNG أو JPEG أو GIF أو WebP، بحد أقصى 1 ميغابايت.</small>
    </label>
    ${side === "a" ? `<label class="field"><span>المطابقة في القسم B</span><select data-matching-card-link required><option value="">اختر البطاقة المناسبة</option></select></label>` : ""}
  </article>`;
}

function matchingFormSideMarkup(side, cards) {
  const title = side === "a" ? "القسم A" : "القسم B";
  return `<section class="matching-form-side" data-matching-side="${side}">
    <div class="matching-form-side-heading"><h3>${title}</h3><button type="button" class="button small secondary" data-action="add-matching-form-card" data-side="${side}">＋ إضافة بطاقة</button></div>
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
    <p class="help-text">أضف بطاقات نصية في القسمين، واربط كل بطاقة من A ببطاقة مختلفة في B. يمكنك حذف البطاقات منفردة وإعادة ضبط المطابقة. الصور اختيارية.</p>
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
      const previous = existingCards.get(cardId);
      if (!text) throw new Error("اكتب نصًا لكل بطاقة.");
      let image = previous?.image || "";
      let imageName = previous?.imageName || "";
      if (imageFile?.size) {
        if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(imageFile.type)) throw new Error("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
        if (imageFile.size > 1_000_000) throw new Error("الحد الأقصى لحجم صورة البطاقة 1 ميغابايت.");
        image = await readSmallFile(imageFile, 1_000_000);
        imageName = imageFile.name;
      }
      return { id: cardId, text: text.slice(0, 300), image, imageName };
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
    };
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
