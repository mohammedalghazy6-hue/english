function render() {
  if (state.authenticated) {
    $("#sidebar").hidden = false;
    $(".main-column").style.width = "";
    $(".main-column").style.marginRight = "";
  }
  renderShell();
  renderPage();
  buildPinterestWidgets();
  renderNotifications();
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-page], [data-action], [data-role], [data-login-role], [data-settings-area], [data-settings-category], [data-list-filter], [data-event-action]");
  if (!target) return;
  if (target.dataset.listFilter) {
    state.listFilters[target.dataset.listFilter] = target.dataset.filterValue;
    save(); render();
    return;
  }
  if (target.dataset.settingsArea) {
    state.settingsArea = target.dataset.settingsArea;
    state.settingsCategory = "";
    save(); render();
    return;
  }
  if (target.dataset.settingsCategory) {
    state.settingsCategory = target.dataset.settingsCategory;
    save(); render();
    return;
  }
  if (target.dataset.eventAction === "toggle") {
    if (state.role !== "teacher") return;
    const events = getEventSettings();
    const event = events.find((item) => item.id === target.dataset.eventId);
    if (!event) return;
    event.active = !event.active;
    if (saveEventSettings(events)) {
      render();
      notify(event.active ? "تم تفعيل الفعالية." : "تم إلغاء الفعالية.");
    }
    return;
  }
  if (target.dataset.page) {
    activeLessonId = "";
    readerMode = "read";
    state.page = target.dataset.page;
    save(); render();
    closeSidebar();
    return;
  }
  if (target.dataset.loginRole) {
    if (window.itqanFirebaseAuthReady && window.ItqanFirebase) {
      window.itqanFirebaseAuthError = "";
      const status = $("#login-form [role='status']");
      if (status) status.textContent = "";
    }
    renderLoginFields(target.dataset.loginRole);
    return;
  }
  const id = target.dataset.id;
  switch (target.dataset.action) {
    case "toggle-saved-student-accounts":
      toggleSavedStudentAccounts();
      break;
    case "use-saved-student-account":
      useSavedStudentAccount(Number(target.dataset.accountIndex), target);
      break;
    case "delete-saved-student-account":
      deleteSavedStudentAccount(Number(target.dataset.accountIndex));
      break;
    case "logout":
      if (!window.ItqanFirebase) {
        notify("خدمة تسجيل الدخول غير متاحة.");
        break;
      }
      window.ItqanFirebase.signOut().catch((error) => notify(window.ItqanFirebase.getErrorMessage(error)));
      break;
    case "back-to-lessons":
      exitReaderFullscreen();
      activeLessonId = "";
      readerMode = "read";
      readerPanel = "";
      state.page = lessonReturnPage || "lessons";
      save(); render(); window.scrollTo(0, 0);
      break;
    case "reader-home":
      exitReaderFullscreen();
      activeLessonId = "";
      readerMode = "read";
      readerPanel = "";
      state.page = "home";
      save(); render(); window.scrollTo(0, 0);
      break;
    case "toggle-reader-panel":
      readerPanel = readerPanel === target.dataset.panel ? "" : target.dataset.panel;
      render();
      break;
    case "open-question-bank":
      if (state.role !== "teacher") break;
      activeLessonId = "";
      readerMode = "read";
      state.page = "questionBank";
      save(); render();
      break;
    case "add-lesson-question-by-code":
      openAddLessonQuestionByCode();
      break;
    case "remove-lesson-question":
      removeQuestionFromLesson(target.dataset.code);
      break;
    case "new-lesson-flashcard":
      openLessonFlashcardForm();
      break;
    case "delete-lesson-flashcard":
      deleteLessonFlashcard(target.dataset.cardId);
      break;
    case "flip-lesson-flashcard": {
      const card = target.closest(".lesson-flashcard");
      if (card) {
        card.classList.toggle("is-flipped");
        target.setAttribute("aria-pressed", String(card.classList.contains("is-flipped")));
        target.textContent = card.classList.contains("is-flipped") ? "عرض السؤال" : "إظهار الإجابة";
      }
      break;
    }
    case "copy-question-code":
      copyQuestionCode(target.dataset.code);
      break;
    case "close-reader-panel":
      readerPanel = "";
      render();
      break;
    case "go-to-reader-page": {
      const pageIndex = Number(target.dataset.pageIndex);
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const totalPages = lesson ? getLessonPages(lesson).length + 1 : 0;
      if (Number.isInteger(pageIndex) && pageIndex >= 0 && pageIndex < totalPages) {
        readerPageIndex = normalizeReaderPageIndex(pageIndex, totalPages);
        saveReaderPosition(activeLessonId, readerPageIndex);
        readerPanel = "";
        render();
        if (target.dataset.annotationId) {
          requestAnimationFrame(() => {
            const annotation = $$(".reader-rich-body [data-reader-annotation-id]")
              .find((element) => element.dataset.readerAnnotationId === target.dataset.annotationId);
            annotation?.scrollIntoView({ block: "center", behavior: "smooth" });
          });
        }
      }
      break;
    }
    case "jump-to-reader-page": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const totalPages = lesson ? getLessonPages(lesson).length + 1 : 0;
      const requestedPage = Number($("[data-reader-page-input]")?.value);
      if (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > totalPages) {
        notify(`أدخل رقم صفحة بين 1 و${totalPages}.`);
        break;
      }
      readerPageIndex = normalizeReaderPageIndex(requestedPage - 1, totalPages);
      readerPanel = "";
      saveReaderPosition(activeLessonId, readerPageIndex);
      render();
      break;
    }
    case "reader-page-step": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const totalPages = lesson ? getLessonPages(lesson).length + 1 : 0;
      const preferences = getReaderPreferences();
      const displayMode = state.role === "teacher" ? preferences.displayMode : "single";
      const displayed = getReaderDisplayedPageIndices(readerPageIndex, totalPages, displayMode);
      const lastDisplayed = displayed[displayed.length - 1];
      const step = Number(target.dataset.step);
      if (displayMode === "double") {
        readerPageIndex = step > 0
          ? (readerPageIndex === 0 ? 1 : Math.min(readerPageIndex + 2, totalPages - 1))
          : (readerPageIndex <= 1 ? 0 : readerPageIndex - 2);
      } else {
        readerPageIndex = Math.max(0, Math.min(readerPageIndex + step, totalPages - 1));
      }
      if (readerPageIndex === lastDisplayed && step > 0) break;
      readerPageIndex = normalizeReaderPageIndex(readerPageIndex, totalPages, displayMode);
      saveReaderPosition(activeLessonId, readerPageIndex);
      render();
      break;
    }
    case "reader-zoom":
      readerZoom = Math.max(60, Math.min(150, readerZoom + Number(target.dataset.step)));
      render();
      break;
    case "toggle-reader-bookmark": {
      const bookmarks = getReaderBookmarks(activeLessonId);
      const previous = [...bookmarks];
      state.lessonReader.bookmarks[activeLessonId] = bookmarks.includes(readerPageIndex)
        ? bookmarks.filter((index) => index !== readerPageIndex)
        : [...bookmarks, readerPageIndex].sort((a, b) => a - b);
      if (!save()) {
        state.lessonReader.bookmarks[activeLessonId] = previous;
        break;
      }
      saveReaderPosition(activeLessonId, readerPageIndex);
      render();
      break;
    }
    case "toggle-reader-display": {
      const preferences = getReaderPreferences();
      const displayMode = preferences.displayMode === "single" ? "double" : "single";
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (lesson) readerPageIndex = normalizeReaderPageIndex(readerPageIndex, getLessonPages(lesson).length + 1, displayMode);
      if (setReaderPreference("displayMode", displayMode)) saveReaderPosition(activeLessonId, readerPageIndex);
      break;
    }
    case "toggle-reader-header":
      setReaderPreference("showHeader", !getReaderPreferences().showHeader);
      break;
    case "toggle-reader-controls":
      setReaderPreference("showControls", !getReaderPreferences().showControls);
      break;
    case "show-reader-tools":
      setReaderPreferences({ showHeader: true, showControls: true });
      break;
    case "highlight-reader-selection":
      if (addReaderAnnotation(getReaderSelection(), { color: target.dataset.color })) {
        render();
        notify("تم تظليل النص وحفظه محليًا.");
      } else notify("حدد نصًا داخل صفحة الدرس أولًا.");
      break;
    case "comment-reader-selection":
      openReaderCommentForm();
      break;
    case "copy-reader-selection":
      copyReaderSelection();
      break;
    case "delete-reader-annotation":
      removeReaderAnnotation(Number(target.dataset.pageIndex), target.dataset.annotationId);
      break;
    case "toggle-reader-fullscreen":
      toggleReaderFullscreen();
      break;
    case "print-reader-page":
      printLessonReader("page");
      break;
    case "print-reader-lesson":
      printLessonReader("all");
      break;
    case "edit-lesson-pages": {
      if (state.role !== "teacher") break;
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson) break;
      const pages = ensureLessonPages(lesson);
      readerMode = "edit";
      readerPanel = "";
      if (pages.length && readerPageIndex === 0) readerPageIndex = 1;
      save(); render();
      break;
    }
    case "open-book-builder": {
      if (state.role !== "teacher") break;
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson) break;
      ensureLessonBook(lesson);
      bookBuilderTab = "identity";
      bookBuilderSelectedNode = "";
      readerMode = "book-builder";
      save(); render();
      break;
    }
    case "close-book-builder":
      readerMode = "read";
      render();
      break;
    case "book-builder-tab":
      if (["identity", "preliminaries", "structure", "design", "print", "templates"].includes(target.dataset.tab)) {
        bookBuilderTab = target.dataset.tab;
        render();
      }
      break;
    case "book-print-preview":
      if (state.role !== "teacher") break;
      readerMode = "book-preview";
      render();
      break;
    case "close-book-preview":
      readerMode = "book-builder";
      render();
      break;
    case "book-add-node": {
      if (state.role !== "teacher") break;
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson) break;
      const added = addBookStructureNode(
        lesson,
        $("[data-book-node-type]")?.value,
        $("#book-node-parent")?.value || "",
        $("#book-node-title")?.value || "",
      );
      if (added) {
        render();
        notify("تمت إضافة العنصر إلى الهيكل.");
      }
      break;
    }
    case "book-select-node":
      bookBuilderSelectedNode = target.dataset.nodeId || "";
      render();
      break;
    case "book-delete-node": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson) break;
      const node = ensureLessonBook(lesson).structure.find((item) => item.id === target.dataset.nodeId);
      if (!node || !window.confirm(`حذف "${node.title}" وجميع العناصر التابعة له؟`)) break;
      deleteBookStructureNode(lesson, node.id);
      if (save()) {
        render();
        notify("تم حذف العنصر والارتباطات التابعة له.");
      }
      break;
    }
    case "remove-book-cover-image":
      removeBookCoverImage(target.dataset.coverSide);
      break;
    case "apply-book-preset": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (lesson && applyBookPreset(lesson, target.dataset.templateId) && save()) {
        render();
        notify("تم تطبيق قالب التصميم.");
      }
      break;
    }
    case "save-book-template": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (lesson && saveBookTemplate(lesson, $("#book-template-name")?.value)) render();
      break;
    }
    case "manage-lesson-fonts":
      if (state.role === "teacher") openLessonFontManager();
      break;
    case "manage-lesson-images":
      openLessonImageManager(id);
      break;
    case "rename-lesson":
      if (state.role === "teacher") renameLessonModal(state.lessons.find((item) => item.id === id));
      break;
    case "copy-lesson-to-clipboard":
      if (state.role === "teacher") copyLessonToClipboard(id);
      break;
    case "paste-lesson":
      if (state.role === "teacher") pasteLessonFromClipboard();
      break;
    case "move-managed-image":
      moveLessonManagedImage(target.dataset.pageId, Number(target.dataset.mediaIndex), Number(target.dataset.direction));
      break;
    case "compress-managed-image":
      compressLessonManagedImage(target.dataset);
      break;
    case "delete-managed-image":
      deleteLessonManagedImage(target.dataset);
      break;
    case "apply-saved-book-template": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (lesson && applySavedBookTemplate(lesson, target.dataset.templateId) && save()) {
        render();
        notify("تم تطبيق القالب المحفوظ.");
      }
      break;
    }
    case "delete-book-template": {
      const template = state.bookTemplates.find((item) => item.id === target.dataset.templateId);
      if (!template || !window.confirm(`حذف القالب "${template.name}"؟`)) break;
      state.bookTemplates = state.bookTemplates.filter((item) => item.id !== template.id);
      if (save()) {
        render();
        notify("تم حذف القالب.");
      }
      break;
    }
    case "close-lesson-editor":
    case "preview-editor-page":
      readerMode = "read";
      save(); render();
      break;
    case "select-editor-page":
      readerPageIndex = Number(target.dataset.pageIndex) + 1;
      render();
      break;
    case "add-editor-page": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson || state.role !== "teacher") break;
      const pages = ensureLessonPages(lesson);
      const index = readerPageIndex === 0 ? 0 : Math.min(readerPageIndex, pages.length);
      const pageType = target.dataset.pageType === "youtube" ? "youtube" : "content";
      const page = {
        id: createLessonPageId(lesson),
        title: pageType === "youtube" ? "فيديو YouTube" : `صفحة ${index + 1}`,
        ...(pageType === "youtube" ? { pageType, youtubeUrl: "", videoId: "" } : {}),
        html: "",
        text: "",
        media: [],
        layout: normalizeLessonPageLayout(),
      };
      pages.splice(index, 0, page);
      const insertedReaderIndex = index + 1;
      remapLessonReaderReferences(lesson.id, (pageIndex) => pageIndex === 0 ? 0 : pageIndex >= insertedReaderIndex ? pageIndex + 1 : pageIndex);
      readerPageIndex = index + 1;
      save(); render();
      break;
    }
    case "move-editor-page": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson || state.role !== "teacher") break;
      const pages = ensureLessonPages(lesson);
      const index = Number(target.dataset.pageIndex);
      const next = index + Number(target.dataset.direction);
      if (index >= 0 && next >= 0 && index < pages.length && next < pages.length) {
        [pages[index], pages[next]] = [pages[next], pages[index]];
        remapLessonReaderReferences(lesson.id, (pageIndex) => {
          if (pageIndex === 0) return 0;
          const contentIndex = pageIndex - 1;
          if (contentIndex === index) return next + 1;
          if (index < next && contentIndex > index && contentIndex <= next) return pageIndex - 1;
          if (index > next && contentIndex >= next && contentIndex < index) return pageIndex + 1;
          return pageIndex;
        });
        if (readerPageIndex - 1 === index) readerPageIndex = next + 1;
        else if (readerPageIndex - 1 === next) readerPageIndex = index + 1;
        save(); render();
      }
      break;
    }
    case "delete-editor-page": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      if (!lesson || state.role !== "teacher") break;
      const pages = ensureLessonPages(lesson);
      const index = Number(target.dataset.pageIndex);
      if (index < 0 || index >= pages.length || !window.confirm("حذف هذه الصفحة؟")) break;
      pages.splice(index, 1);
      const deletedReaderIndex = index + 1;
      remapLessonReaderReferences(lesson.id, (pageIndex) => {
        if (pageIndex === 0) return 0;
        if (pageIndex === deletedReaderIndex) return null;
        return pageIndex > deletedReaderIndex ? pageIndex - 1 : pageIndex;
      });
      readerPageIndex = pages.length ? Math.min(index + 1, pages.length) : 0;
      const saved = save();
      render();
      if (saved) notify("تم حذف الصفحة.");
      break;
    }
    case "remove-editor-media": {
      if (state.role !== "teacher") break;
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const page = lesson?.pages?.[Number(target.dataset.pageIndex)];
      const mediaIndex = Number(target.dataset.mediaIndex);
      if (!page || mediaIndex < 0 || mediaIndex >= page.media.length) break;
      page.media.splice(mediaIndex, 1);
      save(); render();
      break;
    }
    case "add-page-flashcard":
      openLessonPageFlashcardForm(target.dataset.pageId);
      break;
    case "edit-page-flashcard":
      openLessonPageFlashcardForm(target.dataset.pageId, target.dataset.cardId);
      break;
    case "delete-page-flashcard":
      deleteLessonPageFlashcard(target.dataset.pageId, target.dataset.cardId);
      break;
    case "flip-page-flashcard": {
      const card = target.closest(".page-flashcard");
      if (!card) break;
      const flipped = card.classList.toggle("is-flipped");
      target.textContent = flipped ? "عرض النص" : "عرض الترجمة";
      target.setAttribute("aria-pressed", String(flipped));
      $(".page-flashcard-front", card)?.setAttribute("aria-hidden", String(flipped));
      $(".page-flashcard-back", card)?.setAttribute("aria-hidden", String(!flipped));
      break;
    }
    case "play-page-flashcard-audio": {
      const audio = target.closest(".page-flashcard")?.querySelector("audio");
      if (!audio) {
        speakPageFlashcardText(target.dataset.flashcardText);
        break;
      }
      audio.currentTime = 0;
      audio.play().catch((error) => {
        console.error("تعذر تشغيل صوت البطاقة:", error);
        notify("تعذر تشغيل صوت البطاقة في هذا المتصفح.");
      });
      break;
    }
    case "speak-lesson-page": {
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
      if (!page || !page.textToSpeechEnabled) break;
      const text = typeof page.text === "string"
        ? page.text
        : new DOMParser().parseFromString(sanitizeLessonEditorHtml(page.html), "text/html").body.textContent;
      if (!text.trim()) {
        notify("لا يوجد نص قابل للنطق في هذه الصفحة.");
        break;
      }
      speakPageFlashcardText(text);
      break;
    }
    case "add-page-matching":
      openLessonPageMatchingForm(target.dataset.pageId);
      break;
    case "edit-page-matching":
      openLessonPageMatchingForm(target.dataset.pageId, target.dataset.questionId);
      break;
    case "delete-page-matching":
      deleteLessonPageMatching(target.dataset.pageId, target.dataset.questionId);
      break;
    case "shuffle-page-matching-editor":
      shuffleLessonPageMatching(target.dataset.pageId, target.dataset.questionId);
      break;
    case "add-page-multiple-choice":
      openLessonPageMultipleChoiceForm(target.dataset.pageId);
      break;
    case "edit-page-multiple-choice":
      openLessonPageMultipleChoiceForm(target.dataset.pageId, target.dataset.questionId);
      break;
    case "delete-page-multiple-choice":
      deleteLessonPageMultipleChoiceQuestion(target.dataset.pageId, target.dataset.questionId);
      break;
    case "add-page-multiple-choice-option":
      addPageMultipleChoiceOption();
      break;
    case "remove-page-multiple-choice-option":
      removePageMultipleChoiceOption(target);
      break;
    case "submit-page-multiple-choice":
      submitLessonPageMultipleChoiceQuestion(target);
      break;
    case "withdraw-page-multiple-choice":
      withdrawLessonPageMultipleChoiceResponse(target);
      break;
    case "add-page-writing-question":
      openLessonPageWritingQuestionForm(target.dataset.pageId);
      break;
    case "edit-page-writing-question":
      openLessonPageWritingQuestionForm(target.dataset.pageId, target.dataset.questionId);
      break;
    case "delete-page-writing-question":
      deleteLessonPageWritingQuestion(target.dataset.pageId, target.dataset.questionId);
      break;
    case "check-page-writing-question":
      checkLessonPageWritingAnswer(target);
      break;
    case "retry-page-writing-question":
      retryLessonPageWritingQuestion(target);
      break;
    case "toggle-page-writing-hint":
      toggleLessonPageWritingHint(target);
      break;
    case "add-matching-form-card":
      addMatchingFormCard(target.dataset.side);
      break;
    case "remove-matching-form-card":
      removeMatchingFormCard(target);
      break;
    case "matching-card": {
      const question = target.closest(".page-matching-question");
      if (!question || target.disabled || target.classList.contains("matched")) break;
      const side = target.dataset.side;
      const feedback = $(".page-matching-feedback", question);
      if (side === "a") {
        $$(".matching-card-a.is-selected", question).forEach((card) => card.classList.remove("is-selected"));
        target.classList.add("is-selected");
        question.dataset.selectedCardA = target.dataset.cardId;
        if (feedback) feedback.textContent = "اختر البطاقة المناسبة من القسم B.";
        break;
      }
      const selectedCardA = question.dataset.selectedCardA;
      if (!selectedCardA) {
        if (feedback) feedback.textContent = "اختر بطاقة من القسم A أولًا.";
        break;
      }
      const selected = $$(".matching-card-a", question).find((card) => card.dataset.cardId === selectedCardA);
      if (selected?.dataset.matchId === target.dataset.cardId) {
        selected.classList.remove("is-selected");
        selected.classList.add("matched");
        target.classList.add("matched");
        selected.disabled = true;
        target.disabled = true;
        question.dataset.selectedCardA = "";
        const remaining = $$(".matching-card-a", question).filter((card) => !card.disabled).length;
        if (feedback) feedback.textContent = remaining ? "إجابة صحيحة، تابع بقية البطاقات." : "أحسنت! أكملت سؤال المزاوجة.";
      } else {
        selected?.classList.remove("is-selected");
        question.dataset.selectedCardA = "";
        if (feedback) feedback.textContent = "هذه المطابقة غير صحيحة. حاول مرة أخرى.";
      }
      break;
    }
    case "shuffle-page-matching": {
      const question = target.closest(".page-matching-question");
      const list = $(".matching-card-list[data-side='b']", question);
      if (!list) break;
      const cards = $$(".matching-card", list);
      for (let index = cards.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [cards[index], cards[randomIndex]] = [cards[randomIndex], cards[index]];
      }
      if (cards.length > 1 && cards.every((card, index) => card === $$(".matching-card", list)[index])) {
        cards.push(cards.shift());
      }
      cards.forEach((card) => list.append(card));
      break;
    }
    case "trigger-editor-image":
      $("#lesson-page-image")?.click();
      break;
    case "trigger-rich-editor-image":
      rememberEditorSelection();
      $("#lesson-rich-image")?.click();
      break;
    case "editor-command":
      applyEditorCommand(target.dataset.command);
      break;
    case "editor-margin-note":
      openEditorMarginNoteForm();
      break;
    case "delete-editor-margin-note":
      deleteEditorMarginNote();
      break;
    case "editor-insert-table":
      insertEditorTable();
      break;
    case "editor-table":
      modifyEditorTable(target.dataset.tableAction);
      break;
    case "editor-image-align":
      applyEditorImageAlignment(target.dataset.alignment);
      break;
    case "editor-insert-symbol":
      insertEditorSymbol(target.dataset.symbol);
      break;
    case "insert-editor-pinterest": {
      if (state.role !== "teacher" || readerMode !== "edit") break;
      const lesson = state.lessons.find((item) => item.id === activeLessonId);
      const page = lesson && getLessonPages(lesson).find((item) => item.id === $(".lesson-editor-content")?.dataset.pageId);
      const media = pinterestMedia($(".editor-pinterest-url")?.value.trim());
      if (!page) break;
      if (!media) {
        notify("أدخل رابط منشور Pinterest يحتوي على رقم المنشور، أو رابط صورة من i.pinimg.com.");
        break;
      }
      const item = { id: createLessonMediaId(page, "pinterest"), ...media };
      page.media.push(item);
      if (!save()) {
        page.media.pop();
        break;
      }
      render();
      notify(media.type === "pinterest-image"
        ? "تمت إضافة صورة Pinterest إلى الصفحة."
        : "تمت إضافة محتوى Pinterest إلى الصفحة.");
      break;
    }
    case "new-lesson": newLessonModal(); break;
    case "edit-lesson": newLessonModal(state.lessons.find((item) => item.id === id)); break;
    case "duplicate-lesson": {
      const lesson = state.lessons.find((item) => item.id === id);
      if (lesson) newLessonModal(lesson, true);
      break;
    }
    case "toggle-lesson-visibility": {
      if (state.role !== "teacher") break;
      const lesson = state.lessons.find((item) => item.id === id);
      if (lesson) {
        const wasHidden = lesson.hidden;
        const previousVisibility = lesson.visibility;
        const shouldDisable = !(lesson.hidden || lesson.visibility === "draft");
        lesson.hidden = shouldDisable;
        lesson.visibility = shouldDisable ? "draft" : "published";
        if (!save()) {
          lesson.hidden = wasHidden;
          lesson.visibility = previousVisibility;
          break;
        }
        render();
        notify(shouldDisable ? "تم تعطيل الدرس وإخفاؤه عن الطلاب." : "تم تفعيل الدرس وإظهاره للطلاب.");
      }
      break;
    }
    case "new-task": newTaskModal(target.dataset.kind); break;
    case "edit-task": {
      const key = target.dataset.kind === "exam" ? "exams" : "homework";
      newTaskModal(target.dataset.kind, state[key].find((item) => item.id === id));
      break;
    }
    case "duplicate-task": {
      const key = target.dataset.kind === "exam" ? "exams" : "homework";
      const task = state[key].find((item) => item.id === id);
      if (task) newTaskModal(target.dataset.kind, task, true);
      break;
    }
    case "add-assignment-option": addAssignmentOption(); break;
    case "remove-assignment-option": removeAssignmentOption(target); break;
    case "add-assignment-pair": addAssignmentPair(); break;
    case "remove-assignment-pair": removeAssignmentPair(target); break;
    case "shuffle-assignment-matching": shuffleAssignmentMatching(target); break;
    case "toggle-assignment-hint": {
      const hint = document.getElementById(target.getAttribute("aria-controls"));
      if (hint) {
        hint.hidden = !hint.hidden;
        target.setAttribute("aria-expanded", String(!hint.hidden));
        target.textContent = hint.hidden ? "عرض التلميح" : "إخفاء التلميح";
      }
      break;
    }
    case "start-task-recording": startTaskRecording(target); break;
    case "stop-task-recording": stopTaskRecording(); break;
    case "clear-task-recording": clearTaskRecording(target); break;
    case "withdraw-task-response": withdrawTaskResponse(id); break;
    case "open-settings":
      state.page = "settings";
      state.settingsArea = target.dataset.area;
      state.settingsCategory = "";
      save(); render();
      break;
    case "new-student": newStudentModal(); break;
    case "edit-student": editStudentModal(id); break;
    case "new-question": editQuestionModal(); break;
    case "edit-question": editQuestionModal(state.questions.find((item) => item.id === id)); break;
    case "duplicate-question": {
      const question = state.questions.find((item) => item.id === id);
      if (question) {
        const previous = [...state.questions];
        state.questions.splice(state.questions.indexOf(question) + 1, 0, { ...question, id: `question-${Date.now()}`, code: createQuestionCode() });
        if (!save()) {
          state.questions = previous;
          break;
        }
        render(); notify("تم نسخ السؤال.");
      }
      break;
    }
    case "delete-question":
      if (window.confirm("حذف هذا السؤال من بنك الأسئلة؟")) {
        const question = state.questions.find((item) => item.id === id);
        const previousQuestions = [...state.questions];
        const previousLessonCodes = state.lessons.map((lesson) => [lesson, Array.isArray(lesson.questionCodes) ? [...lesson.questionCodes] : null]);
        const previousResponses = { ...state.lessonLearning.responses };
        state.lessons.forEach((lesson) => {
          if (question && Array.isArray(lesson.questionCodes)) {
            lesson.questionCodes = lesson.questionCodes.filter((code) => code !== question.code);
          }
        });
        if (question) {
          Object.keys(state.lessonLearning.responses).forEach((key) => {
            if (key.endsWith(`:${question.code}`)) delete state.lessonLearning.responses[key];
          });
        }
        state.questions = state.questions.filter((item) => item.id !== id);
        if (!save()) {
          state.questions = previousQuestions;
          previousLessonCodes.forEach(([lesson, codes]) => {
            if (codes) lesson.questionCodes = codes;
            else delete lesson.questionCodes;
          });
          state.lessonLearning.responses = previousResponses;
          break;
        }
        render(); notify("تم حذف السؤال.");
      }
      break;
    case "move-question-up":
    case "move-question-down": {
      const index = state.questions.findIndex((item) => item.id === id);
      const next = index + (target.dataset.action === "move-question-up" ? -1 : 1);
      if (index >= 0 && next >= 0 && next < state.questions.length) {
        [state.questions[index], state.questions[next]] = [state.questions[next], state.questions[index]];
        save(); render();
      }
      break;
    }
    case "import-questions": $("#question-import").click(); break;
    case "export-questions": exportQuestions(); break;
    case "view-lesson": {
      const lesson = state.lessons.find((item) => item.id === id);
      if (lesson && (state.role === "teacher" || getLessonStatus(lesson) === "published")) {
        lessonReturnPage = state.page;
        activeLessonId = lesson.id;
        readerMode = "read";
        readerPageIndex = getSavedReaderPosition(lesson, getLessonPages(lesson).length + 1);
        readerZoom = 100;
        readerPanel = "";
        render(); window.scrollTo(0, 0);
      } else if (lesson) notify("هذا الدرس غير متاح حاليًا.");
      break;
    }
    case "delete-lesson":
      if (window.confirm("حذف هذا الدرس؟")) {
        state.lessons = state.lessons.filter((item) => item.id !== id);
        delete state.lessonReader.bookmarks[id];
        delete state.lessonReader.notes[id];
        delete state.lessonReader.positions[id];
        save(); render(); notify("تم حذف الدرس.");
      }
      break;
    case "delete-task": deleteTask(target.dataset.kind, id); break;
    case "toggle-task-visibility": {
      const key = target.dataset.kind === "exam" ? "exams" : "homework";
      const task = state[key].find((item) => item.id === id);
      if (task) {
        task.hidden = !task.hidden;
        save(); render(); notify(task.hidden ? "تم إخفاء العنصر عن الطلاب." : "أصبح العنصر ظاهرًا للطلاب.");
      }
      break;
    }
    case "redo-task": {
      const key = target.dataset.kind === "exam" ? "exams" : "homework";
      const previous = state[key].find((item) => item.id === id);
      if (previous) {
        state[key].unshift({ ...previous, id: `${target.dataset.kind}-${Date.now()}`, date: todayISO(), startAt: "", endAt: "", hidden: false });
        save(); render(); notify("أُعيد نشر العنصر ضمن عناصر اليوم.");
      }
      break;
    }
    case "solve-task": solveTaskModal((target.dataset.kind === "exam" ? state.exams : state.homework).find((item) => item.id === id), target.dataset.kind); break;
    case "clear-history":
      if (window.confirm("حذف سجل التسليمات لهذا العنصر؟")) {
        state.completions[id] = []; delete state.submissions[id]; save(); render(); notify("تم حذف السجل.");
      }
      break;
    case "read-notifications":
      state.notifications.forEach((item) => { item.read = true; }); save(); renderNotifications(); break;
    case "no-link": notify("لم تتم إضافة الرابط أو الملف بعد."); break;
    case "add-report-item":
      openReportItemModal(target.dataset.category);
      break;
    case "remove-report-item":
      removeReportItem(target.dataset.category, target.dataset.itemId);
      break;
    case "adjust-report-score": {
      if (state.role !== "teacher") break;
      const scores = state.scores[state.currentStudentId];
      const index = Number(target.dataset.scoreIndex);
      const delta = Number(target.dataset.delta);
      const categoryKey = target.dataset.category;
      if (!scores || !REPORT_CATEGORIES.some((category) => category.key === categoryKey) || !Number.isInteger(index) || ![-1, 1].includes(delta) || index < 0 || index >= scores.length) break;
      const previousScore = Number(scores[index] || 0);
      const nextScore = Math.max(0, Math.min(getReportMaxScore(categoryKey), previousScore + delta));
      if (nextScore === previousScore) break;
      scores[index] = nextScore;
      if (!save()) {
        scores[index] = previousScore;
        break;
      }
      render();
      notify(delta > 0 ? "تمت إضافة درجة." : "تم خصم درجة.");
      break;
    }
    case "print-report": window.print(); break;
    case "delete-student": deleteStudent(id); break;
    case "copy-student-code": {
      const input = $("#student-access-code");
      const code = target.dataset.code || input?.value;
      if (!code) break;
      if (!navigator.clipboard?.writeText) {
        if (input) input.select();
        notify(input ? "حدد الرمز وانسخه يدويًا." : "حدد الرمز الظاهر في الجدول وانسخه يدويًا.");
        break;
      }
      navigator.clipboard.writeText(code)
        .then(() => notify("تم نسخ رمز الطالب."))
        .catch((error) => {
          console.error("تعذر نسخ رمز الطالب:", error);
          notify("تعذر النسخ تلقائيًا. حدد الرمز وانسخه يدويًا.");
        });
      break;
    }
    case "close-modal": closeModal(); break;
  }
});

