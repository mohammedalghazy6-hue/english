let lessonImageManagerLessonId = "";

function isLessonFontEnabled(fontName) {
  return state.lessonFonts?.[fontName] !== false;
}

function enabledLessonFonts(currentFont = "") {
  return LESSON_EDITOR_FONTS.filter((font) => isLessonFontEnabled(font.value) || font.value === currentFont);
}

function lessonFontOptionsMarkup(currentFont = "") {
  return enabledLessonFonts(currentFont).map((font) => {
    const enabled = isLessonFontEnabled(font.value);
    return `<option value="${escapeHTML(font.value)}" ${currentFont === font.value ? "selected" : ""} ${enabled ? "" : "disabled"}>${escapeHTML(font.label)}${enabled ? "" : " (غير نشط)"}</option>`;
  }).join("");
}

function lessonFontUsageCount(fontName) {
  let count = 0;
  state.lessons.forEach((lesson) => {
    if (lesson.book?.cover?.fontFamily === fontName) count += 1;
    (Array.isArray(lesson.pages) ? lesson.pages : []).forEach((page) => {
      if (page.layout?.fontFamily === fontName) count += 1;
      if (typeof page.html === "string" && page.html.includes(fontName)) count += 1;
    });
  });
  state.bookTemplates.forEach((template) => {
    if (template.cover?.fontFamily === fontName) count += 1;
  });
  BOOK_TEMPLATE_PRESETS.forEach((preset) => {
    if ((state.bookPresetFonts?.[preset.id] || preset.fontFamily) === fontName) count += 1;
  });
  return count;
}

function renderLessonFontManager() {
  const fontRows = LESSON_EDITOR_FONTS.map((font) => {
    const enabled = isLessonFontEnabled(font.value);
    const protectedFont = font.value === "Noto Naskh Arabic";
    return `<label class="font-manager-row">
      <input type="checkbox" data-lesson-font-enabled="${escapeHTML(font.value)}" ${enabled ? "checked" : ""} ${protectedFont ? "disabled" : ""}>
      <span class="font-manager-name"><strong>${escapeHTML(font.label)}</strong><small>${escapeHTML(font.value)}</small></span>
      <span class="font-manager-count">${lessonFontUsageCount(font.value)} استخدام</span>
    </label>`;
  }).join("");
  const presetRows = BOOK_TEMPLATE_PRESETS.map((preset) => {
    const current = state.bookPresetFonts?.[preset.id] || preset.fontFamily;
    return `<label class="font-template-row"><span>${escapeHTML(preset.title)}</span><select data-font-binding="preset" data-template-id="${escapeHTML(preset.id)}">${lessonFontOptionsMarkup(current)}</select></label>`;
  }).join("");
  const savedRows = state.bookTemplates.map((template) => {
    const current = template.cover?.fontFamily || LESSON_EDITOR_FONTS[0].value;
    return `<label class="font-template-row"><span>${escapeHTML(template.name)}</span><select data-font-binding="saved" data-template-id="${escapeHTML(template.id)}">${lessonFontOptionsMarkup(current)}</select></label>`;
  }).join("");
  return `<section class="lesson-font-manager">
    <h3>الخطوط المتاحة للاختيار</h3>
    <p class="help-text">تُستخدم الخطوط المثبتة على الجهاز فقط؛ تعطيل خط يمنع اختياره لاحقًا ولا يغيّر المحتوى أو القوالب التي تستخدمه حاليًا.</p>
    <div class="font-manager-list">${fontRows}</div>
    <h3>ربط القوالب بالخطوط</h3>
    <div class="font-template-list">${presetRows}${savedRows || `<p class="help-text">تظهر القوالب المخصصة هنا بعد حفظها من بناء الدرس.</p>`}</div>
    <p class="editor-save-state font-manager-status" aria-live="polite">يُحفظ الاختيار محليًا على هذا الجهاز.</p>
  </section>`;
}

function renderLessonFontManagerModal() {
  openModal("إدارة الخطوط", renderLessonFontManager());
  $(".modal")?.classList.add("asset-manager-modal");
}

function openLessonFontManager() {
  renderLessonFontManagerModal();
}

function updateLessonFontEnabled(input) {
  const fontName = input.dataset.lessonFontEnabled;
  if (!LESSON_EDITOR_FONTS.some((font) => font.value === fontName)) return;
  if (fontName === "Noto Naskh Arabic" && !input.checked) {
    input.checked = true;
    notify("يجب إبقاء الخط الافتراضي متاحًا.");
    return;
  }
  const previous = isLessonFontEnabled(fontName);
  state.lessonFonts[fontName] = input.checked;
  if (!save()) {
    state.lessonFonts[fontName] = previous;
    renderLessonFontManagerModal();
    return;
  }
  renderLessonFontManagerModal();
  notify(input.checked ? "تم تفعيل الخط للاستخدام." : "تم تعطيل الخط للاختيارات الجديدة.");
}

function updateLessonFontBinding(input) {
  const fontName = input.value;
  if (!LESSON_EDITOR_FONTS.some((font) => font.value === fontName) || !isLessonFontEnabled(fontName)) {
    notify("اختر خطًا مفعّلًا.");
    return;
  }
  const id = input.dataset.templateId;
  let previous;
  let template;
  let templateHadCover = false;
  let templateHadFont = false;
  if (input.dataset.fontBinding === "preset") {
    if (!BOOK_TEMPLATE_PRESETS.some((preset) => preset.id === id)) return;
    if (!state.bookPresetFonts || typeof state.bookPresetFonts !== "object") state.bookPresetFonts = {};
    previous = state.bookPresetFonts[id];
    state.bookPresetFonts[id] = fontName;
  } else if (input.dataset.fontBinding === "saved") {
    template = state.bookTemplates.find((item) => item.id === id);
    if (!template) return;
    templateHadCover = Boolean(template.cover && typeof template.cover === "object");
    templateHadFont = templateHadCover && Object.prototype.hasOwnProperty.call(template.cover, "fontFamily");
    if (!template.cover || typeof template.cover !== "object") template.cover = {};
    previous = template.cover.fontFamily;
    template.cover.fontFamily = fontName;
  } else return;
  if (!save()) {
    if (template && templateHadCover && templateHadFont) template.cover.fontFamily = previous;
    else if (template && templateHadCover) delete template.cover.fontFamily;
    else if (template) delete template.cover;
    else if (previous === undefined) delete state.bookPresetFonts[id];
    else state.bookPresetFonts[id] = previous;
    renderLessonFontManagerModal();
    return;
  }
  renderLessonFontManagerModal();
  notify("تم تحديث ربط القالب بالخط.");
}

function lessonImageSizeLabel(source) {
  const comma = String(source || "").indexOf(",");
  const dataLength = comma >= 0 ? source.length - comma - 1 : 0;
  const bytes = Math.round(dataLength * 0.75);
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} ميغابايت` : `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
}

function getLessonImageAssets(lesson) {
  const assets = [];
  const pages = getLessonPages(lesson);
  const cover = lesson.book?.cover;
  if (isLessonImageDataUrl(cover?.frontImage)) {
    assets.push({ kind: "cover", side: "frontImage", source: cover.frontImage, title: "الغلاف الأمامي", location: "الغلاف" });
  }
  if (isLessonImageDataUrl(cover?.backImage)) {
    assets.push({ kind: "cover", side: "backImage", source: cover.backImage, title: "الغلاف الخلفي", location: "الغلاف" });
  }
  pages.forEach((page, pageIndex) => {
    page.media.forEach((item, mediaIndex) => {
      if (item.type === "image" && isLessonImageDataUrl(item.src)) {
        assets.push({
          kind: "media", pageId: page.id, pageIndex, mediaIndex, mediaId: item.id,
          source: item.src, alt: item.alt || "", title: item.alt || "صورة مضافة", location: page.title || `صفحة ${pageIndex + 1}`,
        });
      }
    });
    const parsed = new DOMParser().parseFromString(page.html || "", "text/html");
    let imageIndex = 0;
    [...parsed.body.querySelectorAll("img")].forEach((image) => {
      if (!isLessonImageDataUrl(image.getAttribute("src"))) return;
      assets.push({
        kind: "rich", pageId: page.id, pageIndex, imageIndex,
        source: image.getAttribute("src"), alt: image.getAttribute("alt") || "",
        title: image.getAttribute("alt") || "صورة داخل المحتوى", location: page.title || `صفحة ${pageIndex + 1}`,
      });
      imageIndex += 1;
    });
  });
  return assets;
}

function imageAssetData(asset) {
  return `data-image-kind="${asset.kind}" ${asset.pageId ? `data-page-id="${escapeHTML(asset.pageId)}"` : ""} ${asset.mediaId ? `data-media-id="${escapeHTML(asset.mediaId)}"` : ""} ${Number.isInteger(asset.imageIndex) ? `data-image-index="${asset.imageIndex}"` : ""} ${asset.side ? `data-cover-side="${asset.side}"` : ""}`;
}

function renderLessonImageManager(lesson) {
  const pages = getLessonPages(lesson);
  const assets = getLessonImageAssets(lesson);
  const rows = assets.map((asset) => `
    <article class="lesson-asset-item">
      <img src="${escapeHTML(asset.source)}" alt="${escapeHTML(asset.alt || asset.title)}" loading="lazy" decoding="async">
      <div class="lesson-asset-info">
        <strong>${escapeHTML(asset.title)}</strong><small>${escapeHTML(asset.location)} · ${lessonImageSizeLabel(asset.source)}</small>
        ${asset.kind !== "cover" ? `<label class="lesson-asset-alt"><span>الوصف البديل</span><input type="text" maxlength="160" value="${escapeHTML(asset.alt)}" data-image-alt ${imageAssetData(asset)}></label>` : ""}
      </div>
      <div class="lesson-asset-actions">
        ${asset.kind === "media" ? `<button class="icon-button" data-action="move-managed-image" data-page-id="${escapeHTML(asset.pageId)}" data-media-index="${asset.mediaIndex}" data-direction="-1" aria-label="تحريك الصورة للأعلى" ${asset.mediaIndex === 0 ? "disabled" : ""}>↑</button><button class="icon-button" data-action="move-managed-image" data-page-id="${escapeHTML(asset.pageId)}" data-media-index="${asset.mediaIndex}" data-direction="1" aria-label="تحريك الصورة للأسفل" ${asset.mediaIndex === pages[asset.pageIndex].media.length - 1 ? "disabled" : ""}>↓</button>` : ""}
        <label class="button small secondary">استبدال<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-replace-lesson-image ${imageAssetData(asset)} hidden></label>
        <button class="button small secondary" data-action="compress-managed-image" ${imageAssetData(asset)}>ضغط</button>
        <button class="button small danger" data-action="delete-managed-image" ${imageAssetData(asset)}>حذف</button>
      </div>
    </article>`).join("");
  return `<div class="lesson-image-manager">
    <div class="lesson-image-manager-add">
      <label class="field"><span>إضافة إلى الصفحة</span><select id="lesson-image-add-page">${pages.map((page, index) => `<option value="${escapeHTML(page.id)}">${escapeHTML(page.title || `صفحة ${index + 1}`)}</option>`).join("")}</select></label>
      <label class="button">＋ إضافة صورة<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-add-lesson-image hidden></label>
    </div>
    <p class="help-text">يمكن إضافة صور كبيرة؛ ستُضغط تلقائيًا بصيغة WebP لتناسب الحفظ المحلي. لا يُحوّل GIF إلى صورة ثابتة حفاظًا على الحركة، لذا استخدم ملفًا أصغر من 700 كيلوبايت أو صيغة أخرى. الصور المضمّنة في نص الصفحة يمكن استبدالها أو حذفها هنا، ويُرتّب محرر الصفحة صور الوسائط بأزرار الأعلى والأسفل.</p>
    <div class="lesson-asset-list">${rows || `<p class="empty-state">لا توجد صور في هذا الدرس. أضف صورة أو أدرجها من محرر الصفحة.</p>`}</div>
    <p class="editor-save-state lesson-image-manager-status" aria-live="polite">تُحفظ تغييرات الصور محليًا.</p>
  </div>`;
}

function renderLessonImageManagerModal() {
  const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
  if (!lesson) {
    closeModal();
    notify("تعذر العثور على الدرس.");
    return;
  }
  openModal(`إدارة صور: ${lesson.name}`, renderLessonImageManager(lesson));
  $(".modal")?.classList.add("asset-manager-modal");
}

function openLessonImageManager(lessonId) {
  if (state.role !== "teacher") return;
  if (!state.lessons.some((item) => item.id === lessonId)) {
    notify("تعذر العثور على الدرس.");
    return;
  }
  lessonImageManagerLessonId = lessonId;
  renderLessonImageManagerModal();
}

function findLessonImageAsset(lesson, data) {
  const imageIndex = data.imageIndex === undefined || data.imageIndex === "" ? -1 : Number(data.imageIndex);
  const assets = getLessonImageAssets(lesson);
  return assets.find((asset) => asset.kind === data.imageKind
    && (asset.pageId || "") === (data.pageId || "")
    && (asset.mediaId || "") === (data.mediaId || "")
    && (Number.isInteger(asset.imageIndex) ? asset.imageIndex : -1) === imageIndex
    && (asset.side || "") === (data.coverSide || ""));
}

function mutateLessonImageData(lesson, mutation) {
  const index = state.lessons.findIndex((item) => item.id === lesson.id);
  if (index < 0) return false;
  let snapshot;
  try {
    snapshot = JSON.parse(JSON.stringify(lesson));
  } catch (error) {
    console.error("تعذر حفظ نسخة احتياطية قبل تعديل الصور:", error);
    notify("تعذر تعديل الصور بأمان.");
    return false;
  }
  if (!mutation()) return false;
  if (save()) return true;
  state.lessons[index] = snapshot;
  return false;
}

function setLessonImageAsset(lesson, data, source, alt) {
  const asset = findLessonImageAsset(lesson, data);
  if (!asset) return false;
  if (asset.kind === "cover") {
    ensureLessonBook(lesson).cover[asset.side] = source;
    return true;
  }
  const page = getLessonPages(lesson).find((item) => item.id === asset.pageId);
  if (!page) return false;
  if (asset.kind === "media") {
    const item = page.media.find((media) => media.id === asset.mediaId && media.type === "image");
    if (!item) return false;
    item.src = source;
    if (typeof alt === "string") item.alt = alt;
    return true;
  }
  const parsed = new DOMParser().parseFromString(page.html || "", "text/html");
  const images = [...parsed.body.querySelectorAll("img")].filter((image) => isLessonImageDataUrl(image.getAttribute("src")));
  const image = images[asset.imageIndex];
  if (!image) return false;
  image.setAttribute("src", source);
  if (typeof alt === "string") image.setAttribute("alt", alt);
  page.html = sanitizeLessonEditorHtml(parsed.body.innerHTML);
  page.richContent = true;
  return true;
}

function deleteLessonImageAsset(lesson, data) {
  const asset = findLessonImageAsset(lesson, data);
  if (!asset) return false;
  if (asset.kind === "cover") {
    ensureLessonBook(lesson).cover[asset.side] = "";
    return true;
  }
  const page = getLessonPages(lesson).find((item) => item.id === asset.pageId);
  if (!page) return false;
  if (asset.kind === "media") {
    const index = page.media.findIndex((media) => media.id === asset.mediaId && media.type === "image");
    if (index < 0) return false;
    page.media.splice(index, 1);
    return true;
  }
  const parsed = new DOMParser().parseFromString(page.html || "", "text/html");
  const images = [...parsed.body.querySelectorAll("img")].filter((image) => isLessonImageDataUrl(image.getAttribute("src")));
  const image = images[asset.imageIndex];
  if (!image) return false;
  image.remove();
  page.html = sanitizeLessonEditorHtml(parsed.body.innerHTML);
  return true;
}

function updateLessonImageAlt(input) {
  const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
  if (!lesson) return;
  const source = findLessonImageAsset(lesson, input.dataset)?.source;
  if (!source) return;
  const saved = mutateLessonImageData(lesson, () => setLessonImageAsset(lesson, input.dataset, source, input.value));
  if (!saved) {
    renderLessonImageManagerModal();
    return;
  }
  const status = $(".lesson-image-manager-status");
  if (status) status.textContent = "تم حفظ الوصف البديل.";
}

function moveLessonManagedImage(pageId, mediaIndex, direction) {
  const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
  const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
  const nextIndex = mediaIndex + direction;
  if (!page || mediaIndex < 0 || nextIndex < 0 || nextIndex >= page.media.length) return;
  if (mutateLessonImageData(lesson, () => {
    const currentPage = getLessonPages(lesson).find((item) => item.id === pageId);
    if (!currentPage || mediaIndex >= currentPage.media.length || nextIndex >= currentPage.media.length) return false;
    [currentPage.media[mediaIndex], currentPage.media[nextIndex]] = [currentPage.media[nextIndex], currentPage.media[mediaIndex]];
    return true;
  })) renderLessonImageManagerModal();
}

function imageFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("تعذر قراءة الصورة."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("تعذر فتح الصورة."));
    image.src = source;
  });
}

function canvasBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("تعذر ضغط الصورة في هذا المتصفح.")), "image/webp", quality);
  });
}

async function compressLessonImageSource(source) {
  if (/^data:image\/gif/i.test(source)) throw new Error("لا يمكن ضغط GIF بهذه الأداة دون فقد الحركة؛ احتفظ به كما هو أو استبدله بصيغة أخرى.");
  const image = await loadImageElement(source);
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
    throw new Error("أبعاد الصورة كبيرة جدًا لمعالجتها محليًا.");
  }
  const canvas = document.createElement("canvas");
  const maxDimension = 1800;
  let scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  let blob = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("تعذر إنشاء مساحة لضغط الصورة.");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const quality = Math.max(0.48, 0.84 - attempt * 0.08);
    blob = await canvasBlob(canvas, quality);
    if (blob.size <= 700_000) break;
    scale *= 0.78;
  }
  if (!blob || blob.size > 700_000) throw new Error("تعذر ضغط الصورة إلى حجم مناسب للحفظ.");
  return imageFileAsDataUrl(blob);
}

async function prepareLessonImage(file) {
  if (!file) return "";
  if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type)) throw new Error("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
  if (file.size > 12_000_000) throw new Error("الحد الأقصى لحجم الصورة قبل الضغط 12 ميغابايت.");
  if (file.type === "image/gif" && file.size > 700_000) throw new Error("حفاظًا على حركة GIF، اختر ملفًا أصغر من 700 كيلوبايت أو استخدم PNG أو JPEG أو WebP.");
  if (file.size <= 700_000) return imageFileAsDataUrl(file);
  const objectUrl = URL.createObjectURL(file);
  try {
    return await compressLessonImageSource(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function addLessonManagedImage(file, pageId) {
  if (!file) return;
  try {
    const source = await prepareLessonImage(file);
    const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
    const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
    if (!page || !isLessonImageDataUrl(source)) throw new Error("تعذر إضافة الصورة إلى الصفحة المحددة.");
    if (!mutateLessonImageData(lesson, () => {
      const currentPage = getLessonPages(lesson).find((item) => item.id === pageId);
      if (!currentPage) return false;
      currentPage.media.push({ id: createLessonMediaId(currentPage, "image"), type: "image", src: source, alt: file.name.slice(0, 160) });
      return true;
    })) return;
    renderLessonImageManagerModal();
    notify("تمت إضافة الصورة.");
  } catch (error) {
    notify(error.message);
  }
}

async function replaceLessonManagedImage(file, data) {
  if (!file) return;
  try {
    const source = await prepareLessonImage(file);
    const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
    if (!lesson) throw new Error("تعذر استبدال الصورة.");
    if (!mutateLessonImageData(lesson, () => setLessonImageAsset(lesson, data, source, file.name.slice(0, 160)))) throw new Error("تعذر استبدال الصورة وحفظها.");
    renderLessonImageManagerModal();
    notify("تم استبدال الصورة وحفظها.");
  } catch (error) {
    notify(error.message);
  }
}

async function compressLessonManagedImage(data) {
  const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
  const asset = lesson && findLessonImageAsset(lesson, data);
  if (!lesson || !asset) return;
  try {
    const source = await compressLessonImageSource(asset.source);
    if (source.length >= asset.source.length) {
      notify("الصورة مضغوطة بالفعل؛ لم يتغير حجمها.");
      return;
    }
    if (!mutateLessonImageData(lesson, () => setLessonImageAsset(lesson, data, source, asset.alt))) return;
    renderLessonImageManagerModal();
    notify("تم ضغط الصورة وحفظها بصيغة مناسبة.");
  } catch (error) {
    notify(error.message);
  }
}

function deleteLessonManagedImage(data) {
  const lesson = state.lessons.find((item) => item.id === lessonImageManagerLessonId);
  const asset = lesson && findLessonImageAsset(lesson, data);
  if (!lesson || !asset || !window.confirm(`حذف «${asset.title}» من ${asset.location}؟`)) return;
  if (!mutateLessonImageData(lesson, () => deleteLessonImageAsset(lesson, data))) return;
  renderLessonImageManagerModal();
  notify("تم حذف الصورة.");
}
