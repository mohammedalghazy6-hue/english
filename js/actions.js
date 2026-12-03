function renderCloudActivityCards(activities, submissions, kind = "") {
  const filtered = activities.filter((activity) => !kind || (kind === "homework" ? activity.kind !== "exam" : activity.kind === "exam"));
  if (!filtered.length) return `<div class="empty-state">لا توجد ${kind === "exam" ? "اختبارات" : kind === "homework" ? "واجبات" : "أنشطة"} منشورة لك حاليًا.</div>`;
  return `<div class="activity-list">${filtered.map((activity) => {
    const records = submissions.filter((submission) => submission.activity_id === activity.id);
    const draft = records.find((submission) => submission.status === "draft");
    const completed = records.filter((submission) => submission.status !== "draft");
    const latest = completed[0];
    const attemptsLeft = Math.max(0, Number(activity.max_attempts || 1) - completed.length);
    const expired = activity.due_at && Date.parse(activity.due_at) < Date.now() && !activity.allow_late;
    const status = draft
      ? ["مسودة محفوظة", "upcoming"]
      : latest?.score !== null && latest?.score !== undefined
        ? [`تم التصحيح · ${latest.score} / ${latest.max_score}`, "done"]
        : latest?.status === "graded"
          ? ["تم التصحيح", "done"]
        : latest
          ? ["تم التسليم · بانتظار التصحيح", "open"]
          : expired
            ? ["انتهى موعد التسليم", "closed"]
            : ["لم يبدأ الحل", "upcoming"];
    const canOpen = !expired && (Boolean(draft) || attemptsLeft > 0);
    const buttonLabel = draft ? "متابعة المسودة" : latest ? "محاولة أخرى" : "ابدأ الحل";
    const activityLabel = { exam: "اختبار", homework: "واجب", poll: "استطلاع", survey: "استبيان" }[activity.kind] || "نشاط";
    return `<article class="activity-item"><span class="activity-mark">${iconSvg(activity.kind === "exam" ? "quiz" : "check", 16)}</span><div style="flex:1"><strong>${escapeHTML(activity.name)}</strong><p>${activityLabel} · <span class="status ${status[1]}">${status[0]}</span></p>${activity.due_at ? `<small>موعد التسليم: ${escapeHTML(new Date(activity.due_at).toLocaleString("ar-SA"))}</small>` : ""}${latest ? `<small>المحاولة ${latest.attempt_number} · ${escapeHTML(latest.submitted_at || "")}</small>` : ""}</div>${canOpen ? `<button class="button small" data-action="solve-cloud-activity" data-id="${escapeHTML(activity.id)}">${buttonLabel}</button>` : `<span class="status closed">${attemptsLeft === 0 ? "اكتملت المحاولات" : "مغلق"}</span>`}</article>`;
  }).join("")}</div>`;
}

function renderTeacherCloudActivityCards(activities) {
  const homework = activities.filter((activity) => activity.kind === "homework");
  if (!homework.length) return `<div class="empty-state">لا توجد واجبات سحابية بعد. أنشئ واجبًا من النموذج أعلاه.</div>`;
  const statusLabels = { draft: ["مسودة", "closed"], published: ["منشور", "open"], scheduled: ["مجدول", "upcoming"], archived: ["مؤرشف", "closed"] };
  return `<div class="activity-list">${homework.map((activity) => {
    const [statusLabel, statusClass] = statusLabels[activity.status] || [activity.status, "closed"];
    return `<article class="activity-item"><span class="activity-mark">${iconSvg("check", 16)}</span><div style="flex:1"><strong>${escapeHTML(activity.name)}</strong><p>واجب · <span class="status ${statusClass}">${escapeHTML(statusLabel)}</span></p>${activity.description ? `<p>${escapeHTML(activity.description)}</p>` : ""}${activity.starts_at ? `<small>يبدأ: ${escapeHTML(new Date(activity.starts_at).toLocaleString("ar-SA"))} · </small>` : ""}${activity.due_at ? `<small>موعد التسليم: ${escapeHTML(new Date(activity.due_at).toLocaleString("ar-SA"))} · </small>` : ""}<small>${Number(activity.max_attempts || 1)} محاولات · ${Number(activity.total_points || 0)} درجة</small></div><div class="card-actions"><button class="button small secondary" data-action="edit-cloud-activity" data-id="${escapeHTML(activity.id)}">تعديل</button><button class="button small secondary" data-action="add-cloud-question" data-id="${escapeHTML(activity.id)}">إضافة سؤال</button><button class="button small" data-action="view-cloud-submissions" data-id="${escapeHTML(activity.id)}">التسليمات</button><button class="button small danger" data-action="delete-cloud-activity" data-id="${escapeHTML(activity.id)}">حذف</button></div></article>`;
  }).join("")}</div>`;
}

function renderCloudLessonCards(lessons) {
  if (!lessons.length) return `<div class="empty-state">لا توجد دروس منشورة لفصولك حاليًا.</div>`;
  return `<div class="activity-list">${lessons.map((lesson) => {
    const progress = Math.max(0, Math.min(100, Number(lesson.progress_percent || 0)));
    const label = lesson.progress_status === "completed" ? "مكتمل" : progress > 0 ? `${progress}% مكتمل` : "لم يبدأ";
    return `<div class="activity-item"><span class="activity-mark">${iconSvg("book", 16)}</span><div style="flex:1"><strong>${escapeHTML(lesson.name)}</strong><p>${escapeHTML(lesson.description || "درس متاح")} · ${label}</p><progress value="${progress}" max="100" aria-label="تقدم درس ${escapeHTML(lesson.name)}"></progress></div><button class="button small" data-action="view-cloud-lesson" data-id="${escapeHTML(lesson.id)}">فتح الدرس</button></div>`;
  }).join("")}</div>`;
}

function renderCloudCourseCatalog(courses, lessons, isTeacher, books = []) {
  const map = state.cloudLessonMap || (state.cloudLessonMap = { bookId: "", courseId: "" });
  const sortByOrder = (a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)
    || String(a.name || "").localeCompare(String(b.name || ""), "ar");
  const publishedBooks = books.filter((book) => book.status === "published").sort(sortByOrder);
  let book = map.bookId ? publishedBooks.find((item) => item.id === map.bookId) : null;
  if (map.bookId && !book) {
    map.bookId = "";
    map.courseId = "";
  }
  const units = book
    ? courses.filter((course) => course.book_id === book.id && (isTeacher || course.status === "published")).sort(sortByOrder)
    : [];
  let unit = map.courseId ? units.find((course) => course.id === map.courseId) : null;
  if (map.courseId && !unit) {
    map.courseId = "";
    unit = null;
  }
  const breadcrumb = `<nav class="learning-map-breadcrumb" aria-label="مسار الخريطة">
    <button class="text-link" data-action="back-cloud-books">عوالم الكتب</button>
    ${book ? `<span aria-hidden="true">›</span><button class="text-link" data-action="back-cloud-book">${escapeHTML(book.name)}</button>` : ""}
    ${unit ? `<span aria-hidden="true">›</span><strong>${escapeHTML(unit.name)}</strong>` : ""}
  </nav>`;
  const cover = (path, name, className) => {
    const src = String(path || "").startsWith("/api/media/")
      ? `${ITQAN_API_URL}${path}`
      : String(path || "").startsWith("assets/") ? path : safeWebUrl(path);
    return src
      ? `<img class="${className}" src="${escapeHTML(src)}" alt="غلاف ${escapeHTML(name)}" loading="lazy">`
    : `<div class="${className} learning-map-cover-placeholder" aria-hidden="true">${iconSvg("book", 36)}</div>`;
  };
  const resourceLink = (path, label) => {
    if (!path) return "";
    const url = path.startsWith("/api/media/") ? `${ITQAN_API_URL}${path}` : safeWebUrl(path);
    return url ? `<a class="learning-map-resource" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : "";
  };
  if (!book) {
    const cards = publishedBooks.map((item) => {
      const count = courses.filter((course) => course.book_id === item.id && (isTeacher || course.status === "published")).length;
      const id = escapeHTML(item.id);
      return `<article class="learning-map-card learning-map-world">
        ${cover(item.cover_path, item.name, "learning-map-card-cover")}
        <div class="learning-map-card-body"><span class="learning-map-tier">العالم · كتاب</span><h3>${escapeHTML(item.name)}</h3>
          <p>${escapeHTML(item.stage || "جميع المراحل")} · ${escapeHTML(item.level || "جميع المستويات")} · ${count} وحدات</p>
          <div class="learning-map-resources">${resourceLink(item.book_url, "رابط الكتاب")}${resourceLink(item.summary_path, "ملف الملخص")}</div>
          <div class="learning-map-actions">${isTeacher
            ? `<button class="button small" data-action="view-cloud-book" data-id="${id}">عرض الكتاب</button><button class="button small secondary" data-action="edit-cloud-book" data-id="${id}">تعديل الكتاب</button><button class="button small danger" data-action="delete-cloud-book" data-id="${id}">حذف الكتاب</button>`
            : `<button class="button small" data-action="view-cloud-book" data-id="${id}">استكشاف العالم</button>`}
          </div>
        </div>
      </article>`;
    }).join("");
    return `<div class="learning-map-toolbar">${breadcrumb}<div><span class="learning-map-tier">العالم الأول</span><h2>عوالم الكتب</h2><p>${isTeacher ? "اختر كتابًا لعرض مناطقه ووحداته." : "اختر كتابًا منشورًا للانتقال إلى وحداته."}</p></div>${isTeacher ? `<button class="button" data-action="new-cloud-book">＋ إعداد كتاب</button>` : ""}</div>
      <div class="learning-map-grid">${cards || `<div class="empty-state">${isTeacher ? "لا توجد كتب منشورة. أنشئ كتابًا لبدء بناء الخريطة." : "لا توجد كتب منشورة متاحة حاليًا."}</div>`}</div>`;
  }
  const bookId = escapeHTML(book.id);
  const bookUnits = units.map((course) => {
    const id = escapeHTML(course.id);
    return `<article class="learning-map-card learning-map-region">
      ${cover(course.cover_path, course.name, "learning-map-card-cover")}
      <div class="learning-map-card-body"><span class="learning-map-tier">المنطقة · الوحدة ${Number(course.unit_number || 0) || ""}</span><h3>${escapeHTML(course.name)}</h3>
        <p>${escapeHTML(course.description || "استكشف الدروس في هذه الوحدة.")}${isTeacher ? ` · ${escapeHTML(course.status)}` : ""}</p>
        <div class="learning-map-actions">${isTeacher
          ? `<button class="button small" data-action="view-cloud-course" data-id="${id}">عرض الوحدة</button><button class="button small secondary" data-action="edit-cloud-course" data-id="${id}">تعديل الوحدة</button><button class="button small danger" data-action="delete-cloud-course" data-id="${id}">حذف الوحدة</button>`
          : `<button class="button small" data-action="view-cloud-course" data-id="${id}">استكشاف المنطقة</button>`}
        </div>
      </div>
    </article>`;
  }).join("");
  if (!unit) {
    return `<div class="learning-map-toolbar">${breadcrumb}<div class="learning-map-selected-world">${cover(book.cover_path, book.name, "learning-map-selected-cover")}<div><span class="learning-map-tier">العالم · كتاب</span><h2>${escapeHTML(book.name)}</h2><p>${escapeHTML(book.stage || "جميع المراحل")} · ${escapeHTML(book.level || "جميع المستويات")}</p></div></div>${isTeacher ? `<button class="button" data-action="new-cloud-course" data-book-id="${bookId}">＋ إضافة وحدة</button>` : ""}</div>
      <div class="learning-map-grid">${bookUnits || `<div class="empty-state">${isTeacher ? "لا توجد وحدات في هذا الكتاب. أضف أول وحدة." : "لا توجد وحدات منشورة في هذا الكتاب بعد."}</div>`}</div>`;
  }
  const unitId = escapeHTML(unit.id);
  const unitLessons = lessons
    .filter((lesson) => lesson.course_id === unit.id && (isTeacher || ["published", "scheduled"].includes(lesson.status)))
    .sort(sortByOrder);
  const lessonCards = unitLessons.map((lesson) => renderLearningMapLesson(lesson, isTeacher)).join("");
  return `<div class="learning-map-toolbar">${breadcrumb}<div class="learning-map-selected-world">${cover(unit.cover_path || book.cover_path, unit.name, "learning-map-selected-cover")}<div><span class="learning-map-tier">المرحلة · الدروس</span><h2>${escapeHTML(unit.name)}</h2><p>${escapeHTML(unit.description || "اختر درسًا للبدء.")}</p></div></div>${isTeacher ? `<button class="button" data-action="new-cloud-lesson" data-course-id="${unitId}">＋ إضافة درس</button>` : ""}</div>
    ${lessonCards || `<div class="empty-state">${isTeacher ? "لا توجد دروس في هذه الوحدة بعد. أضف أول درس." : "لا توجد دروس منشورة في هذه الوحدة بعد."}</div>`}`;
}

function renderLearningMapLesson(lesson, isTeacher) {
  const cover = String(lesson.cover_path || "").startsWith("/api/media/")
    ? `${ITQAN_API_URL}${lesson.cover_path}`
    : String(lesson.cover_path || "").startsWith("assets/") ? lesson.cover_path : safeWebUrl(lesson.cover_path);
  const image = cover
    ? `<img class="learning-map-stage-cover" src="${escapeHTML(cover)}" alt="غلاف ${escapeHTML(lesson.name)}" loading="lazy">`
    : `<div class="learning-map-stage-cover learning-map-cover-placeholder" aria-hidden="true">${iconSvg("book", 28)}</div>`;
  const progress = Math.max(0, Math.min(100, Number(lesson.progress_percent || 0)));
  const status = lesson.progress_status === "completed" ? "مكتمل" : progress > 0 ? `${progress}% مكتمل` : "لم يبدأ";
  return `<article class="learning-map-stage">
    ${image}
    <div class="learning-map-stage-copy"><span class="learning-map-tier">المرحلة · الدرس ${Number(lesson.lesson_number || 0) || ""}</span><h3>${escapeHTML(lesson.name)}</h3>
      <p>${escapeHTML(lesson.description || "درس متاح للتعلم")}${isTeacher ? ` · ${escapeHTML(lesson.status)}` : ` · ${status}`}</p>
      ${isTeacher ? "" : `<progress value="${progress}" max="100" aria-label="تقدم درس ${escapeHTML(lesson.name)}"></progress>`}
    </div>
    <div class="learning-map-actions">${isTeacher
      ? `<button class="button small" data-action="view-cloud-lesson" data-id="${escapeHTML(lesson.id)}">معاينة</button><button class="button small secondary" data-action="edit-cloud-lesson-pages" data-id="${escapeHTML(lesson.id)}">تحرير الصفحات</button><button class="button small secondary" data-action="edit-cloud-lesson" data-id="${escapeHTML(lesson.id)}">تعديل</button><button class="button small secondary" data-action="copy-cloud-lesson" data-id="${escapeHTML(lesson.id)}">نسخ</button><button class="button small danger" data-action="delete-cloud-lesson" data-id="${escapeHTML(lesson.id)}">حذف</button>`
      : `<button class="button small" data-action="view-cloud-lesson" data-id="${escapeHTML(lesson.id)}">فتح المرحلة</button>`}
    </div>
  </article>`;
}

function renderManagedCloudLesson(lesson) {
  return `<div class="student-row"><div><strong>${escapeHTML(lesson.name)}</strong><span>${escapeHTML(lesson.status)} · درس ${Number(lesson.lesson_number || 0) || "—"} · ترتيب ${Number(lesson.sort_order || 0)}${lesson.description ? ` · ${escapeHTML(lesson.description)}` : ""}</span></div><div class="card-actions"><button class="button small" data-action="view-cloud-lesson" data-id="${escapeHTML(lesson.id)}">معاينة</button><button class="button small secondary" data-action="edit-cloud-lesson-pages" data-id="${escapeHTML(lesson.id)}">تحرير الصفحات</button><button class="button small secondary" data-action="edit-cloud-lesson" data-id="${escapeHTML(lesson.id)}">تعديل</button><button class="button small secondary" data-action="copy-cloud-lesson" data-id="${escapeHTML(lesson.id)}">نسخ</button><button class="button small danger" data-action="delete-cloud-lesson" data-id="${escapeHTML(lesson.id)}">حذف</button></div></div>`;
}

function renderCloudLessonBlocks(blocks) {
  const vocabulary = blocks.filter((block) => block.type === "vocabulary");
  const flashcards = blocks.filter((block) => block.type === "flashcard");
  const words = vocabulary.length
    ? `<section><h2>المفردات</h2><div class="activity-list">${vocabulary.map((item) =>
      `<div class="activity-item"><div style="flex:1"><strong lang="en">${escapeHTML(item.word)}</strong><p>${escapeHTML(item.translation)}</p></div><button class="button small secondary" data-action="speak-cloud-word" data-word="${escapeHTML(item.word)}" aria-label="نطق ${escapeHTML(item.word)}">استمع</button></div>`).join("")}</div></section>`
    : "";
  const cards = flashcards.length
    ? `<section><h2>بطاقات تعليمية</h2><div class="activity-list">${flashcards.map((item) =>
      `<details class="panel cloud-flashcard"><summary lang="en" dir="ltr">${escapeHTML(item.front)}</summary><p>${escapeHTML(item.back)}</p></details>`).join("")}</div></section>`
    : "";
  return words + cards;
}

function cloudVideoEmbedUrl(value) {
  try {
    const url = new URL(value);
    if (!["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.hostname)) return "";
    const id = url.hostname === "youtu.be"
      ? url.pathname.slice(1)
      : url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.split("/").pop();
    return /^[A-Za-z0-9_-]{11}$/.test(id || "")
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : "";
  } catch {
    return "";
  }
}

function render() {
  if (state.sessionActive) {
    $("#sidebar").hidden = false;
    $(".main-column").style.width = "";
    $(".main-column").style.marginRight = "";
  }
  renderShell();
  renderPage();
  buildPinterestWidgets();
  renderNotifications();
  if (state.sessionActive && state.role === "teacher" && state.page === "home") {
    Promise.all([cloudflareDashboard(), cloudflareActivities(), cloudflareLessons()])
      .then(([{ dashboard }, { activities }, { lessons }]) => {
        const panel = $("#cloud-dashboard-status");
        if (!panel) return;
        const homeworkCount = $("[data-cloud-homework-count]");
        const lessonsCount = $("[data-cloud-lessons-count]");
        if (homeworkCount) homeworkCount.textContent = String(activities.filter((activity) => activity.kind === "homework").length);
        if (lessonsCount) lessonsCount.textContent = String(lessons.filter((lesson) => lesson.status === "published").length);
        panel.innerHTML = `<div class="panel-header"><h2>حالة لوحة المعلم السحابية</h2></div>
          <div class="stats-grid" style="padding:12px">
            <article class="stat-card"><strong>${dashboard.students}</strong><span>الطلاب</span></article>
            <article class="stat-card"><strong>${dashboard.classes}</strong><span>الفصول</span></article>
            <article class="stat-card"><strong>${dashboard.lessons}</strong><span>الدروس</span></article>
            <article class="stat-card"><strong>${dashboard.activities}</strong><span>الأنشطة</span></article>
            <article class="stat-card"><strong>${dashboard.submissions}</strong><span>التسليمات</span></article>
          </div>`;
      })
      .catch(() => {
        const panel = $("#cloud-dashboard-status");
        if (panel) panel.innerHTML = `<div class="panel-header"><h2>لوحة المعلم السحابية</h2></div><div class="empty-state">تعذر تحميل بيانات السحابة حاليًا.</div>`;
      });
  }
  if (state.sessionActive && state.role === "student" && state.page === "home") {
    Promise.all([
      cloudflareLessons(),
      cloudflareActivities(),
      cloudflareClasses(),
      cloudflareLessonProgress(),
      cloudflareStudentSubmissions(),
      cloudflareFeedback(),
      cloudflareNotifications(),
    ])
      .then(([lessonResult, activityResult, classResult, progressResult, submissionResult, feedbackResult, notificationResult]) => {
        const panel = $("#cloud-student-status");
        if (!panel) return;
        const { lessons } = lessonResult;
        const { activities } = activityResult;
        const submissions = submissionResult.submissions || [];
        const classes = classResult.classes || [];
        const progress = progressResult.progress || [];
        const feedback = feedbackResult.feedback || [];
        const stats = $$("[data-cloud-stat]");
        if (stats[0]) stats[0].textContent = String(lessons.length);
        if (stats[1]) stats[1].textContent = String(activities.filter((activity) => !activity.due_at || Date.parse(activity.due_at) >= Date.now() || activity.allow_late).length);
        if (stats[2]) {
          const average = progress.length
            ? Math.round(progress.reduce((total, item) => total + Number(item.progress_percent || 0), 0) / progress.length)
            : 0;
          stats[2].textContent = `${average}%`;
        }
        if (stats[3]) stats[3].textContent = String((notificationResult.notifications || []).filter((item) => !item.read).length);
        panel.innerHTML = `<div class="panel-header"><h2>مساحتي التعليمية</h2></div>
          <section><h3>فصولي</h3>${classes.length
            ? `<div class="activity-list">${classes.map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg("users", 16)}</span><div><strong>${escapeHTML(item.name)}</strong>${item.description ? `<p>${escapeHTML(item.description)}</p>` : ""}</div></div>`).join("")}</div>`
            : `<div class="empty-state">لم تتم إضافتك إلى فصل بعد.</div>`}</section>
          <section><div class="panel-header"><h3>دروسي وتقدمي</h3><button class="text-link" data-page="lessons">عرض الكل</button></div>${renderCloudLessonCards(lessons.slice(0, 5))}</section>
          <section><div class="panel-header"><h3>واجباتي واختباراتي</h3><button class="text-link" data-page="homework">عرض الكل</button></div>${renderCloudActivityCards(activities.slice(0, 8), submissions)}</section>
          <section><div class="panel-header"><h3>آخر إنجازاتي</h3><button class="text-link" data-page="reports">سجل الإنجاز</button></div>
            ${submissions.some((item) => item.status !== "draft")
              ? `<div class="activity-list">${submissions.filter((item) => item.status !== "draft").slice(0, 4).map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg(item.status === "graded" ? "check" : "clock", 16)}</span><div><strong>${escapeHTML(item.activity_name)}</strong><p>${item.status === "graded" ? (item.score !== null ? `تم التصحيح · ${item.score} / ${item.max_score}` : "تم التصحيح") : "تم التسليم · بانتظار التصحيح"}</p></div><button class="text-link" data-action="view-own-submission" data-id="${escapeHTML(item.id)}">التفاصيل</button></div>`).join("")}</div>`
              : `<div class="empty-state">ستظهر هنا تسليماتك ودرجاتك المعتمدة.</div>`}
          </section>
          ${feedback.length ? `<section><div class="panel-header"><h3>ملاحظات المعلم</h3><button class="text-link" data-page="reports">عرض السجل</button></div><div class="activity-list">${feedback.slice(0, 3).map((item) => `<div class="activity-item"><div><strong>${escapeHTML(item.activity_name)}</strong><p>${escapeHTML(item.content)}</p></div></div>`).join("")}</div></section>` : ""}`;
      })
      .catch((error) => {
        const panel = $("#cloud-student-status");
        if (panel) panel.innerHTML = `<div class="panel-header"><h2>المحتوى السحابي</h2></div><div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الدروس والأنشطة السحابية.")}</div>`;
      });
  }
  if (state.sessionActive && state.page === "lessons") {
    Promise.all([cloudflareBooks(), cloudflareCourses(), cloudflareLessons()])
      .then(([bookResult, courseResult, lessonResult]) => {
        const panel = $("#cloud-lessons-page");
        if (panel) panel.innerHTML = renderCloudCourseCatalog(
          courseResult.courses || [],
          lessonResult.lessons || [],
          state.role === "teacher",
          bookResult.books || [],
        );
      })
      .catch((error) => {
        const panel = $("#cloud-lessons-page");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الدروس.")}</div>`;
      });
  }
  if (state.sessionActive && state.page === "courses") {
    Promise.all([cloudflareCourses(), cloudflareLessons(), cloudflareBooks()])
      .then(([courseResult, lessonResult, bookResult]) => {
        const panel = $("#cloud-course-catalog");
        if (panel) panel.innerHTML = renderCloudCourseCatalog(
          courseResult.courses || [],
          lessonResult.lessons || [],
          state.role === "teacher",
          bookResult.books || [],
        );
      })
      .catch((error) => {
        const panel = $("#cloud-course-catalog");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الدورات.")}</div>`;
      });
  }
  if (state.sessionActive && state.role === "teacher" && state.page === "homework") {
    Promise.all([cloudflareActivities(), cloudflareClasses(), cloudflareStudents(), cloudflareLessons()])
      .then(([activityResult, classResult, studentResult, lessonResult]) => {
        const panel = $("#cloud-activities-page");
        if (!panel) return;
        const activities = activityResult.activities || [];
        const classes = classResult.classes || [];
        const students = studentResult.students || [];
        const lessons = lessonResult.lessons || [];
        panel.innerHTML = `<div class="panel-header"><h2>الواجبات السحابية</h2><span class="status open">${activities.filter((item) => item.kind === "homework").length} واجبات</span></div>${renderTeacherCloudActivityCards(activities)}`;
        const classSelect = $("#cloud-activity-classes");
        if (classSelect) {
          classSelect.innerHTML = classes.map((item) =>
            `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}${item.active ? "" : " (معطّل)"}</option>`).join("")
            || `<option disabled>أنشئ فصلًا أولًا</option>`;
        }
        const studentSelect = $("#cloud-activity-students");
        if (studentSelect) {
          studentSelect.innerHTML = students.map((student) =>
            `<option value="${escapeHTML(student.id)}">${escapeHTML(student.name)}${student.active ? "" : " (معطّل)"}</option>`).join("")
            || `<option disabled>لا يوجد طلاب سحابيون</option>`;
        }
        const lessonSelect = $("#cloud-activity-lesson");
        if (lessonSelect) {
          lessonSelect.innerHTML = `<option value="">دون درس</option>${lessons.map((lesson) =>
            `<option value="${escapeHTML(lesson.id)}">${escapeHTML(lesson.name)}</option>`).join("")}`;
        }
      })
      .catch((error) => {
        const panel = $("#cloud-activities-page");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الواجبات السحابية.")}</div>`;
      });
  }
  if (state.sessionActive && state.role === "student" && ["homework", "exams"].includes(state.page)) {
    const kind = state.page === "exams" ? "exam" : "homework";
    const writingQuestionsRequest = kind === "homework"
      ? cloudflareWritingQuestions()
      : Promise.resolve({ questions: [] });
    Promise.all([cloudflareActivities(), cloudflareStudentSubmissions(), writingQuestionsRequest])
      .then(([activityResult, submissionResult, writingResult]) => {
        const panel = $("#cloud-activities-page");
        if (panel) panel.innerHTML = `<div class="panel-header"><h2>${kind === "exam" ? "الاختبارات المنشورة" : "الواجبات المنشورة"}</h2></div>${renderCloudActivityCards(activityResult.activities || [], submissionResult.submissions || [], kind)}`;
        const writingPanel = $("#cloud-writing-questions-page");
        if (writingPanel) writingPanel.innerHTML = renderCloudWritingQuestions(writingResult.questions || []);
      })
      .catch((error) => {
        const panel = $("#cloud-activities-page");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الأنشطة.")}</div>`;
        const writingPanel = $("#cloud-writing-questions-page");
        if (writingPanel) writingPanel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل مهام الكتابة.")}</div>`;
      });
  }
  if (state.sessionActive && state.page === "reports") {
    cloudflareGrades(state.role === "teacher" ? state.currentStudentId : "")
      .then(({ grades }) => {
        const panel = $("#cloud-grades-status");
        if (!panel) return;
        panel.innerHTML = `<div class="panel-header"><h2>الدرجات السحابية</h2></div>
          ${grades.length
            ? `<div class="activity-list">${grades.map((grade) =>
              `<div class="activity-item"><span class="activity-mark">${iconSvg("quiz", 16)}</span><div><strong>${escapeHTML(grade.activity_name)}</strong><p>${grade.score === null ? "بانتظار التصحيح" : `${grade.score} / ${grade.max_score}`}</p></div></div>`).join("")}</div>`
            : `<div class="empty-state">لا توجد درجات سحابية بعد.</div>`}`;
      })
      .catch(() => {
        const panel = $("#cloud-grades-status");
        if (panel) panel.innerHTML = `<div class="panel-header"><h2>الدرجات السحابية</h2></div><div class="empty-state">تعذر تحميل الدرجات السحابية.</div>`;
      });
    cloudflareReport(state.role === "teacher" ? state.currentStudentId : "")
      .then(({ report }) => {
        const panel = $("#cloud-grades-status");
        if (!panel) return;
        if (report.scope === "student") {
          panel.insertAdjacentHTML("beforeend", `<div class="stats-grid" style="padding:12px">
            <article class="stat-card"><strong>${Number(report.totalScore || 0)}</strong><span>مجموع الدرجات</span></article>
            <article class="stat-card"><strong>${Number(report.averagePercentage || 0)}%</strong><span>متوسط الأداء</span></article>
            <article class="stat-card"><strong>${Number(report.completedActivities || 0)}</strong><span>أنشطة مكتملة</span></article>
            <article class="stat-card"><strong>${Number(report.overdueActivities || 0)}</strong><span>أنشطة متأخرة</span></article>
          </div>`);
        } else if (report.scope === "class") {
          panel.insertAdjacentHTML("beforeend", `<div class="stats-grid" style="padding:12px">
            <article class="stat-card"><strong>${Number(report.classAverage || 0)}%</strong><span>متوسط الفصل</span></article>
          </div><div class="activity-list">${(report.students || []).map((student) =>
            `<div class="activity-item"><div><strong>${escapeHTML(student.name)}</strong><p>متوسط الأداء: ${Number(student.averagePercentage || 0)}%</p></div></div>`).join("")}</div>`);
        } else if (report.scope === "overview") {
          panel.insertAdjacentHTML("beforeend", `<div class="stats-grid" style="padding:12px">
            <article class="stat-card"><strong>${Number(report.studentCount || 0)}</strong><span>الطلاب النشطون</span></article>
            <article class="stat-card"><strong>${Number(report.classCount || 0)}</strong><span>الفصول النشطة</span></article>
          </div><div class="activity-list">${(report.classComparison || []).map((item) =>
            `<div class="activity-item"><div><strong>${escapeHTML(item.name)}</strong><p>متوسط الأداء: ${Number(item.averagePercentage || 0)}%</p></div></div>`).join("")}</div>`);
        }
      })
      .catch(() => {});
  }
  if (state.sessionActive && state.role === "student" && state.page === "reports") {
    Promise.all([cloudflareLessons(), cloudflareStudentSubmissions(), cloudflareFeedback()])
      .then(([lessonResult, submissionResult, feedbackResult]) => {
        const progressPanel = $("#cloud-progress-history");
        const submissionPanel = $("#cloud-submission-history");
        const feedbackPanel = $("#cloud-feedback-history");
        if (progressPanel) {
          const lessons = lessonResult.lessons || [];
          progressPanel.innerHTML = `<div class="panel-header"><h2>تقدم الدروس</h2></div>${renderCloudLessonCards(lessons)}`;
        }
        if (submissionPanel) {
          const submissions = submissionResult.submissions || [];
          submissionPanel.innerHTML = `<div class="panel-header"><h2>سجل الواجبات والاختبارات</h2></div>
            ${submissions.length
              ? `<div class="activity-list">${submissions.map((item) => {
                const status = item.status === "draft"
                  ? "مسودة محفوظة"
                  : item.score !== null && item.score !== undefined
                    ? `تم التصحيح · ${item.score} / ${item.max_score}`
                    : item.status === "graded"
                      ? "تم التصحيح"
                    : "تم التسليم · بانتظار التصحيح";
                return `<div class="activity-item"><span class="activity-mark">${iconSvg(item.kind === "exam" ? "quiz" : "check", 16)}</span><div><strong>${escapeHTML(item.activity_name)}</strong><p>${status} · المحاولة ${item.attempt_number}</p>${item.submitted_at ? `<small>${escapeHTML(new Date(item.submitted_at).toLocaleString("ar-SA"))}</small>` : ""}</div><button class="text-link" data-action="view-own-submission" data-id="${escapeHTML(item.id)}">التفاصيل</button></div>`;
              }).join("")}</div>`
              : `<div class="empty-state">لا توجد تسليمات أو مسودات محفوظة.</div>`}`;
        }
        if (feedbackPanel) {
          const feedback = feedbackResult.feedback || [];
          feedbackPanel.innerHTML = `<div class="panel-header"><h2>ملاحظات المعلم</h2></div>
            ${feedback.length
              ? `<div class="activity-list">${feedback.map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg("mail", 16)}</span><div><strong>${escapeHTML(item.activity_name)}</strong><p>${escapeHTML(item.content)}</p><small>${escapeHTML(new Date(item.created_at).toLocaleString("ar-SA"))}</small></div></div>`).join("")}</div>`
              : `<div class="empty-state">لا توجد ملاحظات متاحة حتى الآن.</div>`}`;
        }
      })
      .catch((error) => {
        ["#cloud-progress-history", "#cloud-submission-history", "#cloud-feedback-history"].forEach((selector) => {
          const panel = $(selector);
          if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل سجل الإنجاز.")}</div>`;
        });
      });
  }
  if (state.sessionActive && state.role === "student" && state.page === "profile") {
    cloudflareClasses()
      .then(({ classes }) => {
        const panel = $("#cloud-student-profile-classes");
        if (!panel) return;
        panel.innerHTML = `<div class="panel-header"><h2>فصولي</h2></div>${classes?.length
          ? `<div class="activity-list">${classes.map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg("users", 16)}</span><div><strong>${escapeHTML(item.name)}</strong>${item.description ? `<p>${escapeHTML(item.description)}</p>` : ""}</div></div>`).join("")}</div>`
          : `<div class="empty-state">لم تتم إضافتك إلى فصل حاليًا.</div>`}`;
      })
      .catch((error) => {
        const panel = $("#cloud-student-profile-classes");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل الفصول.")}</div>`;
      });
  }
  if (state.sessionActive && state.role === "teacher" && state.page === "questionBank") {
    cloudflareQuestionBankStats()
      .then(({ stats }) => {
        const panel = $("#cloud-question-bank-stats");
        if (!panel) return;
        panel.innerHTML = `<div class="panel-header"><div><h2>إحصاءات البنك السحابي</h2><p>بيانات حقيقية من قاعدة D1.</p></div></div>
          <div class="overview-stats">
            <span><strong>${Number(stats.banks || 0)}</strong>البنوك</span>
            <span><strong>${Number(stats.total || 0)}</strong>إجمالي الأسئلة</span>
            <span><strong>${Number(stats.active || 0)}</strong>نشطة</span>
            <span><strong>${Number(stats.archived || 0)}</strong>مؤرشفة</span>
            <span><strong>${Number(stats.needsReview || 0)}</strong>تحتاج مراجعة</span>
            <span><strong>${Number(stats.ai_generated || 0)}</strong>مولدة بالذكاء الاصطناعي</span>
          </div>`;
      })
      .catch((error) => {
        const panel = $("#cloud-question-bank-stats");
        if (panel) panel.innerHTML = `<div class="empty-state">${escapeHTML(error.message || "تعذر تحميل إحصاءات بنك الأسئلة.")}</div>`;
      });
  }
  if (state.sessionActive && state.role === "teacher" && state.page === "settings") {
    Promise.all([cloudflareStudents(), cloudflareClasses(), cloudflareLessons(), cloudflareActivities(), cloudflareMedia(), cloudflareCourses(), cloudflareBooks()])
      .then(([studentResult, classResult, lessonResult, activityResult, mediaResult, courseResult, bookResult]) => {
        const select = $("#cloud-class-students");
        const list = $("#cloud-class-list");
        const students = studentResult.students || [];
        const classes = classResult.classes || [];
        const lessons = lessonResult.lessons || [];
        const activities = (activityResult.activities || []).filter((activity) => activity.kind !== "homework");
        const courses = courseResult.courses || [];
        const books = bookResult.books || [];
        const bookOptions = books.map((book) =>
          `<option value="${escapeHTML(book.id)}">${escapeHTML(book.name)}</option>`).join("");
        const cloudBookSelect = $("#cloud-course-book");
        if (cloudBookSelect) cloudBookSelect.innerHTML = `<option value="">دون كتاب</option>${bookOptions}`;
        const bookList = $("#cloud-book-list");
        if (bookList) {
          bookList.innerHTML = books.map((book) =>
            `<div class="student-row cloud-book-admin-row"><div>${book.cover_path ? `<img class="cloud-cover-image cloud-cover-thumbnail" src="${escapeHTML(book.cover_path)}" alt="غلاف ${escapeHTML(book.name)}">` : ""}<div><strong>${escapeHTML(book.name)}</strong><span>${escapeHTML(book.status)} · ${escapeHTML(book.subject || "اللغة الإنجليزية")} · ${escapeHTML(book.stage || "جميع المراحل")} · ${escapeHTML(book.level || "جميع المستويات")} · ${Number(book.unit_count || 0)} وحدات</span></div></div><div class="card-actions"><button class="button small secondary" data-action="edit-cloud-book" data-id="${escapeHTML(book.id)}">تعديل</button><button class="button small secondary" data-action="copy-cloud-book" data-id="${escapeHTML(book.id)}">نسخ</button><button class="button small danger" data-action="delete-cloud-book" data-id="${escapeHTML(book.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لم تُنشأ كتب بعد.</span>`;
        }
        const lessonOptions = lessons.map((lesson) =>
          `<option value="${escapeHTML(lesson.id)}">${escapeHTML(lesson.name)}</option>`).join("");
        const classOptions = classes.map((item) =>
          `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>`).join("")
          || `<option disabled>أنشئ فصلًا أولًا</option>`;
        if (select) {
          select.innerHTML = students.map((student) =>
            `<option value="${escapeHTML(student.id)}">${escapeHTML(student.name)}${student.active ? "" : " (معطّل)"}</option>`).join("")
            || `<option disabled>لا يوجد طلاب سحابيون</option>`;
        }
        ["#cloud-lesson-classes", "#cloud-activity-classes"].forEach((selector) => {
          const element = $(selector);
          if (element) element.innerHTML = classOptions;
        });
        const activityStudentSelect = $("#cloud-activity-students");
        if (activityStudentSelect) {
          activityStudentSelect.innerHTML = students.map((student) =>
            `<option value="${escapeHTML(student.id)}">${escapeHTML(student.name)}${student.active ? "" : " (معطّل)"}</option>`
          ).join("") || `<option disabled>لا يوجد طلاب سحابيون</option>`;
        }
        const lessonMedia = $("#cloud-lesson-media");
        if (lessonMedia) {
          lessonMedia.innerHTML = (mediaResult.media || []).map((media) =>
            `<option value="${escapeHTML(media.id)}">${escapeHTML(media.name)} (${escapeHTML(media.mime_type || "ملف")})</option>`).join("")
            || `<option disabled>ارفع ملفات إلى مكتبة الوسائط أولًا</option>`;
        }
        const lessonCourse = $("#cloud-lesson-course");
        if (lessonCourse) {
          lessonCourse.innerHTML = `<option value="">دون وحدة</option>${courses.map((course) =>
            `<option value="${escapeHTML(course.id)}">${escapeHTML(course.name)}</option>`).join("")}`;
        }
        const activityLesson = $("#cloud-activity-lesson");
        if (activityLesson) activityLesson.innerHTML = `<option value="">دون درس</option>${lessonOptions}`;
        if (list) {
          list.innerHTML = classes.map((item) =>
            `<div class="student-row"><div><strong>${escapeHTML(item.name)}</strong><span>${item.active ? "نشط" : "معطّل"}${item.description ? ` · ${escapeHTML(item.description)}` : ""}</span></div><div class="card-actions"><button class="button small secondary" data-action="edit-cloud-class" data-id="${escapeHTML(item.id)}">تعديل</button><button class="button small danger" data-action="delete-cloud-class" data-id="${escapeHTML(item.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لم تُنشأ فصول سحابية بعد.</span>`;
        }
        const studentList = $("#cloud-student-list");
        if (studentList) {
          studentList.innerHTML = students.map((student) =>
            `<article class="student-row searchable-card" data-active="${student.active ? "active" : "inactive"}" data-search="${escapeHTML(`${student.name} ${student.stage || ""} ${student.level || ""}`.toLocaleLowerCase())}"><div><strong>${escapeHTML(student.name)}</strong><span>${escapeHTML(student.stage || "—")} · ${escapeHTML(student.level || "—")} · ${student.active ? "نشط" : "معطّل"}</span></div><div class="card-actions"><button class="button small secondary" data-action="edit-student" data-id="${escapeHTML(student.id)}">تعديل</button><button class="button small" data-action="view-cloud-student-activity" data-id="${escapeHTML(student.id)}">النشاط</button></div></article>`).join("")
            || `<span class="help-text">لا توجد حسابات طلاب سحابية.</span>`;
        }
        const lessonList = $("#cloud-lesson-list");
        if (lessonList) {
          const courseNames = new Map(courses.map((course) => [course.id, course.name]));
          lessonList.innerHTML = lessons.map((lesson) =>
            `<div class="student-row"><div><strong>${escapeHTML(lesson.name)}</strong><span>${escapeHTML(lesson.status)} · ترتيب ${Number(lesson.sort_order || 0)}${lesson.course_id ? ` · ${escapeHTML(courseNames.get(lesson.course_id) || "وحدة")}` : ""}${lesson.stage ? ` · ${escapeHTML(lesson.stage)}` : ""}${lesson.level ? ` · ${escapeHTML(lesson.level)}` : ""}${lesson.description ? ` · ${escapeHTML(lesson.description)}` : ""}</span></div>            <div class="card-actions"><button class="button small secondary" data-action="edit-cloud-lesson-pages" data-id="${escapeHTML(lesson.id)}">تحرير الصفحات</button><button class="button small secondary" data-action="edit-cloud-lesson" data-id="${escapeHTML(lesson.id)}">تعديل</button><button class="button small secondary" data-action="copy-cloud-lesson" data-id="${escapeHTML(lesson.id)}">نسخ</button><button class="button small danger" data-action="delete-cloud-lesson" data-id="${escapeHTML(lesson.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لا توجد دروس سحابية.</span>`;
        }
        const courseList = $("#cloud-course-list");
        if (courseList) {
          courseList.innerHTML = courses.map((course) =>
            `<div class="student-row"><div><strong>${escapeHTML(course.name)}</strong><span>${escapeHTML(course.status)} · الوحدة ${Number(course.unit_number || 0)} · ترتيب ${Number(course.sort_order || 0)}${course.stage ? ` · ${escapeHTML(course.stage)}` : ""}${course.level ? ` · ${escapeHTML(course.level)}` : ""}${course.description ? ` · ${escapeHTML(course.description)}` : ""}</span></div><div class="card-actions"><button class="button small secondary" data-action="edit-cloud-course" data-id="${escapeHTML(course.id)}">تعديل الوحدة</button><button class="button small secondary" data-action="copy-cloud-course" data-id="${escapeHTML(course.id)}">نسخ</button><button class="button small danger" data-action="delete-cloud-course" data-id="${escapeHTML(course.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لا توجد وحدات تعليمية.</span>`;
        }
        const activityList = $("#cloud-activity-list");
        if (activityList) {
          activityList.innerHTML = activities.map((activity) =>
            `<div class="student-row"><div><strong>${escapeHTML(activity.name)}</strong><span>${activity.kind === "exam" ? "اختبار" : "واجب"} · ${escapeHTML(activity.status)} · ${activity.starts_at ? `يبدأ ${escapeHTML(new Date(activity.starts_at).toLocaleString("ar-SA"))}` : "متاح دون موعد بدء"}${activity.due_at ? ` · الإغلاق ${escapeHTML(new Date(activity.due_at).toLocaleString("ar-SA"))}` : ""}</span></div><div class="card-actions"><button class="button small secondary" data-action="edit-cloud-activity" data-id="${escapeHTML(activity.id)}">المواعيد والنشر</button><button class="button small secondary" data-action="add-cloud-question" data-id="${escapeHTML(activity.id)}">＋ سؤال</button><button class="button small" data-action="view-cloud-submissions" data-id="${escapeHTML(activity.id)}">التسليمات</button><button class="button small danger" data-action="delete-cloud-activity" data-id="${escapeHTML(activity.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لا توجد أنشطة سحابية بعد.</span>`;
        }
        const mediaList = $("#cloud-media-list");
        if (mediaList) {
          mediaList.innerHTML = (mediaResult.media || []).map((media) =>
            `<div class="student-row"><div><strong>${escapeHTML(media.name)}</strong><span>${escapeHTML(media.mime_type || "ملف")} · ${Math.ceil(Number(media.size_bytes || 0) / 1024)} كيلوبايت · ${media.visibility === "public" ? "للنشر" : "خاص"}</span></div><div class="card-actions"><button class="button small secondary" data-action="replace-cloud-media" data-id="${escapeHTML(media.id)}">استبدال</button><button class="button small secondary" data-action="copy-cloud-media-link" data-id="${escapeHTML(media.id)}">نسخ الرابط</button><button class="button small danger" data-action="delete-cloud-media" data-id="${escapeHTML(media.id)}">حذف</button></div></div>`).join("")
            || `<span class="help-text">لا توجد ملفات مرفوعة.</span>`;
        }
      })
      .catch(() => {
        const list = $("#cloud-class-list");
        if (list) list.innerHTML = `<span class="help-text">تعذر تحميل بيانات الفصول.</span>`;
      });
  }
}

function cloudDateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseCloudLessonPairs(value, blockType) {
  return String(value || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const separator = line.indexOf("|");
    const first = separator < 0 ? "" : line.slice(0, separator).trim();
    const second = separator < 0 ? "" : line.slice(separator + 1).trim();
    if (!first || !second) throw new Error("تأكد من كتابة الطرفين في كل سطر مع الفصل بينهما بعلامة |.");
    return blockType === "vocabulary"
      ? { type: blockType, word: first, translation: second }
      : { type: blockType, front: first, back: second };
  });
}

function parseCloudLessonResources(value) {
  return String(value || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [type, name, ...urlParts] = line.split("|");
    const resourceType = String(type || "").trim().toLowerCase();
    const resourceName = String(name || "").trim();
    const url = urlParts.join("|").trim();
    if (!["link", "video"].includes(resourceType) || !resourceName || !url) {
      throw new Error("اكتب كل مورد بهذا الشكل: link أو video | الاسم | الرابط.");
    }
    return { type: resourceType, name: resourceName, url };
  });
}

async function editCloudClass(id) {
  try {
    const { classes } = await cloudflareClasses();
    const item = classes.find((entry) => entry.id === id);
    if (!item) throw new Error("الفصل غير موجود.");
    openModal("تعديل الفصل", `<form><div class="field"><label>اسم الفصل</label><input name="name" value="${escapeHTML(item.name)}" maxlength="100" required></div><div class="field"><label>الوصف</label><textarea name="description" maxlength="500">${escapeHTML(item.description || "")}</textarea></div><div class="field"><label>الحالة</label><select name="active"><option value="true" ${item.active ? "selected" : ""}>نشط</option><option value="false" ${!item.active ? "selected" : ""}>معطّل</option></select></div><div class="form-actions"><button class="button" type="submit">حفظ</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (data) => {
      try {
        await cloudflareUpdateClass(id, {
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || ""),
          active: data.get("active") === "true",
        });
        closeModal(); render(); notify("تم تحديث الفصل.");
      } catch (error) {
        notify(error.message || "تعذر تحديث الفصل.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل بيانات الفصل.");
  }
}

function cloudBookCoverOptions(selected = "", allowEmpty = false) {
  const paths = Array.from({ length: 25 }, (_, index) => `assets/book cover/book (${index + 1}).jpg`);
  const current = selected && !paths.includes(selected)
    ? `<option value="${escapeHTML(selected)}" selected>الغلاف الحالي</option>`
    : "";
  const empty = allowEmpty ? `<option value="" ${selected ? "" : "selected"}>بدون غلاف</option>` : "";
  return `${empty}${current}${paths.map((path, index) =>
    `<option value="${path}" ${path === selected ? "selected" : ""}>غلاف ${index + 1}</option>`).join("")}`;
}

async function uploadOptionalBookFile(file, altText) {
  if (!file?.size) return null;
  const { media } = await cloudflareUploadMedia(file, altText, "public");
  if (!media?.id) throw new Error("تعذر حفظ الملف في مكتبة الوسائط السحابية.");
  return { id: String(media.id), path: `/api/media/${encodeURIComponent(media.id)}` };
}

async function cleanupUploadedCloudMedia(mediaIds) {
  for (const mediaId of mediaIds) {
    try {
      await cloudflareDeleteMedia(mediaId);
    } catch (error) {
      console.error("تعذر تنظيف ملف كتاب غير مرتبط:", error);
    }
  }
}

function newCloudBookModal() {
  openModal("إعداد كتاب", `<form id="cloud-book-form" class="form-grid">
    <div class="field"><label>١. اسم الكتاب</label><input name="name" maxlength="120" required></div>
    <div class="field"><label>٢. صورة الغلاف</label><select name="coverPath">${cloudBookCoverOptions()}</select><input name="coverFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><small>اختر غلافًا جاهزًا أو ارفع صورة حتى 10 ميغابايت.</small></div>
    <div class="field"><label>٣. المرحلة الدراسية</label><select name="stage"><option value="">جميع المراحل</option><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
    <div class="field"><label>٤. المستوى الدراسي</label><select name="level"><option value="">جميع المستويات</option><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
    <div class="field"><label>٥. عدد الوحدات</label><input name="unitCount" type="number" min="0" max="100" value="0" required></div>
    <div class="field full"><label>٦. وصف الكتاب</label><textarea name="description" maxlength="2000"></textarea></div>
    <div class="field"><label>٧. الترتيب</label><input name="sortOrder" type="number" min="0" max="10000" value="0" required></div>
    <div class="field"><label>٨. رابط الكتاب</label><input name="bookUrl" type="url" maxlength="1000" placeholder="https://"></div>
    <div class="field full"><label>٩. ملف الملخص</label><input name="summaryFile" type="file" accept=".pdf,.doc,.docx,.txt,image/*"><small>الملف المرفوع سيصبح متاحًا للطلاب، بحد أقصى 10 ميغابايت.</small></div>
    <div class="field"><label><input name="enabled" type="checkbox" checked> ١٠. تفعيل الكتاب ونشره للطلاب</label></div>
    <div class="form-actions"><button class="button" type="submit">إنشاء الكتاب</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`);
}

async function editCloudBook(id) {
  try {
    const { books } = await cloudflareBooks();
    const book = books.find((item) => item.id === id);
    if (!book) throw new Error("الكتاب غير موجود.");
    const summaryUrl = book.summary_path?.startsWith("/api/media/")
      ? `${ITQAN_API_URL}${book.summary_path}`
      : safeWebUrl(book.summary_path);
    openModal("إعداد الكتاب", `<form class="form-grid">
      <div class="field"><label>١. اسم الكتاب</label><input name="name" value="${escapeHTML(book.name)}" maxlength="120" required></div>
      <div class="field"><label>٢. صورة الغلاف</label><select name="coverPath">${cloudBookCoverOptions(book.cover_path || "", true)}</select><input name="coverFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><small>اتركه فارغًا للاحتفاظ بالغلاف الحالي.</small></div>
      <div class="field"><label>٣. المرحلة الدراسية</label><select name="stage"><option value="" ${!book.stage ? "selected" : ""}>جميع المراحل</option><option ${book.stage === "المرحلة الابتدائية" ? "selected" : ""}>المرحلة الابتدائية</option><option ${book.stage === "المرحلة المتوسطة" ? "selected" : ""}>المرحلة المتوسطة</option><option ${book.stage === "المرحلة الثانوية" ? "selected" : ""}>المرحلة الثانوية</option></select></div>
      <div class="field"><label>٤. المستوى الدراسي</label><select name="level"><option value="" ${!book.level ? "selected" : ""}>جميع المستويات</option><option ${book.level === "المستوى الأول" ? "selected" : ""}>المستوى الأول</option><option ${book.level === "المستوى الثاني" ? "selected" : ""}>المستوى الثاني</option><option ${book.level === "المستوى الثالث" ? "selected" : ""}>المستوى الثالث</option><option ${book.level === "المستوى الرابع" ? "selected" : ""}>المستوى الرابع</option></select></div>
      <div class="field"><label>٥. عدد الوحدات</label><input name="unitCount" type="number" min="0" max="100" value="${Number(book.unit_count || 0)}" required></div>
      <div class="field full"><label>٦. وصف الكتاب</label><textarea name="description" maxlength="2000">${escapeHTML(book.description || "")}</textarea></div>
      <div class="field"><label>٧. الترتيب</label><input name="sortOrder" type="number" min="0" max="10000" value="${Number(book.sort_order || 0)}" required></div>
      <div class="field"><label>٨. رابط الكتاب</label><input name="bookUrl" type="url" maxlength="1000" value="${escapeHTML(book.book_url || "")}" placeholder="https://"></div>
      <div class="field full"><label>٩. ملف الملخص</label>${summaryUrl ? `<a class="learning-map-resource" href="${escapeHTML(summaryUrl)}" target="_blank" rel="noopener noreferrer">فتح الملخص الحالي</a>` : `<span class="help-text">لا يوجد ملف ملخص مرفق.</span>`}<input type="hidden" name="summaryPath" value="${escapeHTML(book.summary_path || "")}"><input name="summaryFile" type="file" accept=".pdf,.doc,.docx,.txt,image/*"><small>اتركه فارغًا للاحتفاظ بالملف الحالي.</small>${book.summary_path ? `<label><input name="clearSummary" type="checkbox"> إزالة ملف الملخص الحالي</label>` : ""}</div>
      <div class="field"><label><input name="enabled" type="checkbox" ${book.status === "published" ? "checked" : ""}> ١٠. تفعيل الكتاب ونشره للطلاب</label></div>
      <div class="form-actions"><button class="button" type="submit">حفظ الإعدادات</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
    </form>`, async (data) => {
      const uploadedMediaIds = [];
      try {
        let summaryPath = String(data.get("summaryPath") || "");
        let coverPath = String(data.get("coverPath") || "");
        const coverFile = data.get("coverFile");
        const summaryFile = data.get("summaryFile");
        if (coverFile?.size) {
          const uploaded = await uploadOptionalBookFile(coverFile, `غلاف ${String(data.get("name") || book.name)}`);
          coverPath = uploaded.path;
          uploadedMediaIds.push(uploaded.id);
        }
        if (summaryFile?.size) {
          const uploaded = await uploadOptionalBookFile(summaryFile, `ملخص ${String(data.get("name") || book.name)}`);
          summaryPath = uploaded.path;
          uploadedMediaIds.push(uploaded.id);
        } else if (data.get("clearSummary") === "on") {
          summaryPath = "";
        }
        await cloudflareUpdateBook(id, {
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || ""),
          coverPath,
          unitCount: Number(data.get("unitCount")),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
          bookUrl: String(data.get("bookUrl") || ""),
          summaryPath,
          status: data.get("enabled") === "on" ? "published" : "archived",
          sortOrder: Number(data.get("sortOrder")),
        });
        closeModal(); render(); notify("تم تحديث الكتاب.");
      } catch (error) {
        if (uploadedMediaIds.length) await cleanupUploadedCloudMedia(uploadedMediaIds);
        notify(error.message || "تعذر تحديث الكتاب.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل الكتاب.");
  }
}

async function newCloudCourseModal(bookId) {
  try {
    const { books = [] } = await cloudflareBooks();
    const book = books.find((item) => item.id === bookId);
    if (!book) throw new Error("الكتاب غير موجود.");
    const coverOptions = cloudBookCoverOptions("", true);
    openModal("إضافة وحدة إلى الكتاب", `<form id="cloud-course-form" class="form-grid">
      <input type="hidden" name="bookId" value="${escapeHTML(bookId)}">
      <div class="field"><label>اسم الوحدة</label><input name="name" maxlength="120" required></div>
      <div class="field"><label>رقم الوحدة</label><input name="unitNumber" type="number" min="0" max="10000" value="1" required></div>
      <div class="field"><label>صورة الوحدة</label><select name="coverPath">${coverOptions}</select></div>
      <div class="field"><label>المرحلة الدراسية</label><select name="stage"><option value="">${escapeHTML(book.stage || "جميع المراحل")}</option><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
      <div class="field"><label>المستوى الدراسي</label><select name="level"><option value="">${escapeHTML(book.level || "جميع المستويات")}</option><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
      <div class="field"><label>الترتيب</label><input name="sortOrder" type="number" min="0" max="10000" value="0" required></div>
      <div class="field"><label>حالة النشر</label><select name="status"><option value="published" selected>منشورة</option><option value="draft">مسودة</option><option value="archived">مؤرشفة</option></select></div>
      <div class="field full"><label>الوصف</label><textarea name="description" maxlength="2000"></textarea></div>
      <div class="field full"><label>أهداف الوحدة</label><textarea name="objectives" maxlength="4000"></textarea></div>
      <div class="form-actions"><button class="button" type="submit">إنشاء الوحدة</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
    </form>`);
  } catch (error) {
    notify(error.message || "تعذر إعداد نموذج الوحدة.");
  }
}

async function newCloudLessonModal(courseId) {
  try {
    const [courseResult, classResult] = await Promise.all([cloudflareCourses(), cloudflareClasses()]);
    const course = (courseResult.courses || []).find((item) => item.id === courseId);
    if (!course) throw new Error("الوحدة غير موجودة.");
    const classOptions = (classResult.classes || []).map((item) =>
      `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>`).join("")
      || `<option disabled>لا توجد فصول؛ سيظهر الدرس حسب صلاحيات النشر</option>`;
    const coverOptions = cloudBookCoverOptions("", true);
    openModal("إضافة درس إلى الوحدة", `<form id="cloud-lesson-form" class="form-grid">
      <input type="hidden" name="courseId" value="${escapeHTML(courseId)}">
      <div class="field"><label>اسم الدرس</label><input name="name" maxlength="120" required></div>
      <div class="field"><label>رقم المرحلة</label><input name="lessonNumber" type="number" min="0" max="10000" value="1" required></div>
      <div class="field"><label>ترتيب الدرس</label><input name="sortOrder" type="number" min="0" max="10000" value="0" required></div>
      <div class="field"><label>صورة المرحلة</label><select name="coverPath">${coverOptions}</select></div>
      <div class="field"><label>حالة النشر</label><select name="status"><option value="published" selected>منشور</option><option value="draft">مسودة</option><option value="scheduled">مجدول</option></select></div>
      <div class="field"><label>موعد النشر</label><input name="publishAt" type="datetime-local"></div>
      <div class="field full"><label>وصف الدرس</label><textarea name="description" maxlength="2000"></textarea></div>
      <div class="field full"><label>محتوى الدرس</label><input type="file" accept=".html,.htm,text/html" data-cloud-html-import><textarea name="content" maxlength="50000"></textarea></div>
      <div class="field full"><label>ملخص الدرس</label><textarea name="summaryText" maxlength="5000"></textarea></div>
      <div class="field full"><label>الفصول المستهدفة</label><select name="classIds" multiple size="4">${classOptions}</select></div>
      <div class="form-actions"><button class="button" type="submit">إنشاء المرحلة</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
    </form>`);
  } catch (error) {
    notify(error.message || "تعذر إعداد نموذج الدرس.");
  }
}

async function editCloudCourse(id) {
  try {
    const [courseResult, bookResult] = await Promise.all([cloudflareCourses(), cloudflareBooks()]);
    const { courses } = courseResult;
    const books = bookResult.books || [];
    const course = courses.find((item) => item.id === id);
    if (!course) throw new Error("الوحدة غير موجودة.");
    const bookOptions = books.map((book) => `<option value="${escapeHTML(book.id)}" ${book.id === course.book_id ? "selected" : ""}>${escapeHTML(book.name)}</option>`).join("");
    const covers = Array.from({ length: 25 }, (_, i) => {
      const path = `assets/book cover/book (${i + 1}).jpg`;
      return `<option value="${path}" ${course.cover_path === path ? "selected" : ""}>غلاف ${i + 1}</option>`;
    }).join("");
    openModal("تعديل الوحدة التعليمية", `<form><div class="field"><label>اسم الوحدة</label><input name="name" value="${escapeHTML(course.name)}" maxlength="120" required></div><div class="field"><label>رقم الوحدة</label><input name="unitNumber" type="number" min="0" max="10000" value="${Number(course.unit_number || 0)}"></div><div class="field"><label>الكتاب</label><select name="bookId"><option value="" ${!course.book_id ? "selected" : ""}>دون كتاب</option>${bookOptions}</select></div><div class="field"><label>غلاف الوحدة</label><select name="coverPath"><option value="" ${!course.cover_path ? "selected" : ""}>بدون غلاف</option>${covers}</select></div><div class="field"><label>المرحلة</label><select name="stage"><option value="" ${!course.stage ? "selected" : ""}>جميع المراحل</option><option ${course.stage === "المرحلة الابتدائية" ? "selected" : ""}>المرحلة الابتدائية</option><option ${course.stage === "المرحلة المتوسطة" ? "selected" : ""}>المرحلة المتوسطة</option><option ${course.stage === "المرحلة الثانوية" ? "selected" : ""}>المرحلة الثانوية</option></select></div><div class="field"><label>المستوى</label><select name="level"><option value="" ${!course.level ? "selected" : ""}>جميع المستويات</option><option ${course.level === "المستوى الأول" ? "selected" : ""}>المستوى الأول</option><option ${course.level === "المستوى الثاني" ? "selected" : ""}>المستوى الثاني</option><option ${course.level === "المستوى الثالث" ? "selected" : ""}>المستوى الثالث</option><option ${course.level === "المستوى الرابع" ? "selected" : ""}>المستوى الرابع</option></select></div><div class="field"><label>الترتيب</label><input name="sortOrder" type="number" min="0" max="10000" value="${Number(course.sort_order || 0)}"></div>    <div class="field"><label>الوصف</label><textarea name="description" maxlength="2000">${escapeHTML(course.description || "")}</textarea></div><div class="field full"><label>أهداف الوحدة</label><textarea name="objectives" maxlength="4000">${escapeHTML(course.objectives || "")}</textarea></div><div class="field"><label>الحالة</label><select name="status"><option value="draft" ${course.status === "draft" ? "selected" : ""}>مسودة</option><option value="published" ${course.status === "published" ? "selected" : ""}>منشورة</option><option value="archived" ${course.status === "archived" ? "selected" : ""}>مؤرشفة</option></select></div><div class="form-actions"><button class="button" type="submit">حفظ</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (data) => {
      try {
        await cloudflareUpdateCourse(id, {
          name: String(data.get("name") || "").trim(),
          unitNumber: Number(data.get("unitNumber")),
          objectives: String(data.get("objectives") || ""),
          bookId: String(data.get("bookId") || ""),
          coverPath: String(data.get("coverPath") || ""),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
          description: String(data.get("description") || ""),
          lessonNumber: Number(data.get("lessonNumber")),
          durationMinutes: Number(data.get("durationMinutes")),
          difficulty: String(data.get("difficulty") || "medium"),
          objectives: String(data.get("objectives") || ""),
          prerequisites: String(data.get("prerequisites") || ""),
          availableAt: data.get("availableAt") ? new Date(String(data.get("availableAt"))).toISOString() : "",
          summaryText: String(data.get("summaryText") || ""),
          referenceName: String(data.get("referenceName") || ""),
          referenceUrl: String(data.get("referenceUrl") || ""),
          status: String(data.get("status")),
          sortOrder: Number(data.get("sortOrder")),
        });
        closeModal(); render(); notify("تم تحديث الوحدة.");
      } catch (error) {
        notify(error.message || "تعذر تحديث الوحدة.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل بيانات الوحدة.");
  }
}

function cloudLessonEditorState(result) {
  const legacyPages = result.blocks?.find((block) => block.type === "legacy_pages");
  const pages = Array.isArray(legacyPages?.pages)
    ? legacyPages.pages.map((page, index) => ({
        ...page,
        id: page.id || `${result.lesson.id}-page-${index + 1}`,
        title: page.title || `صفحة ${index + 1}`,
        html: sanitizeLessonEditorHtml(page.html || ""),
        media: Array.isArray(page.media) ? page.media : [],
      }))
    : (result.sections || []).map((section, index) => ({
        id: section.id || `${result.lesson.id}-page-${index + 1}`,
        title: section.title || `صفحة ${index + 1}`,
        pageType: "html",
        html: sanitizeLessonEditorHtml(section.content_html || ""),
        media: [],
        richContent: true,
      }));
  return {
    ...result.lesson,
    id: result.lesson.id,
    date: String(result.lesson.publish_at || todayISO()).slice(0, 10),
    mode: "html",
    pages,
    html: "",
    summary: legacyPages?.summary || {
      concepts: result.lesson.summary_text || "",
      definitions: "",
      rules: "",
      notes: "",
    },
    book: legacyPages?.book || {},
    summaryUrl: "",
    summaryName: "",
  };
}

async function editCloudLessonPages(id) {
  try {
    const result = await cloudflareLesson(id);
    activeCloudLesson = cloudLessonEditorState(result);
    if (!activeCloudLesson.pages.length) {
      activeCloudLesson.pages.push({
        id: `${id}-page-empty`,
        title: "محتوى الدرس",
        pageType: "html",
        html: "",
        media: [],
        richContent: true,
      });
    }
    lessonReturnPage = state.page;
    activeLessonId = id;
    readerMode = "edit";
    readerPageIndex = 1;
    readerZoom = 100;
    readerPanel = "";
    render();
    window.scrollTo(0, 0);
  } catch (error) {
    notify(error.message || "تعذر تحميل صفحات الدرس السحابي.");
  }
}

async function editCloudLesson(id) {
  try {
    const [result, courseResult, classResult, mediaResult] = await Promise.all([
      cloudflareLesson(id), cloudflareCourses(), cloudflareClasses(), cloudflareMedia(),
    ]);
    const lesson = result.lesson;
    const sections = result.sections || [];
    const blocks = result.blocks || [];
    const legacyPages = blocks.find((block) => block.type === "legacy_pages");
    const content = Array.isArray(legacyPages?.pages)
      ? legacyPages.pages.map((page) => page.html || "").join(`\n${LESSON_PAGE_BREAK_MARKER}\n`)
      : sections.map((section) => section.content_html || "").join(`\n${LESSON_PAGE_BREAK_MARKER}\n`);
    const vocabulary = blocks.filter((block) => block.type === "vocabulary");
    const flashcards = blocks.filter((block) => block.type === "flashcard");
    const courseOptions = (courseResult.courses || []).map((course) =>
      `<option value="${escapeHTML(course.id)}" ${course.id === lesson.course_id ? "selected" : ""}>${escapeHTML(course.name)}</option>`).join("");
    const classOptions = (classResult.classes || []).map((item) =>
      `<option value="${escapeHTML(item.id)}" ${(result.classIds || []).includes(item.id) ? "selected" : ""}>${escapeHTML(item.name)}</option>`).join("");
    const mediaOptions = (mediaResult.media || []).map((item) => {
      const mediaId = String(item.r2_key || "").match(/\/(media-[^/.]+)(?:\.[^/]*)?$/)?.[1];
      return mediaId
        ? `<option value="${escapeHTML(mediaId)}" ${(result.resources || []).some((resource) => resource.url === `/api/media/${mediaId}`) ? "selected" : ""}>${escapeHTML(item.name)} (${escapeHTML(item.mime_type || "ملف")})</option>`
        : "";
    }).join("");
    const externalResources = (result.resources || [])
      .filter((resource) => ["link", "video"].includes(resource.resource_type))
      .map((resource) => `${resource.resource_type} | ${resource.name} | ${resource.url}`).join("\n");
    const lessonCovers = Array.from({ length: 25 }, (_, i) => {
      const path = `assets/book cover/book (${i + 1}).jpg`;
      return `<option value="${path}" ${lesson.cover_path === path ? "selected" : ""}>غلاف ${i + 1}</option>`;
    }).join("");
    openModal("تعديل الدرس السحابي", `<form class="form-grid">
      <div class="field"><label>اسم الدرس</label><input name="name" value="${escapeHTML(lesson.name)}" maxlength="120" required></div>
      <div class="field"><label>رقم الدرس</label><input name="lessonNumber" type="number" min="0" max="10000" value="${Number(lesson.lesson_number || 0)}"></div>
      <div class="field"><label>المدة بالدقائق</label><input name="durationMinutes" type="number" min="0" max="1440" value="${Number(lesson.duration_minutes || 45)}"></div>
      <div class="field"><label>الصعوبة</label><select name="difficulty"><option value="beginner" ${lesson.difficulty === "beginner" ? "selected" : ""}>مبتدئ</option><option value="medium" ${lesson.difficulty === "medium" ? "selected" : ""}>متوسط</option><option value="advanced" ${lesson.difficulty === "advanced" ? "selected" : ""}>متقدم</option></select></div>
      <div class="field"><label>الإتاحة</label><input name="availableAt" type="datetime-local" value="${cloudDateInput(lesson.available_at)}"></div>
      <div class="field"><label>الوحدة</label><select name="courseId"><option value="">دون وحدة</option>${courseOptions}</select></div>
      <div class="field"><label>ترتيب الدرس</label><input name="sortOrder" type="number" min="0" max="10000" value="${Number(lesson.sort_order || 0)}"></div>
      <div class="field"><label>غلاف الدرس</label><select name="coverPath"><option value="">بدون غلاف</option>${lessonCovers}</select></div>
      <div class="field"><label>المرحلة</label><select name="stage"><option value="">جميع المراحل</option><option ${lesson.stage === "المرحلة الابتدائية" ? "selected" : ""}>المرحلة الابتدائية</option><option ${lesson.stage === "المرحلة المتوسطة" ? "selected" : ""}>المرحلة المتوسطة</option><option ${lesson.stage === "المرحلة الثانوية" ? "selected" : ""}>المرحلة الثانوية</option></select></div>
      <div class="field"><label>المستوى</label><select name="level"><option value="">جميع المستويات</option><option ${lesson.level === "المستوى الأول" ? "selected" : ""}>المستوى الأول</option><option ${lesson.level === "المستوى الثاني" ? "selected" : ""}>المستوى الثاني</option><option ${lesson.level === "المستوى الثالث" ? "selected" : ""}>المستوى الثالث</option><option ${lesson.level === "المستوى الرابع" ? "selected" : ""}>المستوى الرابع</option></select></div>
      <div class="field"><label>الفصول المستهدفة</label><select name="classIds" multiple size="4">${classOptions}</select></div>
      <div class="field"><label>الوسائط</label><select name="mediaIds" multiple size="5">${mediaOptions || `<option disabled>ارفع وسائط في مكتبة الوسائط أولًا</option>`}</select></div>
      <div class="field"><label>الحالة</label><select name="status"><option value="draft" ${lesson.status === "draft" ? "selected" : ""}>مسودة</option><option value="published" ${lesson.status === "published" ? "selected" : ""}>منشور</option><option value="scheduled" ${lesson.status === "scheduled" ? "selected" : ""}>مجدول</option><option value="archived" ${lesson.status === "archived" ? "selected" : ""}>مؤرشف</option></select></div>
      <div class="field"><label>موعد النشر</label><input name="publishAt" type="datetime-local" value="${cloudDateInput(lesson.publish_at)}"></div>
      <div class="field full"><label>الوصف</label><textarea name="description" maxlength="2000">${escapeHTML(lesson.description || "")}</textarea></div>
      <div class="field full"><label>أهداف التعلم</label><textarea name="objectives" maxlength="4000">${escapeHTML(lesson.objectives || "")}</textarea></div>
      <div class="field full"><label>المتطلبات السابقة</label><textarea name="prerequisites" maxlength="2000">${escapeHTML(lesson.prerequisites || "")}</textarea></div>
      <div class="field full"><label>ملخص الدرس</label><textarea name="summaryText" maxlength="5000">${escapeHTML(lesson.summary_text || "")}</textarea></div>
      <div class="field"><label>مرجع الدرس</label><input name="referenceName" maxlength="200" value="${escapeHTML(lesson.reference_name || "")}"></div>
      <div class="field"><label>رابط المرجع</label><input name="referenceUrl" type="url" maxlength="1000" value="${escapeHTML(lesson.reference_url || "")}"></div>
      <div class="field full"><label>محتوى الدرس (HTML)</label><input type="file" accept=".html,.htm,text/html" data-cloud-html-import><small>استيراد ملف HTML (بحد أقصى 1 ميغابايت). استخدم ${LESSON_PAGE_BREAK_MARKER} لفصل الصفحات.</small><textarea name="content" maxlength="50000">${escapeHTML(content)}</textarea></div>
      <div class="field full"><label>الكلمات الإنجليزية والترجمة</label><textarea name="vocabulary" maxlength="20000">${escapeHTML(vocabulary.map((item) => `${item.word} | ${item.translation}`).join("\n"))}</textarea></div>
      <div class="field full"><label>البطاقات التعليمية</label><textarea name="flashcards" maxlength="20000">${escapeHTML(flashcards.map((item) => `${item.front} | ${item.back}`).join("\n"))}</textarea></div>
      <div class="field full"><label>روابط تعليمية وفيديو</label><textarea name="externalResources" maxlength="20000">${escapeHTML(externalResources)}</textarea><small>link أو video | الاسم | رابط HTTP/HTTPS.</small></div>
      <div class="form-actions"><button class="button" type="submit">حفظ الدرس</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
    </form>`, async (data) => {
      try {
        const changes = {
          name: String(data.get("name") || "").trim(),
          courseId: String(data.get("courseId") || ""),
          coverPath: String(data.get("coverPath") || ""),
          stage: String(data.get("stage") || ""),
          level: String(data.get("level") || ""),
          description: String(data.get("description") || ""),
          lessonNumber: Number(data.get("lessonNumber")),
          durationMinutes: Number(data.get("durationMinutes")),
          difficulty: String(data.get("difficulty") || "medium"),
          objectives: String(data.get("objectives") || ""),
          prerequisites: String(data.get("prerequisites") || ""),
          availableAt: data.get("availableAt") ? new Date(String(data.get("availableAt"))).toISOString() : "",
          summaryText: String(data.get("summaryText") || ""),
          referenceName: String(data.get("referenceName") || ""),
          referenceUrl: String(data.get("referenceUrl") || ""),
          status: String(data.get("status")),
          publishAt: data.get("publishAt") ? new Date(String(data.get("publishAt"))).toISOString() : "",
          sortOrder: Number(data.get("sortOrder")),
          classIds: data.getAll("classIds").map(String),
          mediaIds: data.getAll("mediaIds").map(String),
          blocks: [
            ...parseCloudLessonPairs(data.get("vocabulary"), "vocabulary"),
            ...parseCloudLessonPairs(data.get("flashcards"), "flashcard"),
          ],
          resources: parseCloudLessonResources(data.get("externalResources")),
        };
        const newContent = String(data.get("content") || "");
        const safeContent = sanitizeImportedLessonHtml(newContent);
        changes.pages = newContent === content && Array.isArray(legacyPages?.pages)
          ? legacyPages.pages
          : createLessonPagesFromHtml(id, safeContent);
        changes.summary = {
          ...(legacyPages?.summary && typeof legacyPages.summary === "object" ? legacyPages.summary : {}),
          concepts: String(data.get("summaryText") || ""),
        };
        changes.book = legacyPages?.book && typeof legacyPages.book === "object" ? legacyPages.book : {};
        if (newContent !== content && safeContent.length <= 50000) changes.content = safeContent;
        await cloudflareUpdateLesson(id, changes);
        closeModal(); render(); notify("تم تحديث الدرس السحابي.");
      } catch (error) {
        notify(error.message || "تعذر تحديث الدرس.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل الدرس.");
  }
}

async function viewCloudStudentActivity(id) {
  try {
    const result = await cloudflareStudentActivity(id);
    const progress = (result.lessonProgress || []).map((item) =>
      `<div class="activity-item"><div><strong>${escapeHTML(item.lesson_name)}</strong><p>${item.status === "completed" ? "مكتمل" : "قيد التعلّم"} · ${Number(item.progress_percent || 0)}% · ${escapeHTML(item.updated_at || "")}</p></div></div>`).join("")
      || `<p class="help-text">لا يوجد تقدم دراسي مسجل.</p>`;
    const submissions = (result.submissions || []).map((item) =>
      `<div class="activity-item"><div><strong>${escapeHTML(item.activity_name)}</strong><p>${escapeHTML(item.status)} · المحاولة ${item.attempt_number} · ${item.score === null ? "بانتظار التصحيح" : `${item.score} / ${item.max_score}`}</p></div><button class="button small secondary" data-action="review-cloud-submission" data-id="${escapeHTML(item.submission_id)}">عرض الإجابة</button></div>`).join("")
      || `<p class="help-text">لا توجد تسليمات مسجلة.</p>`;
    openModal(`نشاط ${result.student.name}`, `<section><h3>تقدم الدروس</h3><div class="activity-list">${progress}</div><h3>الواجبات والاختبارات</h3><div class="activity-list">${submissions}</div></section>`);
  } catch (error) {
    notify(error.message || "تعذر تحميل نشاط الطالب.");
  }
}

async function editCloudActivity(id) {
  try {
    const [activityResult, lessonResult, classResult, studentResult] = await Promise.all([
      cloudflareActivity(id),
      cloudflareLessons(),
      cloudflareClasses(),
      cloudflareStudents(),
    ]);
    const activity = activityResult.activity;
    if (!activity) throw new Error("النشاط غير موجود.");
    const lessons = lessonResult.lessons || [];
    const classes = classResult.classes || [];
    const students = studentResult.students || [];
    const classIds = activity.classIds || [];
    const studentIds = activity.studentIds || [];
    const lessonOptions = lessons.map((lesson) =>
      `<option value="${escapeHTML(lesson.id)}" ${lesson.id === activity.lesson_id ? "selected" : ""}>${escapeHTML(lesson.name)}</option>`).join("");
    const classOptions = classes.map((item) =>
      `<option value="${escapeHTML(item.id)}" ${classIds.includes(item.id) ? "selected" : ""}>${escapeHTML(item.name)}${item.active ? "" : " (معطّل)"}</option>`).join("");
    const studentOptions = students.map((student) =>
      `<option value="${escapeHTML(student.id)}" ${studentIds.includes(student.id) ? "selected" : ""}>${escapeHTML(student.name)}${student.active ? "" : " (معطّل)"}</option>`).join("");
    const activityLabel = activity.kind === "exam" ? "الاختبار" : activity.kind === "homework" ? "الواجب" : "النشاط";
    openModal(`تعديل ${activityLabel} سحابي`, `<form><div class="form-grid">
      <div class="field"><label>اسم النشاط</label><input name="name" maxlength="120" value="${escapeHTML(activity.name)}" required></div>
      <div class="field"><label>حالة النشر</label><select name="status"><option value="draft" ${activity.status === "draft" ? "selected" : ""}>مسودة</option><option value="published" ${activity.status === "published" ? "selected" : ""}>منشور / إعادة فتح</option><option value="scheduled" ${activity.status === "scheduled" ? "selected" : ""}>مجدول</option><option value="archived" ${activity.status === "archived" ? "selected" : ""}>مؤرشف / مغلق</option></select></div>
      <div class="field"><label>موعد البدء</label><input name="startsAt" type="datetime-local" value="${cloudDateInput(activity.starts_at)}"></div>
      <div class="field"><label>موعد التسليم / الإغلاق</label><input name="dueAt" type="datetime-local" value="${cloudDateInput(activity.due_at)}"></div>
      <div class="field"><label>عدد المحاولات</label><input name="maxAttempts" type="number" min="1" max="20" value="${Number(activity.max_attempts || 1)}" required></div>
      <div class="field"><label>الدرجة القصوى</label><input name="totalPoints" type="number" min="1" max="10000" value="${Number(activity.total_points || 100)}" required></div>
      <div class="field"><label>الدرس المرتبط</label><select name="lessonId"><option value="">دون درس</option>${lessonOptions}</select></div>
      <div class="field"><label>الفصول المستهدفة</label><select name="classIds" multiple size="4">${classOptions || `<option disabled>أنشئ فصلًا أولًا</option>`}</select></div>
      <div class="field"><label>طلاب محددون (اختياري)</label><select name="studentIds" multiple size="4">${studentOptions || `<option disabled>لا يوجد طلاب سحابيون</option>`}</select><small>عند تحديد طلاب، يستهدفهم الواجب مباشرة؛ وإلا يستهدف جميع طلاب الفصول المحددة.</small></div>
      <div class="field full"><label>التعليمات</label><textarea name="description" maxlength="5000">${escapeHTML(activity.description || "")}</textarea></div>
      <div class="field"><label><input name="allowLate" type="checkbox" ${activity.allow_late ? "checked" : ""}> السماح بالتسليم المتأخر</label></div>
      <div class="field"><label><input name="showGrades" type="checkbox" ${activity.show_grades ? "checked" : ""}> إظهار الدرجات للطلاب بعد التصحيح</label></div>
      <div class="field"><label><input name="showAnswers" type="checkbox" ${activity.show_answers ? "checked" : ""}> إظهار الإجابات الصحيحة بعد التصحيح</label></div>
      <div class="field"><label><input name="requireApproval" type="checkbox" ${activity.require_approval !== 0 ? "checked" : ""}> اعتماد النتيجة من المعلم قبل ظهورها</label></div>
      <div class="field"><label><input name="allowResubmission" type="checkbox" ${activity.allow_resubmission !== 0 ? "checked" : ""}> السماح بإعادة التسليم</label></div>
      <div class="form-actions"><button class="button" type="submit">حفظ التعديلات</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
    </div></form>`, async (data) => {
      const toIso = (value) => value ? new Date(value).toISOString() : "";
      try {
        await cloudflareUpdateActivity(id, {
          name: String(data.get("name") || "").trim(),
          description: String(data.get("description") || "").trim(),
          totalPoints: Number(data.get("totalPoints")),
          lessonId: String(data.get("lessonId") || ""),
          status: String(data.get("status")),
          startsAt: toIso(String(data.get("startsAt") || "")),
          dueAt: toIso(String(data.get("dueAt") || "")),
          maxAttempts: Number(data.get("maxAttempts")),
          classIds: data.getAll("classIds").map(String),
          studentIds: data.getAll("studentIds").map(String),
          allowLate: data.get("allowLate") === "on",
          showGrades: data.get("showGrades") === "on",
          showAnswers: data.get("showAnswers") === "on",
          requireApproval: data.get("requireApproval") === "on",
          allowResubmission: data.get("allowResubmission") === "on",
        });
        closeModal(); render(); notify("تم تحديث النشاط.");
      } catch (error) {
        notify(error.message || "تعذر تحديث النشاط.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل النشاط.");
  }
}

function addCloudQuestion(activityId) {
  openModal("إضافة سؤال للنشاط", `<form><div class="field"><label>نص السؤال</label><textarea name="prompt" maxlength="5000" required></textarea></div><div class="form-grid"><div class="field"><label>النوع</label><select name="type"><option value="multiple_choice">اختيار من متعدد</option><option value="true_false">صح أو خطأ</option><option value="short_answer">إجابة قصيرة</option><option value="long_answer">إجابة نصية طويلة</option><option value="fill_blank">إكمال الفراغ</option><option value="matching">مطابقة الكلمات</option><option value="ordering">ترتيب الكلمات</option><option value="translation">ترجمة</option><option value="image">سؤال يعتمد على صورة</option><option value="written">إجابة مقال يدوية</option><option value="file">رفع ملف</option><option value="audio">سؤال يعتمد على صوت</option></select></div><div class="field"><label>الدرجة</label><input name="points" type="number" min="1" max="1000" value="1" required></div><div class="field"><label>مستوى الصعوبة</label><select name="difficulty"><option value="easy">سهل</option><option value="medium" selected>متوسط</option><option value="hard">صعب</option></select></div><div class="field"><label>الوقت المحدد للسؤال (ثوانٍ)</label><input name="timeLimitSeconds" type="number" min="0" max="7200" value="0"></div></div><div class="field"><label><input name="allowMultiple" type="checkbox"> السماح باختيار عدة إجابات صحيحة</label></div><div class="field"><label><input name="shuffleOptions" type="checkbox"> ترتيب الخيارات عشوائيًا</label></div><div class="field"><label>رابط صورة أو صوت أو فيديو السؤال (اختياري)</label><input name="mediaUrl" type="url" maxlength="2048" placeholder="https://example.com/media.jpg"></div><div class="field"><label>خيارات الإجابة (كل خيار في سطر، للاختيار والمتطابقة والترتيب عند الحاجة)</label><textarea name="options" placeholder="الخيار الأول&#10;الخيار الثاني&#10;الخيار الثالث"></textarea></div><div class="field"><label>رقم الخيار الصحيح (أو قائمة الأرقام مفصولة بفواصل)</label><input name="correctIndex" type="text" value="1"></div><div class="field"><label>الإجابة النموذجية أو JSON المتوقع</label><textarea name="correctAnswer" maxlength="5000" placeholder="إجابة مقبولة&#10;أو [&#34;word1&#34;, &#34;word2&#34;]"></textarea></div><div class="field"><label>إجابات مقبولة بديلة (كل إجابة في سطر)</label><textarea name="alternatives" maxlength="5000"></textarea></div><div class="field"><label>تفسير الإجابة أو الأخطاء الشائعة (اختياري)</label><textarea name="wrongExplanation" maxlength="5000"></textarea></div><div class="form-actions"><button class="button" type="submit">حفظ السؤال</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (data) => {
    const prompt = String(data.get("prompt") || "").trim();
    const type = String(data.get("type") || "written");
    const optionsText = String(data.get("options") || "").split(/\r?\n/).map((text) => text.trim()).filter(Boolean);
    let options = [];
    if (type === "multiple_choice" || type === "true_false") {
      if (type === "true_false" && optionsText.length === 0) optionsText.push("صح", "خطأ");
      if (optionsText.length < 2) {
        notify("أدخل خيارين على الأقل للسؤال الموضوعي.");
        return;
      }
      const allowMultiple = data.get("allowMultiple") === "on";
      const correctIndexes = String(data.get("correctIndex") || "1").split(",").map((value) => Number(value.trim()) - 1).filter((index) => Number.isInteger(index));
      if (!correctIndexes.length || correctIndexes.some((index) => index < 0 || index >= optionsText.length)
        || (!allowMultiple && correctIndexes.length !== 1)) {
        notify("حدد رقم/أرقام خيارات صحيحة موجودة.");
        return;
      }
      options = optionsText.map((text, index) => ({ text, isCorrect: correctIndexes.includes(index), sortOrder: index }));
    }
    try {
      await cloudflareCreateQuestion({
        activityId,
        prompt,
        type,
        points: Number(data.get("points")),
        correctAnswer: String(data.get("correctAnswer") || ""),
        alternatives: String(data.get("alternatives") || ""),
        mediaUrl: String(data.get("mediaUrl") || ""),
        allowMultiple: data.get("allowMultiple") === "on",
        shuffleOptions: data.get("shuffleOptions") === "on",
        difficulty: String(data.get("difficulty") || "medium"),
        wrongExplanation: String(data.get("wrongExplanation") || ""),
        timeLimitSeconds: Number(data.get("timeLimitSeconds") || 0),
        code: `ITQ-${crypto.randomUUID()}`,
        options,
      });
      closeModal(); render(); notify("تمت إضافة السؤال للنشاط.");
    } catch (error) {
      notify(error.message || "تعذر إضافة السؤال.");
    }
  });
}

async function viewCloudSubmissions(activityId) {
  try {
    const { submissions } = await cloudflareActivitySubmissions(activityId);
    const entries = (submissions || []).map((item) =>
      `<div class="activity-item"><div><strong>${escapeHTML(item.student_name)}</strong><p>المحاولة ${item.attempt_number} · ${escapeHTML(item.status)} · ${item.score === null ? "بانتظار التصحيح" : `${item.score} / ${item.max_score}`}</p></div><button class="button small secondary" data-action="review-cloud-submission" data-id="${escapeHTML(item.id)}">مراجعة وتصحيح</button></div>`).join("");
    openModal("تسليمات النشاط", `<div class="activity-list">${entries || `<p class="help-text">لا توجد تسليمات حتى الآن.</p>`}</div>`);
  } catch (error) {
    notify(error.message || "تعذر تحميل التسليمات.");
  }
}

async function reviewCloudSubmission(id) {
  try {
    const { submission, answers } = await cloudflareSubmission(id);
    const answerMarkup = answers.map((answer) => {
      const selected = answer.options?.find((option) => option.id === answer.selected_option_id)?.text;
      const fileLink = answer.media_url
        ? `<p><a class="text-link" href="${escapeHTML(`${ITQAN_API_URL}${answer.media_url}`)}" target="_blank" rel="noopener noreferrer">عرض ملف الإجابة</a></p>`
        : "";
      return `<section class="panel"><h3>${escapeHTML(answer.prompt)} <small>(${answer.points} درجة)</small></h3><p>إجابة الطالب: ${escapeHTML(selected || answer.text_answer || answer.answer_json || "لم يقدّم إجابة")}</p>${fileLink}${answer.correct_answer ? `<p>الإجابة النموذجية: ${escapeHTML(answer.correct_answer)}</p>` : ""}${answer.options?.length ? `<p>الخيارات: ${answer.options.map((option) => `${escapeHTML(option.text)}${option.is_correct ? " ✓" : ""}`).join(" · ")}</p>` : ""}</section>`;
    }).join("") || `<p class="help-text">لا توجد إجابات محفوظة.</p>`;
    const maxScore = Number(submission.max_score || answers.reduce((sum, item) => sum + Number(item.points || 0), 0) || 100);
    openModal(`مراجعة إجابة ${submission.student_name || "الطالب"}`, `<div class="activity-list">${answerMarkup}</div><form><div class="form-grid"><div class="field"><label>الدرجة</label><input name="score" type="number" min="0" max="${maxScore}" step="0.5" value="${submission.score ?? 0}" required></div><div class="field"><label>من</label><input name="maxScore" type="number" min="1" value="${maxScore}" required></div><div class="field full"><label>ملاحظة للطالب (اختياري)</label><textarea name="feedback" maxlength="10000"></textarea></div></div><div class="form-actions"><button class="button" type="submit">حفظ التصحيح والملاحظة</button><button class="button secondary" type="button" data-action="approve-cloud-submission" data-id="${escapeHTML(id)}">اعتماد النتيجة نهائيًا</button><button class="button ghost" type="button" data-action="close-modal">إغلاق</button></div></form>`, async (data) => {
      const score = Number(data.get("score"));
      const limit = Number(data.get("maxScore"));
      try {
        await cloudflareGradeSubmission(id, score, limit);
        const feedback = String(data.get("feedback") || "").trim();
        if (feedback) await cloudflareAddFeedback(id, feedback);
        closeModal(); render(); notify("تم حفظ التصحيح.");
      } catch (error) {
        notify(error.message || "تعذر حفظ التصحيح.");
      }
    });
  } catch (error) {
    notify(error.message || "تعذر تحميل إجابة الطالب.");
  }
}

async function viewCloudLesson(id) {
  try {
    const result = await cloudflareLesson(id);
    if (state.role === "student") {
      const lessonPages = result.blocks?.find((block) => block.type === "legacy_pages")?.pages;
      const pages = Array.isArray(lessonPages)
        ? lessonPages
        : (result.sections || []).map((section) => ({
            id: section.id,
            title: section.title,
            pageType: "html",
            html: section.content_html || "",
          }));
      activeCloudLesson = {
        ...result.lesson,
        id: result.lesson.id,
        date: String(result.lesson.publish_at || todayISO()).slice(0, 10),
        mode: "html",
        pages,
        html: "",
        summary: result.blocks?.find((block) => block.type === "legacy_pages")?.summary || {
          concepts: result.lesson.summary_text || "",
          definitions: "",
          rules: "",
          notes: "",
        },
        summaryUrl: "",
        summaryName: "",
      };
      if (!activeCloudLesson.pages.length) {
        activeCloudLesson.pages = [{
          id: `${id}-page-empty`,
          title: "محتوى الدرس",
          pageType: "text",
          text: "لا يوجد محتوى مضاف لهذا الدرس.",
        }];
      }
      lessonReturnPage = state.page;
      activeLessonId = id;
      readerMode = "read";
      const cloudLastPage = Number(result.lesson.last_page);
      readerPageIndex = Number.isInteger(cloudLastPage) && cloudLastPage >= 0
        ? Math.min(cloudLastPage, activeCloudLesson.pages.length)
        : getSavedReaderPosition(activeCloudLesson, activeCloudLesson.pages.length + 1);
      readerZoom = 100;
      readerPanel = "";
      render();
      window.scrollTo(0, 0);
      return;
    }
    const content = (result.sections || []).map((section) =>
      `<section class="cloud-lesson-section">${section.title ? `<h2>${escapeHTML(section.title)}</h2>` : ""}${sanitizeLessonEditorHtml(section.content_html || "")}</section>`).join("");
    const resources = (result.resources || []).map((resource) => {
      const url = resource.url.startsWith("/api/media/")
        ? `${ITQAN_API_URL}${resource.url}`
        : safeDownloadUrl(resource.url);
      if (!url) return "";
      const resourceType = String(resource.resource_type || "").toLowerCase();
      if (resourceType.startsWith("audio/")) {
        return `<p><strong>${escapeHTML(resource.name)}</strong><audio controls src="${escapeHTML(url)}"></audio></p>`;
      }
      if (resourceType.startsWith("image/")) {
        return `<p><img src="${escapeHTML(url)}" alt="${escapeHTML(resource.name)}" loading="lazy"></p>`;
      }
      if (resourceType.startsWith("video/")) {
        return `<p><strong>${escapeHTML(resource.name)}</strong><video controls preload="metadata"><source src="${escapeHTML(url)}" type="${escapeHTML(resourceType)}"></video></p>`;
      }
      if (resourceType === "application/pdf") {
        return `<section><h3>${escapeHTML(resource.name)}</h3><iframe class="cloud-pdf-preview" src="${escapeHTML(url)}" title="${escapeHTML(resource.name)}" loading="lazy"></iframe><p><a class="text-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">فتح ملف PDF</a></p></section>`;
      }
      if (resourceType === "video") {
        const embedUrl = cloudVideoEmbedUrl(url);
        return embedUrl
          ? `<section><h3>${escapeHTML(resource.name)}</h3><iframe class="cloud-video-frame" src="${escapeHTML(embedUrl)}" title="${escapeHTML(resource.name)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></section>`
          : `<p><strong>${escapeHTML(resource.name)}</strong> · <a class="text-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">مشاهدة الفيديو</a></p>`;
      }
      return `<p><a class="text-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(resource.name)}</a></p>`;
    }).join("");
    const blocks = renderCloudLessonBlocks(result.blocks || []);
    const progress = Math.max(0, Math.min(100, Number(result.lesson.progress_percent || 0)));
    const studentControls = state.role === "student"
      ? `<div class="form-actions"><span id="cloud-lesson-progress-label" role="status">التقدم: ${progress}%</span><button class="button small secondary" data-action="speak-cloud-lesson">استمع إلى نص الدرس</button><button class="button small" data-action="complete-cloud-lesson" data-id="${escapeHTML(id)}" ${result.lesson.progress_status === "completed" ? "disabled" : ""}>${result.lesson.progress_status === "completed" ? "مكتمل" : "أكملت الدرس"}</button></div>`
      : "";
    openModal(lessonHeading(result.lesson.name), `${studentControls}<article id="cloud-lesson-reader" class="cloud-lesson-content" style="max-height:65vh;overflow:auto">${content || `<p>لا يوجد محتوى مضاف لهذا الدرس.</p>`}${resources}${blocks}</article>`);
    if (state.role !== "student") return;
    let highestProgress = progress;
    let pendingProgress = progress;
    let saveTimer;
    const reader = $("#cloud-lesson-reader");
    const progressLabel = $("#cloud-lesson-progress-label");
    if (progress === 0 && result.lesson.progress_status !== "completed") {
      cloudflareSaveLessonProgress(id, 0, 0, "started")
        .catch((error) => notify(error.message || "تعذر تسجيل تقدم الدرس."));
    }
    reader.addEventListener("scroll", () => {
      const scrollable = reader.scrollHeight - reader.clientHeight;
      if (scrollable <= 0) return;
      pendingProgress = Math.max(highestProgress, Math.min(99, Math.round((reader.scrollTop / scrollable) * 100)));
      if (pendingProgress <= highestProgress) return;
      progressLabel.textContent = `التقدم: ${pendingProgress}%`;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        cloudflareSaveLessonProgress(id, pendingProgress, 0, "started")
          .then(() => { highestProgress = pendingProgress; })
          .catch((error) => notify(error.message || "تعذر حفظ تقدم الدرس."));
      }, 500);
    });
  } catch (error) {
    notify(error.message || "تعذر فتح الدرس.");
  }
}

async function viewOwnSubmission(id) {
  try {
    const [{ submission, answers }, { feedback }] = await Promise.all([
      cloudflareSubmission(id),
      cloudflareFeedback(id),
    ]);
    const answerMarkup = (answers || []).map((answer) => {
      const selected = (answer.options || []).find((option) => option.id === answer.selected_option_id);
      const response = answer.text_answer || selected?.text || (answer.media_url ? "ملف مرفق" : "لا توجد إجابة محفوظة");
      const fileLink = answer.media_url?.startsWith("/api/media/")
        ? `<p><a class="text-link" href="${escapeHTML(`${ITQAN_API_URL}${answer.media_url}`)}" target="_blank" rel="noopener noreferrer">فتح الملف المرفق</a></p>`
        : "";
      const correctAnswer = answer.correct_answer
        ? `<p>الإجابة الصحيحة: ${escapeHTML(answer.correct_answer)}</p>`
        : "";
      return `<div class="activity-item"><div><strong>${escapeHTML(answer.prompt)}</strong><p>${escapeHTML(response)}</p>${fileLink}${correctAnswer}</div></div>`;
    }).join("");
    const grade = submission.score === null || submission.score === undefined
      ? "بانتظار التصحيح"
      : `${submission.score} / ${submission.max_score}`;
    const feedbackMarkup = (feedback || []).length
      ? `<section><h3>ملاحظات المعلم</h3><div class="activity-list">${feedback.map((item) => `<p>${escapeHTML(item.content)}</p>`).join("")}</div></section>`
      : "";
    openModal(`تفاصيل ${lessonHeading(submission.activity_name || "التسليم")}`, `<p>الحالة: ${submission.status === "graded" ? "تم التصحيح" : submission.status === "draft" ? "مسودة محفوظة" : "تم التسليم"} · الدرجة: ${grade}</p><div class="activity-list">${answerMarkup || `<p class="help-text">لا توجد إجابات محفوظة.</p>`}</div>${feedbackMarkup}`);
  } catch (error) {
    notify(error.message || "تعذر تحميل تفاصيل التسليم.");
  }
}

function lessonHeading(value) {
  return String(value || "الدرس").slice(0, 120);
}

function getCloudActivityAnswers(form, questions, includeEmpty = false) {
  const answers = [];
  for (const question of questions) {
    if (["multiple_choice", "true_false"].includes(question.type)) {
      const optionId = String(form.elements.namedItem(`answer-${question.id}`)?.value || "");
      if (includeEmpty || optionId) answers.push({ questionId: question.id, optionId });
      continue;
    }
    if (question.type === "file" || question.type === "audio") {
      const mediaId = String(form.elements.namedItem(`file-${question.id}`)?.dataset.mediaId || "");
      if (includeEmpty || mediaId) answers.push({ questionId: question.id, ...(mediaId ? { mediaId } : {}) });
      continue;
    }
    if (["matching", "ordering"].includes(question.type)) {
      const text = String(form.elements.namedItem(`answer-${question.id}`)?.value || "").trim();
      if (includeEmpty || text) answers.push({
        questionId: question.id,
        answerJson: text.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      });
      continue;
    }
    const text = String(form.elements.namedItem(`answer-${question.id}`)?.value || "").trim();
    if (includeEmpty || text) answers.push({ questionId: question.id, text });
  }
  return answers;
}

let offlineDraftSyncPromise = null;

async function syncOfflineCloudDrafts() {
  if (!state.sessionActive || state.role !== "student" || !state.currentStudentId || !navigator.onLine) return;
  if (offlineDraftSyncPromise) return offlineDraftSyncPromise;
  const studentId = state.currentStudentId;
  const pendingActivities = new Set(
    ItqanOfflineDrafts.list(studentId)
      .filter((draft) => draft.pendingSubmission)
      .map((draft) => draft.activityId),
  );
  const activeForm = $('.modal form[data-offline-activity-id]', $("#modal-root"));
  offlineDraftSyncPromise = ItqanOfflineDrafts.sync(studentId, {
    online: navigator.onLine,
    excludeActivityIds: activeForm ? [activeForm.dataset.offlineActivityId] : [],
    saveDraft: (draft) => cloudflareSaveSubmissionDraft(
      draft.activityId, draft.answers, draft.clientSubmissionId,
    ),
    submit: (draft) => cloudflareSubmitActivity(
      draft.activityId, draft.answers, draft.clientSubmissionId,
    ),
  });
  try {
    const result = await offlineDraftSyncPromise;
    for (const failure of result.failures) {
      const form = $('.modal form[data-offline-activity-id]', $("#modal-root"));
      const status = form?.querySelector("[data-cloud-draft-status]");
      if (form?.dataset.offlineActivityId === failure.activityId && status) {
        status.textContent = `تعذرت المزامنة؛ بقيت المسودة محفوظة على هذا الجهاز. ${failure.error.message || ""}`;
      } else {
        notify(`تعذرت مزامنة مسودة النشاط. بقيت محفوظة على هذا الجهاز. ${failure.error.message || ""}`);
      }
    }
    if (result.submitted) {
      const form = $('.modal form[data-offline-activity-id]', $("#modal-root"));
      if (form && pendingActivities.has(form.dataset.offlineActivityId)) {
        closeModal();
        render();
      }
      notify("تم إرسال الإجابات المحفوظة بعد عودة الاتصال.");
    }
  } finally {
    offlineDraftSyncPromise = null;
  }
}

window.addEventListener("online", () => {
  const form = $('.modal form[data-offline-activity-id]', $("#modal-root"));
  if (form?.syncOfflineDraft) {
    form.syncOfflineDraft().catch((error) => {
      console.error("تعذر حفظ المسودة بعد عودة الاتصال:", error);
      notify(error.message || "تعذر حفظ المسودة بعد عودة الاتصال.");
    });
  }
  syncOfflineCloudDrafts().catch((error) => {
    console.error("تعذرت مزامنة المسودات المحفوظة:", error);
    notify(error.message || "تعذرت مزامنة المسودات المحفوظة.");
  });
});

function attachCloudDraftAutosave(form, activityId, questions) {
  const status = $("[data-cloud-draft-status]", form);
  const submitButton = $('button[type="submit"]', form);
  const studentId = state.currentStudentId;
  let timer;
  let saveQueue = Promise.resolve();
  const save = async (answers, pendingSubmission = false) => {
    const localDraft = ItqanOfflineDrafts.save(studentId, activityId, answers, { pendingSubmission });
    if (!navigator.onLine) {
      if (status) status.textContent = pendingSubmission
        ? "حُفظت الإجابات على هذا الجهاز، وستُرسل عند عودة الاتصال."
        : "حُفظت المسودة على هذا الجهاز، وستتم مزامنتها عند عودة الاتصال.";
      return localDraft;
    }
    if (status) status.textContent = "جارٍ حفظ المسودة…";
    const request = saveQueue.catch(() => {})
      .then(() => cloudflareSaveSubmissionDraft(activityId, answers, localDraft.clientSubmissionId));
    saveQueue = request;
    try {
      const result = await request;
      ItqanOfflineDrafts.markSynced(studentId, activityId, localDraft.revision);
      form.dataset.draftSubmissionId = result.submissionId;
      if (status) status.textContent = "حُفظت المسودة تلقائيًا.";
      return localDraft;
    } catch (error) {
      if (status) status.textContent = `حُفظت على هذا الجهاز، وتعذرت المزامنة: ${error.message || "خطأ في الاتصال."}`;
      return localDraft;
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    const answers = getCloudActivityAnswers(form, questions);
    try {
      ItqanOfflineDrafts.save(studentId, activityId, answers);
      if (status) status.textContent = navigator.onLine
        ? "حُفظت على هذا الجهاز؛ جارٍ مزامنتها…"
        : "حُفظت المسودة على هذا الجهاز، وستتم مزامنتها عند عودة الاتصال.";
    } catch (error) {
      if (status) status.textContent = error.message || "تعذر حفظ المسودة على هذا الجهاز.";
      notify(error.message || "تعذر حفظ المسودة على هذا الجهاز.");
      return;
    }
    if (!navigator.onLine) return;
    timer = setTimeout(() => {
      save(answers).catch((error) => notify(error.message || "تعذر حفظ المسودة."));
    }, 500);
  };
  form.addEventListener("input", (event) => {
    if (event.target.type !== "file") schedule();
  });
  form.addEventListener("change", async (event) => {
    const input = event.target;
    if (input.type !== "file") {
      schedule();
      return;
    }
    const file = input.files?.[0];
    if (!file) return;
    const previousMediaId = input.dataset.mediaId || "";
    input.dataset.mediaId = "";
    input.disabled = true;
    if (submitButton) submitButton.disabled = true;
    if (status) status.textContent = "جارٍ رفع الملف وحفظه…";
    try {
      const uploaded = await cloudflareUploadSubmissionMedia(file);
      input.dataset.mediaId = uploaded.media.id;
      const questionId = input.name.slice("file-".length);
      const hint = $$("[data-file-status]", form).find((item) => item.dataset.fileStatus === questionId);
      if (hint) hint.textContent = `تم حفظ الملف: ${file.name}`;
      await save(getCloudActivityAnswers(form, questions));
    } catch (error) {
      input.dataset.mediaId = previousMediaId;
      notify(error.message || "تعذر رفع الملف أو حفظ المسودة.");
      if (status) status.textContent = error.message || "تعذر حفظ المسودة.";
    } finally {
      input.disabled = false;
      if (submitButton) submitButton.disabled = false;
    }
  });
  form.syncOfflineDraft = async () => {
    const localDraft = ItqanOfflineDrafts.get(studentId, activityId);
    if (localDraft?.pendingSubmission) return localDraft;
    return save(getCloudActivityAnswers(form, questions));
  };
  const localDraft = ItqanOfflineDrafts.get(studentId, activityId);
  if (localDraft && !localDraft.pendingSubmission && !localDraft.syncedAt && navigator.onLine) {
    form.syncOfflineDraft().catch((error) => {
      console.error("تعذر مزامنة المسودة عند فتح النشاط:", error);
    });
  }
  return async (answers) => {
    clearTimeout(timer);
    await saveQueue.catch(() => {});
    return save(answers, true);
  };
}

async function solveCloudActivity(id) {
  try {
    const { activity, questions } = await cloudflareActivity(id);
    const { submissions } = await cloudflareStudentSubmissions(id);
    const draft = (submissions || []).find((submission) => submission.status === "draft");
    const draftDetails = draft ? await cloudflareSubmission(draft.id) : null;
    const savedAnswers = new Map((draftDetails?.answers || []).map((answer) => [answer.question_id, answer]));
    const localDraft = ItqanOfflineDrafts.get(state.currentStudentId, id);
    if (localDraft) {
      for (const answer of localDraft.answers) {
        savedAnswers.set(answer.questionId, {
          selected_option_id: answer.optionId || "",
          text_answer: answer.text || "",
          answer_json: answer.answerJson === undefined ? null : JSON.stringify(answer.answerJson),
          media_url: answer.mediaId ? `/api/media/${encodeURIComponent(answer.mediaId)}` : null,
        });
      }
    }
    const fields = questions.map((question) => {
      const label = escapeHTML(question.prompt);
      const saved = savedAnswers.get(question.id);
      if (["multiple_choice", "true_false"].includes(question.type)) {
        if (question.allow_multiple) {
          let savedOptionIds = [];
          if (saved?.answer_json) {
            try { savedOptionIds = JSON.parse(saved.answer_json); } catch { savedOptionIds = []; }
          }
          return `<div class="field full"><label>${label}</label>${(question.options || []).map((option) =>
            `<label><input type="checkbox" name="answer-${escapeHTML(question.id)}" value="${escapeHTML(option.id)}" ${savedOptionIds.includes(option.id) ? "checked" : ""}> ${escapeHTML(option.text)}</label>`
          ).join("")}</div>`;
        }
        return `<div class="field full"><label>${label}</label><select name="answer-${escapeHTML(question.id)}" required><option value="">اختر الإجابة</option>${(question.options || []).map((option) => `<option value="${escapeHTML(option.id)}" ${option.id === saved?.selected_option_id ? "selected" : ""}>${escapeHTML(option.text)}</option>`).join("")}</select></div>`;
      }
        if (question.type === "image") {
          const media = question.media_url ? `<img src="${escapeHTML(question.media_url)}" alt="صورة السؤال" style="max-width:min(100%,600px);max-height:280px" loading="lazy">` : "";
          return `<div class="field full">${media}<label>${label}</label><textarea name="answer-${escapeHTML(question.id)}" maxlength="10000" required>${escapeHTML(saved?.text_answer || "")}</textarea></div>`;
        }
        if (question.type === "audio") {
          const media = question.media_url ? `<audio controls src="${escapeHTML(question.media_url)}"></audio>` : "";
          return `<div class="field full">${media}<label>${label}</label><input name="file-${escapeHTML(question.id)}" data-media-id="${escapeHTML(String(saved?.media_url || "").match(/^\/api\/media\/([^/?#]+)$/)?.[1] || "")}" type="file" accept="audio/*"><small>يمكن رفع تسجيل إجابة بديل بحد أقصى 5 ميغابايت.</small></div>`;
        }
        if (["matching", "ordering"].includes(question.type)) {
          const savedJson = saved?.answer_json
            ? (() => {
                try {
                  const parsed = JSON.parse(saved.answer_json);
                  return Array.isArray(parsed) ? parsed.join("\n") : "";
                } catch {
                  return "";
                }
              })()
            : "";
          return `<div class="field full"><label>${label}</label><textarea name="answer-${escapeHTML(question.id)}" maxlength="10000" placeholder="أدخل الإجابة مع عنصر في كل سطر" required>${escapeHTML(savedJson)}</textarea></div>`;
        }
      if (question.type === "file" || question.type === "audio") {
        const savedMediaId = String(saved?.media_url || "").match(/^\/api\/media\/([^/?#]+)$/)?.[1] || "";
        const savedMediaUrl = savedMediaId ? `${ITQAN_API_URL}${saved.media_url}` : "";
        return `<div class="field full"><label>${label}</label><input name="file-${escapeHTML(question.id)}" data-media-id="${escapeHTML(savedMediaId)}" type="file" ${question.type === "audio" ? 'accept="audio/*"' : ""} ${savedMediaId ? "" : "required"}><small data-file-status="${escapeHTML(question.id)}">${savedMediaId ? `ملف محفوظ في المسودة: <a href="${escapeHTML(savedMediaUrl)}" target="_blank" rel="noopener noreferrer">عرض الملف</a>. اختر ملفًا جديدًا لاستبداله.` : "بحد أقصى 5 ميغابايت."}</small></div>`;
      }
      return `<div class="field full"><label>${label}</label><textarea name="answer-${escapeHTML(question.id)}" maxlength="10000" required>${escapeHTML(saved?.text_answer || "")}</textarea></div>`;
    }).join("");
    openModal(`حل: ${lessonHeading(activity.name)}`, `<p>${escapeHTML(activity.description || "أجب عن الأسئلة ثم أرسل الإجابات.")}</p><p class="help-text" data-cloud-draft-status role="status">${localDraft ? "استُعيدت مسودتك من هذا الجهاز." : draft ? "استُعيدت مسودتك المحفوظة." : "تُحفظ الإجابات تلقائيًا على هذا الجهاز والحساب."}</p><form data-offline-activity-id="${escapeHTML(id)}"><div class="form-grid">${fields || `<p class="help-text">لم يضف المعلم أسئلة لهذا النشاط بعد.</p>`}</div><div class="form-actions"><button class="button" type="submit" ${questions.length ? "" : "disabled"}>إرسال الإجابات</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (data, form) => {
      const submit = $('button[type="submit"]', form);
      const status = $("[data-cloud-draft-status]", form);
      if (submit) submit.disabled = true;
      try {
        const answers = [];
        for (const question of questions) {
          if (["multiple_choice", "true_false"].includes(question.type)) {
            if (question.allow_multiple) {
              const optionIds = $$(`input[name="answer-${question.id}"]:checked`, form).map((input) => input.value);
              answers.push({ questionId: question.id, optionIds });
            } else {
              answers.push({ questionId: question.id, optionId: String(data.get(`answer-${question.id}`) || "") });
            }
            continue;
          }
          if (["matching", "ordering"].includes(question.type)) {
            answers.push({
              questionId: question.id,
              answerJson: String(data.get(`answer-${question.id}`) || "").split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
            });
            continue;
          }
          if (question.type === "file" || question.type === "audio") {
            const input = form.elements.namedItem(`file-${question.id}`);
            let mediaId = input?.dataset.mediaId || "";
            const file = input?.files?.[0];
            if (!mediaId && file) {
              const uploaded = await cloudflareUploadSubmissionMedia(file);
              mediaId = uploaded.media.id;
              input.dataset.mediaId = mediaId;
            }
            if (!mediaId) {
              notify("اختر ملفًا لكل سؤال مرفق.");
              return;
            }
            answers.push({ questionId: question.id, mediaId });
            continue;
          }
          answers.push({ questionId: question.id, text: String(data.get(`answer-${question.id}`) || "").trim() });
        }
        await saveDraft(answers);
        const draftRecord = ItqanOfflineDrafts.get(state.currentStudentId, id);
        if (!navigator.onLine) {
          if (status) status.textContent = "حُفظت الإجابات على هذا الجهاز، وستُرسل تلقائيًا عند عودة الاتصال.";
          notify("انقطع الاتصال. حُفظت الإجابات على هذا الجهاز وستُرسل عند عودة الاتصال.");
          return;
        }
        let result;
        try {
          result = await cloudflareSubmitActivity(id, answers, draftRecord.clientSubmissionId);
        } catch (error) {
          if (!error.status || error.status >= 500) {
            ItqanOfflineDrafts.save(state.currentStudentId, id, answers, { pendingSubmission: true });
            if (status) status.textContent = "تعذر الاتصال. حُفظت الإجابات على هذا الجهاز وستُرسل عند عودة الاتصال.";
            notify("تعذر إرسال الإجابات بسبب الاتصال. حُفظت على هذا الجهاز وستُرسل تلقائيًا عند عودة الاتصال.");
            return;
          }
          ItqanOfflineDrafts.save(state.currentStudentId, id, answers, { pendingSubmission: false });
          throw error;
        }
        ItqanOfflineDrafts.remove(state.currentStudentId, id);
        closeModal(); render();
        notify(result.autoGraded
          ? result.score === null ? "تم التصحيح تلقائيًا." : `تم التصحيح تلقائيًا: ${result.score} درجة.`
          : "تم إرسال الإجابات بنجاح.");
      } catch (error) {
        notify(error.message || "تعذر إرسال الإجابات.");
      } finally {
        if (submit?.isConnected) submit.disabled = false;
      }
    });
    const form = $(".modal form", $("#modal-root"));
    const saveDraft = attachCloudDraftAutosave(form, id, questions);
  } catch (error) {
    notify(error.message || "تعذر فتح النشاط.");
  }
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-page], [data-action], [data-role], [data-local-role], [data-settings-area], [data-settings-category], [data-list-filter], [data-event-action], [data-saved-student], [data-remove-saved-student]");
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
    activeCloudLesson = null;
    readerMode = "read";
    state.page = target.dataset.page;
    if (["lessons", "courses"].includes(state.page)) state.cloudLessonMap = { bookId: "", courseId: "" };
    save(); render();
    closeSidebar();
    return;
  }
  if (target.dataset.localRole) {
    renderLocalAccess(target.dataset.localRole);
    return;
  }
  if (target.dataset.savedStudent) {
    target.disabled = true;
    await restoreSavedStudentAccount(target.dataset.savedStudent, target);
    return;
  }
  if (target.dataset.removeSavedStudent) {
    target.disabled = true;
    await forgetSavedStudentAccount(target.dataset.removeSavedStudent);
    return;
  }
  const id = target.dataset.id;
  switch (target.dataset.action) {
    case "enter-local-teacher":
      break;
    case "logout":
      target.disabled = true;
      await cloudflareLogout();
      state.localAccessRole = state.role;
      state.sessionActive = false;
      state.role = "student";
      state.currentStudentId = "";
      state.cloudUser = null;
      activeLessonId = "";
      activeCloudLesson = null;
      state.page = "home";
      save();
      render();
      break;
    case "back-to-lessons":
      exitReaderFullscreen();
      activeLessonId = "";
      activeCloudLesson = null;
      readerMode = "read";
      readerPanel = "";
      state.page = lessonReturnPage || "lessons";
      save(); render(); window.scrollTo(0, 0);
      break;
    case "reader-home":
      exitReaderFullscreen();
      activeLessonId = "";
      activeCloudLesson = null;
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
    case "reader-text-scale": {
      const preferences = getReaderPreferences();
      const textScale = Math.max(80, Math.min(160, preferences.textScale + Number(target.dataset.step)));
      setReaderPreference("textScale", textScale);
      break;
    }
    case "toggle-reader-comfort":
      setReaderPreference("comfortMode", !getReaderPreferences().comfortMode);
      break;
    case "search-lesson-content":
      searchLessonReaderContent();
      break;
    case "save-reader-word":
      saveReaderSelectionWord();
      break;
    case "translate-reader-selection":
      translateReaderSelection();
      break;
    case "speak-reader-selection":
      speakReaderSelection();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
      if (lesson && applyBookPreset(lesson, target.dataset.templateId) && save()) {
        render();
        notify("تم تطبيق قالب التصميم.");
      }
      break;
    }
    case "save-book-template": {
      const lesson = getActiveLesson();
      if (lesson && saveBookTemplate(lesson, $("#book-template-name")?.value)) render();
      break;
    }
    case "manage-lesson-fonts":
      if (state.role === "teacher") openLessonFontManager();
      break;
    case "manage-lesson-images":
      openLessonImageManager(id);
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
      const lesson = getActiveLesson();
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
    case "lesson-editor-section":
      lessonEditorSection = target.dataset.section === "summary" ? "summary" : target.dataset.section === "book" ? "book" : "content";
      render();
      break;
    case "navigate-editor-page": {
      const lesson = getActiveLesson();
      if (!lesson) break;
      const pages = ensureLessonPages(lesson);
      const next = Math.max(0, Math.min(pages.length - 1, readerPageIndex - 1 + Number(target.dataset.direction)));
      readerPageIndex = next + 1;
      render();
      break;
    }
    case "go-editor-page": {
      const lesson = getActiveLesson();
      if (!lesson) break;
      const input = $("[data-go-editor-page]");
      const number = Number(input?.value);
      const pages = ensureLessonPages(lesson);
      if (Number.isInteger(number) && number >= 1 && number <= pages.length) {
        readerPageIndex = number;
        render();
      }
      break;
    }
    case "undo-editor-change": {
      const lesson = getActiveLesson();
      if (!lesson || !lessonEditorHistory.length) break;
      lessonEditorFuture.push(snapshotLessonEditorPages());
      lesson.pages = JSON.parse(lessonEditorHistory.pop());
      save(); render(); notify("تم التراجع عن آخر تعديل.");
      break;
    }
    case "redo-editor-change": {
      const lesson = getActiveLesson();
      if (!lesson || !lessonEditorFuture.length) break;
      lessonEditorHistory.push(snapshotLessonEditorPages());
      lesson.pages = JSON.parse(lessonEditorFuture.pop());
      save(); render(); notify("تمت إعادة التعديل.");
      break;
    }
    case "add-editor-page": {
      const lesson = getActiveLesson();
      if (!lesson || state.role !== "teacher") break;
      const pages = ensureLessonPages(lesson);
      const index = readerPageIndex === 0 ? 0 : Math.min(readerPageIndex, pages.length);
      const selectedType = $("#lesson-page-type-add")?.value;
      const pageType = selectedType || (target.dataset.pageType === "youtube" ? "youtube" : "text");
      const page = {
        id: createLessonPageId(lesson),
        title: "",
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
      const lesson = getActiveLesson();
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
    case "copy-editor-page": {
      const lesson = getActiveLesson();
      if (!lesson) break;
      pushLessonEditorHistory();
      const pages = ensureLessonPages(lesson);
      const index = Number(target.dataset.pageIndex);
      if (!pages[index]) break;
      const copy = JSON.parse(JSON.stringify(pages[index]));
      copy.id = createLessonPageId(lesson);
      copy.title = `${copy.title || "صفحة"} - نسخة`;
      pages.splice(index + 1, 0, copy);
      readerPageIndex = index + 2;
      save(); render(); notify("تم نسخ الصفحة.");
      break;
    }
    case "copy-editor-page-other-lesson": {
      const lesson = getActiveLesson();
      if (!lesson) break;
      const page = ensureLessonPages(lesson)[readerPageIndex - 1];
      if (!page) break;
      const choices = state.lessons.filter((item) => item.id !== lesson.id);
      if (!choices.length) { notify("لا يوجد درس آخر لاستنساخ الصفحة إليه."); break; }
      openModal("استنساخ الصفحة إلى درس آخر", `<form><div class="field"><label>الدرس المستهدف</label><select name="lessonId">${choices.map((item) => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>`).join("")}</select></div><div class="form-actions"><button class="button" type="submit">استنساخ</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, (data) => {
        const targetLesson = state.lessons.find((item) => item.id === String(data.get("lessonId")));
        if (!targetLesson) return;
        const copy = JSON.parse(JSON.stringify(page));
        copy.id = createLessonPageId(targetLesson);
        copy.title = `${copy.title || "صفحة"} - نسخة`;
        ensureLessonPages(targetLesson).push(copy);
        if (save()) { closeModal(); notify("تم استنساخ الصفحة إلى الدرس المحدد."); }
      });
      break;
    }
    case "delete-editor-page": {
      const lesson = getActiveLesson();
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
      const lesson = getActiveLesson();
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
    case "copy-page-flashcard":
      duplicateLessonPageFlashcard(target.dataset.pageId, target.dataset.cardId);
      break;
    case "move-page-flashcard":
      moveLessonPageFlashcard(target.dataset.pageId, target.dataset.cardId, Number(target.dataset.direction));
      break;
    case "flip-page-flashcard": {
      const card = target.closest(".page-flashcard");
      if (!card) break;
      const section = target.closest("[data-flashcard-lesson]");
      const lesson = getLessonById(section?.dataset.flashcardLesson);
      const page = lesson && getLessonPages(lesson).find((item) => item.id === section.dataset.flashcardPage);
      if (!lesson || !page) break;
      const session = getLessonFlashcardSession(lesson, page);
      session.flipped = !session.flipped;
      const flipped = session.flipped;
      card.classList.toggle("is-flipped", flipped);
      target.textContent = flipped ? "عرض الوجه الأمامي" : "قلب البطاقة";
      target.setAttribute("aria-pressed", String(flipped));
      $(".page-flashcard-front", card)?.setAttribute("aria-hidden", String(flipped));
      $(".page-flashcard-back", card)?.setAttribute("aria-hidden", String(!flipped));
      break;
    }
    case "set-page-flashcard-mode":
      setLessonFlashcardMode(target);
      break;
    case "step-page-flashcard":
      stepLessonFlashcard(target);
      break;
    case "rate-page-flashcard":
      rateLessonFlashcard(target);
      break;
    case "restart-page-flashcards": {
      const lesson = getActiveLesson();
      const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
      if (!lesson || !page) break;
      const session = getLessonFlashcardSession(lesson, page);
      session.completed = false;
      session.index = 0;
      session.flipped = false;
      session.order = session.mode === "shuffle"
        ? shuffleLessonFlashcards(page.flashcards).map((card) => card.id)
        : [];
      render();
      break;
    }
    case "zoom-page-flashcard-image":
      zoomLessonFlashcardImage(target);
      break;
    case "play-page-flashcard-audio": {
      const audio = target.closest(".page-flashcard")?.querySelector("audio");
      if (!audio) {
        break;
      }
      audio.currentTime = 0;
      audio.play().catch((error) => {
        console.error("تعذر تشغيل صوت البطاقة:", error);
        notify("تعذر تشغيل صوت البطاقة في هذا المتصفح.");
      });
      break;
    }
    case "speak-page-flashcard":
      speakPageFlashcardText(target.dataset.flashcardText);
      break;
    case "speak-lesson-page": {
      const lesson = getActiveLesson();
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
    case "add-page-true-false":
      openLessonPageTrueFalseForm(target.dataset.pageId);
      break;
    case "edit-page-true-false":
      openLessonPageTrueFalseForm(target.dataset.pageId, target.dataset.questionId);
      break;
    case "settings-page-true-false":
      openLessonPageTrueFalseSettings(target.dataset.pageId);
      break;
    case "add-audio-recording":
      openAudioRecordingForm(target.dataset.pageId);
      break;
    case "edit-audio-recording":
      openAudioRecordingForm(target.dataset.pageId, target.dataset.recordingId);
      break;
    case "delete-audio-recording": {
      const lesson = getActiveLesson();
      const page = lesson && getLessonPages(lesson).find((item) => item.id === target.dataset.pageId);
      const index = page?.recordings.findIndex((item) => item.id === target.dataset.recordingId) ?? -1;
      if (!page || index < 0 || !window.confirm("هل تريد حذف هذا التسجيل من الصفحة؟")) break;
      const [recording] = page.recordings.splice(index, 1);
      if (save()) { render(); notify("تم حذف التسجيل."); }
      else page.recordings.splice(index, 0, recording);
      break;
    }
    case "start-audio-recording":
      startLessonAudioRecording();
      break;
    case "stop-audio-recording":
      stopLessonAudioRecording();
      break;
    case "replay-audio-segment": {
      const card = target.closest("[data-audio-card]");
      const audio = $("audio[data-lesson-audio]", card);
      const start = Number($("[data-audio-segment-start]", card)?.value);
      const end = Number($("[data-audio-segment-end]", card)?.value);
      if (!audio || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || (Number.isFinite(audio.duration) && end > audio.duration)) {
        notify("حدد بداية ونهاية صحيحتين للمقطع ضمن مدة التسجيل.");
        break;
      }
      lessonAudioSegmentEnds.set(audio, end);
      audio.currentTime = start;
      audio.play().catch((error) => notify(`تعذر تشغيل المقطع: ${error.message || "تحقق من مصدر الصوت."}`));
      break;
    }
    case "analyze-audio-waveform":
      drawLessonAudioWaveform(target);
      break;
    case "edit-page-multiple-choice":
      openLessonPageMultipleChoiceForm(target.dataset.pageId, target.dataset.questionId);
      break;
    case "settings-page-multiple-choice":
      openLessonPageMultipleChoiceSettings(target.dataset.pageId);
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
    case "review-cloud-writing-responses":
      reviewCloudWritingResponses(id);
      break;
    case "solve-cloud-writing-question":
      solveCloudWritingQuestion(id, target.dataset.writingMode);
      break;
    case "grade-cloud-writing-response":
      gradeCloudWritingResponse(id, target.dataset.questionId);
      break;
    case "add-matching-form-card":
      addMatchingFormCard(target.dataset.side);
      break;
    case "remove-matching-form-card":
      removeMatchingFormCard(target);
      break;
    case "matching-card":
      if (!target.disabled) selectMatchingCard(target);
      break;
    case "submit-page-matching":
      submitLessonPageMatching(target.dataset.pageId, target.dataset.questionId);
      break;
    case "retry-page-matching":
      resetLessonPageMatching(target.closest(".page-matching-question"));
      break;
    case "shuffle-page-matching":
      shuffleLessonMatchingAttempt(target.dataset.pageId, target.dataset.questionId);
      break;
    case "play-matching-card-audio": {
      const audio = $("audio", target.closest(".matching-card-row"));
      if (!audio) break;
      if (audio.paused) audio.play().catch((error) => notify(`تعذر تشغيل الصوت: ${error.message || "تحقق من مصدر الصوت."}`));
      else audio.pause();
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
    case "editor-direction":
      applyEditorDirection(target.dataset.direction);
      break;
    case "editor-insert-link":
      openEditorLinkForm();
      break;
    case "editor-insert-blockquote":
      insertEditorRichBlock("blockquote");
      break;
    case "editor-insert-callout":
      insertEditorRichBlock(target.dataset.callout);
      break;
    case "editor-insert-equation":
      openEditorEquationForm();
      break;
    case "editor-insert-code":
      openEditorCodeForm();
      break;
    case "open-ai-assistant":
      openAiAssistantModal();
      break;
    case "run-ai-assistant":
      runAiAssistant(target);
      break;
    case "insert-ai-result":
      insertAiAssistantResult(target);
      break;
    case "insert-editor-pinterest": {
      if (state.role !== "teacher" || readerMode !== "edit") break;
      const lesson = getActiveLesson();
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
    case "new-task":
      if (target.dataset.kind !== "exam") {
        notify("إنشاء الواجبات متاح من صفحة الواجبات السحابية.");
        break;
      }
      newTaskModal("exam");
      break;
    case "edit-task": {
      if (target.dataset.kind !== "exam") {
        notify("تعديل الواجبات متاح من صفحة الواجبات السحابية.");
        break;
      }
      newTaskModal("exam", state.exams.find((item) => item.id === id));
      break;
    }
    case "duplicate-task": {
      if (target.dataset.kind !== "exam") {
        notify("نسخ الواجبات متاح من صفحة الواجبات السحابية.");
        break;
      }
      const task = state.exams.find((item) => item.id === id);
      if (task) newTaskModal("exam", task, true);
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
    case "open-settings":
      state.page = "settings";
      state.settingsArea = target.dataset.area;
      state.settingsCategory = "";
      save(); render();
      break;
    case "new-student": newStudentModal(); break;
    case "edit-student": editStudentModal(id); break;
    case "edit-cloud-class": editCloudClass(id); break;
    case "delete-cloud-class":
      if (window.confirm("حذف هذا الفصل؟ سيُرفض الحذف إذا كان الفصل مستخدمًا في درس أو نشاط.")) {
        cloudflareDeleteClass(id).then(() => { render(); notify("تم حذف الفصل."); })
          .catch((error) => notify(error.message || "تعذر حذف الفصل."));
      }
      break;
    case "view-cloud-student-activity": viewCloudStudentActivity(id); break;
    case "back-cloud-books":
      state.cloudLessonMap = { bookId: "", courseId: "" };
      render();
      break;
    case "view-cloud-book":
      state.cloudLessonMap = { bookId: id, courseId: "" };
      render();
      break;
    case "back-cloud-book":
      if (state.cloudLessonMap) state.cloudLessonMap.courseId = "";
      render();
      break;
    case "view-cloud-course":
      if (state.cloudLessonMap) state.cloudLessonMap.courseId = id;
      render();
      break;
    case "new-cloud-book": newCloudBookModal(); break;
    case "new-cloud-course": newCloudCourseModal(target.dataset.bookId); break;
    case "new-cloud-lesson": newCloudLessonModal(target.dataset.courseId); break;
    case "edit-cloud-course": editCloudCourse(id); break;
    case "edit-cloud-lesson": editCloudLesson(id); break;
    case "edit-cloud-lesson-pages": editCloudLessonPages(id); break;
    case "edit-cloud-book": editCloudBook(id); break;
    case "copy-cloud-book":
      cloudflareCopyBook(id).then(() => { render(); notify("تم نسخ الكتاب كمسودة."); })
        .catch((error) => notify(error.message || "تعذر نسخ الكتاب."));
      break;
    case "copy-cloud-course":
      cloudflareCopyCourse(id).then(() => { render(); notify("تم نسخ الوحدة كمسودة."); })
        .catch((error) => notify(error.message || "تعذر نسخ الوحدة."));
      break;
    case "copy-cloud-lesson":
      cloudflareCopyLesson(id).then(() => { render(); notify("تم نسخ الدرس كمسودة."); })
        .catch((error) => notify(error.message || "تعذر نسخ الدرس."));
      break;
    case "delete-cloud-book":
      if (window.confirm("حذف الكتاب وإخفاؤه عن الطلاب؟ ستبقى بيانات وحداته محفوظة ولن تظهر للطلاب.")) {
        cloudflareDeleteBook(id).then(() => { render(); notify("تم حذف الكتاب."); })
          .catch((error) => notify(error.message || "تعذر حذف الكتاب."));
      }
      break;
    case "delete-cloud-course":
      if (window.confirm("حذف الوحدة وإخفاؤها عن الطلاب؟")) {
        cloudflareDeleteCourse(id).then(() => { render(); notify("تم حذف الوحدة."); })
          .catch((error) => notify(error.message || "تعذر حذف الوحدة."));
      }
      break;
    case "delete-cloud-lesson":
      if (window.confirm("حذف هذا الدرس وجميع محتواه؟")) {
        cloudflareDeleteLesson(id).then(() => { render(); notify("تم حذف الدرس."); })
          .catch((error) => notify(error.message || "تعذر حذف الدرس."));
      }
      break;
    case "edit-cloud-activity": editCloudActivity(id); break;
    case "delete-cloud-activity": {
      if (!window.confirm("حذف النشاط وجميع تسليماته وأسئلته نهائيًا؟")) break;
      (async () => {
        try {
          await cloudflareDeleteActivity(id);
          render();
          notify("تم حذف النشاط.");
        } catch (error) {
          notify(error.message || "تعذر حذف النشاط.");
        }
      })();
      break;
    }
    case "add-cloud-question": addCloudQuestion(id); break;
    case "view-cloud-submissions": viewCloudSubmissions(id); break;
    case "review-cloud-submission": reviewCloudSubmission(id); break;
    case "approve-cloud-submission": {
      (async () => {
        try {
          await cloudflareApproveSubmission(id);
          closeModal();
          render();
          notify("تم اعتماد النتيجة نهائيًا.");
        } catch (error) {
          notify(error.message || "تعذر اعتماد النتيجة.");
        }
      })();
      break;
    }
    case "view-own-submission": viewOwnSubmission(id); break;
    case "view-cloud-lesson": viewCloudLesson(id); break;
    case "solve-cloud-activity": solveCloudActivity(id); break;
    case "speak-cloud-lesson":
      speakPageFlashcardText($("#cloud-lesson-reader")?.innerText || "");
      break;
    case "speak-cloud-word":
      speakPageFlashcardText(target.dataset.word || "");
      break;
    case "complete-cloud-lesson": {
      target.disabled = true;
      cloudflareSaveLessonProgress(id, 100, 0, "completed")
        .then(() => {
          const label = $("#cloud-lesson-progress-label");
          if (label) label.textContent = "التقدم: 100% · مكتمل";
          target.textContent = "مكتمل";
          notify("تم تسجيل إكمال الدرس.");
        })
        .catch((error) => {
          target.disabled = false;
          notify(error.message || "تعذر تسجيل إكمال الدرس.");
        });
      break;
    }
    case "copy-cloud-media-link": {
      const mediaUrl = `${ITQAN_API_URL}/api/media/${encodeURIComponent(id)}`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(mediaUrl)
          .then(() => notify("تم نسخ رابط الوسيط."))
          .catch(() => window.prompt("انسخ رابط الوسيط:", mediaUrl));
      } else {
        window.prompt("انسخ رابط الوسيط:", mediaUrl);
      }
      break;
    }
    case "replace-cloud-media":
      openModal("استبدال ملف الوسائط", `<form><div class="field"><label>الملف البديل</label><input name="file" type="file" required></div><div class="form-actions"><button class="button" type="submit">استبدال الملف</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, async (data) => {
        const file = data.get("file");
        try {
          await cloudflareReplaceMedia(id, file);
          closeModal();
          render();
          notify("تم استبدال ملف الوسائط.");
        } catch (error) {
          notify(error.message || "تعذر استبدال الملف.");
        }
      });
      break;
    case "delete-cloud-media":
      if (window.confirm("حذف هذا الملف من التخزين السحابي؟")) {
        cloudflareDeleteMedia(id).then(() => { render(); notify("تم حذف الملف."); })
          .catch((error) => notify(error.message || "تعذر حذف الملف."));
      }
      break;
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
    case "export-local-backup":
      exportItqanLocalBackup();
      notify("تم تنزيل النسخة الاحتياطية الأصلية من المتصفح.");
      break;
    case "sync-local-cloud":
      if (!window.confirm("هل تريد نسخ بيانات المنصة المحلية إلى Cloudflare؟ لن تُحذف النسخة الأصلية من المتصفح.")) break;
      syncItqanLocalStateToCloud()
        .then((result) => {
          const credentialText = (result.credentials || [])
            .map((item) => `${item.name}\t${item.loginCode}`)
            .join("\n");
          if (credentialText) {
            const blob = new Blob([`الاسم\tرمز الدخول\n${credentialText}`], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `itqan-student-codes-${todayISO()}.txt`;
            document.body.append(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
          }
          notify(`تم ترحيل ${result.migrated?.students || 0} طلاب و${result.migrated?.lessons || 0} دروس و${result.migrated?.activities || 0} أنشطة.`);
        })
        .catch((error) => notify(error.message || "تعذر ترحيل بيانات المنصة."));
      break;
    case "delete-task": deleteTask(target.dataset.kind, id); break;
    case "toggle-task-visibility": {
      if (target.dataset.kind !== "exam") {
        notify("إدارة الواجبات متاحة من صفحة الواجبات السحابية.");
        break;
      }
      const task = state.exams.find((item) => item.id === id);
      if (task) {
        task.hidden = !task.hidden;
        save(); render(); notify(task.hidden ? "تم إخفاء العنصر عن الطلاب." : "أصبح العنصر ظاهرًا للطلاب.");
      }
      break;
    }
    case "redo-task": {
      if (target.dataset.kind !== "exam") {
        notify("إعادة نشر الواجبات متاحة من صفحة الواجبات السحابية.");
        break;
      }
      const previous = state.exams.find((item) => item.id === id);
      if (previous) {
        state.exams.unshift({ ...previous, id: `exam-${Date.now()}`, date: todayISO(), startAt: "", endAt: "", hidden: false });
        save(); render(); notify("أُعيد نشر العنصر ضمن عناصر اليوم.");
      }
      break;
    }
    case "solve-task":
      if (target.dataset.kind !== "exam") {
        notify("حل الواجبات متاح من صفحة الواجبات السحابية.");
        break;
      }
      solveTaskModal(state.exams.find((item) => item.id === id), "exam");
      break;
    case "clear-history":
      if (window.confirm("حذف سجل التسليمات لهذا العنصر؟")) {
        state.completions[id] = []; delete state.submissions[id]; save(); render(); notify("تم حذف السجل.");
      }
      break;
    case "read-notifications":
      state.notifications.forEach((item) => { item.read = true; });
      save();
      cloudflareReadNotifications().catch(() => {});
      renderNotifications();
      break;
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
    case "export-cloud-grades":
      cloudflareExportGrades().then(() => notify("تم تنزيل ملف النتائج CSV."))
        .catch((error) => notify(error.message || "تعذر تصدير النتائج."));
      break;
    case "delete-student": deleteStudent(id); break;
    case "close-modal": closeModal(); break;
  }
});

