function renderEditorFlashcards(page, pageIndex) {
  const cards = page.flashcards || [];
  return `<section class="editor-flashcards">
    <div class="editor-flashcards-heading"><div><h3>البطاقات التفاعلية</h3><p>أضف نصًا وترجمة، واختر صورة من ملف أو رابطًا، ثم أرفق صوتًا أو فعّل النطق الآلي اختياريًا.</p></div>
      <button class="button small" data-action="add-page-flashcard" data-page-id="${escapeHTML(page.id)}">＋ إضافة بطاقة</button>
    </div>
    <div class="editor-flashcard-list">${cards.map((card, index) => `<article class="editor-flashcard-item">
      ${card.image || card.imageUrl ? `<img src="${escapeHTML(card.image || card.imageUrl)}" alt="">` : `<div class="editor-flashcard-image-empty" aria-hidden="true">بدون صورة</div>`}
      <div><strong>${index + 1}. ${escapeHTML(card.text)}</strong><span>${escapeHTML(card.translation)}</span><small>${escapeHTML(card.imageName || (card.imageUrl ? "رابط صورة" : "دون صورة"))} · ${escapeHTML(card.audioName || (card.speechEnabled ? "نطق آلي" : "دون صوت"))}</small></div>
      <div class="card-actions"><button class="button small secondary" data-action="edit-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}">تعديل</button>
        <button class="button small danger" data-action="delete-page-flashcard" data-page-id="${escapeHTML(page.id)}" data-card-id="${escapeHTML(card.id)}">حذف</button></div>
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
        <span class="help-text">اختر ملفًا أو أدخل رابط صورة.</span>
        <input name="image" type="file" accept="image/png,image/jpeg,image/gif,image/webp">
        <label class="field"><span>رابط الصورة</span><input name="imageUrl" type="url" maxlength="2048" value="${escapeHTML(currentCard?.imageUrl || "")}" placeholder="https://example.com/image.jpg"></label>
        ${currentImage ? `<img class="flashcard-form-preview" src="${escapeHTML(currentImage)}" alt="${escapeHTML(currentCard?.imageName || "صورة البطاقة")}"><label class="flashcard-option"><input name="removeImage" type="checkbox"><span>إزالة الصورة الحالية</span></label>` : ""}
        <small class="help-text">الملفات المقبولة PNG أو JPEG أو GIF أو WebP، بحد أقصى 1 ميغابايت.</small></div>
      <label class="field full"><span>نص البطاقة</span><input name="text" maxlength="300" value="${escapeHTML(currentCard?.text || "")}" required></label>
      <label class="field full"><span>ترجمة نص البطاقة</span><textarea name="translation" maxlength="500" required>${escapeHTML(currentCard?.translation || "")}</textarea></label>
      <div class="field full"><label>صوت نص البطاقة (اختياري)</label><input name="audio" type="file" accept="audio/*">
        ${currentCard?.audioName ? `<small class="help-text">الصوت الحالي: ${escapeHTML(currentCard.audioName)}</small>` : ""}
        <small class="help-text">اختر ملفًا صوتيًا، أو فعّل النطق الآلي بدلًا منه. الحد الأقصى للملف 1.5 ميغابايت.</small>
        <label class="flashcard-option"><input name="speechEnabled" type="checkbox" ${currentCard?.speechEnabled ? "checked" : ""}><span>تفعيل النطق الآلي لنص البطاقة</span></label></div>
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
      if (speechEnabled) {
        audio = "";
        audioName = "";
      } else if (audioFile?.size) {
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
      audioName: speechEnabled || !audio ? "" : audioName,
      speechEnabled,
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
  const speechCheckbox = $(".modal [name=speechEnabled]");
  const audioInput = $(".modal [name=audio]");
  const updateAudioChoice = () => {
    audioInput.disabled = speechCheckbox.checked;
    if (speechCheckbox.checked) audioInput.value = "";
  };
  speechCheckbox.addEventListener("change", updateAudioChoice);
  audioInput.addEventListener("change", () => {
    if (audioInput.files?.length) speechCheckbox.checked = false;
    updateAudioChoice();
  });
  updateAudioChoice();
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
