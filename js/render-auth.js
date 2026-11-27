const SAVED_STUDENT_LOGINS_KEY = "itqan.saved-student-logins.v1";

function getSavedStudentLogins() {
  try {
    const saved = localStorage.getItem(SAVED_STUDENT_LOGINS_KEY);
    if (!saved) return [];
    const accounts = JSON.parse(saved);
    if (!Array.isArray(accounts)) return [];
    return accounts.filter((account) => account
      && typeof account.name === "string"
      && account.name.trim()
      && typeof account.code === "string"
      && /^\d{12}$/.test(account.code));
  } catch (error) {
    console.error("تعذر قراءة حسابات الطلاب المحفوظة:", error);
    return [];
  }
}

function writeSavedStudentLogins(accounts) {
  try {
    localStorage.setItem(SAVED_STUDENT_LOGINS_KEY, JSON.stringify(accounts));
    return true;
  } catch (error) {
    console.error("تعذر حفظ حساب الطالب على هذا الجهاز:", error);
    notify("تعذر حفظ الحساب. تحقق من السماح بالتخزين المحلي في المتصفح.");
    return false;
  }
}

function rememberStudentLogin(name, code) {
  const accounts = getSavedStudentLogins();
  const existingIndex = accounts.findIndex((account) => account.name === name && account.code === code);
  if (existingIndex >= 0) accounts.splice(existingIndex, 1);
  accounts.unshift({ name, code });
  if (writeSavedStudentLogins(accounts)) notify("تم حفظ حساب الطالب على هذا الجهاز.");
}

function renderSavedStudentLogins() {
  const list = $("#saved-student-account-list");
  if (!list) return;
  const accounts = getSavedStudentLogins();
  list.innerHTML = accounts.length
    ? `<div class="card-list">${accounts.map((account, index) => `<div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px"><strong>${escapeHTML(account.name)}</strong><div class="form-actions"><button class="button small" type="button" data-action="use-saved-student-account" data-account-index="${index}">تسجيل</button><button class="button small danger" type="button" data-action="delete-saved-student-account" data-account-index="${index}">حذف</button></div></div>`).join("")}</div>`
    : `<p class="help-text">لا توجد حسابات طلاب محفوظة على هذا الجهاز.</p>`;
}

function toggleSavedStudentAccounts() {
  const list = $("#saved-student-account-list");
  const button = $('[data-action="toggle-saved-student-accounts"]');
  if (!list || !button) return;
  list.hidden = !list.hidden;
  button.setAttribute("aria-expanded", String(!list.hidden));
  if (!list.hidden) renderSavedStudentLogins();
}

function useSavedStudentAccount(index, button) {
  const account = getSavedStudentLogins()[index];
  if (!account || !window.ItqanFirebase || !window.itqanFirebaseAuthReady) {
    notify("تعذر استخدام الحساب المحفوظ.");
    return;
  }
  button.disabled = true;
  window.ItqanFirebase.signInStudent(account.name, account.code)
    .catch((error) => notify(window.ItqanFirebase.getErrorMessage(error)))
    .finally(() => {
      if (button.isConnected) button.disabled = false;
    });
}

function deleteSavedStudentAccount(index) {
  const accounts = getSavedStudentLogins();
  const account = accounts[index];
  if (!account || !window.confirm(`حذف الحساب المحفوظ «${account.name}» من هذا الجهاز؟`)) return;
  accounts.splice(index, 1);
  if (writeSavedStudentLogins(accounts)) renderSavedStudentLogins();
}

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
  const loginReady = window.itqanFirebaseAuthReady && !window.itqanFirebaseAuthError;
  $("#page-content").innerHTML = `
    <div style="max-width:520px;margin:6vh auto">
      <section class="panel" style="padding:28px">
        <div style="text-align:center;margin-bottom:20px"><img src="assets/شعار.png" alt="" style="width:60px"><h1 style="margin:8px 0;font-size:23px">مرحبًا بك في منصة إتقان</h1><p class="help-text">اختر طريقة الدخول المناسبة لحسابك.</p></div>
        <div class="role-switcher" style="margin:0 0 16px"><button class="role-option active" data-login-role="student" aria-pressed="true">طالب</button><button class="role-option" data-login-role="teacher" aria-pressed="false">معلم</button></div>
        <form id="login-form"><div id="login-fields"></div><div class="form-actions"><button class="button" type="submit" ${loginReady ? "" : "disabled"}>تسجيل الدخول</button></div>
          <div id="saved-student-account-controls" style="margin-top:14px">
            <button class="button secondary" type="button" data-action="toggle-saved-student-accounts" aria-expanded="false">تسجيل بحساب سابق</button>
            <section id="saved-student-account-list" class="panel" aria-label="الحسابات المحفوظة" hidden style="margin-top:10px;padding:12px"></section>
          </div>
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
  const fieldsDisabled = !window.itqanFirebaseAuthReady || Boolean(window.itqanFirebaseAuthError);
  fields.innerHTML = role === "teacher"
    ? `<div class="field"><label for="login-email">البريد الإلكتروني</label><input id="login-email" name="email" type="email" autocomplete="username" required ${fieldsDisabled ? "disabled" : ""}></div><div class="field" style="margin-top:12px"><label for="login-password">كلمة المرور</label><input id="login-password" name="password" type="password" autocomplete="current-password" required ${fieldsDisabled ? "disabled" : ""}></div>`
    : `<div class="field"><label for="login-student-name">اسم الطالب</label><input id="login-student-name" name="name" type="text" autocomplete="name" maxlength="80" required ${fieldsDisabled ? "disabled" : ""}></div><div class="field" style="margin-top:12px"><label for="login-code">رمز الطالب (12 رقمًا)</label><input id="login-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{12}" minlength="12" maxlength="12" placeholder="أدخل الرمز الذي أعطاك المعلم" required ${fieldsDisabled ? "disabled" : ""}></div><label class="help-text" style="display:flex;align-items:center;gap:8px;margin-top:12px"><input id="remember-student-login" type="checkbox" ${fieldsDisabled ? "disabled" : ""}> حفظ الاسم والرمز على هذا الجهاز</label><p class="help-text" style="margin-top:6px">لا تحفظ الرمز على جهاز مشترك؛ يمكن حذف الحساب المحفوظ من قائمة الحسابات السابقة.</p>`;
}

function renderNotifications() {
  const panel = $("#notification-panel");
  panel.innerHTML = `<div class="panel-header"><h3>الإشعارات</h3>${state.notifications.some((item) => !item.read) ? `<button class="text-link" data-action="read-notifications">تحديد الكل كمقروء</button>` : ""}</div>
    ${state.notifications.length ? state.notifications.slice(0, 8).map((item) => `<div class="notification-item">${escapeHTML(item.text)}<span>${escapeHTML(item.time)}${item.read ? "" : " · جديد"}</span></div>`).join("") : `<div class="empty-notice">لا توجد إشعارات جديدة.</div>`}`;
  $("#notification-dot").hidden = !state.notifications.some((item) => !item.read);
}

