let lessonClipboard = null;
let lessonIdCounter = 0;
let lessonMediaIdCounter = 0;

function createLessonId() {
  let id;
  do {
    lessonIdCounter += 1;
    id = `lesson-${Date.now()}-${lessonIdCounter}`;
  } while (state.lessons.some((lesson) => lesson.id === id));
  return id;
}

function createLessonMediaId(page, type) {
  let id;
  do {
    lessonMediaIdCounter += 1;
    id = `${page.id}-${type}-${Date.now()}-${lessonMediaIdCounter}`;
  } while (page.media.some((item) => item.id === id));
  return id;
}

function cloneLessonForPaste(lesson, options = {}) {
  const copy = JSON.parse(JSON.stringify(lesson));
  const nextId = options.id || createLessonId();
  const nextName = typeof options.name === "string" ? options.name : `${copy.name} - نسخة`;
  copy.id = nextId;
  copy.name = nextName;
  copy.date = options.date || todayISO();
  copy.visibility = options.visibility || "draft";
  copy.hidden = false;

  const nodeIds = new Map((copy.book?.structure || []).map((node, index) => [
    node.id,
    `${nextId}-node-${index + 1}`,
  ]));
  if (Array.isArray(copy.book?.structure)) {
    copy.book.structure = copy.book.structure.map((node, index) => ({
      ...node,
      id: nodeIds.get(node.id) || `${nextId}-node-${index + 1}`,
      parentId: nodeIds.get(node.parentId) || "",
    }));
  }
  if (Array.isArray(copy.pages)) {
    copy.pages = copy.pages.map((page, index) => ({
      ...page,
      id: `${nextId}-page-${index + 1}`,
      ...(page.sectionId ? { sectionId: nodeIds.get(page.sectionId) || "" } : {}),
      media: (Array.isArray(page.media) ? page.media : []).map((item, mediaIndex) => ({
        ...item,
        id: `${nextId}-page-${index + 1}-media-${mediaIndex + 1}`,
      })),
    }));
  }
  if (copy.book?.title === lesson.name) copy.book.title = nextName;
  return copy;
}

function hasLessonClipboard() {
  return Boolean(lessonClipboard);
}

function copyLessonToClipboard(lessonId) {
  const lesson = state.lessons.find((item) => item.id === lessonId);
  if (!lesson) {
    notify("تعذر العثور على الدرس لنسخه.");
    return false;
  }
  try {
    lessonClipboard = JSON.parse(JSON.stringify(lesson));
  } catch (error) {
    console.error("تعذر نسخ الدرس إلى الحافظة:", error);
    notify("تعذر نسخ بيانات الدرس.");
    return false;
  }
  notify(`تم نسخ «${lesson.name}». استخدم لصق الدرس لإنشاء نسخة.`);
  render();
  return true;
}

function pasteLessonFromClipboard() {
  if (!lessonClipboard) {
    notify("انسخ درسًا أولًا.");
    return false;
  }
  let pastedLesson;
  try {
    pastedLesson = cloneLessonForPaste(lessonClipboard);
  } catch (error) {
    console.error("تعذر تجهيز نسخة الدرس:", error);
    notify("تعذر تجهيز نسخة الدرس.");
    return false;
  }
  state.lessons.unshift(pastedLesson);
  if (!save()) {
    state.lessons.shift();
    return false;
  }
  render();
  notify("تم لصق الدرس كمسودة جديدة.");
  return true;
}
