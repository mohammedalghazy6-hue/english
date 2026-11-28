function renderPage() {
  if (!window.itqanFirebaseAuthReady) {
    renderLogin();
    return;
  }
  if (!state.authenticated) {
    renderLogin();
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

function renderLogin() {
  $("#sidebar").hidden = true;
  $("#sidebar").classList.remove("open");
  $(".sidebar-scrim").classList.remove("open");
  $("#notification-panel").hidden = true;
  $(".main-column").style.width = "100%";
  $(".main-column").style.marginRight = "0";
  $("#page-title").textContent = "تسجيل الدخول";
  $("#top-name").textContent = "";
  const loginReady = window.itqanFirebaseAuthReady && Boolean(window.ItqanFirebase);
  $("#page-content").innerHTML = `
    <div style="max-width:520px;margin:6vh auto">
      <section class="panel" style="padding:28px">
        <div style="text-align:center;margin-bottom:20px"><img src="assets/شعار.png" alt="" style="width:60px"><h1 style="margin:8px 0;font-size:23px">مرحبًا بك في منصة إتقان</h1><p class="help-text">اختر طريقة الدخول المناسبة لحسابك.</p></div>
        <div class="role-switcher" style="margin:0 0 16px"><button class="role-option active" data-login-role="student" aria-pressed="true">طالب</button><button class="role-option" data-login-role="teacher" aria-pressed="false">معلم</button></div>
        <form id="login-form"><div id="login-fields"></div><div class="form-actions"><button class="button" type="submit" ${loginReady ? "" : "disabled"}>تسجيل الدخول</button></div>
          <p class="help-text" role="status" aria-live="polite">${escapeHTML(window.itqanFirebaseAuthError || (loginReady ? "" : "جارٍ تجهيز تسجيل الدخول أو استعادة الجلسة…"))}</p></form>
      </section>
    </div>`;
  renderLoginFields("student");
}

function renderLoginFields(role) {
  state.loginRole = role;
  $$("#page-content [data-login-role]").forEach((button) => {
    const active = button.dataset.loginRole === role;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const fields = $("#login-fields");
  if (!fields) return;
  fields.innerHTML = role === "teacher"
    ? `<div class="field"><label for="login-email">البريد الإلكتروني</label><input id="login-email" name="email" type="email" autocomplete="username" required></div><div class="field" style="margin-top:12px"><label for="login-password">كلمة المرور</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>`
    : `<div class="field"><label for="login-email">البريد الإلكتروني</label><input id="login-email" name="email" type="email" autocomplete="username" required></div><div class="field" style="margin-top:12px"><label for="login-password">كلمة المرور</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div><button class="text-link" type="button" data-action="send-student-password-reset" style="margin-top:10px">نسيت كلمة المرور؟ أرسل رابط الاستعادة إلى البريد</button><small class="help-text">لن يصل رابط الاستعادة إذا كان البريد اصطناعيًا.</small>`;
  const submit = $('#login-form button[type="submit"]');
  if (submit) submit.disabled = !window.itqanFirebaseAuthReady || !window.ItqanFirebase;
}

function renderNotifications() {
  const panel = $("#notification-panel");
  panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3>${state.notifications.some((item) => !item.read) ? `<button class="text-link" data-action="read-notifications">تحديد الكل كمقروء</button>` : ""}</div>
    ${state.notifications.length ? state.notifications.slice(0, 8).map((item) => `<div class="notification-item">${escapeHTML(item.text)}<span>${escapeHTML(item.time)}${item.read ? "" : " · جديد"}</span></div>`).join("") : `<div class="empty-notice">لا توجد إشعارات جديدة.</div>`}`;
  $("#notification-dot").hidden = !state.notifications.some((item) => !item.read);
}

