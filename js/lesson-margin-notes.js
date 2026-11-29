let editorMarginNoteTarget = null;

function snapshotEditorPageContent() {
  const page = editorPage();
  return page ? {
    page,
    html: page.html,
    richContent: page.richContent,
    hasText: Object.prototype.hasOwnProperty.call(page, "text"),
    text: page.text,
  } : null;
}

function restoreEditorPageContent(snapshot) {
  if (!snapshot) return;
  snapshot.page.html = snapshot.html;
  snapshot.page.richContent = snapshot.richContent;
  if (snapshot.hasText) snapshot.page.text = snapshot.text;
  else delete snapshot.page.text;
}

function openEditorMarginNoteForm(noteElement = null) {
  const editor = $(".lesson-editor-content");
  if (!editor || readerMode !== "edit" || state.role !== "teacher") return;
  const editing = Boolean(noteElement);
  if (editing && (!editor.contains(noteElement) || !noteElement.matches("[data-lesson-margin-note]"))) {
    notify("تعذر العثور على الهامش المطلوب.");
    return;
  }
  if (!editing) {
    rememberEditorSelection();
    const restoredEditor = restoreEditorSelection();
    const selection = window.getSelection();
    if (!restoredEditor || !selection?.rangeCount || selection.isCollapsed || !selection.toString().trim()) {
      notify("حدد كلمة أو عبارة في المحرر لإضافة هامش.");
      return;
    }
    const range = selection.getRangeAt(0);
    if (range.cloneContents().querySelector("p,div,blockquote,h1,h2,h3,h4,ul,ol,li,table,pre")) {
      notify("حدد نصًا داخل فقرة واحدة لإضافة الهامش.");
      return;
    }
  }
  editorMarginNoteTarget = noteElement;
  openModal(editing ? "تعديل الهامش المرجعي" : "إضافة هامش مرجعي", `<form>
    <label class="field"><span>المصدر أو الملاحظة</span><textarea name="note" maxlength="500" rows="4" required>${escapeHTML(noteElement?.dataset.lessonMarginNote || "")}</textarea></label>
    <div class="form-actions"><button class="button" type="submit">${editing ? "حفظ الهامش" : "إضافة الهامش"}</button>${editing ? '<button class="button danger" type="button" data-action="delete-editor-margin-note">حذف الهامش</button>' : ""}<button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const note = String(formData.get("note") || "").trim();
    if (!note) {
      notify("اكتب نص الهامش أو المصدر.");
      return;
    }
    if (editing) {
      if (!editor.contains(noteElement)) {
        notify("تعذر العثور على الهامش المطلوب.");
        return;
      }
      const pageSnapshot = snapshotEditorPageContent();
      const previousNote = noteElement.dataset.lessonMarginNote;
      const previousTitle = noteElement.title;
      noteElement.dataset.lessonMarginNote = note.slice(0, 500);
      noteElement.title = note.slice(0, 500);
      noteElement.classList.add("lesson-margin-note");
      if (!persistRichEditor()) {
        noteElement.dataset.lessonMarginNote = previousNote;
        noteElement.title = previousTitle;
        restoreEditorPageContent(pageSnapshot);
        notify("تعذر حفظ الهامش محليًا.");
        return;
      }
    } else {
      const restoredEditor = restoreEditorSelection();
      const selection = window.getSelection();
      if (!restoredEditor || !selection?.rangeCount || selection.isCollapsed) {
        notify("انتهى التحديد. حدد النص مرة أخرى ثم أضف الهامش.");
        return;
      }
      const range = selection.getRangeAt(0);
      if (!restoredEditor.contains(range.commonAncestorContainer)
        || range.cloneContents().querySelector("p,div,blockquote,h1,h2,h3,h4,ul,ol,li,table,pre")) {
        notify("حدد نصًا داخل فقرة واحدة لإضافة الهامش.");
        return;
      }
      const marker = document.createElement("span");
      marker.className = "lesson-margin-note";
      marker.dataset.lessonMarginNote = note.slice(0, 500);
      marker.title = note.slice(0, 500);
      const pageSnapshot = snapshotEditorPageContent();
      marker.append(range.extractContents());
      range.insertNode(marker);
      const nextRange = document.createRange();
      nextRange.setStartAfter(marker);
      nextRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(nextRange);
      rememberEditorSelection();
      if (!persistRichEditor()) {
        marker.replaceWith(...marker.childNodes);
        restoreEditorPageContent(pageSnapshot);
        notify("تعذر حفظ الهامش محليًا.");
        return;
      }
    }
    closeModal();
    editorMarginNoteTarget = null;
    notify(editing ? "تم تحديث الهامش." : "تمت إضافة الهامش.");
  });
}

function deleteEditorMarginNote() {
  const editor = $(".lesson-editor-content");
  const noteElement = editorMarginNoteTarget;
  if (!editor || !noteElement || !editor.contains(noteElement)) {
    notify("تعذر العثور على الهامش المطلوب.");
    return;
  }
  const parent = noteElement.parentNode;
  const nextSibling = noteElement.nextSibling;
  const backup = noteElement.cloneNode(true);
  const pageSnapshot = snapshotEditorPageContent();
  const children = [...noteElement.childNodes];
  noteElement.replaceWith(...children);
  if (!persistRichEditor()) {
    children.forEach((node) => node.remove());
    parent.insertBefore(backup, nextSibling);
    restoreEditorPageContent(pageSnapshot);
    notify("تعذر حفظ حذف الهامش.");
    return;
  }
  editorMarginNoteTarget = null;
  closeModal();
  notify("تم حذف الهامش مع الإبقاء على النص.");
}
