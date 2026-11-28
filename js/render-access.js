function renderPage() {
  if (!state.sessionActive) {
    renderLocalAccess();
    return;
  }
  if (activeLessonId) {
    const lesson = state.lessons.find((item) => item.id === activeLessonId);
    if (lesson) {
      $("#page-content").innerHTML = renderLessonPage(lesson);
      $("#page-content").focus({ preventScroll: true });
      return;
    }
    activeLessonId = "";
  }
  const renderers = {
    home: renderHome,
    lessons: renderLessons,
    homework: () => renderTasks("homework"),
    exams: () => renderTasks("exam"),
    questionBank: renderQuestionBankPage,
    library: renderLibrary,
    contact: renderContact,
    courses: renderCourses,
    events: renderEventsPage,
    reports: renderReports,
    profile: renderProfile,
    settings: renderSettings,
  };
  $("#page-content").innerHTML = (renderers[state.page] || renderers.home)();
  $("#page-content").focus({ preventScroll: true });
}

function renderLocalAccess(role = state.localAccessRole || "teacher") {
  $("#sidebar").hidden = true;
  $("#sidebar").classList.remove("open");
  $(".sidebar-scrim").classList.remove("open");
  $("#notification-panel").hidden = true;
  $(".main-column").style.width = "100%";
  $(".main-column").style.marginRight = "0";
  $("#page-title").textContent = "اختيار المستخدم";
  $("#top-name").textContent = "";
  state.localAccessRole = role;
  const studentOptions = state.students.map((student) => `
    <option value="${escapeHTML(student.id)}" ${student.id === state.currentStudentId ? "selected" : ""}>${escapeHTML(student.name)}</option>`).join("");
  const accessForm = role === "teacher"
    ? `<button class="button" type="button" data-action="enter-local-teacher">الدخول كمعلم</button>`
    : state.students.length
      ? `<form id="local-student-form"><div class="field"><label for="local-student-id">اختر اسم الطالب</label><select id="local-student-id" name="studentId" required>${studentOptions}</select></div><div class="form-actions"><button class="button" type="submit">الدخول كطالب</button></div></form>`
      : `<p class="help-text">لا توجد سجلات طلاب محلية. اختر وضع المعلم لإضافة سجل طالب.</p>`;
  $("#page-content").innerHTML = `
    <div style="max-width:520px;margin:6vh auto">
      <section class="panel" style="padding:28px">
        <div style="text-align:center;margin-bottom:20px"><img src="assets/شعار.png" alt="" style="width:60px"><h1 style="margin:8px 0;font-size:23px">مرحبًا بك في منصة إتقان</h1><p class="help-text">اختر طريقة العرض على هذا الجهاز.</p></div>
        <div class="role-switcher" style="margin:0 0 16px"><button class="role-option ${role === "teacher" ? "active" : ""}" data-local-role="teacher" aria-pressed="${role === "teacher"}">معلم</button><button class="role-option ${role === "student" ? "active" : ""}" data-local-role="student" aria-pressed="${role === "student"}">طالب</button></div>
        ${accessForm}
        <p class="help-text" role="status" aria-live="polite" style="margin-top:16px">لا يوجد تحقق من الهوية أو مزامنة سحابية. يمكن لأي شخص يستخدم هذا المتصفح اختيار أي دور، وتُحفظ البيانات على هذا الجهاز فقط.</p>
      </section>
    </div>`;
}

function renderNotifications() {
  const panel = $("#notification-panel");
  panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3>${state.notifications.some((item) => !item.read) ? `<button class="text-link" data-action="read-notifications">تحديد الكل كمقروء</button>` : ""}</div>
    ${state.notifications.length ? state.notifications.slice(0, 8).map((item) => `<div class="notification-item">${escapeHTML(item.text)}<span>${escapeHTML(item.time)}${item.read ? "" : " · جديد"}</span></div>`).join("") : `<div class="empty-notice">لا توجد إشعارات جديدة.</div>`}`;
  $("#notification-dot").hidden = !state.notifications.some((item) => !item.read);
}

