const STORAGE_KEY = "itqan-learning-demo-v1";
const LESSON_PAGE_BREAK_MARKER = "<!-- lesson-page-break -->";
const LESSON_EDITOR_FONTS = [
  { value: "Noto Naskh Arabic", label: "نسخ — Noto Naskh Arabic", fallback: "serif" },
  { value: "Aref Ruqaa", label: "رقعة — Aref Ruqaa", fallback: "serif" },
  { value: "Noto Kufi Arabic", label: "كوفي — Noto Kufi Arabic", fallback: "sans-serif" },
  { value: "Reem Kufi", label: "كوفي حديث — Reem Kufi", fallback: "sans-serif" },
  { value: "al.grib.thuluth.tshkel", label: "ثلث — al.grib.thuluth.tshkel", fallback: "serif" },
  { value: "Amiri", label: "أميري — Amiri", fallback: "serif" },
  { value: "Amiri Quran", label: "عثماني قرآني — Amiri Quran", fallback: "serif" },
  { value: "Noto Sans Arabic", label: "عناوين — Noto Sans Arabic", fallback: "sans-serif" },
  { value: "Arabic Typesetting", label: "تقليدي — Arabic Typesetting", fallback: "serif" },
];
const PAGE_TITLES = {
  home: "الرئيسية",
  lessons: "الدروس",
  homework: "الواجبات",
  exams: "الاختبارات",
  questionBank: "بنك الأسئلة",
  library: "المكتبة",
  contact: "التواصل",
  courses: "الدورات التدريبية",
  events: "الفعاليات",
  reports: "التقارير والشهادات",
  settings: "الإعدادات",
  profile: "الملف الشخصي",
};
const NAV_ITEMS = [
  ["home", "الرئيسية", "home"],
  ["lessons", "الدروس", "book"],
  ["homework", "الواجبات", "check"],
  ["exams", "الاختبارات", "quiz"],
  ["questionBank", "بنك الأسئلة", "quiz"],
  ["library", "المكتبة", "library"],
  ["contact", "التواصل", "mail"],
  ["courses", "الدورات التدريبية", "courses"],
  ["events", "الفعاليات", "events"],
  ["reports", "التقارير والشهادات", "report"],
  ["settings", "الإعدادات", "settings"],
  ["profile", "الملف الشخصي", "user"],
];
const ICON_PATHS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h7"/>',
  check: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="m3 6 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2"/>',
  quiz: '<path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M8 8h8M8 12h2m4 0h2m-8 4h8"/>',
  library: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 1-2-2z"/><path d="M4 17a2 2 0 0 1 2-2h14M8 7h8M8 10h6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  courses: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h3m-3 3h7"/>',
  report: '<path d="M5 3h14v18H5z"/><path d="M8 16v-3m4 3V8m4 8v-5"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M4 19V5m0 14h17"/><path d="m7 15 4-4 3 2 6-7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  file: '<path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h6M9 14h6m-6 3h6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
function iconSvg(name, size = 19) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.external}</svg>`;
}
const PLATFORM_URL = "https://mhmdalghazy94-sketch.github.io/ytrewqwertyu/";
const ITQAN_API_URL = "https://itgan-api.mhmdalghazy94.workers.dev";
const REPORT_LABELS = [
  "الدرس الأول", "الدرس الثاني", "الدرس الثالث", "الدرس الرابع", "الدرس الخامس",
  "الواجب الأول", "الواجب الثاني", "الواجب الثالث", "الاختبار الأول", "المشاركات",
];
const REPORT_CATEGORIES = [
  { key: "lessons", title: "الدروس", icon: "book", labels: REPORT_LABELS.slice(0, 5) },
  { key: "homework", title: "الواجبات", icon: "check", labels: REPORT_LABELS.slice(5, 8) },
  { key: "exams", title: "الاختبارات", icon: "quiz", labels: REPORT_LABELS.slice(8, 9) },
  { key: "participation", title: "المشاركات", icon: "users", labels: REPORT_LABELS.slice(9, 10) },
];
const SETTINGS_AREAS = [
  ["lessons", "إعدادات الدروس", "book"],
  ["assignments", "إعدادات الواجبات", "check"],
  ["exams", "إعدادات الاختبارات", "quiz"],
  ["ai", "أدوات الذكاء الاصطناعي", "sparkle"],
];
const settingToggle = (key, label, value = true, hint = "") => ({ key, label, type: "toggle", value, hint });
const settingNumber = (key, label, value = 0, hint = "", min = 0, max = 100) => ({ key, label, type: "number", value, hint, min, max });
const settingText = (key, label, value = "", hint = "") => ({ key, label, type: "text", value, hint });
const settingChoice = (key, label, value, options, hint = "") => ({ key, label, type: "select", value, options, hint });
const SETTINGS_CATALOG = {
  lessons: [
    { title: "الإعدادات العامة", items: [
      settingToggle("lesson.enabled", "تفعيل نشر الدروس"),
      settingToggle("lesson.showDescription", "إظهار وصف الدرس للطلاب"),
      settingToggle("lesson.requireDate", "إلزام تاريخ الدرس"),
      settingToggle("lesson.notifyOnPublish", "إشعار الطلاب عند نشر درس"),
    ] },
    { title: "إعدادات الإنشاء", items: [
      settingToggle("lesson.allowHtml", "السماح بعرض محتوى HTML داخل صفحة معزولة"),
      settingToggle("lesson.allowBook", "السماح بإضافة مقرر ورابط كتاب"),
      settingToggle("lesson.allowSummary", "السماح بإرفاق ملخص الدرس"),
      settingNumber("lesson.maxAttachmentMb", "الحد الأعلى لحجم الملخص (ميغابايت)", 10, "", 1, 100),
    ] },
    { title: "النشر والجدولة", items: [
      settingChoice("lesson.visibility", "رؤية الدرس الافتراضية", "published", [["draft", "مسودة"], ["published", "منشور"], ["scheduled", "مجدول"]]),
      settingToggle("lesson.allowScheduled", "السماح بجدولة نشر الدرس"),
      settingToggle("lesson.allowUnpublish", "السماح بإخفاء الدرس بعد نشره"),
    ] },
    { title: "المظهر وطريقة العرض", items: [
      settingChoice("lesson.view", "طريقة عرض الدروس", "list", [["list", "قائمة"], ["cards", "بطاقات"]]),
      settingToggle("lesson.showDates", "إظهار تاريخ الدرس"),
      settingToggle("lesson.showMaterials", "إظهار أزرار المقرر والملخص"),
    ] },
  ],
  assignments: [
    { title: "الإعدادات العامة", items: [
      settingToggle("assignment.enabled", "السماح بنشر الواجبات"),
      settingToggle("assignment.showPast", "إظهار الواجبات السابقة للطلاب"),
      settingToggle("assignment.notifyOnCreate", "إشعار الطلاب عند نشر واجب"),
    ] },
    { title: "إعدادات الإنشاء", items: [
      settingToggle("assignment.requireTitle", "إلزام اسم الواجب"),
      settingToggle("assignment.allowAttachments", "السماح بإرفاق صورة أو ملف"),
      settingNumber("assignment.attachmentLimitMb", "الحد الأعلى للمرفقات (ميغابايت)", 10, "", 1, 100),
      settingNumber("assignment.defaultAttempts", "عدد المحاولات الافتراضي", 3, "", 1, 20),
    ] },
    { title: "أنواع الواجبات والاختبارات", items: [
      settingToggle("assignment.type.choice", "اختيار من متعدد"),
      settingToggle("assignment.type.matching", "مزاوجة"),
      settingToggle("assignment.type.text", "كتابة نص"),
      settingToggle("assignment.type.file", "رفع ملف"),
      settingToggle("assignment.type.audio", "تسجيل صوت"),
    ] },
    { title: "توزيع الواجبات", items: [
      settingChoice("assignment.distribution", "توزيع الواجب", "all", [["all", "جميع الطلاب"], ["stage", "حسب المرحلة"], ["level", "حسب المستوى"], ["group", "مجموعات محددة"]]),
      settingToggle("assignment.allowGroups", "السماح بالواجبات الجماعية"),
      settingText("assignment.groupSize", "عدد الطلاب المقترح في المجموعة", "4"),
    ] },
    { title: "النشر والجدولة", items: [
      settingToggle("assignment.schedule", "تفعيل النشر المجدول"),
      settingToggle("assignment.hideUntilStart", "إخفاء الواجب حتى موعد البدء"),
      settingToggle("assignment.allowRepublish", "السماح بإعادة نشر الواجب السابق"),
    ] },
    { title: "مواعيد التسليم", items: [
      settingToggle("assignment.deadlineRequired", "إلزام تاريخ ووقت للتسليم"),
      settingToggle("assignment.allowLate", "السماح بالتسليم المتأخر"),
      settingNumber("assignment.gracePeriod", "فترة السماح بعد الموعد (ساعات)", 0, "", 0, 168),
    ] },
    { title: "تسليم الواجبات", items: [
      settingToggle("assignment.showSubmissionReceipt", "إظهار تأكيد التسليم للطالب"),
      settingToggle("assignment.allowResubmit", "السماح بإعادة التسليم"),
      settingToggle("assignment.keepSubmissionHistory", "الاحتفاظ بسجل التسليمات"),
    ] },
    { title: "التأخير والمخالفات", items: [
      settingToggle("assignment.markLate", "تمييز التسليم المتأخر"),
      settingNumber("assignment.latePenalty", "خصم التأخير (درجة مئوية)", 0, "", 0, 100),
      settingToggle("assignment.academicIntegrity", "إظهار تنبيه النزاهة الأكاديمية"),
    ] },
    { title: "التصحيح والمراجعة", items: [
      settingToggle("assignment.manualReview", "مراجعة المعلم قبل اعتماد الدرجة"),
      settingToggle("assignment.allowComments", "السماح بتعليق المعلم على التسليم"),
      settingToggle("assignment.showCorrectAnswer", "إظهار الإجابة النموذجية بعد التصحيح"),
    ] },
    { title: "الدرجات والتقييم", items: [
      settingNumber("assignment.totalPoints", "الدرجة الكلية الافتراضية", 100, "", 1, 1000),
      settingChoice("assignment.gradeScale", "مقياس التقدير", "percent", [["percent", "نسبة مئوية"], ["points", "درجات رقمية"]]),
      settingToggle("assignment.syncReport", "إضافة الدرجات إلى تقرير الطالب"),
    ] },
    { title: "التغذية الراجعة", items: [
      settingToggle("assignment.feedback", "تمكين التغذية الراجعة"),
      settingToggle("assignment.feedbackPrivate", "جعل التغذية الراجعة خاصة بالطالب"),
    ] },
    { title: "إعادة التسليم", items: [
      settingToggle("assignment.resubmitAfterReview", "السماح بإعادة التسليم بعد المراجعة"),
      settingNumber("assignment.maxResubmissions", "الحد الأعلى لمرات إعادة التسليم", 2, "", 0, 20),
    ] },
    { title: "الواجبات الجماعية", items: [
      settingToggle("assignment.groupEnabled", "تفعيل تسليم المجموعات"),
      settingChoice("assignment.groupGrading", "طريقة تقييم المجموعة", "shared", [["shared", "درجة موحدة"], ["individual", "درجات فردية"]]),
    ] },
    { title: "النزاهة الأكاديمية", items: [
      settingToggle("assignment.integrityDeclaration", "طلب إقرار بأصالة العمل"),
      settingToggle("assignment.allowReferences", "إتاحة إضافة المراجع"),
      settingToggle("assignment.flagSimilarity", "تمكين تنبيه التشابه للمراجعة اليدوية"),
    ] },
    { title: "متابعة الطلاب", items: [
      settingToggle("assignment.trackProgress", "متابعة حالة إنجاز الطلاب"),
      settingToggle("assignment.remindIncomplete", "تذكير الطلاب غير المسلّمين"),
      settingNumber("assignment.reminderHours", "التذكير قبل الموعد (ساعات)", 24, "", 1, 168),
    ] },
    { title: "الإشعارات والتنبيهات", items: [
      settingToggle("assignment.notifyStudent", "إشعار الطالب بالواجب الجديد"),
      settingToggle("assignment.notifyTeacher", "إشعار المعلم عند التسليم"),
      settingToggle("assignment.notifyDeadline", "تنبيه قرب موعد التسليم"),
    ] },
    { title: "الخصوصية والصلاحيات", items: [
      settingToggle("assignment.hidePeerWork", "إخفاء أعمال الطلاب عن بعضهم"),
      settingToggle("assignment.teacherOnlyDelete", "قصر حذف سجل الواجب على المعلم"),
      settingToggle("assignment.limitStudentDetails", "إظهار بيانات الطالب الضرورية فقط"),
    ] },
    { title: "التقارير والإحصائيات", items: [
      settingToggle("assignment.reportCompletion", "إظهار إحصائية الإكمال"),
      settingToggle("assignment.reportScores", "إظهار ملخص الدرجات"),
      settingChoice("assignment.reportRange", "فترة التقرير الافتراضية", "term", [["week", "أسبوع"], ["month", "شهر"], ["term", "فصل دراسي"]]),
    ] },
    { title: "الأرشفة والحذف", items: [
      settingToggle("assignment.archivePast", "أرشفة الواجبات السابقة"),
      settingNumber("assignment.archiveDays", "الأرشفة بعد (أيام)", 90, "", 1, 3650),
      settingToggle("assignment.confirmDelete", "طلب تأكيد قبل الحذف"),
    ] },
    { title: "المظهر وطريقة العرض", items: [
      settingChoice("assignment.view", "عرض الواجبات للطالب", "sections", [["sections", "أقسام حسب الحالة"], ["list", "قائمة واحدة"]]),
      settingToggle("assignment.showAttempts", "إظهار عدد المحاولات المتبقية"),
      settingToggle("assignment.usePlatformColors", "استخدام ألوان منصة إتقان"),
    ] },
  ],
  exams: [
    { title: "إنشاء الاختبارات", items: [
      settingToggle("exam.enabled", "السماح بإنشاء الاختبارات"),
      settingToggle("exam.requireTitle", "إلزام اسم الاختبار"),
      settingNumber("exam.defaultPoints", "الدرجة الكلية الافتراضية", 100, "", 1, 1000),
    ] },
    { title: "أنواع الاختبارات", items: [
      settingChoice("exam.kind", "نوع الاختبار", "quiz", [["quiz", "اختبار قصير"], ["unit", "اختبار وحدة"], ["final", "اختبار نهائي"]]),
      settingToggle("exam.practiceEnabled", "السماح باختبار تدريبي"),
    ] },
    { title: "أنواع الأسئلة", items: [
      settingToggle("exam.question.choice", "اختيار من متعدد"),
      settingToggle("exam.question.matching", "مزاوجة"),
      settingToggle("exam.question.text", "إجابة نصية"),
      settingToggle("exam.question.file", "إجابة بملف"),
      settingToggle("exam.question.audio", "إجابة صوتية"),
    ] },
    { title: "بنك الأسئلة", items: [
      settingToggle("exam.bank.enabled", "تفعيل بنك الأسئلة"),
      settingToggle("exam.bank.categories", "تنظيم الأسئلة حسب التصنيف"),
      settingToggle("exam.bank.importExport", "السماح باستيراد وتصدير الأسئلة"),
    ] },
    { title: "توزيع الاختبارات", items: [
      settingChoice("exam.distribution", "توزيع الاختبار", "all", [["all", "جميع الطلاب"], ["stage", "حسب المرحلة"], ["level", "حسب المستوى"], ["group", "مجموعات محددة"]]),
      settingToggle("exam.allowExceptions", "السماح باستثناء طلاب محددين"),
    ] },
    { title: "بناء الاختبار وترتيبه", items: [
      settingNumber("exam.questionCount", "تحديد عدد الأسئلة", 10, "", 1, 500),
      settingChoice("exam.questionOrder", "ترتيب الأسئلة", "manual", [["manual", "يدوي"], ["random", "عشوائي"]]),
      settingToggle("exam.randomAnswers", "ترتيب الإجابات عشوائيًا"),
      settingToggle("exam.sections", "تقسيم الاختبار إلى أقسام"),
      settingToggle("exam.pages", "تقسيم الاختبار إلى صفحات"),
      settingNumber("exam.questionsPerPage", "عدد الأسئلة في الصفحة", 5, "", 1, 100),
      settingNumber("exam.questionsPerSection", "عدد الأسئلة في كل قسم", 5, "", 1, 100),
      settingToggle("exam.moveBetweenSections", "إمكانية الانتقال بين الأقسام"),
      settingToggle("exam.returnToPrevious", "إمكانية العودة للأسئلة السابقة"),
      settingToggle("exam.skipQuestions", "إمكانية تخطي الأسئلة"),
      settingToggle("exam.requiredQuestions", "تحديد الأسئلة الإلزامية"),
      settingToggle("exam.optionalQuestions", "تحديد الأسئلة الاختيارية"),
    ] },
    { title: "النشر والجدولة", items: [
      settingToggle("exam.schedule", "تفعيل جدولة الاختبار"),
      settingToggle("exam.hideUntilStart", "إخفاء الاختبار قبل موعد البدء"),
      settingToggle("exam.allowHide", "إخفاء الاختبار عن الطلاب"),
      settingToggle("exam.allowRepublish", "إعادة نشر الاختبار"),
      settingToggle("exam.notifyOnPublish", "إشعار الطلاب عند النشر"),
    ] },
    { title: "المدة والوقت", items: [
      settingNumber("exam.duration", "مدة الاختبار (دقائق)", 60, "", 1, 1440),
      settingToggle("exam.timed", "تفعيل عداد الوقت"),
      settingToggle("exam.autoSubmit", "إرسال تلقائي عند انتهاء الوقت"),
      settingToggle("exam.startDateTime", "تحديد تاريخ ووقت بدء الاختبار"),
      settingToggle("exam.endDateTime", "تحديد تاريخ ووقت انتهاء الاختبار"),
    { key: "exam.startAt", label: "موعد البدء الافتراضي", type: "datetime-local", value: "" },
    { key: "exam.endAt", label: "موعد الانتهاء الافتراضي", type: "datetime-local", value: "" },
    ] },
    { title: "المحاولات", items: [
      settingNumber("exam.defaultAttempts", "عدد المحاولات", 1, "", 1, 20),
      settingChoice("exam.attemptScoring", "احتساب الدرجة", "highest", [["highest", "أعلى درجة"], ["latest", "آخر محاولة"], ["average", "متوسط المحاولات"]]),
      settingToggle("exam.reviewBetweenAttempts", "السماح بمراجعة النتيجة قبل المحاولة التالية"),
    ] },
    { title: "تنفيذ الاختبار", items: [
      settingToggle("exam.confirmStart", "طلب تأكيد قبل بدء الاختبار"),
      settingToggle("exam.saveProgress", "حفظ تقدم الطالب تلقائيًا"),
      settingToggle("exam.fullscreenPrompt", "تنبيه الطالب للتركيز أثناء الاختبار"),
    ] },
    { title: "التصحيح", items: [
      settingToggle("exam.autoGrade", "تصحيح الأسئلة الموضوعية تلقائيًا"),
      settingToggle("exam.manualReview", "مراجعة الأسئلة النصية يدويًا"),
      settingToggle("exam.answerKey", "تحديد الإجابات الصحيحة"),
      settingToggle("exam.alternativeAnswers", "قبول إجابات بديلة"),
      settingToggle("exam.answerExplanation", "إضافة شرح للإجابة"),
      settingToggle("exam.questionReferences", "إضافة مراجع للسؤال"),
    ] },
    { title: "الدرجات والتقييم", items: [
      settingToggle("exam.weightedScores", "استخدام درجات موزونة للأسئلة"),
      settingToggle("exam.syncReport", "إضافة النتيجة إلى تقرير الطالب"),
      settingChoice("exam.rounding", "تقريب الدرجات", "integer", [["integer", "عدد صحيح"], ["oneDecimal", "منزلة عشرية"]]),
    ] },
    { title: "عرض النتائج", items: [
      settingChoice("exam.resultRelease", "موعد إظهار النتائج", "manual", [["manual", "بعد مراجعة المعلم"], ["immediate", "فور الإرسال"], ["scheduled", "في موعد محدد"]]),
      settingToggle("exam.showScore", "إظهار الدرجة للطالب"),
      settingToggle("exam.showCorrectAnswers", "إظهار الإجابات الصحيحة بعد الإغلاق"),
    ] },
    { title: "التغذية الراجعة", items: [
      settingToggle("exam.feedback", "تمكين التغذية الراجعة"),
      settingToggle("exam.feedbackPerQuestion", "تعليق على كل سؤال"),
      settingToggle("exam.privateFeedback", "جعل الملاحظات خاصة بالطالب"),
    ] },
    { title: "النزاهة الأكاديمية", items: [
      settingToggle("exam.integrityDeclaration", "طلب إقرار النزاهة الأكاديمية"),
      settingToggle("exam.randomQuestionBank", "اختيار أسئلة عشوائية من البنك"),
      settingToggle("exam.preventCopy", "تنبيه عند محاولة نسخ نص السؤال"),
    ] },
    { title: "الطلاب والاستثناءات", items: [
      settingToggle("exam.extraTime", "السماح بوقت إضافي لطالب محدد"),
      settingToggle("exam.extraAttempts", "السماح بمحاولات إضافية لطالب محدد"),
      settingToggle("exam.excludeStudents", "استثناء طلاب من الاختبار"),
    ] },
    { title: "المراقبة والمتابعة", items: [
      settingToggle("exam.trackProgress", "متابعة تقدم الطلاب أثناء الاختبار"),
      settingToggle("exam.trackStarted", "عرض الطلاب الذين بدأوا الاختبار"),
      settingToggle("exam.trackCompleted", "عرض الطلاب الذين أكملوا الاختبار"),
    ] },
    { title: "الإشعارات والتنبيهات", items: [
      settingToggle("exam.notifyStudent", "إشعار الطالب بالاختبار"),
      settingToggle("exam.notifyTeacher", "إشعار المعلم عند الإكمال"),
      settingToggle("exam.notifyDeadline", "تذكير الطالب قبل موعد الاختبار"),
    ] },
    { title: "التقارير والإحصائيات", items: [
      settingToggle("exam.reportScores", "تقرير الدرجات"),
      settingToggle("exam.reportQuestionAnalysis", "تحليل أداء الأسئلة"),
      settingToggle("exam.reportCompletion", "إحصائية الإكمال"),
    ] },
    { title: "الأرشفة والحذف", items: [
      settingToggle("exam.archivePast", "أرشفة الاختبارات السابقة"),
      settingNumber("exam.archiveDays", "الأرشفة بعد (أيام)", 90, "", 1, 3650),
      settingToggle("exam.confirmDelete", "تأكيد قبل حذف اختبار أو سجل"),
    ] },
    { title: "المظهر وطريقة العرض", items: [
      settingChoice("exam.view", "طريقة عرض الاختبارات", "sections", [["sections", "أقسام حسب الحالة"], ["list", "قائمة"]]),
      settingToggle("exam.showTimer", "إظهار الوقت المتبقي"),
      settingToggle("exam.usePlatformColors", "استخدام ألوان منصة إتقان"),
    ] },
    { title: "الشهادات", items: [
      settingToggle("exam.certificateEnabled", "إتاحة شهادة عند اجتياز الاختبار", false),
      settingNumber("exam.certificatePassMark", "درجة الاجتياز (%)", 60, "", 0, 100),
    ] },
    { title: "الإعدادات المتقدمة والتكاملات", items: [
      settingToggle("exam.integrations", "السماح بربط تكاملات خارجية", false),
      settingText("exam.webhook", "رابط التكامل (اختياري)", ""),
      settingToggle("exam.apiSharing", "مشاركة النتائج عبر واجهة برمجية", false),
    ] },
  ],
  ai: [
    { title: "إعدادات أدوات الذكاء الاصطناعي", items: [
      settingToggle("ai.enabled", "تفعيل أدوات الذكاء الاصطناعي", false, "الإعداد لا يرسل بيانات إلى أي خدمة؛ يلزم ربط مزود آمن من الخادم."),
      settingToggle("ai.allowLessonTitle", "اقتراح عناوين للدروس", false),
      settingToggle("ai.allowLessonDescription", "إنشاء وصف للدرس", false),
      settingToggle("ai.allowObjectives", "اقتراح أهداف تعليمية", false),
      settingToggle("ai.allowSummary", "تلخيص محتوى الدرس", false),
      settingToggle("ai.allowSimplify", "تبسيط المحتوى", false),
      settingToggle("ai.allowRewrite", "إعادة صياغة المحتوى", false),
      settingToggle("ai.allowQuestions", "إنشاء أسئلة من محتوى الدرس", false),
      settingToggle("ai.allowActivities", "إنشاء أنشطة تعليمية", false),
      settingToggle("ai.allowExamples", "اقتراح أمثلة وتطبيقات", false),
      settingToggle("ai.allowIllustrations", "اقتراح صور ورسوم توضيحية", false),
      settingToggle("ai.allowOutline", "إنشاء مخطط للدرس", false),
      settingToggle("ai.allowStudentSummary", "إنشاء ملخص للطلاب", false),
      settingToggle("ai.allowFlashcards", "إنشاء بطاقات تعليمية", false),
      settingToggle("ai.allowReviewQuestions", "إنشاء أسئلة مراجعة", false),
      settingToggle("ai.allowProofreading", "تدقيق اللغة والإملاء", false),
      settingToggle("ai.allowConsistency", "التحقق من تناسق المحتوى", false),
      settingToggle("ai.allowReferences", "اقتراح مصادر ومراجع", false),
      settingToggle("ai.requireTeacherApproval", "اشتراط مراجعة المعلم قبل اعتماد المخرجات", true),
      settingChoice("ai.dataPolicy", "سياسة استخدام بيانات الدروس", "no_student_data", [["no_student_data", "عدم إرسال بيانات الطلاب"], ["teacher_content", "محتوى يحدده المعلم فقط"]]),
    ] },
  ],
};

const QUESTION_TYPES = ["اختيار من متعدد", "مزاوجة", "كتابة نص", "صح أو خطأ"];
const QUESTION_BANK_TYPES = ["اختيار من متعدد", "صح أو خطأ", "مزاوجة", "كتابة جواب"];

