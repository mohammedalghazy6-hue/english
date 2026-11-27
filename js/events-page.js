const EVENTS_STORAGE_KEY = "itqan-events-v1";
const EVENT_DEFINITIONS = [
  {
    id: "blue-red-teams",
    file: "blue-red-teams.html",
    title: "الفريق الأزرق ضد الفريق الأحمر",
    description: "منافسة جماعية بين الفريقين في جولات من التحديات والأسئلة.",
    details: "انضم إلى فريقك، وتعاون مع زملائك للإجابة عن التحديات وجمع النقاط.",
    icon: "🔵",
  },
  {
    id: "stars-contest",
    file: "who-wins-stars.html",
    title: "مسابقة من سيربح النجوم",
    description: "مسابقة أسئلة وتحديات لاكتساب النجوم والتقدم نحو الفوز.",
    details: "استعد للإجابة عن الأسئلة واجمع النجوم في جولات المسابقة.",
    icon: "⭐",
  },
  {
    id: "fastest-answer",
    file: "fastest-answer.html",
    title: "أسرع جواب",
    description: "تحدٍ سريع لقياس سرعة التفكير ودقة الإجابة.",
    details: "اقرأ السؤال جيدًا، ثم قدّم إجابتك بأسرع وقت ممكن.",
    icon: "⚡",
  },
  {
    id: "art-showcase",
    file: "art-showcase.html",
    title: "عرض عمل فني",
    description: "مساحة لعرض الأعمال الفنية ومشاركة الإبداع.",
    details: "اعرض عملك الفني وشارك فكرته مع زملائك.",
    icon: "🎨",
  },
  {
    id: "problem-solving",
    file: "problem-solving.html",
    title: "طرح مسألة",
    description: "اطرح مسألة أو تحديًا فكريًا ودع المشاركين يبحثون عن الحل.",
    details: "تأمل المسألة، وناقش الأفكار، ثم شارك الحل مع المجموعة.",
    icon: "🧩",
  },
];

function escapeEventHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function getEventSettings() {
  let saved = {};
  try {
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) saved = parsed;
  } catch (error) {
    console.error("تعذر قراءة إعدادات الفعاليات:", error);
  }
  return EVENT_DEFINITIONS.map((event) => {
    const value = saved[event.id];
    return {
      ...event,
      title: typeof value?.title === "string" && value.title.trim() ? value.title.trim().slice(0, 100) : event.title,
      description: typeof value?.description === "string" ? value.description.trim().slice(0, 500) : event.description,
      active: typeof value?.active === "boolean" ? value.active : true,
    };
  });
}

function saveEventSettings(events) {
  const saved = Object.fromEntries(events.map((event) => [event.id, {
    title: event.title,
    description: event.description,
    active: event.active,
  }]));
  try {
    localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(saved));
    return true;
  } catch (error) {
    console.error("تعذر حفظ إعدادات الفعاليات:", error);
    if (typeof notify === "function") notify("تعذر حفظ إعدادات الفعاليات على هذا الجهاز.");
    return false;
  }
}

function renderEventsPage() {
  const teacher = state.role === "teacher";
  const events = getEventSettings();
  const visibleEvents = teacher ? events : events.filter((event) => event.active);
  return `${pageHeading("الفعاليات", "شارك في الفعاليات التعليمية والأنشطة الجماعية.")}
    ${teacher ? `<div class="integration-notice"><strong>إدارة الفعاليات</strong><p>يمكنك تفعيل الفعالية أو إلغاؤها وتعديل اسمها ووصفها. التغييرات محفوظة على هذا الجهاز.</p></div>` : ""}
    ${visibleEvents.length ? `<div class="event-grid">${visibleEvents.map((event) => `
      <article class="event-card ${event.active ? "" : "event-card-inactive"}">
        <div class="event-card-heading"><span class="event-icon" aria-hidden="true">${event.icon}</span><span class="badge ${event.active ? "event-badge-active" : "event-badge-inactive"}">${event.active ? "فعالية مفعّلة" : "ملغاة عن الطلاب"}</span></div>
        <h2>${escapeEventHtml(event.title)}</h2>
        <p>${escapeEventHtml(event.description)}</p>
        <div class="event-card-actions">
          ${event.active || teacher ? `<a class="button small" href="events/${encodeURIComponent(event.file)}">فتح الفعالية</a>` : ""}
          ${teacher ? `<button class="button small secondary" data-event-action="toggle" data-event-id="${event.id}">${event.active ? "إلغاء الفعالية" : "تفعيل الفعالية"}</button>` : ""}
        </div>
        ${teacher ? `<details class="event-edit"><summary>تعديل الفعالية</summary>
          <form data-event-edit-form data-event-id="${event.id}">
            <label class="field"><span>اسم الفعالية</span><input name="title" maxlength="100" required value="${escapeEventHtml(event.title)}"></label>
            <label class="field"><span>وصف الفعالية</span><textarea name="description" maxlength="500" rows="3">${escapeEventHtml(event.description)}</textarea></label>
            <button class="button small" type="submit">حفظ التعديلات</button>
          </form>
        </details>` : ""}
      </article>`).join("")}</div>` : `<div class="empty-state">لا توجد فعاليات مفعّلة حاليًا.</div>`}`;
}

function isEventTeacher() {
  try {
    const appState = JSON.parse(localStorage.getItem("itqan-learning-demo-v1") || "null");
    return appState?.authenticated === true && appState?.role === "teacher";
  } catch (error) {
    console.error("تعذر التحقق من دور المستخدم لصفحة الفعالية:", error);
    return false;
  }
}

function renderStandaloneEvent() {
  const eventId = document.body.dataset.eventPage;
  const definition = EVENT_DEFINITIONS.find((event) => event.id === eventId);
  const container = document.querySelector("[data-event-content]");
  if (!definition || !container) return;
  const event = getEventSettings().find((item) => item.id === eventId);
  const mayViewInactive = isEventTeacher();
  document.title = `${event.title} | منصة إتقان`;
  if (!event.active && !mayViewInactive) {
    container.innerHTML = `<section class="course-detail"><span class="eyebrow">الفعاليات</span><h1>الفعالية غير متاحة</h1><p>ألغى المعلم هذه الفعالية أو لم يفعّلها بعد.</p><a class="button" href="../index.html">العودة إلى المنصة</a></section>`;
    return;
  }
  container.innerHTML = `<section class="course-detail standalone-event">
    <span class="eyebrow">الفعاليات</span>
    <div class="event-card-heading"><span class="event-icon" aria-hidden="true">${definition.icon}</span><span class="badge ${event.active ? "event-badge-active" : "event-badge-inactive"}">${event.active ? "فعالية مفعّلة" : "معاينة المعلم"}</span></div>
    <h1>${escapeEventHtml(event.title)}</h1>
    <p>${escapeEventHtml(event.description)}</p>
    <div class="event-activity"><h2>عن الفعالية</h2><p>${escapeEventHtml(definition.details)}</p></div>
    <a class="button secondary" href="../index.html">العودة إلى المنصة</a>
  </section>`;
}

if (document.body.dataset.eventPage) renderStandaloneEvent();
