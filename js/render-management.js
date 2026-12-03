function renderCourses() {
  if (state.sessionActive) {
    return `${pageHeading("الدورات التدريبية", "تصفح المقررات والوحدات والدروس المرتبة ضمنها.")}
      <section id="cloud-course-catalog" class="panel"><div class="empty-state">جار تحميل الدورات السحابية…</div></section>`;
  }
  const courses = [
    ["العربية للناشئة", "تدريبات عملية في القراءة والقواعد والتعبير.", "◈", "arabic"],
    ["اللغة الإنجليزية", "خطوات تأسيسية لتطوير مهارات اللغة الإنجليزية.", "A", "english"],
    ["مهارات القراءة", "نصوص وأنشطة لتنمية الفهم والاستيعاب.", "▤", "reading"],
    ["قواعد اللغة", "مراجعة القواعد بأمثلة مبسطة.", "✎", "grammar"],
  ];
  return `${pageHeading("الدورات التدريبية", "اختر دورة للانتقال إلى صفحة محتواها.")}
    <div class="course-grid">${courses.map(([name, description, mark, slug]) => `<a class="course-card" href="courses/${slug}.html"><div class="course-cover"><span>${mark}</span></div><div class="course-info"><h3>${name}</h3><p>${description}</p><span class="text-link">استكشف الدورة ←</span></div></a>`).join("")}</div>
    <p class="help-text" style="margin-top:14px">هذه صفحات تمهيدية للدورات، ويمكن تطوير محتواها لاحقًا.</p>`;
}

function getReportSections() {
  let start = 0;
  return REPORT_CATEGORIES.map((category) => {
    const items = state.reportItems[category.key];
    const section = { ...category, items, start, end: start + items.length };
    start = section.end;
    return section;
  });
}

function getReportItemsFlat() {
  return getReportSections().flatMap((section) => section.items);
}

function reportSectionAverage(scores, section) {
  const maxScore = getReportMaxScore(section.key);
  const totalPercentage = section.items.reduce((sum, _, offset) => {
    const score = Math.max(0, Math.min(maxScore, Number(scores[section.start + offset] || 0)));
    return sum + (score / maxScore) * 100;
  }, 0);
  return Math.round(totalPercentage / Math.max(section.items.length, 1));
}

function reportSectionAveragePoints(scores, section) {
  const maxScore = getReportMaxScore(section.key);
  const total = section.items.reduce((sum, _, offset) => {
    return sum + Math.max(0, Math.min(maxScore, Number(scores[section.start + offset] || 0)));
  }, 0);
  return total / Math.max(section.items.length, 1);
}

function formatReportPoints(points) {
  return Number.isInteger(points) ? String(points) : points.toFixed(1);
}

function reportRows(scores, editable, section) {
  const maxScore = getReportMaxScore(section.key);
  const sectionAverage = reportSectionAverage(scores, section);
  const activityCount = section.items.length;
  const activityLabel = activityCount === 1 ? "نشاط واحد" : `${activityCount} أنشطة`;
  const rows = section.items.map((item, offset) => {
    const index = section.start + offset;
    const score = Math.max(0, Math.min(maxScore, Number(scores[index] ?? 0)));
    const itemName = escapeHTML(item.name);
    const scoreControl = editable
      ? `<div class="report-score-editor"><button type="button" class="report-score-step" data-action="adjust-report-score" data-category="${section.key}" data-score-index="${index}" data-delta="-1" aria-label="خصم درجة من ${itemName}" ${score <= 0 ? "disabled" : ""}>−</button><input class="report-score-input" type="number" min="0" max="${maxScore}" step="1" value="${score}" data-category="${section.key}" data-score-index="${index}" aria-label="درجة ${itemName} من ${maxScore}"><span class="report-score-denominator">/ ${maxScore}</span><button type="button" class="report-score-step" data-action="adjust-report-score" data-category="${section.key}" data-score-index="${index}" data-delta="1" aria-label="إضافة درجة إلى ${itemName}" ${score >= maxScore ? "disabled" : ""}>＋</button></div>`
      : `<strong class="report-student-score" dir="ltr">${score} / ${maxScore}</strong>`;
    return `<tr><th scope="row">${itemName}</th><td>${scoreControl}</td>${editable ? `<td><button type="button" class="button small danger report-remove-button" data-action="remove-report-item" data-category="${section.key}" data-item-id="${escapeHTML(item.id)}">إزالة</button></td>` : ""}</tr>`;
  }).join("");
  const emptyRow = `<tr><td class="report-empty-row" colspan="${editable ? 3 : 2}">لا توجد أنشطة في هذا القسم.</td></tr>`;
  const maxScoreControl = editable
    ? `<label class="report-max-score-control">الدرجة القصوى لكل نشاط<input class="report-max-score-input" type="number" min="1" step="1" value="${maxScore}" data-report-max-score data-category="${section.key}" aria-label="الدرجة القصوى لكل نشاط في ${section.title}"></label>`
    : "";
  return `<section class="report-category"><header class="report-category-heading"><span class="report-category-icon">${iconSvg(section.icon, 18)}</span><div><h3>${section.title}</h3><span>${activityLabel}</span></div><strong class="report-category-average">المعدل ${sectionAverage}%</strong>${maxScoreControl}${editable ? `<button type="button" class="button small secondary report-add-button" data-action="add-report-item" data-category="${section.key}">＋ إضافة نشاط</button>` : ""}</header><div class="report-table-wrap"><table class="report-table"><thead><tr><th>النشاط</th><th>الدرجة من ${maxScore}</th>${editable ? "<th>إجراءات</th>" : ""}</tr></thead><tbody>${rows || emptyRow}</tbody></table></div></section>`;
}

function averageScore(studentId) {
  const values = state.scores[studentId] || getReportItemsFlat().map(() => 0);
  const categoryAverages = getReportSections().map((section) => reportSectionAverage(values, section));
  return Math.round(categoryAverages.reduce((sum, score) => sum + score, 0) / categoryAverages.length);
}

function updateReportMaxScore(categoryKey, value) {
  if (state.role !== "teacher") return;
  const section = getReportSections().find((item) => item.key === categoryKey);
  const maxScore = Number(value);
  if (!section || !Number.isSafeInteger(maxScore) || maxScore < 1) {
    notify("أدخل درجة قصوى صحيحة أكبر من صفر.");
    render();
    return;
  }
  const previousMaxScore = getReportMaxScore(categoryKey);
  if (maxScore === previousMaxScore) return;

  const previousScores = new Map(state.students.map((student) => [student.id, [...state.scores[student.id]]]));
  let cappedScoreCount = 0;
  state.reportMaxScores[categoryKey] = maxScore;
  state.students.forEach((student) => {
    const scores = state.scores[student.id];
    section.items.forEach((_, offset) => {
      const scoreIndex = section.start + offset;
      if (scores[scoreIndex] > maxScore) {
        scores[scoreIndex] = maxScore;
        cappedScoreCount += 1;
      }
    });
  });
  if (!save()) {
    state.reportMaxScores[categoryKey] = previousMaxScore;
    previousScores.forEach((scores, studentId) => { state.scores[studentId] = scores; });
    render();
    notify("تعذر حفظ الدرجة القصوى.");
    return;
  }
  render();
  notify(cappedScoreCount
    ? `تم تحديث الدرجة القصوى، وتقييد الدرجات التي تجاوزته (${cappedScoreCount}).`
    : "تم تحديث الدرجة القصوى.");
}

let reportItemCounter = 0;

function openReportItemModal(categoryKey) {
  if (state.role !== "teacher") return;
  const section = getReportSections().find((item) => item.key === categoryKey);
  if (!section) {
    notify("تعذر العثور على قسم التقرير.");
    return;
  }
  openModal(`إضافة نشاط إلى ${section.title}`, `<form><div class="field"><label for="report-item-name">اسم النشاط</label><input id="report-item-name" name="name" maxlength="80" required autofocus></div><div class="form-actions"><button class="button" type="submit">إضافة النشاط</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, (formData) => {
    const name = String(formData.get("name") || "").trim();
    if (!name) {
      notify("اكتب اسم النشاط أولًا.");
      return;
    }
    if (section.items.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      notify("هذا النشاط موجود في القسم.");
      return;
    }
    const item = { id: `${categoryKey}-${Date.now()}-${++reportItemCounter}`, name };
    const insertionIndex = section.end;
    const previousScores = new Map(state.students.map((student) => [student.id, [...state.scores[student.id]]]));
    state.reportItems[categoryKey].push(item);
    state.students.forEach((student) => state.scores[student.id].splice(insertionIndex, 0, 0));
    if (!save()) {
      state.reportItems[categoryKey].pop();
      previousScores.forEach((scores, studentId) => { state.scores[studentId] = scores; });
      return;
    }
    closeModal();
    render();
    notify(`تمت إضافة «${name}» إلى تقرير ${section.title}.`);
  });
}

function removeReportItem(categoryKey, itemId) {
  if (state.role !== "teacher") return;
  const section = getReportSections().find((item) => item.key === categoryKey);
  const itemIndex = section?.items.findIndex((item) => item.id === itemId) ?? -1;
  if (!section || itemIndex < 0) {
    notify("تعذر العثور على نشاط التقرير.");
    return;
  }
  const item = section.items[itemIndex];
  if (!window.confirm(`إزالة «${item.name}» ودرجاته من تقارير جميع الطلاب؟`)) return;
  const scoreIndex = section.start + itemIndex;
  const previousScores = new Map(state.students.map((student) => [student.id, [...state.scores[student.id]]]));
  const [removedItem] = state.reportItems[categoryKey].splice(itemIndex, 1);
  state.students.forEach((student) => state.scores[student.id].splice(scoreIndex, 1));
  if (!save()) {
    state.reportItems[categoryKey].splice(itemIndex, 0, removedItem);
    previousScores.forEach((scores, studentId) => { state.scores[studentId] = scores; });
    return;
  }
  render();
  notify(`تمت إزالة «${item.name}» من تقارير جميع الطلاب.`);
}

function gradeLabel(score) {
  if (score >= 90) return "ممتاز";
  if (score >= 80) return "جيد جدًا";
  if (score >= 70) return "جيد";
  if (score >= 60) return "مقبول";
  return "ضعيف";
}

function renderReports() {
  if (state.sessionActive && state.role === "student") {
    return `${pageHeading("التقارير والإنجاز", "تابع تقدم الدروس وتسليماتك والدرجات التي اعتمدها المعلم.")}
      <section class="panel" id="cloud-grades-status"><div class="empty-state">جارٍ تحميل الدرجات…</div></section>
      <section class="panel" id="cloud-progress-history" style="margin-top:16px"><div class="empty-state">جارٍ تحميل تقدم الدروس…</div></section>
      <section class="panel" id="cloud-submission-history" style="margin-top:16px"><div class="empty-state">جارٍ تحميل سجل التسليمات…</div></section>
      <section class="panel" id="cloud-feedback-history" style="margin-top:16px"><div class="empty-state">جارٍ تحميل ملاحظات المعلم…</div></section>`;
  }
  if (state.role === "teacher" && !state.students.length) {
    return `${demoNote()}${pageHeading("التقارير والشهادات", "أضف طالبًا لبدء متابعة التقارير.", `<button class="button" data-action="new-student">＋ إضافة طالب</button>`)}<div class="empty-state"><strong>لا يوجد طلاب بعد</strong>أضف طالبًا لإنشاء تقريره.</div>`;
  }
  const student = state.role === "teacher" ? (state.students.find((item) => item.id === state.currentStudentId) || state.students[0]) : currentStudent();
  const scoreList = state.scores[student?.id] || getReportItemsFlat().map(() => 0);
  const reportSections = getReportSections();
  const average = student ? averageScore(student.id) : 0;
  const studentOptions = state.role === "teacher" ? `<div class="field"><label for="report-student">الطالب</label><select id="report-student" data-action="select-student">${state.students.map((item) => `<option value="${item.id}" ${item.id === student.id ? "selected" : ""}>${escapeHTML(item.name)}</option>`).join("")}</select></div>` : "";
  const metadata = state.role === "teacher" ? `
    <div class="field"><label for="report-stage">المرحلة</label><select id="report-stage" data-student-field="stage"><option ${student.stage === "المرحلة الابتدائية" ? "selected" : ""}>المرحلة الابتدائية</option><option ${student.stage === "المرحلة المتوسطة" ? "selected" : ""}>المرحلة المتوسطة</option><option ${student.stage === "المرحلة الثانوية" ? "selected" : ""}>المرحلة الثانوية</option></select></div>
    <div class="field"><label for="report-level">المستوى</label><select id="report-level" data-student-field="level"><option ${student.level === "المستوى الأول" ? "selected" : ""}>المستوى الأول</option><option ${student.level === "المستوى الثاني" ? "selected" : ""}>المستوى الثاني</option><option ${student.level === "المستوى الثالث" ? "selected" : ""}>المستوى الثالث</option><option ${student.level === "المستوى الرابع" ? "selected" : ""}>المستوى الرابع</option></select></div>` : "";
  const canPrint = state.role === "teacher" || student.canPrint;
  const printSummaryRows = reportSections.map((section) => {
    const maxScore = getReportMaxScore(section.key);
    const averagePoints = formatReportPoints(reportSectionAveragePoints(scoreList, section));
    const percentage = reportSectionAverage(scoreList, section);
    return `<tr><th scope="row">${section.title}</th><td dir="ltr">${averagePoints} / ${maxScore}</td><td>${percentage}%</td></tr>`;
  }).join("");
  return `${demoNote()}${pageHeading("التقارير والشهادات", state.role === "teacher" ? "أدر درجات الطلاب وبيانات تقاريرهم." : "تابع درجاتك واطبع شهادة الاجتياز عند إتاحتها.", state.role === "teacher" ? `<button class="button secondary" data-action="export-cloud-grades">تصدير النتائج CSV</button><button class="button secondary" data-action="new-student">＋ إضافة طالب</button>` : "")}
    <section class="panel" id="cloud-grades-status" style="margin-bottom:16px"><div class="panel-header"><h2>الدرجات السحابية</h2></div><div class="empty-state">جارٍ تحميل الدرجات السحابية…</div></section>
    ${state.role === "teacher" ? `<section class="panel" style="margin-bottom:16px"><div class="form-grid">${studentOptions}${metadata}<div class="field"><label>السماح بطباعة الشهادة</label><select data-student-field="canPrint"><option value="true" ${student.canPrint ? "selected" : ""}>مسموح</option><option value="false" ${!student.canPrint ? "selected" : ""}>غير مسموح</option></select></div></div>
      <p class="help-text">تُحفظ ملفات الطلاب وبياناتهم محليًا على هذا الجهاز.</p>
      <div class="student-list" style="margin-top:14px">${state.students.map((item) => `<div class="student-row"><div>${avatarMarkup(item)}<div><strong>${escapeHTML(item.name)}</strong><span>${escapeHTML(item.stage)} · ${escapeHTML(item.level)}</span></div></div><div class="card-actions"><button class="button small danger" data-action="delete-student" data-id="${escapeHTML(item.id)}">حذف الطالب</button></div></div>`).join("")}</div>
    </section>` : ""}
    <div class="certificate-heading" style="display:none"><img src="assets/شعار.png" alt="شعار منصة إتقان"><h1>منصة إتقان</h1><p>شهادة اجتياز</p><p>الأستاذ محمد مجيب الله رحيم الله أميرعلي الغازي</p><p>اسم الطالب: ${escapeHTML(student?.name || "")} · ${escapeHTML(student?.stage || "")} · ${escapeHTML(student?.level || "")}</p></div>
    <section class="panel"><div class="panel-header"><h2>تقرير ${escapeHTML(student?.name || "")}</h2><div class="card-actions report-actions">${canPrint ? `<button class="button small" data-action="print-report">طباعة شهادة الاجتياز</button>` : `<span class="status closed">الشهادة غير متاحة للطباعة</span>`}</div></div>
      <div class="report-wrap"><div class="report-student-strip"><span><small>المرحلة</small><strong>${escapeHTML(student?.stage || "")}</strong></span><span><small>المستوى</small><strong>${escapeHTML(student?.level || "")}</strong></span></div>
      <section class="report-print-summary"><h3>المعدل النهائي لكل قسم</h3><table><thead><tr><th>القسم</th><th>المعدل بالنقاط</th><th>النسبة</th></tr></thead><tbody>${printSummaryRows}</tbody></table></section>
      <div class="report-category-grid">${reportSections.map((section) => reportRows(scoreList, state.role === "teacher", section)).join("")}</div>
      <div class="report-summary"><span>نسبة الدرجة الموزونة: <strong>${average}%</strong><small class="help-text"> أوزان الأقسام متساوية (25% لكل قسم).</small></span><span>التقدير: <strong>${gradeLabel(average)}</strong></span></div></div>
    </section>`;
}

function renderProfile() {
  const user = currentUser();
  const isTeacher = state.role === "teacher";
  const cloudStudent = state.sessionActive && !isTeacher;
  return `${demoNote()}${pageHeading("الملف الشخصي", "بياناتك في منصة إتقان.")}
    <div class="profile-grid">
      <section class="profile-card">${avatarMarkup(user, "avatar-large")}<h2>${escapeHTML(user.name || "")}</h2><p>${isTeacher ? "معلم" : "طالب"}</p>${cloudStudent ? "" : `<label class="button secondary small" for="avatar-upload">تغيير الصورة</label><input id="avatar-upload" type="file" accept="image/*" hidden>`}</section>
      <form class="profile-fields" id="profile-form">
        <div class="field"><label for="profile-name">الاسم</label><input id="profile-name" name="name" value="${escapeHTML(user.name || "")}" maxlength="80" ${cloudStudent ? "readonly" : ""} required></div>
        ${isTeacher ? `<div class="field full"><label for="profile-specialization">التخصص</label><input id="profile-specialization" name="specialization" value="${escapeHTML(user.specialization || "")}" maxlength="100"></div>` : `<div class="field"><label>المرحلة</label><input value="${escapeHTML(user.stage || "")}" readonly></div><div class="field"><label>المستوى</label><input value="${escapeHTML(user.level || "")}" readonly></div>`}
        ${cloudStudent ? `<p class="help-text">تُدار بيانات الاسم والمرحلة والمستوى من حساب المعلم.</p>` : `<button class="button" type="submit">حفظ التعديلات</button>`}
      </form>
    </div>
    ${cloudStudent ? `<section class="panel" id="cloud-student-profile-classes" style="margin-top:16px"><div class="empty-state">جارٍ تحميل فصولك…</div></section>` : ""}
    <section class="panel" style="margin-top:16px">
      <div class="panel-header"><h2>${isTeacher ? "تغيير كلمة المرور" : "تغيير رمز الدخول"}</h2></div>
      <form id="credential-change-form">
        <div class="form-grid">
          <div class="field"><label for="credential-current">${isTeacher ? "كلمة المرور الحالية" : "رمز الدخول الحالي"}</label><input id="credential-current" name="current" type="password" required autocomplete="current-password"></div>
          <div class="field"><label for="credential-new">${isTeacher ? "كلمة المرور الجديدة" : "رمز الدخول الجديد"}</label><input id="credential-new" name="new" type="password" minlength="${isTeacher ? 12 : 6}" maxlength="${isTeacher ? 128 : 64}" required autocomplete="new-password"></div>
        </div>
        <p class="help-text">${isTeacher ? "يجب ألا تقل كلمة المرور عن 12 حرفًا. سيتم إنهاء الجلسات الحالية بعد التغيير." : "يجب أن يتكون الرمز من 6 إلى 64 حرفًا. ستحتاج إلى تسجيل الدخول مجددًا بعد التغيير."}</p>
        <button class="button" type="submit">تحديث بيانات الدخول</button>
      </form>
    </section>`;
}

function renderSettings() {
  if (state.role !== "teacher") {
    return `${pageHeading("الإعدادات", "إدارة إعدادات المنصة متاحة للمعلم فقط.")}<div class="empty-state"><strong>إعدادات المعلم</strong>يمكنك تعديل بياناتك من صفحة الملف الشخصي.</div>`;
  }
  const area = SETTINGS_AREAS.some(([key]) => key === state.settingsArea) ? state.settingsArea : "lessons";
  const groups = SETTINGS_CATALOG[area];
  const selectedGroup = groups.some((group) => group.title === state.settingsCategory)
    ? state.settingsCategory
    : groups[0].title;
  state.settingsArea = area;
  state.settingsCategory = selectedGroup;
  const group = groups.find((item) => item.title === selectedGroup);
  const controls = group.items.map((item) => renderSetting(item, area)).join("");
  const questionBuilder = area === "exams" && selectedGroup === "بناء الاختبار وترتيبه" ? renderQuestionBuilder() : "";
  const areaTabs = SETTINGS_AREAS.map(([key, label, icon]) => `
    <button class="settings-area-tab ${key === area ? "active" : ""}" role="tab" aria-selected="${key === area}" data-settings-area="${key}">
      <span>${iconSvg(icon, 16)}</span>${label}
    </button>`).join("");
  const categoryNav = groups.map((item) => `
    <button class="settings-category ${item.title === selectedGroup ? "active" : ""}" aria-current="${item.title === selectedGroup ? "page" : "false"}" data-settings-category="${escapeHTML(item.title)}">
      <span aria-hidden="true">›</span>${escapeHTML(item.title)}
    </button>`).join("");
  const areaTitle = SETTINGS_AREAS.find(([key]) => key === area)?.[1] || "إعدادات المنصة";
  const students = state.students.map((student) => `
    <tr>
      <th scope="row">${escapeHTML(student.name)}</th>
      <td>${escapeHTML(student.stage || "")}</td>
      <td>${escapeHTML(student.level || "")}</td>
      <td><div class="card-actions"><button class="button small secondary" data-action="edit-student" data-id="${escapeHTML(student.id)}">تعديل</button><button class="button small danger" data-action="delete-student" data-id="${escapeHTML(student.id)}">حذف</button></div></td>
    </tr>`).join("");
  return `${demoNote()}${pageHeading("لوحة تحكم المعلم", `${areaTitle} — اضبط إعدادات المحتوى والنشر وطريقة العرض.`)}
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>إدارة الفصول السحابية</h2><p>اربط الطلاب بالفصول لتقييد الأنشطة والدروس المخصصة.</p></div></div>
      <form id="cloud-class-form" class="form-grid">
        <div class="field"><label for="cloud-class-name">اسم الفصل</label><input id="cloud-class-name" name="name" required maxlength="100"></div>
        <div class="field"><label for="cloud-class-students">الطلاب</label><select id="cloud-class-students" name="studentIds" multiple size="4"><option disabled>جار تحميل الطلاب السحابيين…</option></select></div>
        <div class="field"><button class="button" type="submit">إنشاء فصل وربط الطلاب</button></div>
      </form>
      <div id="cloud-class-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الفصول…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>طلاب الحساب السحابي</h2><p>ابحث عن الطالب، راجع نشاطه، وعدّل بيانات الدخول والعضوية.</p></div></div>
      <label class="page-search">${iconSvg("search", 17)}<input type="search" data-search-list="cloud-students" placeholder="ابحث باسم الطالب أو مرحلته" aria-label="البحث في الطلاب السحابيين"></label>
      <label class="field"><span>تصفية حسب حالة الحساب</span><select data-cloud-student-filter><option value="all">جميع الطلاب</option><option value="active">نشط</option><option value="inactive">معطّل</option></select></label>
      <div id="cloud-student-list" class="student-list"><span class="help-text">جار تحميل الطلاب السحابيين…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>الكتب</h2><p>أنشئ كتابًا وحدد غلافه والمرحلة والمستوى وعدد الوحدات.</p></div></div>
      <form id="cloud-book-form" class="form-grid">
        <div class="field"><label for="cloud-book-name">اسم الكتاب</label><input id="cloud-book-name" name="name" maxlength="120" required></div>
        <div class="field"><label for="cloud-book-status">الحالة</label><select id="cloud-book-status" name="status"><option value="published">منشور</option><option value="draft">مسودة</option><option value="archived">مؤرشف</option></select></div>
        <div class="field"><label for="cloud-book-subject">المادة الدراسية</label><input id="cloud-book-subject" name="subject" maxlength="100" value="اللغة الإنجليزية"></div>
        <div class="field"><label for="cloud-book-cover">غلاف الكتاب</label><select id="cloud-book-cover" name="coverPath">${Array.from({length:25}, (_, i) => `<option value="assets/book cover/book (${i + 1}).jpg">غلاف ${i + 1}</option>`).join("")}</select></div>
        <div class="field"><label for="cloud-book-unit-count">عدد الوحدات</label><input id="cloud-book-unit-count" name="unitCount" type="number" min="0" max="100" value="0"></div>
        <div class="field"><label for="cloud-book-stage">المرحلة</label><select id="cloud-book-stage" name="stage"><option value="">جميع المراحل</option><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
        <div class="field"><label for="cloud-book-level">المستوى</label><select id="cloud-book-level" name="level"><option value="">جميع المستويات</option><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
        <div class="field"><label for="cloud-book-order">الترتيب</label><input id="cloud-book-order" name="sortOrder" type="number" min="0" max="10000" value="0"></div>
        <div class="field full"><label for="cloud-book-description">الوصف</label><textarea id="cloud-book-description" name="description" maxlength="2000"></textarea></div>
        <div class="field"><button class="button" type="submit">إنشاء كتاب</button></div>
      </form>
      <div id="cloud-book-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الكتب…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>الوحدات والدورات</h2><p>أنشئ وحدات تعليمية لتنظيم الدروس.</p></div></div>
      <form id="cloud-course-form" class="form-grid">
        <div class="field"><label for="cloud-course-name">اسم الوحدة</label><input id="cloud-course-name" name="name" maxlength="120" required></div>
        <div class="field"><label for="cloud-course-book">الكتاب</label><select id="cloud-course-book" name="bookId"><option value="">دون كتاب</option></select></div>
        <div class="field"><label for="cloud-course-status">الحالة</label><select id="cloud-course-status" name="status"><option value="published">منشورة</option><option value="draft">مسودة</option><option value="archived">مؤرشفة</option></select></div>
        <div class="field"><label for="cloud-course-order">ترتيب الوحدة</label><input id="cloud-course-order" name="sortOrder" type="number" min="0" max="10000" value="0"></div>
        <div class="field"><label for="cloud-course-number">رقم الوحدة</label><input id="cloud-course-number" name="unitNumber" type="number" min="0" max="10000" value="1"></div>
        <div class="field"><label for="cloud-course-stage">المرحلة</label><select id="cloud-course-stage" name="stage"><option value="">جميع المراحل</option><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
        <div class="field"><label for="cloud-course-level">المستوى</label><select id="cloud-course-level" name="level"><option value="">جميع المستويات</option><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
        <div class="field"><label for="cloud-course-cover">غلاف الوحدة</label><select id="cloud-course-cover" name="coverPath"><option value="">بدون غلاف</option>${Array.from({length:25}, (_, i) => `<option value="assets/book cover/book (${i + 1}).jpg">غلاف ${i + 1}</option>`).join("")}</select></div>
        <div class="field full"><label for="cloud-course-description">الوصف</label><textarea id="cloud-course-description" name="description" maxlength="2000"></textarea></div>
        <div class="field full"><label for="cloud-course-objectives">أهداف الوحدة</label><textarea id="cloud-course-objectives" name="objectives" maxlength="4000"></textarea></div>
        <div class="field"><button class="button" type="submit">إنشاء وحدة</button></div>
      </form>
      <div id="cloud-course-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الوحدات…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>دروس سحابية</h2><p>أنشئ درسًا منشورًا أو مسودة واربطه بفصول محددة.</p></div></div>
      <form id="cloud-lesson-form" class="form-grid">
        <div class="field"><label for="cloud-lesson-name">اسم الدرس</label><input id="cloud-lesson-name" name="name" required maxlength="120"></div>
        <div class="field"><label for="cloud-lesson-course">الوحدة</label><select id="cloud-lesson-course" name="courseId"><option value="">دون وحدة</option></select></div>
        <div class="field"><label for="cloud-lesson-status">حالة الدرس</label><select id="cloud-lesson-status" name="status"><option value="draft">مسودة</option><option value="published">منشور</option><option value="scheduled">مجدول</option></select></div>
        <div class="field"><label for="cloud-lesson-publish">موعد النشر</label><input id="cloud-lesson-publish" name="publishAt" type="datetime-local"></div>
        <div class="field"><label for="cloud-lesson-order">ترتيب الدرس</label><input id="cloud-lesson-order" name="sortOrder" type="number" min="0" max="10000" value="0"></div>
        <div class="field"><label for="cloud-lesson-number">رقم الدرس</label><input id="cloud-lesson-number" name="lessonNumber" type="number" min="0" max="10000" value="1"></div>
        <div class="field"><label for="cloud-lesson-duration">المدة التقديرية بالدقائق</label><input id="cloud-lesson-duration" name="durationMinutes" type="number" min="0" max="1440" value="45"></div>
        <div class="field"><label for="cloud-lesson-difficulty">مستوى الصعوبة</label><select id="cloud-lesson-difficulty" name="difficulty"><option value="beginner">مبتدئ</option><option value="medium" selected>متوسط</option><option value="advanced">متقدم</option></select></div>
        <div class="field"><label for="cloud-lesson-available">تاريخ الإتاحة</label><input id="cloud-lesson-available" name="availableAt" type="datetime-local"></div>
        <div class="field"><label for="cloud-lesson-stage">المرحلة</label><select id="cloud-lesson-stage" name="stage"><option value="">جميع المراحل</option><option>المرحلة الابتدائية</option><option>المرحلة المتوسطة</option><option>المرحلة الثانوية</option></select></div>
        <div class="field"><label for="cloud-lesson-level">المستوى</label><select id="cloud-lesson-level" name="level"><option value="">جميع المستويات</option><option>المستوى الأول</option><option>المستوى الثاني</option><option>المستوى الثالث</option><option>المستوى الرابع</option></select></div>
        <div class="field"><label for="cloud-lesson-cover">غلاف الدرس</label><select id="cloud-lesson-cover" name="coverPath"><option value="">بدون غلاف</option>${Array.from({length:25}, (_, i) => `<option value="assets/book cover/book (${i + 1}).jpg">غلاف ${i + 1}</option>`).join("")}</select></div>
        <div class="field full"><label for="cloud-lesson-description">الوصف</label><textarea id="cloud-lesson-description" name="description" maxlength="2000"></textarea></div>
        <div class="field full"><label for="cloud-lesson-objectives">أهداف التعلم</label><textarea id="cloud-lesson-objectives" name="objectives" maxlength="4000"></textarea></div>
        <div class="field full"><label for="cloud-lesson-prerequisites">المتطلبات السابقة</label><textarea id="cloud-lesson-prerequisites" name="prerequisites" maxlength="2000"></textarea></div>
        <div class="field full"><label for="cloud-lesson-summary">ملخص الدرس</label><textarea id="cloud-lesson-summary" name="summaryText" maxlength="5000"></textarea></div>
        <div class="field"><label for="cloud-lesson-reference-name">مرجع الدرس</label><input id="cloud-lesson-reference-name" name="referenceName" maxlength="200"></div>
        <div class="field"><label for="cloud-lesson-reference-url">رابط المرجع</label><input id="cloud-lesson-reference-url" name="referenceUrl" type="url" maxlength="1000"></div>
        <div class="field full"><label for="cloud-lesson-content">محتوى الدرس (HTML)</label><input type="file" accept=".html,.htm,text/html" data-cloud-html-import><textarea id="cloud-lesson-content" name="content" maxlength="50000" placeholder="<h2>عنوان الدرس</h2><p>المحتوى التعليمي...</p>"></textarea><small>يمكن تقسيم المحتوى إلى صفحات بإضافة &lt;!-- lesson-page-break --&gt; بين الأجزاء. استيراد ملف HTML حتى 1 ميغابايت.</small></div>
        <div class="field full"><label for="cloud-lesson-vocabulary">كلمات إنجليزية وترجمتها</label><textarea id="cloud-lesson-vocabulary" name="vocabulary" maxlength="20000" placeholder="apple | تفاحة&#10;learn | يتعلم"></textarea><small>أدخل كلمة وترجمتها في كل سطر، وافصل بينهما بعلامة |. يتيح الدرس النطق الآلي للكلمات.</small></div>
        <div class="field full"><label for="cloud-lesson-flashcards">بطاقات تعليمية</label><textarea id="cloud-lesson-flashcards" name="flashcards" maxlength="20000" placeholder="What is your name? | ما اسمك؟&#10;Good morning | صباح الخير"></textarea><small>أدخل واجهة البطاقة وخلفيتها في كل سطر، وافصل بينهما بعلامة |.</small></div>
        <div class="field full"><label for="cloud-lesson-links">روابط تعليمية وفيديو</label><textarea id="cloud-lesson-links" name="externalResources" maxlength="20000" placeholder="link | قاموس الصور | https://example.com&#10;video | شرح الدرس | https://youtu.be/VIDEO_ID"></textarea><small>سطر لكل مورد: link أو video | الاسم | رابط HTTP/HTTPS. يمكن إرفاق الصور والصوت وPDF من مكتبة الوسائط أدناه.</small></div>
        <div class="field"><label for="cloud-lesson-classes">الفصول المستهدفة</label><select id="cloud-lesson-classes" name="classIds" multiple size="4"><option disabled>جار تحميل الفصول…</option></select></div>
        <div class="field"><label for="cloud-lesson-media">وسائط مرفقة</label><select id="cloud-lesson-media" name="mediaIds" multiple size="4"><option disabled>ارفع ملفات إلى مكتبة الوسائط أولًا</option></select></div>
        <div class="field"><button class="button" type="submit">إنشاء الدرس السحابي</button></div>
      </form>
      <div id="cloud-lesson-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الدروس…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>مكتبة الوسائط السحابية</h2><p>ارفع الصور والصوت وملفات PDF إلى تخزين المنصة.</p></div></div>
      <form id="cloud-media-form" class="form-grid">
        <div class="field"><label for="cloud-media-file">الملف</label><input id="cloud-media-file" name="file" type="file" accept="image/jpeg,image/png,image/gif,image/webp,audio/mpeg,audio/wav,audio/ogg,video/mp4,video/webm,application/pdf,text/plain,.doc,.docx" required><small>بحد أقصى 10 ميغابايت لكل ملف.</small></div>
        <div class="field"><label for="cloud-media-alt">وصف / نص بديل</label><input id="cloud-media-alt" name="alt" maxlength="500"></div>
        <div class="field"><label for="cloud-media-visibility">سياسة الوصول</label><select id="cloud-media-visibility" name="visibility"><option value="private">خاص — عبر إذن المعلم والطالب فقط</option><option value="public">للنشر داخل درس منشور</option></select></div>
        <div class="field"><button class="button" type="submit">رفع إلى السحابة</button></div>
      </form>
      <div id="cloud-media-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الوسائط…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header"><div><h2>اختبارات وأنشطة سحابية</h2><p>أدر الاختبارات والاستطلاعات من الإعدادات. إنشاء الواجبات وتعديلها متاحان من صفحة الواجبات.</p></div></div>
      <form id="cloud-activity-form" class="form-grid">
        <div class="field"><label for="cloud-activity-name">اسم النشاط</label><input id="cloud-activity-name" name="name" required maxlength="120"></div>
        <div class="field"><label for="cloud-activity-kind">النوع</label><select id="cloud-activity-kind" name="kind"><option value="exam">اختبار</option><option value="poll">استطلاع</option><option value="survey">استبيان</option></select></div>
        <div class="field"><label for="cloud-activity-status">النشر</label><select id="cloud-activity-status" name="status"><option value="draft">مسودة</option><option value="published">منشور</option><option value="scheduled">مجدول</option></select></div>
        <div class="field"><label for="cloud-activity-start">موعد البدء</label><input id="cloud-activity-start" name="startsAt" type="datetime-local"></div>
        <div class="field"><label for="cloud-activity-due">موعد التسليم / الإغلاق</label><input id="cloud-activity-due" name="dueAt" type="datetime-local"></div>
        <div class="field"><label for="cloud-activity-attempts">عدد المحاولات</label><input id="cloud-activity-attempts" name="maxAttempts" type="number" min="1" max="20" value="1" required></div>
        <div class="field"><label for="cloud-activity-points">الدرجة القصوى</label><input id="cloud-activity-points" name="totalPoints" type="number" min="1" max="10000" value="100" required></div>
        <div class="field"><label for="cloud-activity-lesson">الدرس المرتبط</label><select id="cloud-activity-lesson" name="lessonId"><option value="">دون درس</option></select></div>
        <div class="field"><label><input name="showGrades" type="checkbox"> إظهار الدرجات للطلاب بعد التصحيح</label></div>
        <div class="field"><label for="cloud-activity-classes">الفصول المستهدفة</label><select id="cloud-activity-classes" name="classIds" multiple size="4"><option disabled>جار تحميل الفصول…</option></select></div>
        <div class="field"><label for="cloud-activity-students">الطلاب المستهدفون (اختياري)</label><select id="cloud-activity-students" name="studentIds" multiple size="4"><option disabled>جار تحميل الطلاب…</option></select><small>اترك الاختيار فارغًا لإتاحة النشاط لجميع طلاب الفصول المحددة.</small></div>
        <div class="field full"><label for="cloud-activity-description">التعليمات</label><textarea id="cloud-activity-description" name="description" maxlength="5000"></textarea></div>
        <div class="field"><label><input name="showAnswers" type="checkbox"> إظهار الإجابات الصحيحة للطلاب بعد التصحيح</label></div>
        <div class="field"><label><input name="requireApproval" type="checkbox" checked> اعتماد النتيجة نهائيًا من المعلم قبل ظهورها للطالب</label></div>
        <div class="field"><label><input name="allowResubmission" type="checkbox" checked> السماح بإعادة التسليم حسب عدد المحاولات</label></div>
        <div class="field"><button class="button" type="submit">إنشاء النشاط</button></div>
      </form>
      <div id="cloud-activity-list" class="student-list" style="margin-top:12px"><span class="help-text">جار تحميل الأنشطة…</span></div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header">
        <div><h2>النسخ والترحيل السحابي</h2><p>صدّر نسخة المتصفح الأصلية قبل النقل، ثم انسخها إلى قاعدة البيانات السحابية.</p></div>
        <div class="card-actions">
          <button class="button small secondary" data-action="export-local-backup">تنزيل نسخة احتياطية JSON</button>
          <button class="button small" data-action="sync-local-cloud">ترحيل إلى Cloudflare</button>
        </div>
      </div>
      <p class="help-text">ينقل الترحيل الدروس وصفحاتها والواجبات والاختبارات وأسئلتها من هذا الجهاز إلى السحابة دون حذف النسخة المحلية. بعد اكتماله، وزّع ملف رموز الدخول المُنزّل على الطلاب ليستخدموا حساباتهم السحابية.</p>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="panel-header">
        <div><h2>إدارة الطلاب والطالبات</h2><p>أضف سجلًا محليًا للطالب، وعدّل بياناته أو احذفه.</p></div>
        <button class="button" data-action="new-student">＋ إضافة طالب/ة</button>
      </div>
      <p class="help-text">هذه السجلات ليست حسابات دخول، وتُحفظ محليًا في هذا المتصفح فقط.</p>
      <div class="report-table-wrap student-records-wrap"><table class="report-table student-records-table">
        <thead><tr><th scope="col">اسم الطالب/ة</th><th scope="col">المرحلة</th><th scope="col">المستوى</th><th scope="col">الإجراءات</th></tr></thead>
        <tbody>${students || `<tr><td class="report-empty-row" colspan="4">لا يوجد طلاب بعد. أضف أول طالب/ة لبدء التقارير.</td></tr>`}</tbody>
      </table></div>
    </section>
    <section class="settings-workspace">
      <header class="settings-header">
        <div><span class="eyebrow">إعدادات المنصة</span><h2>لوحة تحكم المعلم${area === "assignments" ? " — Assignments Configuration" : ""}</h2><p>تُحفظ الإعدادات تلقائيًا على هذا الجهاز.</p></div>
        <span class="settings-save-state"><span></span> حفظ تلقائي</span>
      </header>
      <div class="settings-tabs" role="tablist" aria-label="أقسام الإعدادات">${areaTabs}</div>
      <div class="settings-layout">
        <nav class="settings-nav" aria-label="تصنيفات الإعدادات">${categoryNav}</nav>
        <section class="settings-main">
          <div class="settings-section-heading"><div><span class="eyebrow">${escapeHTML(areaTitle)}</span><h3>${escapeHTML(group.title)}</h3></div><span class="settings-count">${group.items.length} إعدادات</span></div>
          <div class="settings-controls">${controls}</div>
          ${questionBuilder}
          ${area === "ai" ? `<div class="integration-notice"><strong>الخصوصية والتكامل</strong><p>إعدادات السماح هنا تحفظ اختياراتك فقط. لم يتم ربط مزود ذكاء اصطناعي، ولا تُرسل بيانات الدروس أو الطلاب إلى خدمة خارجية.</p></div>` : ""}
        </section>
      </div>
    </section>`;
}

function renderSetting(item, area) {
  const value = state.settings[item.key] ?? item.value;
  const disabled = area === "ai" && item.key !== "ai.enabled" && !state.settings["ai.enabled"];
  const hint = item.hint ? `<small>${escapeHTML(item.hint)}</small>` : "";
  let control;
  if (item.type === "toggle") {
    control = `<label class="setting-switch"><input type="checkbox" data-setting-key="${item.key}" ${value ? "checked" : ""} ${disabled ? "disabled" : ""}><span class="switch-track"></span></label>`;
  } else if (item.type === "select") {
    control = `<select class="setting-input" data-setting-key="${item.key}" ${disabled ? "disabled" : ""}>${item.options.map(([option, label]) => `<option value="${escapeHTML(option)}" ${value === option ? "selected" : ""}>${escapeHTML(label)}</option>`).join("")}</select>`;
  } else {
    control = `<input class="setting-input" data-setting-key="${item.key}" type="${item.type}" value="${escapeHTML(value)}" ${item.type === "number" ? `min="${item.min}" max="${item.max}" step="1"` : ""} ${disabled ? "disabled" : ""}>`;
  }
  return `<article class="setting-row"><div class="setting-copy"><strong>${escapeHTML(item.label)}</strong>${hint}</div>${control}</article>`;
}

function renderQuestionBuilder() {
  const questions = state.questions || [];
  const cards = questions.map((question, index) => `
    <article class="question-card">
      <span class="question-index">${index + 1}</span>
      <div class="question-copy"><strong>${escapeHTML(question.prompt || "سؤال دون عنوان")}</strong><span>${escapeHTML(question.type)} · ${escapeHTML(question.code || "دون رمز")} · ${escapeHTML(question.category || "غير مصنف")}</span></div>
      <div class="question-actions">
        <button class="icon-button" data-action="move-question-up" data-id="${question.id}" aria-label="تحريك للأعلى" ${index === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-button" data-action="move-question-down" data-id="${question.id}" aria-label="تحريك للأسفل" ${index === questions.length - 1 ? "disabled" : ""}>↓</button>
        <button class="button small secondary" data-action="edit-question" data-id="${question.id}">تعديل</button>
        <button class="button small ghost" data-action="duplicate-question" data-id="${question.id}">نسخ</button>
        <button class="button small danger" data-action="delete-question" data-id="${question.id}">حذف</button>
      </div>
    </article>`).join("");
  return `<section class="question-builder">
    <div class="panel-header"><div><h3>بنك الأسئلة</h3><p>أضف الأسئلة ورتبها وحرر الإجابات ومراجعها.</p></div>
      <div class="card-actions"><button class="button small secondary" data-page="questionBank">فتح صفحة البنك</button><button class="button small secondary" data-action="import-questions">استيراد</button><button class="button small secondary" data-action="export-questions">تصدير</button><button class="button small" data-action="new-question">＋ سؤال جديد</button></div>
    </div>
    <input id="question-import" type="file" accept=".json,application/json" hidden>
    <div class="question-list">${cards || `<div class="empty-state">لا توجد أسئلة في البنك. أضف سؤالًا جديدًا للبدء.</div>`}</div>
  </section>`;
}

function editQuestionModal(question = null) {
  const isEditing = Boolean(question);
  const data = question || { prompt: "", type: QUESTION_BANK_TYPES[0], answers: ["", ""], correct: "", alternatives: "", explanation: "", category: "", lessonId: "", contentRef: "" };
  openModal(isEditing ? "تعديل السؤال" : "إضافة سؤال إلى بنك الأسئلة", `<form><div class="form-grid">
    <div class="field full"><label>نص السؤال</label><textarea name="prompt" required maxlength="1000">${escapeHTML(data.prompt)}</textarea></div>
    <div class="field"><label>نوع السؤال</label><select name="type">${QUESTION_BANK_TYPES.map((type) => `<option ${type === data.type ? "selected" : ""}>${type}</option>`).join("")}</select></div>
    <div class="field"><label>تصنيف السؤال</label><input name="category" maxlength="80" value="${escapeHTML(data.category || "")}" placeholder="قواعد، مفردات..."></div>
    <div class="field full"><label>ربط السؤال بدرس</label><select name="lessonId"><option value="">دون ربط</option>${state.lessons.map((lesson) => `<option value="${escapeHTML(lesson.id)}" ${lesson.id === data.lessonId ? "selected" : ""}>${escapeHTML(lesson.name)}</option>`).join("")}</select></div>
    <div class="field full"><label>المحتوى المرتبط (اختياري)</label><input name="contentRef" maxlength="120" value="${escapeHTML(data.contentRef || "")}" placeholder="مثال: الفصل الأول، صفحة 3، الجملة الاسمية"></div>
    <div class="field full"><label>خيارات الإجابة أو أزواج المزاوجة (كل عنصر في سطر)</label><textarea name="answers" placeholder="${data.type === "مزاوجة" ? "مصطلح = تعريف" : "إجابة أولى&#10;إجابة ثانية"}">${escapeHTML((data.answers || []).join("\n"))}</textarea><small class="help-text">لسؤال المزاوجة، اكتب كل زوج بصيغة: الطرف الأول = الطرف الثاني.</small></div>
    <div class="field"><label>الإجابة الصحيحة / النموذجية</label><input name="correct" maxlength="500" value="${escapeHTML(data.correct || "")}"><small class="help-text">تُستخدم للتحقق من الاختيار أو مقارنة الإجابة المكتوبة.</small></div>
    <div class="field"><label>إجابات كتابية بديلة (كل إجابة في سطر)</label><textarea name="alternatives" maxlength="2000">${escapeHTML(data.alternatives || "")}</textarea></div>
    <div class="field full"><label>شرح الإجابة</label><textarea name="explanation" maxlength="2000">${escapeHTML(data.explanation || "")}</textarea></div>
    </div><div class="form-actions"><button class="button" type="submit">${isEditing ? "حفظ السؤال" : "إضافة السؤال"}</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div></form>`, (formData) => {
    const answers = formData.get("answers").split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    const correct = formData.get("correct").trim();
    const type = formData.get("type");
    if (!QUESTION_BANK_TYPES.includes(type)) {
      notify("اختر نوع سؤال صالحًا.");
      return;
    }
    if (["اختيار من متعدد", "صح أو خطأ"].includes(type) && answers.length < 2) {
      notify("أضف خيارين على الأقل لسؤال الاختيار.");
      return;
    }
    if (type === "مزاوجة" && (answers.length < 2 || answers.some((answer) => matchingQuestionPairs({ answers: [answer] }).length !== 1))) {
      notify("أضف زوجين صحيحين على الأقل بصيغة: الطرف الأول = الطرف الثاني.");
      return;
    }
    if (type === "كتابة جواب" && !correct && !formData.get("alternatives").trim()) {
      notify("أضف إجابة نموذجية أو إجابة بديلة حتى يمكن التحقق من الإجابة.");
      return;
    }
    if (["اختيار من متعدد", "صح أو خطأ"].includes(type) && correct && !answers.includes(correct)) {
      notify("تأكد أن الإجابة الصحيحة موجودة ضمن الإجابات أو الإجابات البديلة.");
      return;
    }
    if (["اختيار من متعدد", "صح أو خطأ"].includes(type) && !correct) {
      notify("حدد الإجابة الصحيحة حتى يتمكن الطالب من التحقق من إجابته.");
      return;
    }
    const result = {
      ...question,
      id: question?.id || `question-${Date.now()}`,
      code: question?.code || createQuestionCode(),
      prompt: formData.get("prompt").trim(),
      type, answers, correct, alternatives: formData.get("alternatives").trim(),
      explanation: formData.get("explanation").trim(),
      category: formData.get("category").trim(),
      lessonId: formData.get("lessonId"),
      contentRef: formData.get("contentRef").trim(),
    };
    const previous = [...state.questions];
    if (isEditing) state.questions = state.questions.map((item) => item.id === question.id ? result : item);
    else state.questions.push(result);
    if (!save()) {
      state.questions = previous;
      return;
    }
    closeModal(); render(); notify(isEditing ? "تم تحديث السؤال." : `تمت إضافة السؤال بالرمز ${result.code}.`);
  });
}

function exportQuestions() {
  const file = new Blob([JSON.stringify(state.questions || [], null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "itqan-question-bank.json";
  link.click();
  URL.revokeObjectURL(url);
}

function importQuestions(file) {
  if (!file) return;
  if (file.size > 1_000_000) {
    notify("حجم ملف بنك الأسئلة يتجاوز الحد المسموح (1 ميغابايت).");
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => notify("تعذر قراءة ملف الأسئلة.");
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!Array.isArray(parsed) || parsed.length > 500 || parsed.some((item) =>
        !item || typeof item.prompt !== "string" || typeof item.type !== "string" || !Array.isArray(item.answers)
        || item.answers.length > 100 || !item.answers.every((answer) => typeof answer === "string")
      )) throw new Error("صيغة بنك الأسئلة غير صحيحة.");
      const importedCodes = new Set((state.questions || []).map((question) => String(question?.code || "").toUpperCase()));
      const imported = parsed.map((item, index) => {
        const requestedCode = String(item.code || "").trim().toUpperCase();
        const code = /^Q-[A-Z0-9-]{6,24}$/.test(requestedCode) && !importedCodes.has(requestedCode)
          ? requestedCode
          : createQuestionCode([...importedCodes]);
        importedCodes.add(code);
        return {
          id: `question-import-${Date.now()}-${index}`,
          code,
          prompt: item.prompt.slice(0, 1000),
          type: QUESTION_BANK_TYPES.includes(item.type) ? item.type : "كتابة جواب",
          answers: item.answers.map((answer) => answer.slice(0, 500)),
          correct: typeof item.correct === "string" ? item.correct.slice(0, 500) : "",
          alternatives: typeof item.alternatives === "string" ? item.alternatives.slice(0, 2000) : "",
          explanation: typeof item.explanation === "string" ? item.explanation.slice(0, 2000) : "",
          category: typeof item.category === "string" ? item.category.slice(0, 80) : "",
          lessonId: typeof item.lessonId === "string" ? item.lessonId : "",
          contentRef: typeof item.contentRef === "string" ? item.contentRef.slice(0, 120) : "",
        };
      });
      const previous = [...(state.questions || [])];
      state.questions = [...(state.questions || []), ...imported];
      if (!save()) {
        state.questions = previous;
        return;
      }
      render(); notify(`تم استيراد ${imported.length} سؤالًا.`);
    } catch (error) {
      console.error("تعذر استيراد بنك الأسئلة:", error);
      notify(error instanceof SyntaxError ? "ملف الأسئلة ليس JSON صالحًا." : error.message || "تعذر استيراد الأسئلة.");
    }
  };
  reader.readAsText(file);
}

