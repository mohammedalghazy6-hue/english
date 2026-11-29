function renderEditorFlashcards(page, pageIndex) {
  const cards = page.flashcards || [];
  return `<section class="editor-flashcards">
    <div class="editor-flashcards-heading"><div><h3>البطاقات التفاعلية</h3><p>أضف نصًا وترجمة، واختر صورة من ملف أو رابطًا، ثم أرفق صوتًا أو فعّل النطق الآلي اختياريًا.</p></div>
      <div class="editor-flashcard-toolbar">
        <button class="button small" data-action="add-page-flashcard" data-page-id="${escapeHTML(page.id)}">＋ إضافة بطاقة</button>
        <label class="button small secondary">استيراد بطاقات<input type="file" accept=".csv,.json,.txt,text/csv,application/json,text/plain" data-import-page-flashcards="${escapeHTML(page.id)}" hidden></label>
      </div>
    </div>
    <div class="editor-flashcard-settings">
      <label>اتجاه القلب<select data-flashcard-page-setting="flashcardDirection" data-page-id="${escapeHTML(page.id)}"><option value="horizontal" ${page.flashcardDirection !== "vertical" ? "selected" : ""}>أفقي</option><option value="vertical" ${page.flashcardDirection === "vertical" ? "selected" : ""}>عمودي</option></select></label>
      <label>ترتيب الظهور<select data-flashcard-page-setting="flashcardOrder" data-page-id="${escapeHTML(page.id)}"><option value="manual" ${page.flashcardOrder === "manual" ? "selected" : ""}>الترتيب اليدوي</option><option value="alphabetical" ${page.flashcardOrder === "alphabetical" ? "selected" : ""}>أبجديًا</option><option value="random" ${page.flashcardOrder === "random" ? "selected" : ""}>عشوائي</option></select></label>
      <span class="help-text">${cards.length} بطاقة · تنسيق الاستيراد: CSV بأعمدة front,back,group,example,definition,note أو مصفوفة JSON.</span>
    </div>
    <div class="editor-flashcard-list">${cards.map((card, index) => `<article class="editor-flashcard-item">
      ${card.image || card.imageUrl ? `<img src="${escapeHTML(card.image || card.imageUrl)}" alt="">` : `<div class="editor-flashcard-image-empty" aria-hidden="true">بدون صورة</div>`}
      <div><strong>${index + 1}. ${escapeHTML(card.text)}</strong><span>${escapeHTML(card.translation)}</span><small>${escapeHTML(card.group || "غير مصنفة")} · ${escapeHTML(card.imageName || (card.imageUrl ? "رابط صورة" : "دون صورة"))} · ${escapeHTML(card.audioName || (card.speechEnabled ? "نطق آلي" : "دون صوت"))}</small></div>
      <div class="card-actions">
        <button class="icon-button" data-action="move-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-direction="-1" aria-label="نقل البطاقة للأعلى" ${index === 0 || page.flashcardOrder !== "manual" ? "disabled" : ""}>↑</button>
        <button class="icon-button" data-action="move-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-direction="1" aria-label="نقل البطاقة للأسفل" ${index === cards.length - 1 || page.flashcardOrder !== "manual" ? "disabled" : ""}>↓</button>
        <button class="button small secondary" data-action="copy-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}">نسخ</button>
        <button class="button small secondary" data-action="edit-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}">تعديل</button>
        <button class="button small danger" data-action="delete-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}">حذف</button>
      </div>
    </article>`).join("") || `<p class="editor-media-empty">لم تتم إضافة بطاقات لهذه الصفحة بعد.</p>`}</div>
  </section>`;
}

function openLessonPageFlashcardForm(pageId, cardId = "") {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page) {
    notify("تعذر العثور على صفحة البطاقة.");
    return;
  }
  const currentCard = (page.flashcards || []).find((item) => item.id === cardId) || null;
  if (cardId && !currentCard) {
    notify("تعذر العثور على البطاقة المطلوبة.");
    return;
  }
  const editing = Boolean(currentCard);
  const currentImage = currentCard?.image || currentCard?.imageUrl || "";
  openModal(editing ? "تعديل البطاقة التفاعلية" : "إضافة بطاقة تفاعلية", `<form>
    <div class="form-grid">
      <div class="field full"><label>صورة البطاقة (اختياري)</label>
        <span class="help-text">اختر ملفًا أو أدخل رابط صورة؛ يمكن للطالب تكبيرها أثناء المراجعة.</span>
        <input name="image" type="file" accept="image/png,image/jpeg,image/gif,image/webp">
        <label class="field"><span>رابط الصورة</span><input name="imageUrl" type="url" maxlength="2048" value="${escapeHTML(currentCard?.imageUrl || "")}" placeholder="https://example.com/image.jpg"></label>
        ${currentImage ? `<img class="flashcard-form-preview" src="${escapeHTML(currentImage)}" alt="${escapeHTML(currentCard?.imageName || "صورة البطاقة")}"><label class="flashcard-option"><input name="removeImage" type="checkbox"><span>إزالة الصورة الحالية</span></label>` : ""}
        <small class="help-text">الملفات المقبولة PNG أو JPEG أو GIF أو WebP، بحد أقصى 1 ميغابايت.</small></div>
      <label class="field full"><span>الوجه الأمامي · الكلمة أو السؤال</span><input name="text" maxlength="300" value="${escapeHTML(currentCard?.text || "")}" required></label>
      <label class="field full"><span>الوجه الخلفي · الترجمة أو الإجابة</span><textarea name="translation" maxlength="500" required>${escapeHTML(currentCard?.translation || "")}</textarea></label>
      <label class="field"><span>مجموعة البطاقات</span><input name="group" maxlength="80" value="${escapeHTML(currentCard?.group || "")}" placeholder="مثل: مفردات الوحدة الأولى"></label>
      <label class="field"><span>مثال (اختياري)</span><textarea name="example" maxlength="1000">${escapeHTML(currentCard?.example || "")}</textarea></label>
      <label class="field full"><span>تعريف (اختياري)</span><textarea name="definition" maxlength="1500">${escapeHTML(currentCard?.definition || "")}</textarea></label>
      <label class="field full"><span>ملاحظة (اختياري)</span><textarea name="note" maxlength="1000">${escapeHTML(currentCard?.note || "")}</textarea></label>
      <div class="field full"><label>صوت نص البطاقة (اختياري)</label><input name="audio" type="file" accept="audio/*">
        ${currentCard?.audioName ? `<small class="help-text">الصوت الحالي: ${escapeHTML(currentCard.audioName)}</small>` : ""}
        <small class="help-text">يمكن استخدام الصوت المرفوع والنطق الآلي معًا. الحد الأقصى للملف 1.5 ميغابايت.</small>
        ${currentCard?.audio ? `<label class="flashcard-option"><input name="removeAudio" type="checkbox"><span>إزالة الصوت الحالي</span></label>` : ""}
        <label class="flashcard-option"><input name="speechEnabled" type="checkbox" ${currentCard?.speechEnabled ? "checked" : ""}><span>إتاحة النطق الآلي للكلمة</span></label></div>
    </div>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ البطاقة" : "إضافة البطاقة"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, async (formData) => {
    const imageFile = formData.get("image");
    const audioFile = formData.get("audio");
    let image = currentCard?.image || "";
    let imageUrl = currentCard?.imageUrl || "";
    let audio = currentCard?.audio || "";
    let audioName = currentCard?.audioName || "";
    const speechEnabled = formData.get("speechEnabled") === "on";
    const imageUrlValue = String(formData.get("imageUrl") || "").trim();
    try {
      if (imageFile?.size) {
        if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(imageFile.type)) {
          notify("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
          return;
        }
        if (imageFile.size > 1_000_000) {
          notify("الحد الأقصى لحجم صورة البطاقة 1 ميغابايت.");
          return;
        }
        image = await readSmallFile(imageFile, 1_000_000);
        imageUrl = "";
      } else if (formData.get("removeImage") === "on") {
        image = "";
        imageUrl = "";
      } else if (imageUrlValue) {
        imageUrl = safeWebUrl(imageUrlValue);
        if (!imageUrl) {
          notify("أدخل رابط صورة يبدأ بـ HTTP أو HTTPS.");
          return;
        }
        image = "";
      }
      if (audioFile?.size) {
        if (!/^audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4|m4a|x-m4a|flac)$/i.test(audioFile.type)) {
          notify("اختر ملفًا صوتيًا بصيغة MP3 أو WAV أو OGG أو WebM أو AAC أو FLAC.");
          return;
        }
        if (audioFile.size > 1_500_000) {
          notify("الحد الأقصى لحجم الصوت 1.5 ميغابايت.");
          return;
        }
        audio = await readSmallFile(audioFile, 1_500_000);
        audioName = audioFile.name;
      } else if (formData.get("removeAudio") === "on") {
        audio = "";
        audioName = "";
      }
    } catch (error) {
      notify(error.message);
      return;
    }
    const text = String(formData.get("text") || "").trim();
    const translation = String(formData.get("translation") || "").trim();
    if ((image && !isLessonImageDataUrl(image)) || (imageUrl && !safeWebUrl(imageUrl)) || (audio && !isLessonAudioDataUrl(audio))) {
      notify("تحقق من صيغة الصورة أو الصوت المرفق.");
      return;
    }
    if (!text || !translation) {
      notify("أدخل نص البطاقة وترجمته.");
      return;
    }
    const nextCard = {
      id: currentCard?.id || `${page.id}-flashcard-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      image,
      imageName: imageFile?.size ? imageFile.name : image ? currentCard?.imageName || "" : "",
      imageUrl,
      text,
      translation,
      audio,
      audioName: audio ? audioName : "",
      speechEnabled,
      group: String(formData.get("group") || "").trim().slice(0, 80),
      example: String(formData.get("example") || "").trim().slice(0, 1000),
      definition: String(formData.get("definition") || "").trim().slice(0, 1500),
      note: String(formData.get("note") || "").trim().slice(0, 1000),
    };
    const previousCards = [...(page.flashcards || [])];
    if (!Array.isArray(page.flashcards)) page.flashcards = [];
    if (editing) page.flashcards = page.flashcards.map((item) => item.id === currentCard.id ? nextCard : item);
    else page.flashcards.push(nextCard);
    if (!save()) {
      page.flashcards = previousCards;
      return;
    }
    closeModal();
    render();
    notify(editing ? "تم تحديث البطاقة التفاعلية." : "تمت إضافة البطاقة التفاعلية إلى الصفحة.");
  });
}

function deleteLessonPageFlashcard(pageId, cardId) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || state.role !== "teacher" || readerMode !== "edit") return;
  const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
  if (!page || !Array.isArray(page.flashcards)) return;
  const previousCards = [...page.flashcards];
  const card = page.flashcards.find((item) => item.id === cardId);
  if (!card || !window.confirm(`حذف بطاقة «${card.text}» من الصفحة؟`)) return;
  page.flashcards = page.flashcards.filter((item) => item.id !== cardId);
  if (!save()) {
    page.flashcards = previousCards;
    return;
  }
  render();
  notify("تم حذف البطاقة من الصفحة.");
}

function flashcardSessionKey(lessonId, pageId) {
  const userId = state.currentStudentId || state.cloudUser?.id || "local";
  return `${state.role}:${userId}:${lessonId}:${pageId}`;
}

function flashcardReviewKey(lessonId, pageId, cardId) {
  return `${flashcardSessionKey(lessonId, pageId)}:${cardId}`;
}

function flashcardMissedKey(lessonId, pageId) {
  return flashcardSessionKey(lessonId, pageId);
}

const lessonFlashcardSessions = new Map();

function getLessonFlashcardSession(lesson, page) {
  const key = flashcardSessionKey(lesson.id, page.id);
  let session = lessonFlashcardSessions.get(key);
  if (!session) {
    session = {
      group: "",
      mode: page.flashcardOrder === "random" ? "shuffle" : "all",
      index: 0,
      flipped: false,
      order: [],
      orderSetting: page.flashcardOrder,
      completed: false,
    };
    lessonFlashcardSessions.set(key, session);
  }
  if (session.orderSetting !== page.flashcardOrder) {
    session.orderSetting = page.flashcardOrder;
    session.order = [];
    session.index = 0;
    session.mode = page.flashcardOrder === "random" ? "shuffle" : "all";
    session.completed = false;
  }
  return session;
}

function shuffleLessonFlashcards(cards) {
  const shuffled = [...cards];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function getLessonFlashcardDeck(lesson, page, session) {
  const cards = (page.flashcards || []).filter((card) =>
    (!session.group || card.group === session.group)
    && (session.mode !== "missed"
      || (state.lessonReader.flashcardMissed[flashcardMissedKey(lesson.id, page.id)] || []).includes(card.id))
  );
  if (session.mode === "due") {
    return cards.filter((card) => {
      const dueAt = Date.parse(state.lessonReader.flashcardReviews[flashcardReviewKey(lesson.id, page.id, card.id)]?.dueAt || "");
      return !Number.isFinite(dueAt) || dueAt <= Date.now();
    });
  }
  if (session.mode === "shuffle") {
    const cardIds = new Set(cards.map((card) => card.id));
    session.order = session.order.filter((id) => cardIds.has(id));
    if (session.order.length !== cards.length) {
      const existing = new Set(session.order);
      session.order.push(...shuffleLessonFlashcards(cards.filter((card) => !existing.has(card.id))).map((card) => card.id));
    }
    const byId = new Map(cards.map((card) => [card.id, card]));
    return session.order.map((id) => byId.get(id)).filter(Boolean);
  }
  if (session.mode === "all" && page.flashcardOrder === "alphabetical") {
    return [...cards].sort((a, b) => a.text.localeCompare(b.text, "ar"));
  }
  return cards;
}

function renderInteractiveLessonFlashcards(page, lesson) {
  const cards = page.flashcards || [];
  if (!cards.length) return "";
  const groups = [...new Set(cards.map((card) => card.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
  const session = getLessonFlashcardSession(lesson, page);
  if (session.group && !groups.includes(session.group)) session.group = "";
  const deck = getLessonFlashcardDeck(lesson, page, session);
  session.index = Math.max(0, Math.min(session.index, Math.max(deck.length - 1, 0)));
  const card = session.completed ? null : deck[session.index];
  const groupCards = cards.filter((item) => !session.group || item.group === session.group);
  const missed = (state.lessonReader.flashcardMissed[flashcardMissedKey(lesson.id, page.id)] || [])
    .filter((id) => groupCards.some((item) => item.id === id));
  const dueCount = groupCards.filter((item) => {
    const dueAt = Date.parse(state.lessonReader.flashcardReviews[flashcardReviewKey(lesson.id, page.id, item.id)]?.dueAt || "");
    return !Number.isFinite(dueAt) || dueAt <= Date.now();
  }).length;
  const groupOptions = `<option value="" ${!session.group ? "selected" : ""}>كل المجموعات</option>${groups.map((group) => `<option value="${escapeHTML(group)}" ${session.group === group ? "selected" : ""}>${escapeHTML(group)}</option>`).join("")}`;
  const cardMarkup = card ? `<article class="page-flashcard ${session.flipped ? "is-flipped" : ""}" data-flip-direction="${page.flashcardDirection || "horizontal"}">
      <div class="page-flashcard-scene">
        <div class="page-flashcard-face page-flashcard-front" aria-hidden="${session.flipped}">
          ${card.image || card.imageUrl ? `<button type="button" class="page-flashcard-image-zoom" data-action="zoom-page-flashcard-image" data-image-src="${escapeHTML(card.image || card.imageUrl)}" data-image-alt="${escapeHTML(card.text)}" aria-label="تكبير صورة ${escapeHTML(card.text)}"><img src="${escapeHTML(card.image || card.imageUrl)}" alt="${escapeHTML(card.text)}" loading="lazy" decoding="async"></button>` : ""}
          <span>الوجه الأمامي${card.group ? ` · ${escapeHTML(card.group)}` : ""}</span>
          <p class="page-flashcard-word">${escapeHTML(card.text)}</p>
          ${card.audio || card.speechEnabled ? `<div class="page-flashcard-audio-actions">
            ${card.audio ? `<button type="button" class="button small secondary" data-action="play-page-flashcard-audio">استمع للصوت</button>` : ""}
            ${card.speechEnabled ? `<button type="button" class="button small secondary" data-action="speak-page-flashcard" data-flashcard-text="${escapeHTML(card.text)}">نطق الكلمة</button>` : ""}
          </div>${card.audio ? `<audio preload="none" src="${escapeHTML(card.audio)}" aria-label="صوت ${escapeHTML(card.text)}"></audio>` : ""}` : ""}
        </div>
        <div class="page-flashcard-face page-flashcard-back" aria-hidden="${!session.flipped}">
          <span>الوجه الخلفي</span><p>${escapeHTML(card.translation)}</p>
          ${card.definition ? `<div class="page-flashcard-detail"><strong>التعريف</strong><p>${escapeHTML(card.definition)}</p></div>` : ""}
          ${card.example ? `<div class="page-flashcard-detail"><strong>مثال</strong><p>${escapeHTML(card.example)}</p></div>` : ""}
          ${card.note ? `<div class="page-flashcard-detail page-flashcard-note"><strong>ملاحظة</strong><p>${escapeHTML(card.note)}</p></div>` : ""}
        </div>
      </div>
      <div class="page-flashcard-review-actions">
        <button type="button" class="button small secondary" data-action="flip-page-flashcard" aria-pressed="${session.flipped}">${session.flipped ? "عرض الوجه الأمامي" : "قلب البطاقة"}</button>
        <div class="page-flashcard-navigation">
          <button type="button" class="button small secondary" data-action="step-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-step="-1" ${session.index === 0 ? "disabled" : ""}>السابق</button>
          <span>${session.index + 1} / ${deck.length}</span>
          <button type="button" class="button small secondary" data-action="step-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-step="1" ${session.index >= deck.length - 1 ? "disabled" : ""}>التالي</button>
        </div>
        <div class="page-flashcard-ratings" role="group" aria-label="تقييم تذكر البطاقة">
          <button type="button" class="button small danger" data-action="rate-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-rating="again">لم أتذكر</button>
          <button type="button" class="button small secondary" data-action="rate-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-rating="hard">بصعوبة</button>
          <button type="button" class="button small secondary" data-action="rate-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-rating="good">تذكرتها</button>
          <button type="button" class="button small" data-action="rate-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}" data-rating="easy">سهلة</button>
        </div>
      </div>
    </article>` : session.completed
      ? `<div class="page-flashcard-empty"><p>أكملت هذه الجولة.</p><button type="button" class="button small secondary" data-action="restart-page-flashcards" data-page-id="${escapeHTML(page.id)}">إعادة الجولة</button></div>`
      : `<p class="page-flashcard-empty">${session.mode === "due" ? "لا توجد بطاقات مستحقة للمراجعة الآن." : session.mode === "missed" ? "لا توجد بطاقات أخطأت فيها في هذه المجموعة." : "لا توجد بطاقات في هذه المجموعة."}</p>`;
  const modeLabels = { all: "كل البطاقات", shuffle: "ترتيب عشوائي", due: "مراجعة المستحق", missed: "إعادة ما أخطأت فيه" };
  return `<section class="lesson-page-flashcards" aria-label="بطاقات تفاعلية" data-flashcard-lesson="${escapeHTML(lesson.id)}" data-flashcard-page="${escapeHTML(page.id)}">
    <div class="page-flashcards-heading"><div><h2>البطاقات التفاعلية</h2><p>${cards.length} بطاقة · ${dueCount} مستحقة للمراجعة · ${missed.length} تحتاج إلى إعادة</p></div>
      <label>المجموعة<select data-flashcard-group data-lesson-id="${escapeHTML(lesson.id)}" data-page-id="${escapeHTML(page.id)}">${groupOptions}</select></label>
    </div>
    <div class="page-flashcard-modes">
      <button type="button" class="button small secondary ${session.mode === "all" ? "active" : ""}" data-action="set-page-flashcard-mode" data-mode="all" data-page-id="${escapeHTML(page.id)}">الكل</button>
      <button type="button" class="button small secondary ${session.mode === "shuffle" ? "active" : ""}" data-action="set-page-flashcard-mode" data-mode="shuffle" data-page-id="${escapeHTML(page.id)}">عشوائي</button>
      <button type="button" class="button small secondary ${session.mode === "due" ? "active" : ""}" data-action="set-page-flashcard-mode" data-mode="due" data-page-id="${escapeHTML(page.id)}">مراجعة (${dueCount})</button>
      <button type="button" class="button small secondary ${session.mode === "missed" ? "active" : ""}" data-action="set-page-flashcard-mode" data-mode="missed" data-page-id="${escapeHTML(page.id)}">ما أخطأت فيه (${missed.length})</button>
      <span class="page-flashcard-mode-label">${modeLabels[session.mode] || modeLabels.all}</span>
    </div>
    ${cardMarkup}
  </section>`;
}

function updateLessonFlashcardGroup(select) {
  const lesson = state.lessons.find((item) => item.id === select.dataset.lessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === select.dataset.pageId);
  if (!lesson || !page) return;
  const session = getLessonFlashcardSession(lesson, page);
  session.group = select.value;
  session.mode = "all";
  if (page.flashcardOrder === "random") session.mode = "shuffle";
  session.order = [];
  session.index = 0;
  session.flipped = false;
  session.completed = false;
  render();
}

function updateLessonFlashcardPageSetting(select) {
  if (state.role !== "teacher" || readerMode !== "edit") return;
  const page = editorPage();
  if (!page || page.id !== select.dataset.pageId) return;
  const key = select.dataset.flashcardPageSetting;
  if (!["flashcardDirection", "flashcardOrder"].includes(key)) return;
  const previous = page[key];
  page[key] = select.value;
  if (!save()) {
    page[key] = previous;
    select.value = previous;
    return;
  }
  render();
}

function moveLessonPageFlashcard(pageId, cardId, direction) {
  if (state.role !== "teacher" || readerMode !== "edit") return;
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
  if (!page || page.flashcardOrder !== "manual") return;
  const index = page.flashcards.findIndex((card) => card.id === cardId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= page.flashcards.length) return;
  const previous = [...page.flashcards];
  [page.flashcards[index], page.flashcards[nextIndex]] = [page.flashcards[nextIndex], page.flashcards[index]];
  if (!save()) page.flashcards = previous;
  else render();
}

function duplicateLessonPageFlashcard(pageId, cardId) {
  if (state.role !== "teacher" || readerMode !== "edit") return;
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
  const index = page?.flashcards.findIndex((card) => card.id === cardId) ?? -1;
  if (!page || index < 0) return;
  const duplicate = { ...page.flashcards[index], id: `${page.id}-flashcard-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` };
  page.flashcards.splice(index + 1, 0, duplicate);
  if (!save()) page.flashcards.splice(index + 1, 1);
  else {
    render();
    notify("تم نسخ البطاقة.");
  }
}

function parseFlashcardCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const text = source.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted && character === '"' && text[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("ملف CSV يحتوي على علامة اقتباس غير مكتملة.");
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (!rows.length) throw new Error("لم يتم العثور على بطاقات في الملف.");
  const aliases = {
    text: ["text", "front", "word", "الكلمة", "الوجه الأمامي"],
    translation: ["translation", "back", "answer", "الترجمة", "الإجابة", "الوجه الخلفي"],
    group: ["group", "المجموعة"],
    example: ["example", "المثال"],
    definition: ["definition", "التعريف"],
    note: ["note", "ملاحظة"],
  };
  const header = rows[0].map((cell) => cell.trim().toLocaleLowerCase());
  const hasHeader = header.some((cell) => Object.values(aliases).some((names) => names.includes(cell)));
  const indexes = {};
  if (hasHeader) {
    Object.entries(aliases).forEach(([key, names]) => {
      indexes[key] = header.findIndex((cell) => names.includes(cell));
    });
  } else {
    indexes.text = 0;
    indexes.translation = 1;
    indexes.group = 2;
    indexes.example = 3;
    indexes.definition = 4;
    indexes.note = 5;
  }
  const dataRows = hasHeader ? rows.slice(1) : rows;
  return dataRows.map((cells, rowIndex) => Object.fromEntries(
    Object.keys(aliases).map((key) => [key, indexes[key] >= 0 ? (cells[indexes[key]] || "").trim() : ""]),
  )).filter((item) => item.text || item.translation);
}

async function importLessonPageFlashcards(file, pageId) {
  if (!file) return;
  if (state.role !== "teacher" || readerMode !== "edit") return;
  if (file.size > 2_000_000) {
    notify("الحد الأقصى لحجم ملف استيراد البطاقات 2 ميغابايت.");
    return;
  }
  try {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
    if (!page) throw new Error("تعذر العثور على صفحة البطاقات.");
    const content = await file.text();
    let imported;
    if (/\.json$/i.test(file.name) || file.type === "application/json") {
      const parsed = JSON.parse(content);
      imported = Array.isArray(parsed) ? parsed : parsed.cards;
      if (!Array.isArray(imported)) throw new Error("يجب أن يحتوي ملف JSON على مصفوفة بطاقات أو خاصية cards.");
    } else {
      imported = parseFlashcardCsv(content);
    }
    const newCards = imported.map((item, index) => {
      if (!item || typeof item !== "object") throw new Error(`البطاقة رقم ${index + 1} غير صالحة.`);
      const text = String(item.text || item.front || item.word || "").trim();
      const translation = String(item.translation || item.back || item.answer || "").trim();
      if (!text || !translation) throw new Error(`أكمل الوجهين الأمامي والخلفي في البطاقة رقم ${index + 1}.`);
      const image = String(item.image || "");
      const imageUrl = String(item.imageUrl || "");
      const audio = String(item.audio || "");
      if ((image && !isLessonImageDataUrl(image))
        || (imageUrl && !safeWebUrl(imageUrl))
        || (audio && !isLessonAudioDataUrl(audio))) {
        throw new Error(`تحقق من رابط أو صيغة الوسائط في البطاقة رقم ${index + 1}.`);
      }
      return {
        id: `${page.id}-flashcard-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        text: text.slice(0, 300),
        translation: translation.slice(0, 500),
        group: String(item.group || "").trim().slice(0, 80),
        example: String(item.example || "").slice(0, 1000),
        definition: String(item.definition || "").slice(0, 1500),
        note: String(item.note || "").slice(0, 1000),
        image,
        imageName: "",
        imageUrl: safeWebUrl(imageUrl),
        audio,
        audioName: "",
        speechEnabled: item.speechEnabled === true,
      };
    });
    if (!newCards.length) throw new Error("لم يتم العثور على بطاقات صالحة للاستيراد.");
    const previous = [...page.flashcards];
    page.flashcards.push(...newCards);
    if (!save()) {
      page.flashcards = previous;
      return;
    }
    render();
    notify(`تم استيراد ${newCards.length} بطاقة.`);
  } catch (error) {
    notify(error.message || "تعذر استيراد البطاقات.");
  }
}

function setLessonFlashcardMode(target) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
  if (!lesson || !page) return;
  const session = getLessonFlashcardSession(lesson, page);
  session.mode = ["all", "shuffle", "due", "missed"].includes(target.dataset.mode) ? target.dataset.mode : "all";
  session.index = 0;
  session.flipped = false;
  session.order = [];
  session.completed = false;
  if (session.mode === "shuffle") session.order = shuffleLessonFlashcards(page.flashcards).map((card) => card.id);
  render();
}

function stepLessonFlashcard(target) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
  if (!lesson || !page) return;
  const session = getLessonFlashcardSession(lesson, page);
  const deck = getLessonFlashcardDeck(lesson, page, session);
  session.index = Math.max(0, Math.min(deck.length - 1, session.index + Number(target.dataset.step || 0)));
  session.flipped = false;
  session.completed = false;
  render();
}

function rateLessonFlashcard(target) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
  const card = page?.flashcards.find((item) => item.id === target.dataset.cardId);
  const rating = target.dataset.rating;
  if (!lesson || !page || !card || !["again", "hard", "good", "easy"].includes(rating)) return;
  const key = flashcardReviewKey(lesson.id, page.id, card.id);
  const missedKey = flashcardMissedKey(lesson.id, page.id);
  const previousReview = state.lessonReader.flashcardReviews[key];
  const previousMissed = [...(state.lessonReader.flashcardMissed[missedKey] || [])];
  const previousMissedExists = Object.prototype.hasOwnProperty.call(state.lessonReader.flashcardMissed, missedKey);
  const review = previousReview ? { ...previousReview } : { repetitions: 0, intervalDays: 0, easeFactor: 2.5 };
  review.repetitions = Math.max(0, Math.floor(Number(review.repetitions) || 0));
  review.intervalDays = Math.min(3650, Math.max(0, Number(review.intervalDays) || 0));
  review.easeFactor = Math.min(3.5, Math.max(1.3, Number(review.easeFactor) || 2.5));
  const now = Date.now();
  if (rating === "again") {
    review.repetitions = 0;
    review.intervalDays = 0;
    review.easeFactor = Math.max(1.3, review.easeFactor - 0.2);
    review.dueAt = new Date(now + 10 * 60 * 1000).toISOString();
    state.lessonReader.flashcardMissed[missedKey] = [...new Set([...previousMissed, card.id])];
  } else {
    if (rating === "hard") {
      review.intervalDays = Math.max(1, (review.intervalDays || 1) * 1.2);
      review.easeFactor = Math.max(1.3, review.easeFactor - 0.15);
      review.repetitions += 1;
    } else if (rating === "easy") {
      review.intervalDays = Math.max(4, (review.intervalDays || 1) * review.easeFactor * 1.3);
      review.easeFactor = Math.min(3.5, review.easeFactor + 0.15);
      review.repetitions += 1;
    } else {
      review.intervalDays = review.repetitions === 0 ? 1 : review.repetitions === 1 ? 6 : Math.max(1, review.intervalDays * review.easeFactor);
      review.repetitions += 1;
    }
    state.lessonReader.flashcardMissed[missedKey] = previousMissed.filter((id) => id !== card.id);
  }
  review.lastReviewedAt = new Date(now).toISOString();
  if (rating !== "again") review.intervalDays = Math.min(3650, Math.max(1, review.intervalDays));
  review.dueAt = rating === "again"
    ? review.dueAt
    : new Date(now + Math.round(review.intervalDays * 24 * 60 * 60 * 1000)).toISOString();
  state.lessonReader.flashcardReviews[key] = review;
  if (!save()) {
    if (previousReview) state.lessonReader.flashcardReviews[key] = previousReview;
    else delete state.lessonReader.flashcardReviews[key];
    if (previousMissedExists) state.lessonReader.flashcardMissed[missedKey] = previousMissed;
    else delete state.lessonReader.flashcardMissed[missedKey];
    return;
  }
  const session = getLessonFlashcardSession(lesson, page);
  if (session.mode === "all" || session.mode === "shuffle") {
    session.index += 1;
    const remaining = getLessonFlashcardDeck(lesson, page, session);
    if (session.index >= remaining.length) session.completed = true;
  }
  session.flipped = false;
  render();
}

function zoomLessonFlashcardImage(target) {
  const src = String(target.dataset.imageSrc || "");
  const alt = String(target.dataset.imageAlt || "صورة البطاقة");
  if (!isLessonImageDataUrl(src) && !safeWebUrl(src)) {
    notify("تعذر تكبير الصورة.");
    return;
  }
  openModal("صورة البطاقة", `<div class="flashcard-image-lightbox"><img src="${escapeHTML(src)}" alt="${escapeHTML(alt)}"><button type="button" class="button ghost" data-action="close-modal">إغلاق</button></div>`);
}

function speakPageFlashcardText(text) {
  const spokenText = String(text || "").trim();
  if (!spokenText) return;
  if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") {
    notify("النطق الآلي غير مدعوم في هذا المتصفح.");
    return;
  }
  const utterance = new window.SpeechSynthesisUtterance(spokenText);
  utterance.lang = /[\u0600-\u06ff]/i.test(spokenText) ? "ar-SA" : "en-US";
  utterance.onerror = (event) => {
    console.error("تعذر نطق نص البطاقة:", event.error);
    notify("تعذر تشغيل النطق الآلي لنص البطاقة.");
  };
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    console.error("تعذر بدء النطق الآلي لنص البطاقة:", error);
    notify("تعذر تشغيل النطق الآلي لنص البطاقة.");
  }
}
