let editorSelection = null;
let editorSelectedImage = null;
let editorSelectedCell = null;
let lessonEditorHistory = [];
let lessonEditorFuture = [];

function snapshotLessonEditorPages() {
  const lesson = getActiveLesson();
  return lesson ? JSON.stringify(ensureLessonPages(lesson)) : "";
}

function pushLessonEditorHistory() {
  const snapshot = snapshotLessonEditorPages();
  if (!snapshot || lessonEditorHistory.at(-1) === snapshot) return;
  lessonEditorHistory.push(snapshot);
  if (lessonEditorHistory.length > 50) lessonEditorHistory.shift();
  lessonEditorFuture = [];
}

function lessonFontCss(fontName) {
  const font = LESSON_EDITOR_FONTS.find((item) => item.value === fontName) || LESSON_EDITOR_FONTS[0];
  return `"${font.value}", ${font.fallback}`;
}

function rememberEditorSelection() {
  const editor = $(".lesson-editor-content");
  const selection = window.getSelection();
  if (!editor || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (editor.contains(range.commonAncestorContainer)) editorSelection = range.cloneRange();
}

function restoreEditorSelection() {
  const editor = $(".lesson-editor-content");
  if (!editor) return null;
  editor.focus();
  if (editorSelection && editor.contains(editorSelection.commonAncestorContainer)) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(editorSelection);
  }
  return editor;
}

function editorPage() {
  const lesson = getActiveLesson();
  const pageId = $(".lesson-editor-content")?.dataset.pageId
    || $("[data-editor-youtube-url]")?.dataset.pageId
    || $("[data-editor-page-title]")?.dataset.pageId;
  return lesson ? ensureLessonPages(lesson).find((page) => page.id === pageId) : null;
}

function updateEditorLayoutStyles(layout) {
  const editor = $(".lesson-editor-content");
  if (!editor) return;
  const normalized = normalizeLessonPageLayout(layout);
  editor.style.padding = `${normalized.margin}mm`;
  editor.style.fontFamily = lessonFontCss(normalized.fontFamily);
  editor.style.fontSize = `${normalized.fontSize}px`;
  editor.style.lineHeight = normalized.lineHeight;
  editor.style.setProperty("--reader-paragraph-spacing", `${normalized.paragraphSpacing}px`);
}

function persistRichEditor() {
  const editor = $(".lesson-editor-content");
  const page = editorPage();
  if (!editor || !page || readerMode !== "edit") return false;
  pushLessonEditorHistory();
  page.html = sanitizeLessonEditorHtml(editor.innerHTML);
  page.richContent = true;
  delete page.text;
  const saved = save();
  const status = $(".editor-save-state");
  if (status) status.textContent = lessonSaveStatusText(saved);
  return saved;
}

function executeEditorCommand(command, value) {
  if (typeof document.execCommand !== "function") {
    notify("أدوات تنسيق النص غير مدعومة في هذا المتصفح.");
    return false;
  }
  document.execCommand(command, false, value);
  return true;
}

function applyEditorCommand(command) {
  const commands = [
    "bold", "italic", "underline", "strikeThrough", "justifyRight", "justifyLeft",
    "justifyCenter", "justifyFull", "insertOrderedList", "insertUnorderedList",
  ];
  if (!commands.includes(command)) return;
  restoreEditorSelection();
  if (!executeEditorCommand(command)) return;
  rememberEditorSelection();
  persistRichEditor();
}

function applyEditorInlineStyle(property, value) {
  const editor = restoreEditorSelection();
  const selection = window.getSelection();
  if (!editor || !selection?.rangeCount || selection.isCollapsed) {
    notify("حدد النص أولًا لتطبيق التنسيق.");
    return;
  }
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;
  const span = document.createElement("span");
  span.style.setProperty(property, value);
  span.append(range.extractContents());
  range.insertNode(span);
  const nextRange = document.createRange();
  nextRange.selectNodeContents(span);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  rememberEditorSelection();
  persistRichEditor();
}

function applyEditorBlock(tagName) {
  if (!["p", "h1", "h2", "h3"].includes(tagName)) return;
  restoreEditorSelection();
  if (!executeEditorCommand("formatBlock", `<${tagName}>`)) return;
  rememberEditorSelection();
  persistRichEditor();
}

function insertEditorHtml(html) {
  if (!restoreEditorSelection()) return;
  if (!executeEditorCommand("insertHTML", sanitizeLessonEditorHtml(html))) return;
  rememberEditorSelection();
  persistRichEditor();
}

function insertEditorNode(node) {
  const editor = restoreEditorSelection();
  const selection = window.getSelection();
  if (!editor) return null;
  const hasEditorRange = selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer);
  const range = hasEditorRange ? selection.getRangeAt(0) : document.createRange();
  if (!hasEditorRange) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();
  range.insertNode(node);
  const nextRange = document.createRange();
  nextRange.setStartAfter(node);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  rememberEditorSelection();
  persistRichEditor();
  return node;
}

function openAiAssistantModal() {
  if (state.role !== "teacher" || readerMode !== "edit") return;
  const editor = $(".lesson-editor-content");
  const selected = window.getSelection()?.toString().trim();
  const sourceText = selected || (editor ? new DOMParser().parseFromString(editor.innerHTML, "text/html").body.textContent : "").trim();
  openModal("مساعد الذكاء الاصطناعي", `<form>
    <div class="form-grid">
      <label class="field"><span>نوع المساعدة</span><select name="action">
        <option value="lesson_title">اقتراح عنوان درس</option>
        <option value="lesson_description">كتابة وصف للدرس</option>
        <option value="objectives">اقتراح أهداف تعليمية</option>
        <option value="summary">تلخيص المحتوى</option>
        <option value="simplify">تبسيط المحتوى</option>
        <option value="rewrite">إعادة صياغة</option>
        <option value="questions">إنشاء أسئلة ومراجعتها</option>
        <option value="activities">اقتراح أنشطة تعليمية</option>
        <option value="examples">اقتراح أمثلة وتطبيقات</option>
        <option value="illustrations">اقتراح وصف رسائل توضيحية</option>
        <option value="outline">إنشاء مخطط للدرس</option>
        <option value="student_summary">ملخص للطلاب</option>
        <option value="flashcards">إنشاء بطاقات تعليمية</option>
        <option value="review_questions">إنشاء أسئلة مراجعة</option>
        <option value="proofreading">تدقيق اللغة والإملاء</option>
      </select></label>
      <label class="field full"><span>المحتوى أو التعليمات</span><textarea name="input" maxlength="30000" rows="8" required>${escapeHTML(sourceText)}</textarea></label>
      <label class="field full"><span>النتيجة</span><textarea name="output" maxlength="30000" rows="10" readonly placeholder="ستظهر النتيجة هنا بعد التشغيل"></textarea></label>
    </div>
    <div class="form-actions">
      <button type="button" class="button" data-action="run-ai-assistant">توليد بالذكاء الاصطناعي</button>
      <button type="button" class="button secondary" data-action="insert-ai-result" disabled>إدراج في الصفحة</button>
      <button type="button" class="button ghost" data-action="close-modal">إغلاق</button>
    </div>
  </form>`);
}

async function runAiAssistant(target) {
  const form = target.closest("form");
  const input = $("textarea[name='input']", form)?.value.trim();
  const action = $("select[name='action']", form)?.value;
  const output = $("textarea[name='output']", form);
  if (!input) {
    notify("أدخل المحتوى أو التعليمات.");
    return;
  }
  target.disabled = true;
  target.textContent = "جار التوليد…";
  try {
    const result = await cloudflareAiGenerate(action, input);
    if (output) output.value = result.text || "";
    const insert = $('[data-action="insert-ai-result"]', form);
    if (insert) insert.disabled = !result.text;
  } catch (error) {
    notify(error.message || "تعذر تشغيل الذكاء الاصطناعي.");
  } finally {
    target.disabled = false;
    target.textContent = "توليد بالذكاء الاصطناعي";
  }
}

function insertAiAssistantResult(target) {
  const form = target.closest("form");
  const output = $("textarea[name='output']", form)?.value.trim();
  if (!output) {
    notify("ولّد النتيجة أولًا.");
    return;
  }
  const paragraphs = output.split(/\n{2,}/).map((block) =>
    `<p>${escapeHTML(block).replace(/\n/g, "<br>")}</p>`
  ).join("");
  insertEditorHtml(paragraphs);
  closeModal();
  notify("تم إدراج ناتج الذكاء الاصطناعي.");
}

function insertEditorSymbol(symbol) {
  if (!["ﷺ", "﷽", "ﷻ"].includes(symbol) || !restoreEditorSelection()) return;
  if (!executeEditorCommand("insertText", symbol)) return;
  rememberEditorSelection();
  persistRichEditor();
}

function applyEditorDirection(direction) {
  if (!["rtl", "ltr"].includes(direction)) return;
  const editor = restoreEditorSelection();
  if (!editor) return;
  editor.dir = direction;
  const selection = window.getSelection();
  if (selection?.rangeCount) {
    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
    const block = container?.closest("p,h1,h2,h3,li,td,th,blockquote");
    if (block) block.dir = direction;
  }
  persistRichEditor();
}

function openEditorLinkForm() {
  if (!restoreEditorSelection()) return;
  openModal("إدراج رابط تشعبي", `<form>
    <label class="field"><span>نص الرابط</span><input name="label" maxlength="300"></label>
    <label class="field"><span>الرابط</span><input name="url" type="url" maxlength="2048" placeholder="https://" required></label>
    <div class="form-actions"><button class="button" type="submit">إدراج</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const url = safeWebUrl(String(data.get("url") || "").trim());
    const label = String(data.get("label") || "").trim();
    if (!url) {
      notify("أدخل رابطًا يبدأ بـ HTTP أو HTTPS.");
      return;
    }
    const selection = window.getSelection();
    const text = label || (selection?.toString().trim()) || "رابط";
    insertEditorHtml(`<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(text)}</a>`);
    closeModal();
  });
}

function insertEditorRichBlock(type) {
  const kinds = {
    blockquote: '<blockquote><p>اكتب الاقتباس هنا.</p></blockquote>',
    info: '<aside class="lesson-callout lesson-callout-info"><strong>معلومة</strong><p>اكتب المعلومة هنا.</p></aside>',
    warning: '<aside class="lesson-callout lesson-callout-warning"><strong>تنبيه</strong><p>اكتب التنبيه هنا.</p></aside>',
    definition: '<aside class="lesson-callout lesson-callout-definition"><strong>تعريف</strong><p>اكتب التعريف هنا.</p></aside>',
    example: '<aside class="lesson-callout lesson-callout-example"><strong>مثال تطبيقي</strong><p>اكتب المثال هنا.</p></aside>',
  };
  if (!kinds[type]) return;
  insertEditorHtml(kinds[type]);
}

function openEditorEquationForm() {
  openModal("إدراج معادلة رياضية", `<form>
    <label class="field"><span>المعادلة</span><input name="equation" maxlength="1000" dir="ltr" placeholder="x² + y² = z²" required></label>
    <div class="form-actions"><button class="button" type="submit">إدراج</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const equation = String(data.get("equation") || "").trim();
    if (!equation) return;
    insertEditorHtml(`<span class="lesson-equation" dir="ltr" lang="und">${escapeHTML(equation)}</span>`);
    closeModal();
  });
}

function openEditorCodeForm() {
  openModal("إدراج مقطع برمجي", `<form>
    <label class="field"><span>لغة البرمجة (اختياري)</span><input name="language" maxlength="50" placeholder="JavaScript"></label>
    <label class="field"><span>الكود</span><textarea name="code" maxlength="20000" rows="8" dir="ltr" required></textarea></label>
    <div class="form-actions"><button class="button" type="submit">إدراج</button><button type="button" class="button ghost" data-action="close-modal">إلغاء</button></div>
  </form>`, (data) => {
    const code = String(data.get("code") || "").trim();
    const language = String(data.get("language") || "").trim();
    if (!code) return;
    insertEditorHtml(`<pre${language ? ` data-language="${escapeHTML(language)}"` : ""}><code dir="ltr">${escapeHTML(code)}</code></pre>`);
    closeModal();
  });
}

function insertEditorTable() {
  const table = document.createElement("table");
  table.style.width = "100%";
  table.style.borderCollapse = "collapse";
  const body = table.createTBody();
  for (let rowIndex = 0; rowIndex < 3; rowIndex += 1) {
    const row = body.insertRow();
    for (let cellIndex = 0; cellIndex < 3; cellIndex += 1) row.insertCell().textContent = "نص";
  }
  const inserted = insertEditorNode(table);
  editorSelectedCell = inserted?.querySelector("td") || null;
}

function modifyEditorTable(action) {
  const editor = $(".lesson-editor-content");
  const cell = editorSelectedCell;
  if (!editor || !cell || !editor.contains(cell)) {
    notify("حدد خلية في الجدول أولًا.");
    return;
  }
  const table = cell.closest("table");
  const row = cell.closest("tr");
  const rowIndex = row.rowIndex;
  const cellIndex = cell.cellIndex;
  if (action === "add-row") {
    const newRow = table.insertRow(rowIndex + 1);
    for (let index = 0; index < row.cells.length; index += 1) newRow.insertCell().innerHTML = "<br>";
    editorSelectedCell = newRow.cells[Math.min(cellIndex, newRow.cells.length - 1)];
  } else if (action === "delete-row") {
    if (table.rows.length === 1) table.remove();
    else table.deleteRow(rowIndex);
    editorSelectedCell = null;
  } else if (action === "add-column") {
    [...table.rows].forEach((tableRow) => {
      tableRow.insertCell(Math.min(cellIndex + 1, tableRow.cells.length)).innerHTML = "<br>";
    });
    editorSelectedCell = table.rows[rowIndex].cells[Math.min(cellIndex + 1, table.rows[rowIndex].cells.length - 1)];
  } else if (action === "delete-column") {
    [...table.rows].forEach((tableRow) => {
      if (tableRow.cells[cellIndex]) tableRow.deleteCell(cellIndex);
    });
    if (!table.rows.length || !table.rows[0].cells.length) table.remove();
    editorSelectedCell = null;
  }
  persistRichEditor();
}

function applyEditorImageSize(size) {
  const editor = $(".lesson-editor-content");
  if (!editor || !editorSelectedImage || !editor.contains(editorSelectedImage)) {
    notify("حدد صورة في الصفحة أولًا.");
    return;
  }
  if (!["25%", "50%", "75%", "100%"].includes(size)) return;
  editorSelectedImage.style.width = size;
  editorSelectedImage.style.maxWidth = "100%";
  persistRichEditor();
}

function applyEditorImageAlignment(alignment) {
  const editor = $(".lesson-editor-content");
  const image = editorSelectedImage;
  if (!editor || !image || !editor.contains(image) || !["right", "center", "left"].includes(alignment)) {
    notify("حدد صورة في الصفحة أولًا.");
    return;
  }
  image.style.marginLeft = alignment === "right" ? "auto" : alignment === "center" ? "auto" : "0";
  image.style.marginRight = alignment === "left" ? "auto" : alignment === "center" ? "auto" : "0";
  persistRichEditor();
}

function insertLessonRichImage(file, pageId) {
  if (!file) return;
  if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type)) {
    notify("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
    return;
  }
  if (file.size > 1_000_000) {
    notify("الحد الأقصى لحجم الصورة 1 ميغابايت.");
    return;
  }
  readSmallFile(file, 1_000_000).then((source) => {
    const page = editorPage();
    if (!page || page.id !== pageId || !isLessonImageDataUrl(source)) {
      notify("تعذر إدراج الصورة في الصفحة.");
      return;
    }
    const image = document.createElement("img");
    image.src = source;
    image.alt = file.name;
    image.style.width = "60%";
    image.style.maxWidth = "100%";
    editorSelectedImage = insertEditorNode(image);
  }).catch((error) => notify(error.message));
}
