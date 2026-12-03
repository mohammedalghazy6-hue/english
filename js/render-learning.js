function renderShell() {
  $(".app-shell").classList.toggle("lesson-mode", Boolean(activeLessonId));
  document.body.classList.toggle("lesson-reader-open", Boolean(activeLessonId));
  $("#menu-button").innerHTML = iconSvg("menu");
  $("#sidebar-close").innerHTML = iconSvg("close");
  $(".notification-icon").innerHTML = iconSvg("bell");
  $("#logout-icon").innerHTML = iconSvg("logout");
  const navigation = $("#navigation");
  navigation.innerHTML = NAV_ITEMS.filter(([key]) => key !== "questionBank" || state.role === "teacher").map(([key, label, icon]) => `
    <button class="nav-link ${state.page === key ? "active" : ""}" data-page="${key}" ${state.page === key ? 'aria-current="page"' : ""}>
      <span class="nav-icon">${iconSvg(icon)}</span><span>${label}</span>
    </button>`).join("") + `
    <a class="nav-link" href="${PLATFORM_URL}" target="_blank" rel="noopener noreferrer">
      <span class="nav-icon">${iconSvg("external")}</span><span>منصة إتقان</span>
    </a>`;
  $("#role-switcher").innerHTML = "";
  $("#role-switcher").hidden = true;
  $("#menu-button").hidden = !state.sessionActive;
  $("#notification-button").hidden = !state.sessionActive;
  $(".user-chip").hidden = !state.sessionActive;
  $("#logout-label").textContent = state.sessionActive ? "تغيير المستخدم" : "اختيار المستخدم";
  $("#page-title").textContent = PAGE_TITLES[state.page] || "الدورة التدريبية";
  $("#top-name").textContent = state.sessionActive ? userName() : "";
  $("#top-avatar").outerHTML = avatarMarkup(currentUser(), "avatar-small").replace("<span ", '<span id="top-avatar" ').replace("<img ", '<img id="top-avatar" ');
}

function pageHeading(title, description, action = "") {
  return `<div class="page-heading"><div><span class="eyebrow">منصة إتقان</span><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function demoNote() {
  return state.sessionActive
    ? ""
    : `<div class="demo-note" role="status">تُحفظ البيانات على هذا الجهاز والمتصفح فقط، ولا تتم مزامنتها مع خادم.</div>`;
}

function getTaskStatus(task) {
  const now = Date.now();
  const start = task.startAt ? new Date(task.startAt).getTime() : Number.NaN;
  const end = task.endAt ? new Date(task.endAt).getTime() : Number.NaN;
  if (Number.isFinite(start) && now < start) return "upcoming";
  if (Number.isFinite(end) && now > end) return "closed";
  if (task.date < todayISO()) return "closed";
  if (task.date > todayISO()) return "upcoming";
  return "open";
}

function taskCompleted(task) {
  const attempts = state.attempts[`${state.currentStudentId}:${task.id}`] || 0;
  return attempts >= Number(task.maxAttempts || 1);
}

function studentSubmitted(task) {
  return (state.submissions[task.id] || []).some((item) => item.studentId === state.currentStudentId)
    || (state.completions[task.id] || []).includes(state.currentStudentId);
}

function renderHome() {
  const teacher = state.role === "teacher";
  const cloudStudent = state.sessionActive && !teacher;
  const activeItems = cloudStudent ? [] : state.exams.filter((item) => getTaskStatus(item) === "open" && !taskCompleted(item));
  const unread = state.notifications.filter((item) => !item.read).length;
  const student = currentStudent();
  const publishedLessons = cloudStudent ? [] : state.lessons.filter((lesson) => getLessonStatus(lesson) === "published");
  const homeLessons = teacher ? state.lessons : publishedLessons;
  const homeStats = teacher
    ? [["users", state.students.length, "الطلاب"], ["book", publishedLessons.length, "الدروس المنشورة"], ["check", "—", "الواجبات السحابية"], ["quiz", state.exams.length, "الاختبارات"]]
    : [["book", publishedLessons.length, "الدروس المتاحة"], ["check", activeItems.length, "مهام اليوم"], ["chart", `${student ? averageScore(student.id) : 0}%`, "متوسط التقدم"], ["bell", unread, "إشعارات جديدة"]];
  const activity = cloudStudent ? "" : teacher
    ? state.notifications.slice(0, 4).map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg("check", 16)}</span><div><strong>${escapeHTML(item.text)}</strong><time>${escapeHTML(item.time)}</time></div></div>`).join("")
    : state.exams.filter((item) => getTaskStatus(item) === "open" && !taskCompleted(item)).slice(0, 4).map((item) => `<div class="activity-item"><span class="activity-mark">${iconSvg("quiz", 16)}</span><div><strong>${escapeHTML(item.name)}</strong><p>اختبار · ${formatDate(item.date)}</p></div></div>`).join("");
  const lessons = homeLessons.slice(0, 3).map((lesson) => `
    <div class="activity-item"><span class="activity-mark">${iconSvg("book", 16)}</span><div><strong>${escapeHTML(lesson.name)}</strong><p>${escapeHTML(lesson.description || "درس متاح للتعلم")}</p></div><button class="text-link" data-action="view-lesson" data-id="${lesson.id}">عرض</button></div>`).join("");
  const cloudDashboard = teacher
    ? `<section class="panel cloud-dashboard-status" id="cloud-dashboard-status"><div class="panel-header"><h2>حالة لوحة المعلم السحابية</h2></div><div class="empty-state">جارٍ تحميل بيانات السحابة…</div></section>`
    : `<section class="panel cloud-student-status" id="cloud-student-status"><div class="panel-header"><h2>دروسي السحابية</h2></div><div class="empty-state">جارٍ تحميل الدروس السحابية…</div></section>`;
  const homeContent = cloudStudent ? "" : `<div class="dashboard-grid">
      <section class="panel"><div class="panel-header"><h2>${teacher ? "آخر نشاط الطلاب" : "مهام اليوم"}</h2><button class="text-link" data-page="${teacher ? "homework" : "homework"}">عرض الكل</button></div><div class="activity-list">${activity || `<div class="empty-state">لا توجد عناصر جديدة حاليًا.</div>`}</div></section>
      <section class="panel"><div class="panel-header"><h2>أحدث الدروس</h2><button class="text-link" data-page="lessons">جميع الدروس</button></div><div class="activity-list">${lessons || `<div class="empty-state">لم تتم إضافة دروس بعد.</div>`}</div></section>
    </div>`;
  return `${demoNote()}
    <section class="hero">
      <div class="hero-copy"><span class="eyebrow">${teacher ? "لوحة المعلم" : "مساحتك التعليمية"}</span>
        <h1>${teacher ? `مرحبًا، ${escapeHTML(state.teacher.name)}` : `أهلًا ${escapeHTML(student?.name || "بك")}`}</h1>
        <p>${teacher ? "تابع تقدم طلابك وأدر محتوى رحلتهم التعليمية من مكان واحد." : "واصل رحلتك التعليمية واكتشف ما أعددناه لك اليوم."}</p>
      </div><div class="hero-mark"><img src="assets/شعار.png" alt="شعار منصة إتقان"></div>
    </section>
    ${cloudDashboard}
    <section class="stats-grid">${homeStats.map(([icon, value, label], index) => `<article class="stat-card"><span class="stat-icon">${iconSvg(icon, 19)}</span><div><strong ${cloudStudent ? `data-cloud-stat="${index}"` : teacher && index === 2 ? "data-cloud-homework-count" : ""}>${cloudStudent || teacher && index === 2 ? "—" : value}</strong><span>${label}</span></div></article>`).join("")}</section>
    ${homeContent}`;
}

function lessonCard(lesson) {
  const mode = "محتوى تفاعلي";
  const bookUrl = safeWebUrl(lesson.bookUrl);
  const summaryUrl = safeDownloadUrl(lesson.summaryUrl);
  const status = getLessonStatus(lesson);
  const teacher = state.role === "teacher";
  const lessonEnabled = status !== "hidden";
  const statusLabel = status === "hidden" ? "مخفي" : status === "upcoming" ? "مجدول" : "منشور";
  return `<article class="lesson-card searchable-card" data-filter-status="${status}" data-search="${escapeHTML(`${lesson.name} ${lesson.description || ""} ${lesson.bookName || ""}`.toLowerCase())}"><div class="card-main"><div class="card-topline"><span class="card-art">${iconSvg("book", 23)}</span><div class="lesson-heading"><h3>${escapeHTML(lesson.name)}</h3><div class="card-badges"><span class="status ${status === "hidden" ? "closed" : status === "upcoming" ? "upcoming" : "open"}">${statusLabel}</span><span class="status course-type">${mode}</span></div></div></div>
    ${lesson.description ? `<p class="card-description">${escapeHTML(lesson.description)}</p>` : ""}
    <div class="card-meta"><span>${iconSvg("calendar", 14)} ${formatDate(lesson.date)}</span>${lesson.bookName ? `<span>${iconSvg("book", 14)} ${escapeHTML(lesson.bookName)}</span>` : ""}${lesson.summaryName ? `<span>${iconSvg("file", 14)} ${escapeHTML(lesson.summaryName)}</span>` : ""}</div></div>
    <div class="card-actions"><button class="button small" data-action="view-lesson" data-id="${lesson.id}">عرض الدرس</button>${bookUrl ? `<a class="button small secondary" href="${escapeHTML(bookUrl)}" target="_blank" rel="noopener noreferrer">مقرر الدرس</a>` : `<button class="button small secondary" data-action="no-link">مقرر الدرس</button>`}${summaryUrl ? `<a class="button small ghost" href="${escapeHTML(summaryUrl)}" download="${escapeHTML(lesson.summaryName || "ملخص الدرس")}">ملخص الدرس</a>` : `<button class="button small ghost" data-action="no-link">ملخص الدرس</button>`}${teacher ? `<button class="button small secondary" data-action="edit-lesson" data-id="${lesson.id}">تعديل</button><button class="button small ghost" data-action="rename-lesson" data-id="${lesson.id}">إعادة تسمية</button><button class="button small ghost" data-action="copy-lesson-to-clipboard" data-id="${lesson.id}">نسخ للحافظة</button><button class="button small ghost" data-action="duplicate-lesson" data-id="${lesson.id}">نسخة جديدة</button><button class="button small ghost" data-action="manage-lesson-images" data-id="${lesson.id}">إدارة الصور</button><button class="button small secondary" data-action="toggle-lesson-visibility" data-id="${lesson.id}" aria-pressed="${lessonEnabled}">${lessonEnabled ? "تعطيل الدرس" : "تفعيل الدرس"}</button><button class="button small danger" data-action="delete-lesson" data-id="${lesson.id}">حذف</button>` : ""}</div></article>`;
}

function getLessonStatus(lesson) {
  if (lesson.hidden || lesson.visibility === "draft") return "hidden";
  if (lesson.date > todayISO()) return "upcoming";
  return "published";
}

function renderInlineSettings(area) {
  const groups = SETTINGS_CATALOG[area] || [];
  return `<details class="management-options"><summary><span class="management-summary-icon">${iconSvg("settings", 18)}</span><span><strong>خيارات الإدارة</strong><small>إعدادات النشر والتسليم والعرض والتقارير</small></span><span class="settings-count">${groups.length} أقسام</span></summary>
    <div class="management-groups">${groups.map((group) => `<details class="management-group"><summary>${escapeHTML(group.title)}<span>${group.items.length} إعدادات</span></summary><div class="settings-controls">${group.items.map((item) => renderSetting(item, area)).join("")}</div></details>`).join("")}</div>
    <button class="text-link management-full-settings" data-action="open-settings" data-area="${area}">فتح لوحة الإعدادات الكاملة ←</button>
  </details>`;
}

function renderPageFilters(scope, options, selected) {
  return `<div class="page-filters" role="group" aria-label="تصفية العناصر">${options.map(([label, value, count]) => `
    <button class="page-filter ${selected === value ? "active" : ""}" data-list-filter="${scope}" data-filter-value="${value}">
      ${label}<span>${count}</span>
    </button>`).join("")}<label class="page-search">${iconSvg("search", 17)}<input type="search" data-search-list="${scope}" placeholder="ابحث بالاسم أو الوصف" aria-label="البحث"></label></div>`;
}

function renderLessons() {
  const teacher = state.role === "teacher";
  const cloudStudent = state.sessionActive && !teacher;
  const visibleLessons = cloudStudent ? [] : teacher ? state.lessons : state.lessons.filter((lesson) => getLessonStatus(lesson) === "published");
  const selectedFilter = state.listFilters?.lessons || "all";
  const filtered = visibleLessons.filter((lesson) => selectedFilter === "all" || getLessonStatus(lesson) === selectedFilter);
  const lessons = filtered.map(lessonCard).join("");
  const action = teacher ? `<div class="heading-actions"><button class="button secondary" data-action="manage-lesson-fonts">إدارة الخطوط</button><button class="button secondary" data-action="paste-lesson" ${hasLessonClipboard() ? "" : "disabled"}>لصق الدرس</button><button class="button secondary" data-page="settings">إدارة الكتب والوحدات السحابية</button><button class="button" data-action="new-lesson">＋ إنشاء درس محلي</button></div>` : "";
  const counts = [
    ["الكل", "all", visibleLessons.length],
    ["منشور", "published", visibleLessons.filter((item) => getLessonStatus(item) === "published").length],
    ["مجدول", "upcoming", visibleLessons.filter((item) => getLessonStatus(item) === "upcoming").length],
    ["مخفي", "hidden", visibleLessons.filter((item) => getLessonStatus(item) === "hidden").length],
  ];
  const studentCloudLessons = cloudStudent
    ? `<section class="panel" id="cloud-lessons-page"><div class="empty-state">جارٍ تحميل دروسك…</div></section>`
    : teacher
      ? `<section class="panel" id="cloud-lessons-page"><div class="empty-state">جارٍ تحميل الكتب والوحدات والدروس السحابية…</div></section>
        <section class="panel" style="margin-top:16px"><div class="panel-header"><div><h2>الدروس القديمة المحفوظة على هذا الجهاز</h2><p>زامنها مرة واحدة لتظهر للطلاب؛ أعد المزامنة بعد تعديل محتواها.</p></div><button class="button small secondary" data-action="sync-local-lessons">مزامنة الدروس للطلاب</button></div><div class="card-list lesson-list">${lessons || `<div class="empty-state"><strong>لا توجد دروس محلية</strong>ستظهر الدروس القديمة هنا.</div>`}</div></section>`
      : `<div class="card-list lesson-list">${lessons || `<div class="empty-state"><strong>لا توجد دروس في هذا القسم</strong>ستظهر الدروس الجديدة هنا.</div>`}</div>`;
  return `${demoNote()}${pageHeading("الدروس", teacher ? "إدارة المحتوى والمقرر وحالة النشر." : "تصفّح الدروس المنشورة المتاحة لفصولك.", action)}
    ${teacher ? `<section class="teacher-overview lesson-overview"><div class="overview-intro"><span class="overview-mark">${iconSvg("book", 21)}</span><div><strong>مساحة إدارة الدروس</strong><span>تابع حالة النشر ومحتوى دروس طلابك.</span></div></div><div class="overview-stats"><span><strong>${state.lessons.length}</strong>إجمالي الدروس</span><span><strong>${counts[1][2]}</strong>منشورة</span><span><strong>${counts[2][2]}</strong>مجدولة</span></div></section>
      ${renderInlineSettings("lessons")}${renderPageFilters("lessons", counts, selectedFilter)}` : ""}
    ${studentCloudLessons}`;
}

function renderTaskAssignmentSummary(task, teacher) {
  const choice = task.assignment?.choice;
  const submissions = state.submissions[task.id] || [];
  if (choice && ["poll", "survey"].includes(choice.mode)) {
    const latestByStudent = new Map();
    submissions.forEach((submission) => {
      if (submission.mode === choice.mode && Array.isArray(submission.responseOptionIds)) {
        latestByStudent.set(submission.studentId, submission.responseOptionIds);
      }
    });
    const total = latestByStudent.size;
    if (!total) return "";
    const counts = new Map((choice.options || []).map((option) => [option.id, 0]));
    latestByStudent.forEach((selectedIds) => selectedIds.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1)));
    return `<section class="task-poll-summary"><strong>نتائج ${choice.mode === "poll" ? "التصويت" : "الاستبانة"} · ${total} مشاركات</strong>
      ${(choice.options || []).map((option) => {
        const count = counts.get(option.id) || 0;
        const percent = Math.round(count / total * 100);
        return `<div class="task-poll-result"><span>${escapeHTML(option.text)}</span><strong>${percent}%</strong><i><b style="width:${percent}%"></b></i></div>`;
      }).join("")}</section>`;
  }
  if (teacher) return "";
  const latest = submissions.filter((submission) => submission.studentId === state.currentStudentId).slice(-1)[0];
  if (typeof latest?.correct !== "boolean") return "";
  const explanation = choice?.explanation;
  const taskConfig = task.assignment?.[ASSIGNMENT_TYPE_KEYS[task.type]] || {};
  let correctAnswer = "";
  if (!latest.correct) {
    correctAnswer = latest.correctAnswer || "";
    if (!correctAnswer && task.type === "اختيار من متعدد") {
      correctAnswer = (taskConfig.options || []).filter((option) => (taskConfig.correctOptionIds || []).includes(option.id)).map((option) => option.text).join("، ");
    } else if (!correctAnswer && task.type === "مزاوجة") {
      correctAnswer = (taskConfig.pairs || []).map((pair) => `${pair.left} ← ${pair.right}`).join("، ");
    } else if (!correctAnswer && task.type === "كتابة نص") {
      correctAnswer = (taskConfig.answers || [])[0] || "";
    }
  }
  return `<section class="task-card-feedback ${latest.correct ? "correct" : "incorrect"}"><strong>${latest.correct ? "إجابتك صحيحة" : "إجابتك تحتاج إلى مراجعة"}</strong>${correctAnswer ? `<span class="task-correct-answer">الإجابة النموذجية: ${escapeHTML(correctAnswer)}</span>` : ""}${explanation ? `<span class="task-assignment-explanation">${escapeHTML(explanation)}</span>` : ""}</section>`;
}

function renderTaskCard(task, kind, teacher = state.role === "teacher") {
  const status = getTaskStatus(task);
  const label = task.hidden ? "مخفي" : status === "open" ? "حالي" : status === "upcoming" ? "مقفل حتى موعده" : "مغلق";
  const attempts = state.attempts[`${state.currentStudentId}:${task.id}`] || 0;
  const remaining = Math.max(0, Number(task.maxAttempts || 1) - attempts);
  const completed = !teacher && taskCompleted(task);
  const submitted = !teacher && studentSubmitted(task);
  const statusClass = task.hidden ? "closed" : completed ? "done" : submitted ? "open" : status;
  let action = "";
  if (teacher) {
    action = `${status === "closed" ? `<button class="button small secondary" data-action="redo-task" data-id="${task.id}" data-kind="${kind}">إعادة ${kind === "exam" ? "الاختبار" : "الواجب"}</button>` : ""}<button class="button small" data-action="edit-task" data-id="${task.id}" data-kind="${kind}">تعديل</button><button class="button small secondary" data-action="duplicate-task" data-id="${task.id}" data-kind="${kind}">نسخ</button><button class="button small ghost" data-action="toggle-task-visibility" data-id="${task.id}" data-kind="${kind}">${task.hidden ? "إظهار للطلاب" : "إخفاء عن الطلاب"}</button><button class="button small danger" data-action="delete-task" data-id="${task.id}" data-kind="${kind}">حذف</button>`;
  } else if (completed) {
    action = `<span class="status done">انتهت جميع المحاولات</span>`;
  } else if (status === "open" && remaining > 0) {
    action = `<button class="button small" data-action="solve-task" data-id="${task.id}" data-kind="${kind}">${submitted ? "محاولة أخرى" : "ابدأ الحل"}</button>`;
  } else if (remaining === 0) {
    action = `<span class="status closed">انتهت المحاولات</span>`;
  }
  const completedCount = (state.submissions[task.id] || []).length || (state.completions[task.id] || []).length;
  const attachmentUrl = safeDownloadUrl(task.attachmentUrl);
  return `<article class="task-card searchable-card ${teacher ? "teacher-task-card" : ""}" data-filter-status="${task.hidden ? "hidden" : status}" data-search="${escapeHTML(`${task.name} ${task.content || ""} ${task.type || ""}`.toLowerCase())}"><div class="card-main"><div class="card-topline"><span class="task-card-icon">${iconSvg(kind === "exam" ? "quiz" : "check", 19)}</span><div class="task-heading"><h3>${escapeHTML(task.name)}</h3><div class="card-badges"><span class="status ${statusClass}">${completed ? "تم الحل" : submitted ? `تم التسليم · ${remaining} محاولات متبقية` : label}</span><span class="status task-kind">${escapeHTML(task.type || "كتابة نص")}</span></div></div></div>
    <p class="card-description">${escapeHTML(task.content || "لا يوجد وصف إضافي لهذا النشاط.")}</p>
    ${renderTaskAssignmentSummary(task, teacher)}
    ${attachmentUrl ? `<p><a class="text-link" href="${escapeHTML(attachmentUrl)}" download="${escapeHTML(task.attachmentName || "ملف الواجب")}">تحميل الملف المرفق</a></p>` : ""}
    <div class="card-meta"><span>◷ ${formatDate(task.date)}</span>${task.startAt ? `<span>يبدأ: ${escapeHTML(new Date(task.startAt).toLocaleString("ar-SA"))}</span>` : ""}${task.endAt ? `<span>ينتهي: ${escapeHTML(new Date(task.endAt).toLocaleString("ar-SA"))}</span>` : ""}<span>نوع الأسئلة: ${escapeHTML(task.type || "كتابة نص")}</span>${task.questionIds?.length ? `<span>أسئلة الاختبار: ${task.questionIds.length}</span>` : ""}<span>المحاولات: ${teacher ? Number(task.maxAttempts || 1) : `${remaining} متبقية`}</span>${teacher ? `<span>التسليمات: ${completedCount}${task.hidden ? " · مخفي" : ""}</span>` : ""}</div></div>
    <div class="card-actions">${action}</div></article>`;
}

function renderTasks(kind) {
  const isExam = kind === "exam";
  const cloudStudent = state.sessionActive && state.role === "student";
  const items = isExam && !cloudStudent
    ? state.role === "teacher" ? state.exams : state.exams.filter((item) => !item.hidden)
    : [];
  const title = isExam ? "الاختبارات" : "الواجبات";
  if (!isExam && state.role === "teacher") {
    return `${pageHeading(title, "أنشئ الواجبات السحابية وأدرها وتابع تسليمات الطلاب.")}
      <section class="panel" style="margin-bottom:16px">
        <div class="panel-header"><div><h2>إنشاء واجب سحابي</h2><p>سيُحفظ الواجب في قاعدة البيانات السحابية ويظهر للطلاب المستهدفين عند نشره.</p></div></div>
        <form id="cloud-activity-form" class="form-grid">
          <input type="hidden" name="kind" value="homework">
          <div class="field"><label for="cloud-activity-name">اسم الواجب</label><input id="cloud-activity-name" name="name" required maxlength="120"></div>
          <div class="field"><label for="cloud-activity-status">حالة النشر</label><select id="cloud-activity-status" name="status"><option value="published" selected>منشور</option><option value="draft">مسودة</option><option value="scheduled">مجدول</option></select></div>
          <div class="field"><label for="cloud-activity-start">موعد البدء</label><input id="cloud-activity-start" name="startsAt" type="datetime-local"></div>
          <div class="field"><label for="cloud-activity-due">موعد التسليم</label><input id="cloud-activity-due" name="dueAt" type="datetime-local"></div>
          <div class="field"><label for="cloud-activity-attempts">عدد المحاولات</label><input id="cloud-activity-attempts" name="maxAttempts" type="number" min="1" max="20" value="1" required></div>
          <div class="field"><label for="cloud-activity-points">الدرجة القصوى</label><input id="cloud-activity-points" name="totalPoints" type="number" min="1" max="10000" value="100" required></div>
          <div class="field"><label for="cloud-activity-lesson">الدرس المرتبط</label><select id="cloud-activity-lesson" name="lessonId"><option value="">دون درس</option></select></div>
          <div class="field"><label for="cloud-activity-classes">الفصول المستهدفة</label><select id="cloud-activity-classes" name="classIds" multiple size="4"><option disabled>جار تحميل الفصول…</option></select></div>
          <div class="field"><label for="cloud-activity-students">طلاب محددون (اختياري)</label><select id="cloud-activity-students" name="studentIds" multiple size="4"><option disabled>جار تحميل الطلاب…</option></select><small>عند تحديد طلاب، يستهدفهم الواجب مباشرة؛ وإلا يستهدف جميع طلاب الفصول المحددة.</small></div>
          <div class="field full"><label for="cloud-activity-description">التعليمات</label><textarea id="cloud-activity-description" name="description" maxlength="5000"></textarea></div>
          <div class="field"><label><input name="allowLate" type="checkbox"> السماح بالتسليم المتأخر</label></div>
          <div class="field"><label><input name="showGrades" type="checkbox"> إظهار الدرجات بعد التصحيح</label></div>
          <div class="field"><label><input name="showAnswers" type="checkbox"> إظهار الإجابات الصحيحة بعد التصحيح</label></div>
          <div class="field"><label><input name="requireApproval" type="checkbox" checked> اعتماد النتيجة من المعلم قبل ظهورها</label></div>
          <div class="field"><label><input name="allowResubmission" type="checkbox" checked> السماح بإعادة التسليم</label></div>
          <div class="field"><button class="button" type="submit">إنشاء الواجب</button></div>
        </form>
      </section>
      <section class="panel" id="cloud-activities-page"><div class="empty-state">جار تحميل الواجبات السحابية…</div></section>`;
  }
  const addButton = state.role === "teacher" ? `<div class="heading-actions"><button class="button secondary" data-action="open-settings" data-area="exams">${iconSvg("settings", 16)} الإعدادات الكاملة</button><button class="button" data-action="new-task" data-kind="exam">＋ إنشاء اختبار جديد</button></div>` : "";
  if (state.role === "teacher" && isExam) {
    const filterKey = "exams";
    const filter = state.listFilters?.[filterKey] || "all";
    const filteredItems = items.filter((item) => filter === "all" || (filter === "hidden" ? item.hidden : !item.hidden && getTaskStatus(item) === filter));
    const totalSubmissions = items.reduce((total, item) => total + ((state.submissions[item.id] || []).length || (state.completions[item.id] || []).length), 0);
    const overview = `<section class="teacher-overview task-overview">
      <div class="overview-intro"><span class="overview-mark">${iconSvg(isExam ? "quiz" : "check", 21)}</span><div><strong>مساحة إدارة ${isExam ? "الاختبارات" : "الواجبات"}</strong><span>الإنشاء، النشر، المواعيد ومتابعة أعمال الطلاب.</span></div></div>
      <div class="overview-stats"><span><strong>${items.length}</strong>الإجمالي</span><span><strong>${items.filter((item) => !item.hidden && getTaskStatus(item) === "open").length}</strong>حالي</span><span><strong>${items.filter((item) => !item.hidden && getTaskStatus(item) === "upcoming").length}</strong>مجدول</span><span><strong>${totalSubmissions}</strong>تسليم</span></div>
    </section>${renderInlineSettings("exams")}${renderPageFilters(filterKey, [
      ["الكل", "all", items.length],
      ["الحالية", "open", items.filter((item) => !item.hidden && getTaskStatus(item) === "open").length],
      ["المجدولة", "upcoming", items.filter((item) => !item.hidden && getTaskStatus(item) === "upcoming").length],
      ["السابقة", "closed", items.filter((item) => !item.hidden && getTaskStatus(item) === "closed").length],
      ["المخفية", "hidden", items.filter((item) => item.hidden).length],
    ], filter)}`;
    const groups = [
      ["closed", isExam ? "الاختبارات السابقة" : "الواجبات السابقة"],
      ["open", isExam ? "الاختبارات الحالية" : "الواجبات الحالية"],
      ["upcoming", isExam ? "الاختبارات المقفلة" : "الواجبات المقفلة"],
    ];
    const sections = groups.map(([status, label]) => {
      const group = filteredItems.filter((item) => !item.hidden && getTaskStatus(item) === status);
      return `<section class="section-block"><h2 class="section-title">${label}<small>${group.length}</small></h2><div class="card-list">${group.map((item) => renderTaskCard(item, kind, true)).join("") || `<div class="empty-state">لا توجد عناصر في هذا القسم.</div>`}</div></section>`;
    }).join("");
    const hiddenTasks = filteredItems.filter((item) => item.hidden);
    const hiddenSection = hiddenTasks.length ? `<section class="section-block"><h2 class="section-title">المخفية عن الطلاب<small>${hiddenTasks.length}</small></h2><div class="card-list">${hiddenTasks.map((item) => renderTaskCard(item, kind, true)).join("")}</div></section>` : "";
    const history = items.filter((item) => (state.completions[item.id] || []).length || (state.submissions[item.id] || []).length);
    const log = history.map((item) => {
      const submissions = state.submissions[item.id] || [];
      const entries = submissions.length
        ? submissions.map((submission) => {
          const studentName = state.students.find((student) => student.id === submission.studentId)?.name || "طالب محذوف";
          const files = Array.isArray(submission.files) ? submission.files : submission.fileUrl ? [{ name: submission.fileName || "إجابة الطالب", url: submission.fileUrl }] : [];
          const fileLinks = files.map((file) => {
            const fileUrl = safeDownloadUrl(file.url);
            return fileUrl ? `<a class="text-link" href="${escapeHTML(fileUrl)}" download="${escapeHTML(file.name || "إجابة الطالب")}">تحميل ${escapeHTML(file.name || "ملف الإجابة")}</a>` : "";
          }).join("");
          const result = typeof submission.correct === "boolean" ? `<p class="task-submission-result ${submission.correct ? "correct" : "incorrect"}">${submission.correct ? "الإجابة صحيحة" : "الإجابة غير صحيحة"}</p>` : "";
          return `<details class="activity-item"><summary><strong>${escapeHTML(studentName)}</strong><span> · ${formatDate(submission.date)} · المحاولة ${submission.attempt}</span></summary>${submission.answer ? `<p>${escapeHTML(submission.answer)}</p>` : ""}${result}${fileLinks}</details>`;
        }).join("")
        : (state.completions[item.id] || []).map((studentId) => `<div class="activity-item"><span class="activity-mark">✓</span><div><strong>${escapeHTML(state.students.find((student) => student.id === studentId)?.name || "طالب محذوف")}</strong><p>تسليم سابق</p></div></div>`).join("");
      const submissionCount = submissions.length || (state.completions[item.id] || []).length;
      return `<div class="activity-item"><span class="activity-mark">${iconSvg("check", 16)}</span><div style="flex:1"><strong>${escapeHTML(item.name)}</strong><p>${submissionCount} تسليمات</p>${entries ? `<div class="activity-list" style="margin-top:8px">${entries}</div>` : `<p>لا توجد إجابات محفوظة.</p>`}</div><button class="button small danger" data-action="clear-history" data-id="${item.id}">حذف السجل</button></div>`;
    }).join("");
    return `${demoNote()}${pageHeading(title, `أدر ${isExam ? "الاختبارات" : "الواجبات"} وتابع التسليمات.`, addButton)}${overview}${sections}${hiddenSection}
      <section class="panel teacher-history"><div class="panel-header"><div><h2>سجل ${isExam ? "الاختبارات" : "الواجبات"}</h2><p>إجابات الطلاب ومحاولاتهم وملفات التسليم.</p></div><span class="status closed">${history.length} عناصر</span></div><div class="activity-list">${log || `<div class="empty-state">لا توجد تسليمات مسجلة بعد.</div>`}</div></section>`;
  }
  const groups = [
    { label: isExam ? "الاختبارات المحلولة" : "الواجبات المحلولة", items: items.filter((item) => studentSubmitted(item)) },
    { label: isExam ? "الاختبارات الحالية" : "الواجبات الحالية", items: items.filter((item) => getTaskStatus(item) === "open" && !studentSubmitted(item)) },
    { label: isExam ? "الاختبارات المقفلة" : "الواجبات المقفلة", items: items.filter((item) => getTaskStatus(item) !== "open" && !studentSubmitted(item)) },
  ];
  const sections = groups.map(({ label, items: group }) => {
    return `<section class="section-block"><h2 class="section-title">${label}<small>${group.length}</small></h2><div class="card-list">${group.map((item) => renderTaskCard(item, kind, false)).join("") || `<div class="empty-state">لا توجد عناصر في هذا القسم.</div>`}</div></section>`;
  }).join("");
  const cloudActivityPanel = cloudStudent
    ? `<section class="panel" id="cloud-activities-page"><div class="empty-state">جارٍ تحميل ${isExam ? "اختباراتك" : "واجباتك"}…</div></section>${isExam ? "" : `<section class="panel" id="cloud-writing-questions-page"><div class="empty-state">جارٍ تحميل مهام الكتابة…</div></section>`}`
    : sections;
  return `${demoNote()}${pageHeading(title, `تابع ${isExam ? "اختباراتك" : "واجباتك"} ومواعيدها ومحاولاتك.`)}${cloudActivityPanel}`;
}

function renderLibrary() {
  return `${pageHeading("المكتبة", "ستجد هنا المواد والروابط التعليمية التي يشاركها المعلم.")}
    <div class="panel"><div class="empty-state"><strong>رابط المكتبة لم يُحدد بعد</strong>أرسل رابط المكتبة لإضافته هنا. <div style="margin-top:14px"><button class="button secondary" data-action="no-link">فتح المكتبة</button></div></div></div>`;
}

function renderContact() {
  const links = [
    ["✉", "البريد الإلكتروني", "mhmdalghazy94@gmail.com", "mailto:mhmdalghazy94@gmail.com"],
    ["☎", "الجوال", "+966549976378", "tel:+966549976378"],
    ["◉", "واتساب", "+966549976378", "https://wa.me/966549976378"],
    ["◉", "سناب شات", "malghazy", "https://www.snapchat.com/add/malghazy"],
    ["f", "فيسبوك", "زيارة فيسبوك", "https://www.facebook.com/"],
    ["◎", "إنستغرام", "زيارة إنستغرام", "https://www.instagram.com/"],
    ["♪", "تيك توك", "زيارة تيك توك", "https://www.tiktok.com/"],
    ["𝕏", "منصة X", "زيارة منصة X", "https://x.com/"],
    ["➤", "قناة الدورات على تلغرام", "زيارة تلغرام", "https://t.me/"],
  ];
  return `${pageHeading("التواصل", "يسعدنا تواصلك. الروابط الاجتماعية قابلة للتحديث لاحقًا.")}
    <div class="contact-grid">${links.map(([icon, title, text, url]) => `<a class="contact-card" href="${url}" target="${url.startsWith("mailto:") || url.startsWith("tel:") ? "_self" : "_blank"}" rel="noopener noreferrer"><span class="stat-icon">${icon}</span><span><strong>${title}</strong><span>${text}</span></span></a>`).join("")}</div>`;
}

