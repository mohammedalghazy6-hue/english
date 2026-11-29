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
  $("#menu-button").setAttribute("aria-expanded", "false");
  $("#notification-panel").hidden = true;
  $(".main-column").style.width = "100%";
  $(".main-column").style.marginRight = "0";
  $("#page-title").textContent = "اختيار المستخدم";
  $("#top-name").textContent = "";
  state.localAccessRole = role;
  const accessForm = role === "teacher"
    ? `<form id="teacher-cloud-form">
      <details style="margin-bottom:14px"><summary>إنشاء الحساب الأول للمعلم</summary>
        <div class="field"><label for="teacher-cloud-name">اسم المعلم</label><input id="teacher-cloud-name" name="name" maxlength="80" autocomplete="name"></div>
      </details>
      <div class="field"><label for="teacher-cloud-email">البريد الإلكتروني</label><input id="teacher-cloud-email" name="email" type="email" required autocomplete="username"></div>
      <div class="field"><label for="teacher-cloud-password">كلمة المرور</label><input id="teacher-cloud-password" name="password" type="password" minlength="12" required autocomplete="current-password"></div>
      <div class="form-actions"><button class="button" type="submit">تسجيل الدخول الآمن</button></div>
    </form>`
    : `<form id="student-cloud-form">
      <div class="field"><label for="student-cloud-name">اسم الطالب</label><input id="student-cloud-name" name="name" required maxlength="80" autocomplete="username"></div>
      <div class="field"><label for="student-cloud-code">رمز الدخول</label><input id="student-cloud-code" name="code" type="password" minlength="6" required autocomplete="current-password"></div>
      <div class="form-actions"><button class="button" type="submit">الدخول كطالب</button></div>
    </form>`;
  $("#page-content").innerHTML = `
    <div style="max-width:520px;margin:6vh auto">
      <section class="panel" style="padding:28px">
        <div style="text-align:center;margin-bottom:20px"><img src="assets/شعار.png" alt="" style="width:60px"><h1 style="margin:8px 0;font-size:23px">مرحبًا بك في منصة إتقان</h1><p class="help-text">سجّل الدخول للحفاظ على حسابك ومزامنة بياناتك.</p></div>
        <div class="role-switcher" style="margin:0 0 16px"><button class="role-option ${role === "teacher" ? "active" : ""}" data-local-role="teacher" aria-pressed="${role === "teacher"}">معلم</button><button class="role-option ${role === "student" ? "active" : ""}" data-local-role="student" aria-pressed="${role === "student"}">طالب</button></div>
        ${accessForm}
        <p class="help-text" role="status" aria-live="polite" style="margin-top:16px">يتم التحقق من الحساب على الخادم. البيانات الحالية على هذا الجهاز تجريبية إلى أن تُفعّل المزامنة السحابية.</p>
      </section>
    </div>`;
}

function renderNotifications() {
  const panel = $("#notification-panel");
  if (state.sessionActive) {
    panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3></div><div class="empty-notice">جارٍ تحميل الإشعارات…</div>`;
    $("#notification-dot").hidden = true;
    cloudflareNotifications()
      .then(({ notifications }) => {
        const items = Array.isArray(notifications) ? notifications : [];
        panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3>${items.some((item) => !item.read) ? `<button class="text-link" data-action="read-notifications">تحديد الكل كمقروء</button>` : ""}</div>
          ${items.length ? items.slice(0, 8).map((item) => `<div class="notification-item">${escapeHTML(item.text)}<span>${escapeHTML(item.created_at)}${item.read ? "" : " · جديد"}</span></div>`).join("") : `<div class="empty-notice">لا توجد إشعارات جديدة.</div>`}`;
        $("#notification-dot").hidden = !items.some((item) => !item.read);
      })
      .catch((error) => {
        panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3></div><div class="empty-notice">${escapeHTML(error.message || "تعذر تحميل الإشعارات.")}</div>`;
      });
    return;
  }
  panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3>${state.notifications.some((item) => !item.read) ? `<button class="text-link" data-action="read-notifications">تحديد الكل كمقروء</button>` : ""}</div>
    ${state.notifications.length ? state.notifications.slice(0, 8).map((item) => `<div class="notification-item">${escapeHTML(item.text)}<span>${escapeHTML(item.time)}${item.read ? "" : " · جديد"}</span></div>`).join("") : `<div class="empty-notice">لا توجد إشعارات جديدة.</div>`}`;
  $("#notification-dot").hidden = !state.notifications.some((item) => !item.read);
}

