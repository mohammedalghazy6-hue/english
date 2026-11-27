function todayISO() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function createDemoState() {
  const today = todayISO();
  const later = new Date();
  later.setDate(later.getDate() + 5);
  const past = new Date();
  past.setDate(past.getDate() - 3);
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const students = [];
  const scores = {};
  const reportItems = Object.fromEntries(REPORT_CATEGORIES.map((category) => [
    category.key,
    category.labels.map((name, index) => ({ id: `${category.key}-${index + 1}`, name })),
  ]));
  const defaultReportItems = REPORT_CATEGORIES.flatMap((category) => category.labels);
  const reportMaxScores = Object.fromEntries(REPORT_CATEGORIES.map((category) => [category.key, 100]));
  students.forEach((student, studentIndex) => {
    scores[student.id] = defaultReportItems.map((_, index) => Math.max(50, 95 - studentIndex * 7 - (index % 4) * 3));
  });
  return {
    authenticated: false,
    role: "student",
    currentStudentId: "",
    page: "home",
    listFilters: { lessons: "all", homework: "all", exams: "all" },
    settingsArea: "lessons",
    settingsCategory: "",
    teacher: {
      name: "معلم المنصة",
      email: "",
      specialization: "اللغة العربية واللغة الإنجليزية",
      avatar: "",
    },
    students,
    reportItems,
    reportMaxScores,
    lessons: [
      { id: "lesson-1", name: "التعريف باللغة العربية", description: "مدخل إلى جماليات اللغة العربية وأهميتها.", date: today, mode: "html", html: "<h1>التعريف باللغة العربية</h1><p>مرحبًا بك في هذا الدرس. تعرّف على مكانة اللغة العربية ومهارات استخدامها.</p>", bookName: "كتاب اللغة العربية", bookUrl: "", summaryName: "", summaryUrl: "" },
      { id: "lesson-2", name: "أساسيات قواعد اللغة", description: "مراجعة مبسطة لأهم القواعد والتراكيب.", date: iso(later), mode: "html", html: "<h1>أساسيات قواعد اللغة</h1><p>أهلًا بك في الدرس. تعرّف اليوم على الجملة الاسمية والجملة الفعلية.</p>", bookName: "", bookUrl: "", summaryName: "", summaryUrl: "" },
    ],
    homework: [
      { id: "homework-1", name: "تدريبات الجملة الاسمية", date: today, type: "اختيار من متعدد", content: "اختر الإجابة الصحيحة عن الجملة الاسمية.", maxAttempts: 3 },
      { id: "homework-2", name: "تلخيص الدرس الأول", date: iso(later), type: "كتابة نص", content: "اكتب ملخصًا قصيرًا لأهم أفكار الدرس.", maxAttempts: 2 },
      { id: "homework-3", name: "مراجعة المفردات", date: iso(past), type: "كتابة نص", content: "اكتب خمس مفردات جديدة تعلمتها.", maxAttempts: 1 },
    ],
    exams: [
      { id: "exam-1", name: "اختبار الوحدة الأولى", date: today, type: "اختيار من متعدد", content: "أجب عن أسئلة الوحدة الأولى.", maxAttempts: 2 },
      { id: "exam-2", name: "اختبار قواعد اللغة", date: iso(later), type: "مزاوجة", content: "صِل المصطلح بالتعريف المناسب.", maxAttempts: 1 },
    ],
    completions: { "homework-1": ["student-2"], "exam-1": ["student-3"] },
    attempts: { "student-2:homework-1": 1, "student-3:exam-1": 2 },
    submissions: {},
    questions: [
      { id: "question-1", prompt: "ما نوع الجملة التي تبدأ باسم؟", type: "اختيار من متعدد", answers: ["جملة اسمية", "جملة فعلية", "شبه جملة"], correct: "جملة اسمية", alternatives: "", explanation: "تبدأ الجملة الاسمية باسم.", references: "أساسيات قواعد اللغة" },
      { id: "question-2", prompt: "تبدأ الجملة الفعلية بفعل.", type: "صح أو خطأ", answers: ["صح", "خطأ"], correct: "صح", alternatives: "", explanation: "", references: "" },
    ],
    lessonReader: { bookmarks: {}, notes: {}, positions: {}, preferences: {} },
    settings: Object.fromEntries(Object.values(SETTINGS_CATALOG).flat(2).map((item) => [item.key, item.value])),
    scores,
    notifications: [
      { id: "notice-1", text: "أكمل عمر خالد واجب تدريبات الجملة الاسمية.", time: "اليوم", read: false },
      { id: "notice-2", text: "أنهت نورة محمد اختبار الوحدة الأولى.", time: "اليوم", read: false },
    ],
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...createDemoState(), ...JSON.parse(saved) };
  } catch (error) {
    console.error("تعذر استعادة بيانات العرض المحفوظة:", error);
    window.alert("تعذر فتح بيانات العرض المحفوظة. سيتم تحميل بيانات تجريبية جديدة.");
  }
  return createDemoState();
}

let state = loadState();
state.authenticated = false;
state.role = "student";
state.currentStudentId = "";
state.students = [];
state.teacher = {
  name: "معلم المنصة",
  email: "",
  specialization: "",
  avatar: "",
};
window.itqanFirebaseAuthReady = false;
window.itqanFirebaseAuthError = "";
if (!state.reportItems || typeof state.reportItems !== "object") state.reportItems = {};
if (!state.reportMaxScores || typeof state.reportMaxScores !== "object") state.reportMaxScores = {};
REPORT_CATEGORIES.forEach((category) => {
  const items = state.reportItems[category.key];
  state.reportItems[category.key] = (Array.isArray(items) ? items : category.labels.map((name, index) => ({ id: `${category.key}-${index + 1}`, name })))
    .filter((item) => item && typeof item.name === "string" && item.name.trim())
    .map((item, index) => ({
      id: typeof item.id === "string" && item.id ? item.id : `${category.key}-${index + 1}`,
      name: item.name.trim(),
    }));
  const maxScore = Number(state.reportMaxScores[category.key]);
  state.reportMaxScores[category.key] = Number.isSafeInteger(maxScore) && maxScore > 0 ? maxScore : 100;
});
function getReportMaxScore(categoryKey) {
  const maxScore = Number(state.reportMaxScores[categoryKey]);
  return Number.isSafeInteger(maxScore) && maxScore > 0 ? maxScore : 100;
}
if (!state.scores || typeof state.scores !== "object") state.scores = {};
const reportItemCount = REPORT_CATEGORIES.reduce((count, category) => count + state.reportItems[category.key].length, 0);
state.students.forEach((student) => {
  if (!Array.isArray(state.scores[student.id])) state.scores[student.id] = [];
  const previousLength = state.scores[student.id].length;
  state.scores[student.id].length = Math.max(previousLength, reportItemCount);
  state.scores[student.id].fill(0, previousLength, reportItemCount);
});
if (!state.settings || typeof state.settings !== "object") state.settings = Object.fromEntries(Object.values(SETTINGS_CATALOG).flat(2).map((item) => [item.key, item.value]));
if (!Array.isArray(state.questions)) state.questions = [];
if (!state.lessonReader || typeof state.lessonReader !== "object") state.lessonReader = { bookmarks: {}, notes: {} };
if (!state.lessonReader.bookmarks || typeof state.lessonReader.bookmarks !== "object") state.lessonReader.bookmarks = {};
if (!state.lessonReader.notes || typeof state.lessonReader.notes !== "object") state.lessonReader.notes = {};
if (!state.lessonReader.positions || typeof state.lessonReader.positions !== "object") state.lessonReader.positions = {};
if (!state.lessonReader.preferences || typeof state.lessonReader.preferences !== "object") state.lessonReader.preferences = {};
if (!Array.isArray(state.bookTemplates)) state.bookTemplates = [];
if (!state.lessonFonts || typeof state.lessonFonts !== "object") state.lessonFonts = {};
LESSON_EDITOR_FONTS.forEach((font) => {
  if (typeof state.lessonFonts[font.value] !== "boolean") state.lessonFonts[font.value] = true;
});
if (!state.bookPresetFonts || typeof state.bookPresetFonts !== "object") state.bookPresetFonts = {};
let toastTimer;
let activeLessonId = "";
let lessonReturnPage = "";
let readerPageIndex = 0;
let readerZoom = 100;
let readerPanel = "";
let readerMode = "read";
let lessonPageIdCounter = 0;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const currentStudent = () => state.students.find((student) => student.id === state.currentStudentId) || state.students[0];
const currentUser = () => state.role === "teacher" ? state.teacher : (currentStudent() || {});
const userName = () => state.role === "teacher" ? state.teacher.name : (currentStudent()?.name || "الطالب");
const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("") || "إ";
const formatDate = (date) => date ? new Date(`${date}T00:00:00`).toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" }) : "غير محدد";
function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}
function safeDownloadUrl(value) {
  if (!value) return "";
  if (/^data:(?:application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|image\/(?:png|jpeg|gif|webp)|audio\/[a-z0-9.+-]+);base64,/i.test(value)) return value;
  return "";
}

const YOUTUBE_VIDEO_HOSTS = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
  "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be", "www.youtu.be",
]);

function youtubeVideoIdFromUrl(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    return "";
  }
  if (!["http:", "https:"].includes(url.protocol)) return "";
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_VIDEO_HOSTS.has(host)) return "";
  const videoId = host.endsWith("youtu.be")
    ? url.pathname.match(/^\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1]
    : url.pathname === "/watch"
      ? url.searchParams.get("v")
      : url.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
  return /^[A-Za-z0-9_-]{11}$/.test(videoId || "") ? videoId : "";
}

function pinterestMedia(value) {
  const safeUrl = safeWebUrl(value);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  const host = url.hostname.toLowerCase();
  const pinId = ["pinterest.com", "www.pinterest.com", "m.pinterest.com"].includes(host)
    ? url.pathname.match(/^\/pin\/(\d+)(?:\/|$)/)?.[1]
    : "";
  if (pinId) return { type: "pinterest", pinId };
  if (host === "pin.it" && /^\/[\w-]+\/?$/.test(url.pathname)) {
    return { type: "pinterest-short", url: url.href };
  }
  if (host === "i.pinimg.com" && /\.(?:png|jpe?g|gif|webp)$/i.test(url.pathname)) {
    return { type: "pinterest-image", url: url.href };
  }
  return null;
}

function isLessonImageDataUrl(value) {
  return /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i.test(String(value || ""));
}

function isLessonAudioDataUrl(value) {
  return /^data:audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4|m4a|x-m4a|flac);base64,[a-z0-9+/]+={0,2}$/i.test(String(value || ""));
}

function createLegacyLessonPages(lesson) {
  return splitLessonPages(lesson.html).map((html, index) => {
    const document = new DOMParser().parseFromString(html, "text/html");
    const title = document.querySelector("h1, h2, h3")?.textContent.trim() || `صفحة ${index + 1}`;
    return { id: `${lesson.id}-page-${index + 1}`, title, html, media: [] };
  });
}

function getLessonPages(lesson) {
  return ensureLessonPages(lesson);
}

function ensureLessonPages(lesson) {
  if (!Array.isArray(lesson.pages)) lesson.pages = createLegacyLessonPages(lesson);
  lesson.pages = lesson.pages.map((page, index) => ({
    id: typeof page?.id === "string" && page.id ? page.id : `${lesson.id}-page-${index + 1}`,
    title: typeof page?.title === "string" ? page.title : `صفحة ${index + 1}`,
    ...(page?.pageType === "youtube" ? {
      pageType: "youtube",
      youtubeUrl: String(page.youtubeUrl || "").slice(0, 2048),
      videoId: youtubeVideoIdFromUrl(page.youtubeUrl)
        || (/^[A-Za-z0-9_-]{11}$/.test(page.videoId || "") ? page.videoId : ""),
    } : {}),
    html: typeof page?.html === "string" ? page.html : "",
    ...(typeof page?.text === "string" ? { text: page.text } : {}),
    textToSpeechEnabled: page?.textToSpeechEnabled === true,
    ...(typeof page?.sectionId === "string" ? { sectionId: page.sectionId } : {}),
    richContent: page?.richContent === true,
    layout: normalizeLessonPageLayout(page?.layout),
    media: (Array.isArray(page?.media) ? page.media : []).flatMap((item, mediaIndex) => {
      if (item?.type === "pinterest" && /^\d{1,30}$/.test(item.pinId || "")) {
        return [{ id: item.id || `${page.id}-pinterest-${mediaIndex + 1}`, type: "pinterest", pinId: item.pinId }];
      }
      if (item?.type === "pinterest-image") {
        const pinterestImage = pinterestMedia(item.url);
        return pinterestImage?.type === "pinterest-image"
          ? [{ id: item.id || `${page.id}-pinterest-image-${mediaIndex + 1}`, ...pinterestImage }]
          : [];
      }
      if (item?.type === "pinterest-short") {
        const pinterestShort = pinterestMedia(item.url);
        return pinterestShort?.type === "pinterest-short"
          ? [{ id: item.id || `${page.id}-pinterest-short-${mediaIndex + 1}`, ...pinterestShort }]
          : [];
      }
      if (item?.type === "image" && isLessonImageDataUrl(item.src)) {
        return [{ id: item.id || `${page.id}-image-${mediaIndex + 1}`, type: "image", src: item.src, alt: String(item.alt || "") }];
      }
      return [];
    }),
    flashcards: (Array.isArray(page?.flashcards) ? page.flashcards : []).flatMap((card, cardIndex) => {
      if (!card || typeof card !== "object"
        || typeof card.text !== "string" || !card.text.trim()
        || typeof card.translation !== "string" || !card.translation.trim()) return [];
      return [{
        id: typeof card.id === "string" && card.id ? card.id : `${page.id}-flashcard-${cardIndex + 1}`,
        image: isLessonImageDataUrl(card.image) ? card.image : "",
        imageName: isLessonImageDataUrl(card.image) ? String(card.imageName || "") : "",
        imageUrl: safeWebUrl(String(card.imageUrl || "").slice(0, 2048)),
        text: card.text.slice(0, 300),
        translation: card.translation.slice(0, 500),
        audio: isLessonAudioDataUrl(card.audio) ? card.audio : "",
        audioName: isLessonAudioDataUrl(card.audio) ? String(card.audioName || "") : "",
        speechEnabled: card.speechEnabled === true,
      }];
    }),
    matchingQuestions: (Array.isArray(page?.matchingQuestions) ? page.matchingQuestions : []).flatMap((question, questionIndex) => {
      if (!question || typeof question !== "object") return [];
      const questionId = typeof question.id === "string" && question.id
        ? question.id
        : `${page.id}-matching-${questionIndex + 1}`;
      const normalizeCards = (cards, side) => {
        const usedIds = new Set();
        return (Array.isArray(cards) ? cards : []).flatMap((card, cardIndex) => {
          if (!card || typeof card !== "object" || typeof card.text !== "string" || !card.text.trim()) return [];
          let id = typeof card.id === "string" && card.id ? card.id : `${questionId}-${side}-${cardIndex + 1}`;
          if (usedIds.has(id)) {
            const baseId = `${questionId}-${side}-${cardIndex + 1}`;
            id = baseId;
            let suffix = 2;
            while (usedIds.has(id)) id = `${baseId}-${suffix++}`;
          }
          usedIds.add(id);
          return [{
            id,
            text: card.text.slice(0, 300),
            image: isLessonImageDataUrl(card.image) ? card.image : "",
            imageName: isLessonImageDataUrl(card.image) ? String(card.imageName || "") : "",
          }];
        });
      };
      const sectionA = normalizeCards(question.sectionA, "a");
      const sectionB = normalizeCards(question.sectionB, "b");
      if (!sectionA.length || !sectionB.length || sectionA.length > sectionB.length) return [];
      const sectionAIds = new Set(sectionA.map((card) => card.id));
      const sectionBIds = new Set(sectionB.map((card) => card.id));
      const matches = {};
      Object.entries(question.matches && typeof question.matches === "object" ? question.matches : {}).forEach(([cardAId, cardBId]) => {
        if (sectionAIds.has(cardAId) && sectionBIds.has(cardBId) && !Object.values(matches).includes(cardBId)) {
          matches[cardAId] = cardBId;
        }
      });
      if (Object.keys(matches).length !== sectionA.length || new Set(Object.values(matches)).size !== sectionA.length) return [];
      return [{
        id: questionId,
        title: String(question.title || "سؤال مزاوجة").slice(0, 120),
        sectionA,
        sectionB,
        matches,
      }];
    }),
    writtenQuestions: (Array.isArray(page?.writtenQuestions) ? page.writtenQuestions : []).flatMap((question, questionIndex) => {
      if (!question || typeof question !== "object" || typeof question.prompt !== "string" || !question.prompt.trim()) return [];
      const seenAnswers = new Set();
      const answers = (Array.isArray(question.answers) ? question.answers : []).flatMap((answer) => {
        if (typeof answer !== "string" || !answer.trim()) return [];
        const text = answer.trim().slice(0, 500);
        const normalized = text.normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase();
        if (seenAnswers.has(normalized)) return [];
        seenAnswers.add(normalized);
        return [text];
      });
      if (!answers.length) return [];
      return [{
        id: typeof question.id === "string" && question.id ? question.id : `${page.id}-written-${questionIndex + 1}`,
        prompt: question.prompt.trim().slice(0, 500),
        answers,
        hint: typeof question.hint === "string" ? question.hint.trim().slice(0, 500) : "",
      }];
    }),
    multipleChoiceQuestions: (Array.isArray(page?.multipleChoiceQuestions) ? page.multipleChoiceQuestions : []).flatMap((question, questionIndex) => {
      if (!question || typeof question !== "object" || typeof question.prompt !== "string" || !question.prompt.trim()) return [];
      const options = (Array.isArray(question.options) ? question.options : [])
        .flatMap((option) => typeof option === "string" && option.trim() ? [option.trim().slice(0, 300)] : [])
        .slice(0, 10);
      if (options.length < 2) return [];
      const mode = ["quiz", "poll", "survey"].includes(question.mode) ? question.mode : "quiz";
      const correctOptions = [...new Set((Array.isArray(question.correctOptions) ? question.correctOptions : [])
        .map(Number)
        .filter((index) => Number.isInteger(index) && index >= 0 && index < options.length))];
      if (mode === "quiz" && !correctOptions.length) return [];
      const number = Number(question.number);
      const version = Number(question.version);
      return [{
        id: typeof question.id === "string" && question.id ? question.id : `${page.id}-multiple-choice-${questionIndex + 1}`,
        number: Number.isInteger(number) && number > 0 ? Math.min(9999, number) : questionIndex + 1,
        version: Number.isInteger(version) && version > 0 ? version : 1,
        prompt: question.prompt.trim().slice(0, 500),
        mode,
        options,
        correctOptions: mode === "quiz" ? correctOptions : [],
        allowMultiple: question.allowMultiple === true || (mode === "quiz" && correctOptions.length > 1),
        explanation: typeof question.explanation === "string" ? question.explanation.trim().slice(0, 1000) : "",
      }];
    }),
  }));
  return lesson.pages;
}

function normalizeLessonPageLayout(layout = {}) {
  if (!layout || typeof layout !== "object") layout = {};
  const fontFamily = LESSON_EDITOR_FONTS.some((font) => font.value === layout.fontFamily)
    ? layout.fontFamily
    : "Noto Naskh Arabic";
  const numberInRange = (value, fallback, min, max) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };
  return {
    margin: numberInRange(layout.margin, 20, 8, 40),
    lineHeight: numberInRange(layout.lineHeight, 1.8, 1.2, 3),
    paragraphSpacing: numberInRange(layout.paragraphSpacing, 10, 0, 40),
    fontFamily,
    fontSize: numberInRange(layout.fontSize, 16, 12, 36),
  };
}

const LESSON_EDITOR_ALLOWED_TAGS = new Set([
  "A", "B", "BLOCKQUOTE", "BR", "CODE", "DEL", "DIV", "EM", "FONT", "H1", "H2", "H3", "H4",
  "HR", "I", "IMG", "INS", "LI", "MARK", "OL", "P", "PRE", "S", "SPAN", "STRONG", "SUB", "SUP",
  "TABLE", "TBODY", "TD", "TFOOT", "TH", "THEAD", "TR", "U", "UL",
]);
const LESSON_EDITOR_DROP_TAGS = new Set(["AUDIO", "BUTTON", "CANVAS", "FORM", "IFRAME", "INPUT", "OBJECT", "SCRIPT", "SELECT", "STYLE", "SVG", "VIDEO"]);

function sanitizeLessonEditorStyle(value) {
  const allowedProperties = new Set([
    "background-color", "border", "border-collapse", "color", "font-family", "font-size", "font-style",
    "font-weight", "height", "line-height", "margin", "margin-bottom", "margin-left", "margin-right",
    "margin-top", "max-width", "object-fit", "padding", "padding-bottom", "padding-left", "padding-right",
    "padding-top", "text-align", "text-decoration", "vertical-align", "width",
  ]);
  const style = document.createElement("span").style;
  String(value || "").split(";").forEach((declaration) => {
    const separator = declaration.indexOf(":");
    if (separator < 1) return;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const propertyValue = declaration.slice(separator + 1).trim();
    if (!allowedProperties.has(property) || /url\s*\(|expression|@import|javascript:/i.test(propertyValue)) return;
    if (property === "font-family") {
      const family = propertyValue.replace(/^['"]|['"]$/g, "");
      if (!LESSON_EDITOR_FONTS.some((font) => font.value === family) && !["serif", "sans-serif", "monospace"].includes(family)) return;
      style.setProperty(property, `"${family}"`);
      return;
    }
    if (property === "font-size" && !/^(?:\d{1,2}(?:\.\d+)?)(?:px|pt|em|rem|%)$/i.test(propertyValue)) return;
    if (property === "line-height" && !/^(?:\d(?:\.\d{1,2})?|\d{1,2}px)$/i.test(propertyValue)) return;
    if ((property === "width" || property === "max-width" || property === "height") && !/^(?:\d{1,3}(?:\.\d+)?(?:px|%|mm|cm)|auto)$/i.test(propertyValue)) return;
    if (property === "text-align" && !/^(?:left|right|center|justify|start|end)$/i.test(propertyValue)) return;
    if (property === "font-style" && !/^(?:normal|italic|oblique)$/i.test(propertyValue)) return;
    if (property === "font-weight" && !/^(?:normal|bold|[1-9]00)$/i.test(propertyValue)) return;
    if (property === "text-decoration" && !/^(?:none|underline|line-through|overline)(?:\s+(?:underline|line-through|overline))*$/i.test(propertyValue)) return;
    if (property === "object-fit" && !/^(?:contain|cover|fill|none|scale-down)$/i.test(propertyValue)) return;
    if (property === "border-collapse" && !/^(?:collapse|separate)$/i.test(propertyValue)) return;
    if (property === "border" && !/^[\w\s#.,()%-]+$/i.test(propertyValue)) return;
    if (property.includes("margin") || property.includes("padding")) {
      if (!/^(?:auto|[\d.,%+-]+(?:px|pt|em|rem|mm|cm|%)?)(?:\s+(?:auto|[\d.,%+-]+(?:px|pt|em|rem|mm|cm|%)?)){0,3}$/i.test(propertyValue)) return;
    }
    if (property === "color" || property === "background-color") {
      if (!/^(?:#[\da-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i.test(propertyValue)) return;
    }
    style.setProperty(property, propertyValue);
  });
  return style.cssText;
}

function sanitizeLessonEditorHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  const cleanChildren = (parent) => {
    [...parent.childNodes].forEach((node) => {
      if (node.nodeType === Node.COMMENT_NODE) {
        node.remove();
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (LESSON_EDITOR_DROP_TAGS.has(node.tagName)) {
        node.remove();
        return;
      }
      if (node.tagName === "IMG" && !isLessonImageDataUrl(node.getAttribute("src"))) {
        node.remove();
        return;
      }
      if (!LESSON_EDITOR_ALLOWED_TAGS.has(node.tagName)) {
        cleanChildren(node);
        node.replaceWith(...node.childNodes);
        return;
      }
      if (node.tagName === "FONT") {
        const family = node.getAttribute("face");
        const color = node.getAttribute("color");
        if (LESSON_EDITOR_FONTS.some((font) => font.value === family)) node.style.fontFamily = `"${family}"`;
        if (/^(?:#[\da-f]{3,8}|[a-z]{3,20})$/i.test(color || "")) node.style.color = color;
        const size = Number(node.getAttribute("size"));
        if (Number.isInteger(size) && size >= 1 && size <= 7) node.style.fontSize = `${[10, 12, 14, 18, 24, 32, 48][size - 1]}px`;
        const span = parsed.createElement("span");
        if (node.getAttribute("style")) span.setAttribute("style", node.getAttribute("style"));
        span.append(...node.childNodes);
        node.replaceWith(span);
        node = span;
      }
      let marginNote = "";
      [...node.attributes].forEach((attribute) => {
        const name = attribute.name.toLowerCase();
        if (name === "style") {
          const safeStyle = sanitizeLessonEditorStyle(attribute.value);
          if (safeStyle) node.setAttribute("style", safeStyle);
          else node.removeAttribute("style");
          return;
        }
        if (["alt", "title", "lang"].includes(name)) return;
        if (name === "dir" && /^(?:ltr|rtl|auto)$/i.test(attribute.value)) return;
        if (name === "align" && /^(?:left|right|center|justify)$/i.test(attribute.value)) {
          node.style.textAlign = attribute.value;
          return;
        }
        if (["colspan", "rowspan"].includes(name) && /^\d{1,2}$/.test(attribute.value)) return;
          if (name === "data-reader-annotation-id" && ["MARK", "SPAN"].includes(node.tagName) && /^[\w-]{1,80}$/.test(attribute.value)) return;
          if (name === "data-reader-highlight" && node.tagName === "MARK" && /^#[\da-f]{6}$/i.test(attribute.value)) return;
          if (name === "data-reader-comment" && node.tagName === "SPAN" && attribute.value.length <= 280) return;
        if (name === "data-lesson-margin-note" && node.tagName === "SPAN") {
          const note = attribute.value.trim();
          if (note && note.length <= 500) {
            marginNote = note;
            return;
          }
        }
        if (node.tagName === "A" && name === "href") {
          try {
            const url = new URL(attribute.value, location.href);
            if (["http:", "https:", "mailto:"].includes(url.protocol) || attribute.value.startsWith("#")) return;
          } catch { /* Invalid links are removed below. */ }
        }
        if (node.tagName === "A" && name === "target" && attribute.value === "_blank") return;
        if (node.tagName === "IMG" && name === "src" && isLessonImageDataUrl(attribute.value)) return;
        if (node.tagName === "IMG" && ["width", "height"].includes(name) && /^\d{1,4}$/.test(attribute.value)) return;
        node.removeAttribute(attribute.name);
      });
      if (marginNote) {
        node.classList.add("lesson-margin-note");
        node.setAttribute("data-lesson-margin-note", marginNote);
        node.title = marginNote;
      }
      if (node.tagName === "A" && node.target === "_blank") node.rel = "noopener noreferrer";
      cleanChildren(node);
    });
  };
  cleanChildren(parsed.body);
  return parsed.body.innerHTML;
}

function createLessonPageId(lesson) {
  let id;
  do {
    lessonPageIdCounter += 1;
    id = `${lesson.id}-page-${Date.now()}-${lessonPageIdCounter}`;
  } while (lesson.pages.some((page) => page.id === id));
  return id;
}

function getEditorHtml(page) {
  if (typeof page.text === "string") {
    return page.text.split(/\r?\n/).map((line) => `<p>${escapeHTML(line) || "<br>"}</p>`).join("");
  }
  const parsed = new DOMParser().parseFromString(page.html || "", "text/html");
  const firstHeading = [...parsed.querySelectorAll("h1, h2, h3")].find((heading) => heading.textContent.trim() === page.title);
  firstHeading?.remove();
  return sanitizeLessonEditorHtml(parsed.body.innerHTML);
}
const save = () => {
  let localSaved = false;
  let cloudSaveScheduled = false;
  const persistedState = {
    ...state,
    authenticated: false,
    role: "student",
    currentStudentId: "",
    students: [],
    teacher: { name: "معلم المنصة", email: "", specialization: "", avatar: "" },
    scores: {},
    submissions: {},
    completions: {},
    attempts: {},
    lessonLearning: { responses: {}, pageChoiceResponses: {} },
    notifications: [],
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
    localSaved = true;
  } catch (error) {
    console.error("تعذر حفظ بيانات العرض:", error);
    notify("تعذر الحفظ محليًا. جرّب ملفًا أصغر أو امسح بعض البيانات.");
  }
  if (window.itqanClassDataReady && state.authenticated && window.ItqanFirebase) {
    if (window.itqanSkipNextCloudSave) {
      window.itqanSkipNextCloudSave = false;
    } else {
      cloudSaveScheduled = true;
      const saveOwnerId = window.itqanClassOwnerId;
      const saveRole = state.role;
      const saveSessionGeneration = window.itqanSessionGeneration;
      window.ItqanFirebase.saveClassData(saveOwnerId, saveRole, state).catch((error) => {
        if (saveSessionGeneration !== window.itqanSessionGeneration || !window.itqanClassDataReady || !state.authenticated) return;
        console.error("تعذرت مزامنة بيانات المنصة مع Firestore:", error);
        if (saveOwnerId !== window.itqanClassOwnerId || saveRole !== state.role) return;
        window.itqanCloudSyncStatus = "error";
        window.itqanCloudSyncMessage = "تعذرت مزامنة البيانات مع Firestore. تحقق من الاتصال وقواعد قاعدة البيانات.";
        window.refreshItqanCloudStatusNotice?.();
        if (!window.itqanCloudSyncErrorNotified) {
          window.itqanCloudSyncErrorNotified = true;
          notify(window.itqanCloudSyncMessage);
        }
      });
    }
  }
  return localSaved || cloudSaveScheduled;
};
window.applyItqanFirebaseIdentity = (user, profile = {}, students = [], cloudData = {}) => {
  window.itqanSessionGeneration = (window.itqanSessionGeneration || 0) + 1;
  if (!user) {
    window.itqanClassDataReady = false;
    window.itqanClassOwnerId = "";
    window.itqanAuthenticatedUid = "";
    activeLessonId = "";
    readerMode = "read";
    readerPanel = "";
    state.authenticated = false;
    state.role = "student";
    state.currentStudentId = "";
    state.students = [];
    state.teacher = { name: "معلم المنصة", email: "", specialization: "", avatar: "" };
  } else if (profile.role === "teacher") {
    window.itqanClassOwnerId = user.uid;
    activeLessonId = "";
    readerMode = "read";
    readerPanel = "";
    state.authenticated = true;
    state.role = "teacher";
    state.page = "home";
    state.teacher = {
      name: String(profile.name || "المعلم"),
      email: String(user.email || profile.email || ""),
      specialization: String(profile.specialization || ""),
      avatar: String(profile.avatar || ""),
    };
    state.students = students.map((student) => ({
      id: String(student.id),
      name: String(student.name || "طالب"),
      email: "",
      stage: String(student.stage || ""),
      level: String(student.level || ""),
      avatar: String(student.avatar || ""),
      canPrint: student.canPrint === true,
      accessCode: String(student.accessCode || ""),
    }));
    state.currentStudentId = state.students.some((student) => student.id === state.currentStudentId)
      ? state.currentStudentId
      : (state.students[0]?.id || "");
  } else if (profile.role === "student") {
    if (typeof profile.createdBy !== "string" || !profile.createdBy) {
      window.itqanFirebaseAuthError = "تعذر العثور على مساحة المعلم لهذا الحساب.";
      window.itqanFirebaseAuthReady = true;
      render();
      return;
    }
    window.itqanClassOwnerId = profile.createdBy;
    activeLessonId = "";
    readerMode = "read";
    readerPanel = "";
    const student = {
      id: user.uid,
      name: String(profile.name || "طالب"),
      email: "",
      stage: String(profile.stage || ""),
      level: String(profile.level || ""),
      avatar: String(profile.avatar || ""),
      canPrint: profile.canPrint === true,
    };
    state.authenticated = true;
    state.role = "student";
    state.page = "home";
    state.students = [student];
    state.currentStudentId = user.uid;
    if (!Array.isArray(state.scores[user.uid])) {
      state.scores[user.uid] = getReportItemsFlat().map(() => 0);
    }
  } else {
    window.itqanClassDataReady = false;
    window.itqanClassOwnerId = "";
    state.authenticated = false;
    state.role = "student";
    state.currentStudentId = "";
    state.students = [];
    state.teacher = { name: "معلم المنصة", email: "", specialization: "", avatar: "" };
    window.itqanFirebaseAuthError = "نوع حساب غير صالح. تواصل مع مسؤول المنصة.";
  }
  if (user && cloudData && typeof cloudData === "object") {
    if (window.itqanAuthenticatedUid !== user.uid) state.notifications = [];
    window.itqanAuthenticatedUid = user.uid;
    ["lessons", "homework", "exams", "questions"].forEach((key) => {
      if (Array.isArray(cloudData[key])) state[key] = cloudData[key];
    });
    if (cloudData.reportItems && typeof cloudData.reportItems === "object") {
      state.reportItems = { ...state.reportItems, ...cloudData.reportItems };
    }
    if (cloudData.reportMaxScores && typeof cloudData.reportMaxScores === "object") {
      state.reportMaxScores = { ...state.reportMaxScores, ...cloudData.reportMaxScores };
    }
    if (cloudData.settings && typeof cloudData.settings === "object") {
      state.settings = { ...state.settings, ...cloudData.settings };
    }
    ["scores", "submissions", "completions", "attempts", "lessonLearning"].forEach((key) => {
      if (cloudData[key] && typeof cloudData[key] === "object") state[key] = cloudData[key];
    });
    if (Array.isArray(cloudData.bookTemplates)) state.bookTemplates = cloudData.bookTemplates;
    if (cloudData.lessonFonts && typeof cloudData.lessonFonts === "object") state.lessonFonts = cloudData.lessonFonts;
    if (cloudData.bookPresetFonts && typeof cloudData.bookPresetFonts === "object") state.bookPresetFonts = cloudData.bookPresetFonts;
    REPORT_CATEGORIES.forEach((category) => {
      const items = state.reportItems[category.key];
      state.reportItems[category.key] = (Array.isArray(items) ? items : []).filter((item) => item && typeof item.name === "string" && item.name.trim());
      const maxScore = Number(state.reportMaxScores[category.key]);
      state.reportMaxScores[category.key] = Number.isSafeInteger(maxScore) && maxScore > 0 ? maxScore : 100;
    });
    const reportItemCount = getReportItemsFlat().length;
    const targetStudentIds = state.role === "student" ? [state.currentStudentId] : state.students.map((student) => student.id);
    targetStudentIds.forEach((studentId) => {
      if (!Array.isArray(state.scores[studentId])) state.scores[studentId] = [];
      const previousLength = state.scores[studentId].length;
      state.scores[studentId].length = Math.max(previousLength, reportItemCount);
      state.scores[studentId].fill(0, previousLength, reportItemCount);
    });
    window.itqanClassDataReady = true;
    window.itqanCloudSyncStatus = "synced";
    window.itqanCloudSyncMessage = "";
    window.itqanCloudSyncErrorNotified = false;
  }
  window.itqanFirebaseAuthReady = true;
  save();
  render();
  if (window.itqanPendingMigrationError) {
    window.itqanCloudSyncStatus = "error";
    window.itqanCloudSyncMessage = window.itqanPendingMigrationError;
    window.itqanPendingMigrationError = "";
    window.refreshItqanCloudStatusNotice?.();
    notify(window.itqanCloudSyncMessage);
  }
};

function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function cloudStorageNoticeContent() {
  if (window.itqanCloudSyncStatus === "error") {
    return `<strong>تعذرت المزامنة</strong><p>${escapeHTML(window.itqanCloudSyncMessage || "تحقق من اتصال الإنترنت وقواعد Firestore؛ لا تعتبر التغييرات محفوظة سحابيًا حتى عودة الاتصال.")}</p>`;
  }
  if (window.itqanCloudSyncStatus === "syncing") {
    return `<strong>جارٍ الحفظ السحابي</strong><p>تتم مزامنة الدروس والواجبات والدرجات وأعمال الطلاب مع Firestore.</p>`;
  }
  return `<strong>الحفظ السحابي مفعّل</strong><p>تُزامن الدروس والواجبات والدرجات وأعمال الطلاب مع مساحة المعلم في Firestore. درجات الطلاب وأعمالهم ليست ضمن النسخة المحلية.</p>`;
}

window.refreshItqanCloudStatusNotice = () => {
  const notice = $(".demo-note");
  if (notice) notice.innerHTML = cloudStorageNoticeContent();
};

function avatarMarkup(person, className = "avatar-small") {
  if (person?.avatar) return `<img class="avatar ${className}" src="${escapeHTML(person.avatar)}" alt="">`;
  return `<span class="avatar ${className}">${escapeHTML(initials(person?.name))}</span>`;
}

