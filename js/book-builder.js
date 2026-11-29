const BOOK_NODE_TYPES = [
  { type: "part", label: "جزء", depth: 0 },
  { type: "chapter", label: "باب", depth: 1 },
  { type: "topic", label: "فصل", depth: 2 },
  { type: "section", label: "مبحث", depth: 3 },
  { type: "requirement", label: "مطلب", depth: 4 },
  { type: "branch", label: "فرع", depth: 5 },
];
const BOOK_PRELIMINARY_PAGES = [
  { id: "title", label: "صفحة العنوان", title: "صفحة العنوان", enabled: true },
  { id: "copyright", label: "حقوق النشر", title: "حقوق النشر", enabled: false },
  { id: "dedication", label: "الإهداء", title: "إهداء", enabled: false },
  { id: "acknowledgements", label: "الشكر والتقدير", title: "الشكر والتقدير", enabled: false },
  { id: "introduction", label: "المقدمة", title: "المقدمة", enabled: false },
  { id: "preface", label: "التمهيد", title: "التمهيد", enabled: false },
];
const BOOK_TEMPLATE_PRESETS = [
  { id: "academic", title: "أكاديمي", primaryColor: "#24496d", accentColor: "#bd9a57", backgroundColor: "#ffffff", borderColor: "#d9e0e7", borderStyle: "solid", fontFamily: "Noto Naskh Arabic" },
  { id: "educational", title: "تعليمي", primaryColor: "#176b5b", accentColor: "#e5aa54", backgroundColor: "#ffffff", borderColor: "#b9d8ce", borderStyle: "solid", fontFamily: "Noto Sans Arabic" },
  { id: "literary", title: "أدبي", primaryColor: "#7d3b46", accentColor: "#d1a878", backgroundColor: "#fffaf5", borderColor: "#ead9c5", borderStyle: "double", fontFamily: "Amiri" },
  { id: "heritage", title: "تراثي", primaryColor: "#67492c", accentColor: "#a77b38", backgroundColor: "#fbf5e8", borderColor: "#cdb47c", borderStyle: "double", fontFamily: "Amiri" },
  { id: "simple", title: "مبسط", primaryColor: "#34495e", accentColor: "#4581a6", backgroundColor: "#ffffff", borderColor: "#e4e9ed", borderStyle: "none", fontFamily: "Noto Sans Arabic" },
];
const BOOK_PAPER_SIZES = {
  A4: { label: "A4", width: 210, height: 297 },
  A5: { label: "A5", width: 148, height: 210 },
  Letter: { label: "Letter", width: 216, height: 279 },
};
const BOOK_NUMBER_POSITIONS = [
  ["bottom-center", "أسفل الوسط"], ["bottom-right", "أسفل اليمين"], ["bottom-left", "أسفل اليسار"],
  ["top-center", "أعلى الوسط"], ["top-right", "أعلى اليمين"], ["top-left", "أعلى اليسار"],
];
const BOOK_FIELD_PATHS = new Set([
  "title", "subtitle", "author", "cover.primaryColor", "cover.accentColor", "cover.backgroundColor", "cover.fontFamily",
  "design.paperSize", "design.orientation", "design.margin", "design.backgroundColor", "design.borderEnabled",
  "design.borderColor", "design.borderStyle", "design.showHeader", "design.showFooter", "design.showLessonName",
  "design.showSectionName", "design.showAuthor", "design.showDate", "design.numberPosition",
  "design.excludeCover", "design.excludePreliminaries", "design.showToc", "design.showBackCover", "print.pageSelection",
]);
let bookBuilderTab = "identity";
let bookBuilderNodeType = "part";
let bookBuilderSelectedNode = "";

function defaultLessonBook(lesson) {
  return {
    title: lesson.name || "عنوان الدرس",
    subtitle: lesson.description || "",
    author: state.teacher?.name || "",
    template: "academic",
    cover: {
      frontImage: "",
      backImage: "",
      primaryColor: "#24496d",
      accentColor: "#bd9a57",
      backgroundColor: "#ffffff",
      fontFamily: "Noto Naskh Arabic",
    },
    preliminaries: Object.fromEntries(BOOK_PRELIMINARY_PAGES.map((page) => [page.id, {
      enabled: page.enabled,
      title: page.title,
      content: page.id === "copyright" ? `جميع الحقوق محفوظة © ${new Date().getFullYear()}` : "",
    }])),
    structure: [],
    design: {
      paperSize: "A4",
      orientation: "portrait",
      margin: 20,
      backgroundColor: "#ffffff",
      borderEnabled: false,
      borderColor: "#d9e0e7",
      borderStyle: "solid",
      showHeader: true,
      showFooter: true,
      showLessonName: true,
      showSectionName: true,
      showAuthor: true,
      showDate: true,
      numberPosition: "bottom-center",
      excludeCover: true,
      excludePreliminaries: true,
      showToc: true,
      showBackCover: true,
    },
    print: { pageSelection: "all" },
  };
}

function bookColor(value, fallback) {
  return /^#[\da-f]{6}$/i.test(String(value || "")) ? value : fallback;
}

function ensureLessonBook(lesson) {
  const defaults = defaultLessonBook(lesson);
  const current = lesson.book && typeof lesson.book === "object" ? lesson.book : {};
  const book = { ...defaults, ...current };
  book.title = typeof book.title === "string" ? book.title : defaults.title;
  book.subtitle = typeof book.subtitle === "string" ? book.subtitle : defaults.subtitle;
  book.author = typeof book.author === "string" ? book.author : defaults.author;
  book.template = typeof book.template === "string" ? book.template : defaults.template;
  book.cover = { ...defaults.cover, ...(current.cover && typeof current.cover === "object" ? current.cover : {}) };
  book.cover.primaryColor = bookColor(book.cover.primaryColor, defaults.cover.primaryColor);
  book.cover.accentColor = bookColor(book.cover.accentColor, defaults.cover.accentColor);
  book.cover.backgroundColor = bookColor(book.cover.backgroundColor, defaults.cover.backgroundColor);
  if (!LESSON_EDITOR_FONTS.some((font) => font.value === book.cover.fontFamily)) book.cover.fontFamily = defaults.cover.fontFamily;
  ["frontImage", "backImage"].forEach((key) => {
    if (!isLessonImageDataUrl(book.cover[key]) || book.cover[key].length > 1_400_000) book.cover[key] = "";
  });
  book.preliminaries = { ...defaults.preliminaries, ...(current.preliminaries && typeof current.preliminaries === "object" ? current.preliminaries : {}) };
  BOOK_PRELIMINARY_PAGES.forEach(({ id }) => {
    const item = book.preliminaries[id] && typeof book.preliminaries[id] === "object" ? book.preliminaries[id] : {};
    book.preliminaries[id] = {
      enabled: typeof item.enabled === "boolean" ? item.enabled : defaults.preliminaries[id].enabled,
      title: typeof item.title === "string" ? item.title : defaults.preliminaries[id].title,
      content: typeof item.content === "string" ? item.content : "",
    };
  });
  book.structure = Array.isArray(current.structure) ? current.structure.filter((node) =>
    node && typeof node.id === "string" && BOOK_NODE_TYPES.some((item) => item.type === node.type) && typeof node.title === "string",
  ).map((node) => ({ id: node.id, type: node.type, title: node.title, parentId: typeof node.parentId === "string" ? node.parentId : "" })) : [];
  book.design = { ...defaults.design, ...(current.design && typeof current.design === "object" ? current.design : {}) };
  if (!BOOK_PAPER_SIZES[book.design.paperSize]) book.design.paperSize = "A4";
  if (!["portrait", "landscape"].includes(book.design.orientation)) book.design.orientation = "portrait";
  book.design.margin = Number.isFinite(Number(book.design.margin)) ? Math.min(40, Math.max(5, Number(book.design.margin))) : 20;
  book.design.backgroundColor = bookColor(book.design.backgroundColor, defaults.design.backgroundColor);
  book.design.borderColor = bookColor(book.design.borderColor, defaults.design.borderColor);
  ["borderEnabled", "showHeader", "showFooter", "showLessonName", "showSectionName", "showAuthor", "showDate", "excludeCover", "excludePreliminaries", "showToc", "showBackCover"].forEach((key) => {
    if (typeof book.design[key] !== "boolean") book.design[key] = defaults.design[key];
  });
  if (!["none", "solid", "double", "dashed"].includes(book.design.borderStyle)) book.design.borderStyle = "solid";
  if (!BOOK_NUMBER_POSITIONS.some(([value]) => value === book.design.numberPosition)) book.design.numberPosition = "bottom-center";
  book.print = { ...defaults.print, ...(current.print && typeof current.print === "object" ? current.print : {}) };
  if (!["all", "odd", "even"].includes(book.print.pageSelection)) book.print.pageSelection = "all";
  lesson.book = book;
  return book;
}

function getBookNodeType(type) {
  return BOOK_NODE_TYPES.find((item) => item.type === type);
}

function flattenBookStructure(book, parentId = "", depth = 0, visited = new Set()) {
  const rows = [];
  book.structure.filter((node) => node.parentId === parentId && !visited.has(node.id)).forEach((node) => {
    const nextVisited = new Set(visited);
    nextVisited.add(node.id);
    rows.push({ node, depth });
    rows.push(...flattenBookStructure(book, node.id, depth + 1, nextVisited));
  });
  return rows;
}

function getBookNodeAncestors(book, nodeId) {
  const nodes = [];
  const visited = new Set();
  let node = book.structure.find((item) => item.id === nodeId);
  while (node && !visited.has(node.id)) {
    visited.add(node.id);
    nodes.unshift(node);
    node = book.structure.find((item) => item.id === node.parentId);
  }
  return nodes;
}

function getBookSectionTitle(lesson, page) {
  const book = ensureLessonBook(lesson);
  return getBookNodeAncestors(book, page.sectionId).map((node) => node.title).join(" / ");
}

function bookSectionPageIndex(lesson, nodeId) {
  const book = ensureLessonBook(lesson);
  const descendants = new Set([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    book.structure.forEach((node) => {
      if (descendants.has(node.parentId) && !descendants.has(node.id)) {
        descendants.add(node.id);
        changed = true;
      }
    });
  }
  const pageIndex = getLessonPages(lesson).findIndex((page) => descendants.has(page.sectionId));
  return pageIndex < 0 ? -1 : pageIndex + 1;
}

function renderBookSectionSelector(lesson, selectedId = "") {
  const book = ensureLessonBook(lesson);
  const options = flattenBookStructure(book).map(({ node, depth }) =>
    `<option value="${escapeHTML(node.id)}" ${node.id === selectedId ? "selected" : ""}>${"— ".repeat(depth)}${escapeHTML(getBookNodeType(node.type).label)}: ${escapeHTML(node.title)}</option>`,
  ).join("");
  return `<label class="book-page-section"><span>الباب أو الفصل</span><select data-book-page-structure><option value="">غير مصنف</option>${options}</select></label>`;
}

function renderBookStructureTree(book, parentId = "", depth = 0) {
  const children = book.structure.filter((node) => node.parentId === parentId);
  if (!children.length) return "";
  return `<ul class="book-structure-tree">${children.map((node) => `
    <li>
      <div class="book-structure-row ${bookBuilderSelectedNode === node.id ? "active" : ""}" style="--book-node-depth:${depth}">
        <button class="book-structure-select" data-action="book-select-node" data-node-id="${escapeHTML(node.id)}">
          <span>${escapeHTML(getBookNodeType(node.type).label)}</span><strong>${escapeHTML(node.title)}</strong>
        </button>
        <button class="icon-button danger-text" data-action="book-delete-node" data-node-id="${escapeHTML(node.id)}" aria-label="حذف ${escapeHTML(node.title)}">×</button>
      </div>
      ${renderBookStructureTree(book, node.id, depth + 1)}
    </li>`).join("")}</ul>`;
}

function renderBookCover(lesson, zoom = 100, back = false, displayNumber = "") {
  const book = ensureLessonBook(lesson);
  const image = back ? book.cover.backImage : book.cover.frontImage;
  const font = lessonFontCss(book.cover.fontFamily);
  const paper = BOOK_PAPER_SIZES[book.design.paperSize];
  const width = book.design.orientation === "landscape" ? paper.height : paper.width;
  const height = book.design.orientation === "landscape" ? paper.width : paper.height;
  return `<article class="lesson-paper book-print-page book-cover-page ${book.design.orientation === "landscape" ? "book-landscape" : ""} ${back ? "book-back-cover" : "book-front-cover"}" style="zoom:${zoom / 100};aspect-ratio:${width}/${height};--book-screen-width:${Math.round(width * 3.7795)}px;--book-primary:${book.cover.primaryColor};--book-accent:${book.cover.accentColor};--book-cover-bg:${book.cover.backgroundColor};font-family:${escapeHTML(font)}">
    ${image ? `<img class="book-cover-image" src="${escapeHTML(image)}" alt="">` : ""}
    <div class="book-cover-brand">منصة إتقان</div>
    <div class="book-cover-title">
      <span>${back ? "ظهر الغلاف" : "غلاف الدرس"}</span>
      <h1>${escapeHTML(book.title)}</h1>
      ${book.subtitle ? `<p>${escapeHTML(book.subtitle)}</p>` : ""}
      ${book.author ? `<strong>${escapeHTML(book.author)}</strong>` : ""}
    </div>
    <div class="book-cover-footer"><span>${escapeHTML(lesson.bookName || "كتاب تعليمي")}</span><span>${formatDate(lesson.date)}</span></div>
    ${displayNumber === "" ? "" : `<span class="book-page-number number-${book.design.numberPosition}">${escapeHTML(displayNumber)}</span>`}
  </article>`;
}

function renderBookBuilder(lesson) {
  const book = ensureLessonBook(lesson);
  const tabs = [
    ["identity", "الغلاف والهوية"], ["preliminaries", "الصفحات التمهيدية"], ["structure", "الهيكل العلمي"],
    ["design", "التصميم والترقيم"], ["print", "الطباعة"], ["templates", "القوالب"],
  ];
  const content = {
    identity: renderBookIdentityTab(lesson, book),
    preliminaries: renderBookPreliminariesTab(book),
    structure: renderBookStructureTab(lesson, book),
    design: renderBookDesignTab(book),
    print: renderBookPrintTab(book),
    templates: renderBookTemplatesTab(book),
  }[bookBuilderTab] || renderBookIdentityTab(lesson, book);
  return `<section class="lesson-screen book-builder-screen">
    <header class="reader-header">
      <div class="reader-header-start"><button class="button secondary" data-action="close-book-builder">العودة إلى الدرس</button></div>
      <div class="reader-title"><strong>بناء الدرس: ${escapeHTML(book.title)}</strong><span>تُحفظ إعدادات الكتاب تلقائيًا على هذا الجهاز.</span></div>
      <div class="reader-header-actions"><button class="button small" data-action="book-print-preview">معاينة الطباعة</button></div>
    </header>
    <div class="book-builder-layout">
      <nav class="book-builder-tabs" aria-label="إعدادات الكتاب">${tabs.map(([id, label]) => `<button class="book-builder-tab ${bookBuilderTab === id ? "active" : ""}" data-action="book-builder-tab" data-tab="${id}">${label}</button>`).join("")}</nav>
      <div class="book-builder-content">${content}<p class="editor-save-state book-builder-save-state" aria-live="polite">يُحفظ كل تعديل تلقائيًا.</p></div>
    </div>
  </section>`;
}

function renderBookPrintPreview(lesson) {
  const pages = buildBookPrintPages(lesson);
  return `<section class="lesson-screen book-preview-screen">
    <header class="reader-header">
      <div class="reader-header-start"><button class="button secondary" data-action="close-book-preview">العودة إلى بناء الدرس</button></div>
      <div class="reader-title"><strong>معاينة الكتاب: ${escapeHTML(ensureLessonBook(lesson).title)}</strong><span>${pages.length} صفحات · ${BOOK_PAPER_SIZES[ensureLessonBook(lesson).design.paperSize].label}</span></div>
      <div class="reader-header-actions"><button class="button" data-action="print-reader-lesson">طباعة الكتاب</button></div>
    </header>
    <div class="book-preview-workspace"><div class="book-preview-pages">${pages.map((page) => renderBookPrintPage(lesson, page)).join("")}</div></div>
  </section>`;
}

function renderBookIdentityTab(lesson, book) {
  return `<div class="book-builder-grid">
    <section class="book-builder-panel">
      <h2>بيانات الغلاف</h2>
      <label class="field"><span>عنوان الدرس</span><input type="text" maxlength="140" value="${escapeHTML(book.title)}" data-book-field="title"></label>
      <label class="field"><span>العنوان الفرعي</span><input type="text" maxlength="180" value="${escapeHTML(book.subtitle)}" data-book-field="subtitle"></label>
      <label class="field"><span>اسم المعلم أو المؤلف</span><input type="text" maxlength="100" value="${escapeHTML(book.author)}" data-book-field="author"></label>
      <label class="field"><span>خط الغلاف</span><select data-book-field="cover.fontFamily">${lessonFontOptionsMarkup(book.cover.fontFamily)}</select></label>
      <div class="book-color-fields">
        <label><span>اللون الأساسي</span><input type="color" value="${book.cover.primaryColor}" data-book-field="cover.primaryColor"></label>
        <label><span>لون التمييز</span><input type="color" value="${book.cover.accentColor}" data-book-field="cover.accentColor"></label>
        <label><span>خلفية الغلاف</span><input type="color" value="${book.cover.backgroundColor}" data-book-field="cover.backgroundColor"></label>
      </div>
      <div class="book-cover-upload-grid">
        <label class="button secondary">صورة الغلاف الأمامي<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-book-cover-image="frontImage" hidden></label>
        <label class="button secondary">صورة الغلاف الخلفي<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-book-cover-image="backImage" hidden></label>
        ${book.cover.frontImage ? `<button class="button small danger" data-action="remove-book-cover-image" data-cover-side="frontImage">حذف صورة الغلاف الأمامي</button>` : ""}
        ${book.cover.backImage ? `<button class="button small danger" data-action="remove-book-cover-image" data-cover-side="backImage">حذف صورة الغلاف الخلفي</button>` : ""}
      </div>
      <p class="help-text">الصور محلية وتُضغط تلقائيًا قبل الحفظ؛ الحد الأقصى قبل الضغط 12 ميغابايت.</p>
    </section>
    <section class="book-builder-panel book-cover-preview-panel">
      <h2>معاينة الغلاف</h2>
      <div class="book-cover-preview" data-book-cover-preview="front">${renderBookCover(lesson, 42, false)}</div>
      <h3>الغلاف الخلفي</h3>
      <div class="book-cover-preview book-cover-back-preview" data-book-cover-preview="back">${renderBookCover(lesson, 42, true)}</div>
    </section>
  </div>`;
}

function renderBookPreliminariesTab(book) {
  return `<section class="book-builder-panel">
    <h2>الصفحات التمهيدية</h2>
    <p class="help-text">تُدرج الصفحات المفعّلة بعد صفحة العنوان وقبل فهرس المحتويات.</p>
    <div class="book-preliminaries-list">${BOOK_PRELIMINARY_PAGES.map(({ id, label }) => {
      const page = book.preliminaries[id];
      return `<article class="book-preliminary-card">
        <label class="book-preliminary-toggle"><input type="checkbox" data-book-prelim-enabled="${id}" ${page.enabled ? "checked" : ""}><strong>${label}</strong></label>
        ${id !== "title" ? `<label class="field"><span>عنوان الصفحة</span><input type="text" maxlength="100" value="${escapeHTML(page.title)}" data-book-prelim-field="${id}.title"></label>` : ""}
        ${id === "title" ? `<p class="help-text">تُنشأ صفحة العنوان تلقائيًا من عنوان الدرس والعنوان الفرعي واسم المعلم.</p>` : `<label class="field"><span>المحتوى</span><textarea rows="4" data-book-prelim-field="${id}.content">${escapeHTML(page.content)}</textarea></label>`}
      </article>`;
    }).join("")}</div>
  </section>`;
}

function renderBookStructureTab(lesson, book) {
  const rows = flattenBookStructure(book);
  const selectedNode = bookBuilderSelectedNode && book.structure.some((node) => node.id === bookBuilderSelectedNode);
  const depth = getBookNodeType(bookBuilderNodeType)?.depth || 0;
  const parents = depth ? rows.filter(({ node }) => getBookNodeType(node.type)?.depth === depth - 1) : [];
  return `<section class="book-builder-panel">
    <h2>بناء الهيكل العلمي</h2>
    <p class="help-text">أنشئ الأجزاء ثم الأبواب والفصول والمباحث والمطالب والفروع. عيّن صفحات المحتوى إلى موضعها من محرر الصفحة.</p>
    <div class="book-node-form">
      <label><span>نوع العنصر</span><select data-book-node-type>${BOOK_NODE_TYPES.map((node) => `<option value="${node.type}" ${bookBuilderNodeType === node.type ? "selected" : ""}>${node.label}</option>`).join("")}</select></label>
      ${depth ? `<label><span>العنصر الأب</span><select id="book-node-parent"><option value="">اختر العنصر الأب</option>${parents.map(({ node, depth: parentDepth }) => `<option value="${escapeHTML(node.id)}">${"— ".repeat(parentDepth)}${escapeHTML(getBookNodeType(node.type).label)}: ${escapeHTML(node.title)}</option>`).join("")}</select></label>` : ""}
      <label class="book-node-title"><span>اسم العنصر</span><input id="book-node-title" type="text" maxlength="120" placeholder="مثال: مدخل إلى الموضوع"></label>
      <button class="button" data-action="book-add-node">＋ إضافة إلى الهيكل</button>
    </div>
    <div class="book-structure-area">
      <h3>شجرة المحتويات</h3>
      ${rows.length ? renderBookStructureTree(book) : `<p class="editor-media-empty">لم تُضف عناصر للهيكل بعد.</p>`}
      ${selectedNode ? `<p class="help-text">العنصر المحدد: ${escapeHTML(book.structure.find((node) => node.id === bookBuilderSelectedNode).title)}</p>` : ""}
    </div>
    <div class="book-section-page-list">
      <h3>ربط الصفحات بالهيكل</h3>
      ${getLessonPages(lesson).map((page) => `<label class="book-page-section-row"><span>${escapeHTML(page.title)}</span><select data-book-page-structure data-page-id="${escapeHTML(page.id)}"><option value="">غير مصنف</option>${rows.map(({ node, depth: nodeDepth }) => `<option value="${escapeHTML(node.id)}" ${page.sectionId === node.id ? "selected" : ""}>${"— ".repeat(nodeDepth)}${escapeHTML(getBookNodeType(node.type).label)}: ${escapeHTML(node.title)}</option>`).join("")}</select></label>`).join("")}
    </div>
  </section>`;
}

function renderBookDesignTab(book) {
  const design = book.design;
  return `<section class="book-builder-panel">
    <h2>تصميم الصفحات والرؤوس والتذييلات</h2>
    <div class="book-design-grid">
      <label><span>حجم الورق</span><select data-book-field="design.paperSize">${Object.keys(BOOK_PAPER_SIZES).map((size) => `<option value="${size}" ${design.paperSize === size ? "selected" : ""}>${size}</option>`).join("")}</select></label>
      <label><span>اتجاه الصفحة</span><select data-book-field="design.orientation"><option value="portrait" ${design.orientation === "portrait" ? "selected" : ""}>عمودي</option><option value="landscape" ${design.orientation === "landscape" ? "selected" : ""}>أفقي</option></select></label>
      <label><span>الهامش (مم)</span><input type="number" min="5" max="40" step="1" value="${design.margin}" data-book-field="design.margin"></label>
      <label><span>لون الخلفية</span><input type="color" value="${design.backgroundColor}" data-book-field="design.backgroundColor"></label>
      <label><span>لون الإطار</span><input type="color" value="${design.borderColor}" data-book-field="design.borderColor"></label>
      <label><span>نمط الإطار</span><select data-book-field="design.borderStyle">${[["none", "بدون"], ["solid", "متصل"], ["double", "مزدوج"], ["dashed", "متقطع"]].map(([value, name]) => `<option value="${value}" ${design.borderStyle === value ? "selected" : ""}>${name}</option>`).join("")}</select></label>
      <label><span>موضع رقم الصفحة</span><select data-book-field="design.numberPosition">${BOOK_NUMBER_POSITIONS.map(([value, name]) => `<option value="${value}" ${design.numberPosition === value ? "selected" : ""}>${name}</option>`).join("")}</select></label>
    </div>
    <div class="book-check-grid">
      <label><input type="checkbox" data-book-field="design.borderEnabled" ${design.borderEnabled ? "checked" : ""}> إظهار إطار للصفحات</label>
      <label><input type="checkbox" data-book-field="design.showHeader" ${design.showHeader ? "checked" : ""}> إظهار الرأس</label>
      <label><input type="checkbox" data-book-field="design.showFooter" ${design.showFooter ? "checked" : ""}> إظهار التذييل</label>
      <label><input type="checkbox" data-book-field="design.showLessonName" ${design.showLessonName ? "checked" : ""}> اسم الدرس في الرأس</label>
      <label><input type="checkbox" data-book-field="design.showSectionName" ${design.showSectionName ? "checked" : ""}> اسم الباب أو الفصل</label>
      <label><input type="checkbox" data-book-field="design.showAuthor" ${design.showAuthor ? "checked" : ""}> اسم المعلم</label>
      <label><input type="checkbox" data-book-field="design.showDate" ${design.showDate ? "checked" : ""}> التاريخ</label>
      <label><input type="checkbox" data-book-field="design.excludeCover" ${design.excludeCover ? "checked" : ""}> استثناء الغلاف من الترقيم</label>
      <label><input type="checkbox" data-book-field="design.excludePreliminaries" ${design.excludePreliminaries ? "checked" : ""}> استثناء التمهيديات والفهرس من الترقيم</label>
      <label><input type="checkbox" data-book-field="design.showToc" ${design.showToc ? "checked" : ""}> إدراج فهرس المحتويات تلقائيًا</label>
      <label><input type="checkbox" data-book-field="design.showBackCover" ${design.showBackCover ? "checked" : ""}> تضمين الغلاف الخلفي</label>
    </div>
  </section>`;
}

function renderBookPrintTab(book) {
  return `<section class="book-builder-panel">
    <h2>إعدادات الطباعة</h2>
    <p class="help-text">يُستخدم حجم الورق والاتجاه والهوامش المحددة في تبويب التصميم. يمكنك طباعة جميع الصفحات أو الزوجية أو الفردية.</p>
    <label class="book-print-selection"><span>نطاق الصفحات</span><select data-book-field="print.pageSelection"><option value="all" ${book.print.pageSelection === "all" ? "selected" : ""}>كل الصفحات</option><option value="odd" ${book.print.pageSelection === "odd" ? "selected" : ""}>الفردية فقط</option><option value="even" ${book.print.pageSelection === "even" ? "selected" : ""}>الزوجية فقط</option></select></label>
    <div class="book-print-actions"><button class="button" data-action="book-print-preview">معاينة الطباعة</button><button class="button secondary" data-action="print-reader-lesson">طباعة الدرس</button></div>
  </section>`;
}

function renderBookTemplatesTab(book) {
  return `<section class="book-builder-panel">
    <h2>قوالب التصميم</h2>
    <p class="help-text">اختر قالبًا جاهزًا أو احفظ تصميم الغلاف والصفحات الحالي لإعادة استخدامه.</p>
    <div class="book-template-grid">${BOOK_TEMPLATE_PRESETS.map((template) => `<button class="book-template-card ${book.template === template.id ? "active" : ""}" data-action="apply-book-preset" data-template-id="${template.id}" style="--book-primary:${template.primaryColor};--book-accent:${template.accentColor}">
      <span class="book-template-swatch"></span><strong>${template.title}</strong><small>قالب ${template.title}</small>
    </button>`).join("")}</div>
    <div class="book-save-template"><label class="field"><span>اسم القالب الجديد</span><input id="book-template-name" maxlength="80" placeholder="مثال: قالب الفصل الأول"></label><button class="button" data-action="save-book-template">حفظ التصميم الحالي كقالب</button></div>
    ${state.bookTemplates.length ? `<h3>قوالبي المحفوظة</h3><div class="book-saved-template-list">${state.bookTemplates.map((template) => `<div class="book-saved-template">
      <strong>${escapeHTML(template.name)}</strong><button class="button small secondary" data-action="apply-saved-book-template" data-template-id="${escapeHTML(template.id)}">تطبيق</button><button class="button small danger" data-action="delete-book-template" data-template-id="${escapeHTML(template.id)}">حذف</button>
    </div>`).join("")}</div>` : `<p class="editor-media-empty">لم تحفظ قوالب مخصصة بعد.</p>`}
  </section>`;
}

function setNestedBookValue(book, path, value) {
  if (!BOOK_FIELD_PATHS.has(path)) return false;
  const parts = path.split(".");
  const key = parts.pop();
  const target = parts.reduce((object, part) => object[part], book);
  target[key] = value;
  return true;
}

function updateBookBuilderField(input) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson) return;
  const book = ensureLessonBook(lesson);
  const path = input.dataset.bookField;
  let value = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
  if (path === "cover.fontFamily" && !isLessonFontEnabled(value)) {
    notify("اختر خطًا مفعّلًا.");
    return;
  }
  if (path === "design.margin") value = Math.min(40, Math.max(5, Number.isFinite(value) ? value : 20));
  if (!setNestedBookValue(book, path, value)) return;
  const saved = save();
  const status = $(".book-builder-save-state");
  if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
  if (["title", "subtitle", "author", "cover.primaryColor", "cover.accentColor", "cover.backgroundColor", "cover.fontFamily"].includes(path)) {
    const frontPreview = $('[data-book-cover-preview="front"]');
    const backPreview = $('[data-book-cover-preview="back"]');
    if (frontPreview) frontPreview.innerHTML = renderBookCover(lesson, 42, false);
    if (backPreview) backPreview.innerHTML = renderBookCover(lesson, 42, true);
    const heading = $(".book-builder-screen .reader-title strong");
    if (heading) heading.textContent = `بناء الدرس: ${book.title}`;
  }
}

function updateBookPreliminary(input) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson) return;
  const book = ensureLessonBook(lesson);
  const [id, field] = input.dataset.bookPrelimField.split(".");
  if (!book.preliminaries[id] || !["title", "content"].includes(field)) return;
  book.preliminaries[id][field] = input.value;
  const saved = save();
  const status = $(".book-builder-save-state");
  if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
}

function updateBookPreliminaryEnabled(input) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson) return;
  const page = ensureLessonBook(lesson).preliminaries[input.dataset.bookPrelimEnabled];
  if (!page) return;
  page.enabled = input.checked;
  const saved = save();
  const status = $(".book-builder-save-state");
  if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
}

function updateBookPageSection(input) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson) return;
  const page = getLessonPages(lesson).find((item) => item.id === input.dataset.pageId);
  if (!page) return;
  const book = ensureLessonBook(lesson);
  const sectionId = input.value;
  page.sectionId = sectionId && book.structure.some((node) => node.id === sectionId) ? sectionId : "";
  const saved = save();
  const status = $(".book-builder-save-state");
  if (status) status.textContent = saved ? "تم الحفظ محليًا." : "تعذر الحفظ محليًا.";
}

async function updateBookCoverImage(file, side) {
  if (!file) return;
  if (!["frontImage", "backImage"].includes(side)) return;
  try {
    const source = await prepareLessonImage(file);
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (!lesson || readerMode !== "book-builder" || !isLessonImageDataUrl(source)) return;
    if (!mutateLessonImageData(lesson, () => {
      ensureLessonBook(lesson).cover[side] = source;
      return true;
    })) return;
    render();
    notify("تم حفظ صورة الغلاف محليًا.");
  } catch (error) {
    notify(error.message);
  }
}

function removeBookCoverImage(side) {
  const lesson = state.lessons.find((item) => item.id === activeLessonId);
  if (!lesson || !["frontImage", "backImage"].includes(side)) return;
  if (mutateLessonImageData(lesson, () => {
    ensureLessonBook(lesson).cover[side] = "";
    return true;
  })) render();
}

function addBookStructureNode(lesson, type, parentId, title) {
  const book = ensureLessonBook(lesson);
  const nodeType = getBookNodeType(type);
  if (!nodeType || !title.trim()) {
    notify("اختر نوع العنصر واكتب اسمه.");
    return false;
  }
  const parent = parentId ? book.structure.find((node) => node.id === parentId) : null;
  if (nodeType.depth === 0 ? Boolean(parentId) : !parent || getBookNodeType(parent.type)?.depth !== nodeType.depth - 1) {
    notify(nodeType.depth === 0 ? "عناصر الجزء لا تحتاج إلى عنصر أب." : "اختر العنصر الأب المناسب لهذا المستوى.");
    return false;
  }
  const id = `${lesson.id}-node-${Date.now()}-${book.structure.length + 1}`;
  const node = { id, type, title: title.trim(), parentId: parentId || "" };
  book.structure.push(node);
  bookBuilderSelectedNode = id;
  if (!save()) {
    book.structure.pop();
    bookBuilderSelectedNode = "";
    return false;
  }
  return true;
}

function deleteBookStructureNode(lesson, nodeId) {
  const book = ensureLessonBook(lesson);
  const descendants = new Set([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    book.structure.forEach((node) => {
      if (descendants.has(node.parentId) && !descendants.has(node.id)) {
        descendants.add(node.id);
        changed = true;
      }
    });
  }
  book.structure = book.structure.filter((node) => !descendants.has(node.id));
  getLessonPages(lesson).forEach((page) => {
    if (descendants.has(page.sectionId)) page.sectionId = "";
  });
  if (descendants.has(bookBuilderSelectedNode)) bookBuilderSelectedNode = "";
}

function applyBookPreset(lesson, templateId) {
  const preset = BOOK_TEMPLATE_PRESETS.find((item) => item.id === templateId);
  if (!preset) return false;
  const book = ensureLessonBook(lesson);
  book.template = preset.id;
  book.cover.primaryColor = preset.primaryColor;
  book.cover.accentColor = preset.accentColor;
  book.cover.backgroundColor = preset.backgroundColor;
  const presetFont = state.bookPresetFonts?.[preset.id] || preset.fontFamily;
  book.cover.fontFamily = isLessonFontEnabled(presetFont)
    ? presetFont
    : enabledLessonFonts()[0]?.value || "Noto Naskh Arabic";
  book.design.backgroundColor = preset.backgroundColor;
  book.design.borderColor = preset.borderColor;
  book.design.borderStyle = preset.borderStyle;
  book.design.borderEnabled = preset.borderStyle !== "none";
  return true;
}

function saveBookTemplate(lesson, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    notify("اكتب اسمًا للقالب.");
    return false;
  }
  const book = ensureLessonBook(lesson);
  const template = {
    id: `book-template-${Date.now()}`,
    name: cleanName.slice(0, 80),
    cover: { ...book.cover, frontImage: "", backImage: "" },
    design: { ...book.design },
  };
  state.bookTemplates.unshift(template);
  if (!save()) {
    state.bookTemplates.shift();
    return false;
  }
  notify("تم حفظ القالب محليًا.");
  return true;
}

function applySavedBookTemplate(lesson, templateId) {
  const template = state.bookTemplates.find((item) => item.id === templateId);
  if (!template) return false;
  const book = ensureLessonBook(lesson);
  book.cover = { ...book.cover, ...template.cover };
  book.design = { ...book.design, ...template.design };
  book.template = "custom";
  return true;
}

function bookPreliminaryHtml(text) {
  return String(text || "").split(/\r?\n/).map((line) => `<p>${escapeHTML(line) || "<br>"}</p>`).join("");
}

function printableLessonPageHtml(page) {
  if (typeof page.text === "string") return `<div class="book-print-text">${escapeHTML(page.text).replace(/\r?\n/g, "<br>")}</div>`;
  const parsed = new DOMParser().parseFromString(page.html || "", "text/html");
  if (!page.richContent) {
    const heading = [...parsed.querySelectorAll("h1, h2, h3")].find((item) => item.textContent.trim() === page.title);
    heading?.remove();
  }
  return sanitizeLessonEditorHtml(parsed.body.innerHTML);
}

function buildBookPrintPages(lesson) {
  const book = ensureLessonBook(lesson);
  const pages = [{ kind: "cover", key: "front-cover", title: book.title, back: false }];
  BOOK_PRELIMINARY_PAGES.forEach(({ id }) => {
    const preliminary = book.preliminaries[id];
    if (preliminary.enabled) pages.push({ kind: "preliminary", key: `preliminary-${id}`, preliminaryId: id, title: preliminary.title });
  });
  if (book.design.showToc) {
    const tocEntryCount = getBookTocEntries(lesson).length;
    const paper = BOOK_PAPER_SIZES[book.design.paperSize];
    const pageHeight = book.design.orientation === "landscape" ? paper.width : paper.height;
    const rowsPerPage = Math.max(8, Math.floor((pageHeight - book.design.margin * 2 - 35) / 8));
    const tocPageCount = Math.max(1, Math.ceil(tocEntryCount / rowsPerPage));
    for (let index = 0; index < tocPageCount; index += 1) {
      pages.push({
        kind: "toc",
        key: `toc-${index + 1}`,
        title: tocPageCount > 1 ? `فهرس المحتويات (${index + 1})` : "فهرس المحتويات",
        tocStart: index * rowsPerPage,
        tocEnd: (index + 1) * rowsPerPage,
      });
    }
  }
  getLessonPages(lesson).forEach((page) => pages.push({ kind: "content", key: page.id, title: page.title, page }));
  if (book.design.showBackCover) pages.push({ kind: "cover", key: "back-cover", title: book.title, back: true });

  let number = 0;
  pages.forEach((page, physicalIndex) => {
    const excluded = page.kind === "cover" && (!page.back && book.design.excludeCover || page.back)
      || (page.kind === "preliminary" || page.kind === "toc") && book.design.excludePreliminaries;
    page.physicalNumber = physicalIndex + 1;
    page.displayNumber = excluded ? "" : ++number;
  });
  const contentNumbers = new Map(pages.filter((page) => page.kind === "content").map((page) => [page.key, page.displayNumber]));
  pages.forEach((page) => {
    if (page.kind === "toc") page.tocHtml = renderBookTableOfContents(lesson, contentNumbers, page.tocStart, page.tocEnd);
  });
  const selection = book.print.pageSelection;
  return pages.filter((page) => selection === "all" || (selection === "odd" ? page.physicalNumber % 2 === 1 : page.physicalNumber % 2 === 0));
}

function getBookTocEntries(lesson) {
  const book = ensureLessonBook(lesson);
  const rows = flattenBookStructure(book).map(({ node, depth }) => {
    const pageIndex = bookSectionPageIndex(lesson, node.id);
    const page = pageIndex >= 0 ? getLessonPages(lesson)[pageIndex - 1] : null;
    return { title: `${getBookNodeType(node.type).label}: ${node.title}`, depth, pageId: page?.id || "" };
  });
  const unassigned = getLessonPages(lesson).filter((page) => !page.sectionId);
  rows.push(...unassigned.map((page) => ({ title: page.title, depth: 0, pageId: page.id })));
  return rows;
}

function renderBookTableOfContents(lesson, contentNumbers, start = 0, end = Infinity) {
  const entries = getBookTocEntries(lesson).slice(start, end);
  const rows = entries.map(({ title, depth, pageId }) =>
    `<li style="padding-right:${depth * 14}px"><span>${escapeHTML(title)}</span><b>${escapeHTML(contentNumbers.get(pageId) || "")}</b></li>`,
  ).join("");
  return `<ol class="book-print-toc">${rows || `<li><span>لم تتم إضافة صفحات أو عناوين بعد.</span></li>`}</ol>`;
}

function renderBookPageFurniture(lesson, page, sectionTitle, displayNumber) {
  const book = ensureLessonBook(lesson);
  const design = book.design;
  const header = design.showHeader ? `<header class="book-page-header">
    <span>${design.showLessonName ? escapeHTML(book.title) : ""}</span>
    <span>${design.showSectionName ? escapeHTML(sectionTitle || "") : ""}</span>
    <span></span>
  </header>` : "";
  const footer = design.showFooter ? `<footer class="book-page-footer">
    <span>${design.showDate ? escapeHTML(formatDate(lesson.date)) : ""}</span>
    <span>${design.showAuthor ? escapeHTML(book.author) : ""}</span>
  </footer>` : "";
  const number = displayNumber === "" ? "" : `<span class="book-page-number number-${design.numberPosition}">${escapeHTML(displayNumber)}</span>`;
  return `${header}${footer}${number}`;
}

function renderBookPrintPage(lesson, page) {
  const book = ensureLessonBook(lesson);
  const design = book.design;
  const paper = BOOK_PAPER_SIZES[design.paperSize];
  const width = design.orientation === "landscape" ? paper.height : paper.width;
  const height = design.orientation === "landscape" ? paper.width : paper.height;
  const border = design.borderEnabled ? `${design.borderStyle} 1px ${design.borderColor}` : "none";
  const pageStyle = `background:${design.backgroundColor};border:${border};aspect-ratio:${width}/${height};--book-screen-width:${Math.round(width * 3.7795)}px;--book-page-margin:${design.margin}mm;font-family:${escapeHTML(lessonFontCss(book.cover.fontFamily))}`;
  if (page.kind === "cover") return renderBookCover(lesson, 1, page.back, page.displayNumber);

  let content = "";
  let sectionTitle = "";
  if (page.kind === "preliminary") {
    const item = book.preliminaries[page.preliminaryId];
    content = page.preliminaryId === "title"
      ? `<div class="book-title-page"><span>منصة إتقان</span><h1>${escapeHTML(book.title)}</h1><h2>${escapeHTML(book.subtitle)}</h2><p>${escapeHTML(book.author)}</p></div>`
      : `${page.title ? `<h1 class="book-content-title">${escapeHTML(page.title)}</h1>` : ""}${bookPreliminaryHtml(item.content)}`;
  } else if (page.kind === "toc") {
    content = `<h1 class="book-content-title">${escapeHTML(page.title)}</h1>${page.tocHtml || ""}`;
  } else if (page.kind === "content") {
    sectionTitle = getBookSectionTitle(lesson, page.page);
    content = `${page.title ? `<h1 class="book-content-title">${escapeHTML(page.title)}</h1>` : ""}${printableLessonPageHtml(page.page)}${renderLessonPageMedia(page.page)}`;
  }
  return `<article class="lesson-paper book-print-page ${page.kind === "toc" ? "book-print-toc-page" : ""} ${design.orientation === "landscape" ? "book-landscape" : ""}" style="${pageStyle}">
    <div class="book-print-page-inner">
      ${renderBookPageFurniture(lesson, page, sectionTitle, page.displayNumber)}
      <main class="book-print-page-content">${content}</main>
    </div>
  </article>`;
}

function renderBookPrintPages(lesson) {
  return buildBookPrintPages(lesson).map((page) => renderBookPrintPage(lesson, page)).join("");
}

function getBookPrintCss(lesson) {
  const book = ensureLessonBook(lesson);
  const paper = BOOK_PAPER_SIZES[book.design.paperSize];
  const width = book.design.orientation === "landscape" ? paper.height : paper.width;
  const height = book.design.orientation === "landscape" ? paper.width : paper.height;
  return `@media print{@page{size:${paper.label} ${book.design.orientation};margin:0}body.lesson-reader-open .lesson-paper.book-print-page{width:${width}mm!important;height:${height}mm!important;aspect-ratio:auto!important}body.lesson-reader-open .lesson-paper.book-print-page.book-landscape{width:${width}mm!important;height:${height}mm!important}}`;
}

function renderReaderBookFurniture(lesson, page, pageIndex) {
  const book = ensureLessonBook(lesson);
  const excludedCover = pageIndex === 0 && book.design.excludeCover;
  const number = pageIndex === 0 ? (excludedCover ? "" : "1") : String(pageIndex + (book.design.excludeCover ? 0 : 1));
  return renderBookPageFurniture(lesson, page, getBookSectionTitle(lesson, page), number);
}
