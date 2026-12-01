function splitLessonPages(html) {
  const pages = String(html || "").split(/<!--\s*lesson-page-break\s*-->/i).filter((page) => page.trim());
  return pages.length ? pages : ["<p>لا يوجد محتوى لهذا الدرس.</p>"];
}

function getReaderPageTitles(pages) {
  return [
    { index: 0, title: "غلاف الدرس" },
    ...pages.map((page, index) => ({ index: index + 1, title: page.title || `صفحة ${index + 2}` })),
  ];
}

function renderLessonCover(lesson, zoom = 100) {
  return `<article class="lesson-paper cover-page" style="zoom:${zoom / 100}">
    <div class="lesson-cover-brand"><img src="assets/شعار.png" alt=""><span>منصة إتقان</span></div>
    <div class="lesson-cover-title"><span>غلاف الدرس</span><h1>${escapeHTML(lesson.name)}</h1>${lesson.description ? `<p>${escapeHTML(lesson.description)}</p>` : ""}</div>
    <div class="lesson-cover-footer"><span>${formatDate(lesson.date)}</span><span>رحلتك نحو التميّز تبدأ بخطوة</span></div>
  </article>`;
}

function renderLessonPageMedia(page) {
  return page.media.map((item) => {
    if (item.type === "image" && isLessonImageDataUrl(item.src)) {
      return `<figure class="lesson-page-image"><img src="${escapeHTML(item.src)}" alt="${escapeHTML(item.alt)}" loading="lazy" decoding="async"></figure>`;
    }
    if (item.type === "pinterest" && /^\d{1,30}$/.test(item.pinId || "")) {
      return `<div class="lesson-page-pinterest"><a href="https://www.pinterest.com/pin/${encodeURIComponent(item.pinId)}/" data-pin-do="embedPin" data-pin-width="large" target="_blank" rel="noopener noreferrer">عرض محتوى Pinterest</a></div>`;
    }
    if (item.type === "pinterest-image") {
      const pinterestImage = pinterestMedia(item.url);
      if (pinterestImage?.type === "pinterest-image") {
        return `<figure class="lesson-page-image lesson-page-pinterest-image"><img src="${escapeHTML(pinterestImage.url)}" alt="صورة من Pinterest" loading="lazy"></figure>`;
      }
    }
    if (item.type === "pinterest-short") {
      const pinterestShort = pinterestMedia(item.url);
      if (pinterestShort?.type === "pinterest-short") {
        return `<div class="lesson-page-pinterest"><a href="${escapeHTML(pinterestShort.url)}" data-pin-do="embedPin" data-pin-width="large" target="_blank" rel="noopener noreferrer">عرض محتوى Pinterest</a></div>`;
      }
    }
    return "";
  }).join("");
}

let pinterestWidgetLoading = false;

function buildPinterestWidgets() {
  if (!document.querySelector(".lesson-page-pinterest [data-pin-do='embedPin']")) return;
  if (window.PinUtils?.build) {
    pinterestWidgetLoading = false;
    window.PinUtils.build();
    return;
  }
  if (pinterestWidgetLoading || document.querySelector("script[data-pinterest-widget-script]")) return;
  pinterestWidgetLoading = true;
  const script = document.createElement("script");
  script.src = "https://assets.pinterest.com/js/pinit.js";
  script.async = true;
  script.dataset.pinterestWidgetScript = "true";
  script.onerror = () => {
    pinterestWidgetLoading = false;
    script.remove();
    notify("تعذر تحميل محتوى Pinterest داخل الدرس. تحقق من اتصال الإنترنت.");
  };
  document.body.append(script);
}

function renderLessonPageFlashcards(page, lesson) {
  return renderInteractiveLessonFlashcards(page, lesson);
}

function youtubeIframeMarkup(videoId, title) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId || "")) return "";
  return `<iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="${escapeHTML(title || "فيديو YouTube")}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
}

function renderLessonYoutubePage(page, zoom) {
  const videoId = /^[A-Za-z0-9_-]{11}$/.test(page.videoId || "") ? page.videoId : "";
  const layout = normalizeLessonPageLayout(page.layout);
  return `<article class="lesson-paper content-page lesson-youtube-page" data-orientation="${layout.orientation}" style="zoom:${zoom / 100};--page-background:${layout.backgroundColor};--page-border:${layout.borderColor}">
    ${page.description ? `<p class="lesson-page-description">${escapeHTML(page.description)}</p>` : ""}
    ${page.title ? `<h1 class="reader-page-heading">${escapeHTML(page.title)}</h1>` : ""}
    ${videoId
      ? `<div class="lesson-youtube-frame">${youtubeIframeMarkup(videoId, page.title)}</div><a class="lesson-youtube-link" href="https://www.youtube.com/watch?v=${videoId}" target="_blank" rel="noopener noreferrer">فتح الفيديو على YouTube</a>`
      : `<div class="lesson-youtube-empty">${page.youtubeUrl ? "رابط YouTube غير صالح. عد إلى تحرير الصفحة وأدخل رابطًا صحيحًا." : "أدخل رابط فيديو YouTube في محرر الصفحة لعرضه هنا."}</div>`}
    ${page.layout?.footer ? `<footer class="lesson-page-custom-footer">${escapeHTML(page.layout.footer)}</footer>` : ""}
  </article>`;
}

function lessonAudioProgressKey(lessonId, pageId, recordingId) {
  const userId = state.currentStudentId || state.cloudUser?.id || "local";
  return `${state.role}:${userId}:${lessonId}:${pageId}:${recordingId}`;
}

function getLessonAudioProgress(lessonId, pageId, recordingId) {
  const key = lessonAudioProgressKey(lessonId, pageId, recordingId);
  const progress = state.lessonReader.audioProgress[key];
  return progress && typeof progress === "object" ? progress : { position: 0, listenedSeconds: 0, percent: 0 };
}

function formatLessonAudioTime(seconds) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function renderLessonAudioPlayer(lesson, page, recording) {
  const saved = getLessonAudioProgress(lesson.id, page.id, recording.id);
  const percent = Math.max(0, Math.min(100, Number(saved.percent) || 0));
  return `<article class="lesson-audio-recording" data-audio-card>
    ${recording.cover ? `<img class="lesson-audio-cover" src="${escapeHTML(recording.cover)}" alt="غلاف ${escapeHTML(recording.title)}" loading="lazy">` : ""}
    <div class="lesson-audio-recording-heading"><h2>${escapeHTML(recording.title)}</h2>${recording.description ? `<p>${escapeHTML(recording.description)}</p>` : ""}</div>
    <audio class="lesson-audio-player" controls preload="none" src="${escapeHTML(recording.src)}"
      data-lesson-audio data-lesson-id="${escapeHTML(lesson.id)}" data-page-id="${escapeHTML(page.id)}"
      data-recording-id="${escapeHTML(recording.id)}" data-default-speed="${recording.defaultSpeed}"
      data-resume-position="${Math.max(0, Number(saved.position) || 0)}">المتصفح لا يدعم تشغيل الصوت.</audio>
    <div class="lesson-audio-controls">
      <label>التقديم والتأخير <input type="range" min="0" max="0" value="0" step="0.1" data-audio-seek aria-label="تقديم أو تأخير التسجيل"></label>
      <span data-audio-time>0:00 / 0:00</span>
      <label>مستوى الصوت <input type="range" min="0" max="1" value="1" step="0.05" data-audio-volume aria-label="مستوى الصوت"></label>
      <label>سرعة التشغيل <select data-audio-speed aria-label="سرعة التشغيل">${[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((speed) => `<option value="${speed}" ${speed === recording.defaultSpeed ? "selected" : ""}>${speed}×</option>`).join("")}</select></label>
      <label class="lesson-audio-check"><input type="checkbox" data-audio-loop> تكرار التسجيل</label>
      <label class="lesson-audio-check"><input type="checkbox" data-audio-background checked> السماح بالتشغيل بالخلفية عند دعم المتصفح</label>
    </div>
    <div class="lesson-audio-listen-progress"><progress value="${percent}" max="100" data-audio-progress aria-label="نسبة الاستماع"></progress><span data-audio-listened>${percent}% استماع</span></div>
    <div class="lesson-audio-segment">
      <label>من (ثانية) <input type="number" min="0" step="1" value="0" data-audio-segment-start></label>
      <label>إلى (ثانية) <input type="number" min="1" step="1" value="10" data-audio-segment-end></label>
      <button type="button" class="button small secondary" data-action="replay-audio-segment">إعادة المقطع</button>
      <button type="button" class="button small secondary" data-action="analyze-audio-waveform">عرض الموجة الصوتية</button>
    </div>
    <canvas class="lesson-audio-waveform" data-audio-waveform hidden aria-label="الموجة الصوتية"></canvas>
    ${recording.transcript ? `<details class="lesson-audio-transcript"><summary>النص المفرغ للتسجيل</summary><p>${escapeHTML(recording.transcript)}</p></details>` : ""}
  </article>`;
}

function renderLessonAudioEditor(page) {
  const recordings = page.recordings || [];
  return `<div class="editor-page-type-tools lesson-audio-editor">
    <div class="panel-header"><div><strong>التسجيلات الصوتية</strong><p class="help-text">أضف تسجيلات متعددة، واختر مصدرها، وأرفق بياناتها والنص المفرغ.</p></div><button type="button" class="button small" data-action="add-audio-recording" data-page-id="${escapeHTML(page.id)}">إضافة تسجيل</button></div>
    ${recordings.length ? `<div class="lesson-audio-editor-list">${recordings.map((recording) => `<article class="lesson-audio-editor-item">
      ${recording.cover ? `<img src="${escapeHTML(recording.cover)}" alt="" loading="lazy">` : ""}
      <div><strong>${escapeHTML(recording.title)}</strong><p>${escapeHTML(recording.description || recording.src)}</p><small>سرعة افتراضية: ${recording.defaultSpeed}×</small></div>
      <button type="button" class="button small secondary" data-action="edit-audio-recording" data-page-id="${escapeHTML(page.id)}" data-recording-id="${escapeHTML(recording.id)}">تعديل</button>
      <button type="button" class="button small danger" data-action="delete-audio-recording" data-page-id="${escapeHTML(page.id)}" data-recording-id="${escapeHTML(recording.id)}">حذف</button>
    </article>`).join("")}</div>` : `<span class="help-text">لم تتم إضافة تسجيلات. يدعم رفع الملفات حتى 10 ميغابايت عند الاتصال، والروابط المباشرة، ومكتبة الوسائط والتسجيل من المتصفح.</span>`}
  </div>`;
}

let lessonAudioRecorder = null;
let lessonAudioRecorderStream = null;
let lessonAudioRecorderChunks = [];
let lessonAudioRecorderBlob = null;
let discardLessonAudioRecording = false;
let lessonAudioMediaChoices = [];
const lessonAudioLastPositions = new WeakMap();
const lessonAudioSegmentEnds = new WeakMap();

function updateAudioRecordingSourcePanels(select) {
  const form = select?.form;
  if (!form) return;
  const mode = select.value;
  form.querySelectorAll("[data-audio-source-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.audioSourcePanel !== mode;
  });
}

async function openAudioRecordingForm(pageId, recordingId = "") {
  if (state.role !== "teacher" || readerMode !== "edit") return;
  const lesson = getActiveLesson();
  const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
  const recording = page?.recordings.find((item) => item.id === recordingId);
  if (!page || (recordingId && !recording)) {
    notify("تعذر العثور على الصفحة أو التسجيل.");
    return;
  }
  lessonAudioMediaChoices = [];
  if (state.sessionActive) {
    try {
      const { media = [] } = await cloudflareMedia();
      lessonAudioMediaChoices = media.filter((item) =>
        item.visibility === "public" && /^audio\/(?:mpeg|wav|x-wav|ogg|webm|aac|mp4|x-m4a)$/i.test(item.mime_type || ""));
    } catch (error) {
      notify(`تعذر تحميل مكتبة الوسائط: ${error.message || "خطأ غير معروف"}`);
    }
  }
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const sourceOptions = `${recording ? `<option value="keep" selected>الاحتفاظ بمصدر التسجيل الحالي</option>` : ""}
    <option value="file" ${recording ? "" : "selected"}>رفع ملف صوتي</option>
    <option value="url">رابط صوت مباشر</option>
    <option value="library" ${lessonAudioMediaChoices.length ? "" : "disabled"}>مكتبة الوسائط${lessonAudioMediaChoices.length ? "" : " (لا توجد ملفات عامة)"}</option>
    ${canRecord ? `<option value="record">تسجيل من المتصفح</option>` : ""}`;
  const mediaOptions = lessonAudioMediaChoices.map((item) =>
    `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)} · ${escapeHTML(item.mime_type)}</option>`).join("");
  const coverUrl = recording?.cover && !isLessonImageDataUrl(recording.cover) ? recording.cover : "";
  openModal(recording ? "تعديل التسجيل الصوتي" : "إضافة تسجيل صوتي", `<form><div class="form-grid">
    <div class="field full"><label>عنوان التسجيل</label><input name="title" value="${escapeHTML(recording?.title || "")}" maxlength="120" required></div>
    <div class="field full"><label>وصف التسجيل</label><textarea name="description" maxlength="500">${escapeHTML(recording?.description || "")}</textarea></div>
    <div class="field"><label>مصدر الصوت</label><select name="sourceMode" data-audio-source-mode>${sourceOptions}</select></div>
    <div class="field full" data-audio-source-panel="file"><label>ملف صوتي</label><input type="file" name="audioFile" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/ogg,audio/webm,audio/aac,audio/mp4,audio/m4a,audio/x-m4a"></div>
    <div class="field full" data-audio-source-panel="url" hidden><label>رابط صوت مباشر (HTTP أو HTTPS)</label><input name="audioUrl" type="url" value="${recording && safeWebUrl(recording.src) ? escapeHTML(recording.src) : ""}" maxlength="2048"></div>
    <div class="field full" data-audio-source-panel="library" hidden><label>ملف من مكتبة الوسائط</label><select name="mediaId"><option value="">اختر ملفًا صوتيًا</option>${mediaOptions}</select></div>
    <div class="field full" data-audio-source-panel="record" hidden><div class="card-actions"><button type="button" class="button small secondary" data-action="start-audio-recording">بدء التسجيل</button><button type="button" class="button small danger" data-action="stop-audio-recording" disabled>إيقاف التسجيل</button></div><p class="help-text" data-audio-recording-status>يتطلب التسجيل إذن استخدام الميكروفون.</p></div>
    <div class="field"><label>صورة الغلاف (اختياري)</label><input type="file" name="coverFile" accept="image/png,image/jpeg,image/gif,image/webp"></div>
    <div class="field"><label>رابط صورة الغلاف (اختياري)</label><input name="coverUrl" type="url" value="${escapeHTML(coverUrl)}" maxlength="2048"></div>
    <div class="field"><label>سرعة التشغيل الافتراضية</label><select name="defaultSpeed">${[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((speed) => `<option value="${speed}" ${Number(recording?.defaultSpeed || 1) === speed ? "selected" : ""}>${speed}×</option>`).join("")}</select></div>
    <div class="field full"><label>النص المفرغ للتسجيل (اختياري)</label><textarea name="transcript" rows="5" maxlength="20000">${escapeHTML(recording?.transcript || "")}</textarea></div>
    <div class="form-actions"><button class="button" type="submit">حفظ التسجيل</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </div></form>`, (data, form) => saveLessonAudioRecording(data, form, pageId, recordingId));
  updateAudioRecordingSourcePanels($("[data-audio-source-mode]", $("#modal-root")));
}

function normalizeLessonAudioFile(file) {
  if (!file) return null;
  const extension = file.name?.split(".").pop()?.toLowerCase();
  const extensionMime = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", webm: "audio/webm", aac: "audio/aac", m4a: "audio/mp4" }[extension];
  const declaredType = file.type || extensionMime || "";
  const type = { "audio/mp3": "audio/mpeg", "audio/m4a": "audio/mp4", "audio/x-m4a": "audio/mp4", "audio/x-wav": "audio/wav" }[declaredType] || declaredType;
  if (!/^audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4|m4a|x-m4a|flac)$/i.test(type)) {
    throw new Error("اختر ملفًا بصيغة MP3 أو WAV أو M4A أو OGG أو AAC أو WebM.");
  }
  return type === file.type ? file : new File([file], file.name || "audio-file", { type });
}

async function saveLessonAudioRecording(data, form, pageId, recordingId) {
  const lesson = getActiveLesson();
  const page = lesson && getLessonPages(lesson).find((item) => item.id === pageId);
  const existingIndex = page?.recordings.findIndex((item) => item.id === recordingId) ?? -1;
  const existing = existingIndex >= 0 ? page.recordings[existingIndex] : null;
  const title = String(data.get("title") || "").trim();
  if (!page || !title) {
    notify("أدخل عنوان التسجيل.");
    return;
  }
  const mode = String(data.get("sourceMode") || "file");
  let src = existing?.src || "";
  try {
    if (mode === "url") {
      src = safeWebUrl(String(data.get("audioUrl") || "").trim());
      if (!src) throw new Error("أدخل رابط صوت مباشر صالحًا يبدأ بـ HTTP أو HTTPS.");
    } else if (mode === "library") {
      const media = lessonAudioMediaChoices.find((item) => item.id === data.get("mediaId"));
      if (!media) throw new Error("اختر ملفًا صوتيًا عامًا من مكتبة الوسائط.");
      src = `/api/media/${encodeURIComponent(media.id)}`;
    } else if (mode === "file" || mode === "record") {
      const selectedFile = mode === "record" ? lessonAudioRecorderBlob : data.get("audioFile");
      const file = normalizeLessonAudioFile(selectedFile);
      if (!file) throw new Error(mode === "record" ? "سجّل الصوت وأوقف التسجيل أولًا." : "اختر ملفًا صوتيًا.");
      if (file.size > 10 * 1024 * 1024) throw new Error("الحد الأقصى لحجم الملف الصوتي 10 ميغابايت.");
      if (state.sessionActive && state.role === "teacher") {
        const { media } = await cloudflareUploadMedia(file, title, "public");
        if (!media?.id) throw new Error("لم يُرجع الخادم معرّف الملف المرفوع.");
        src = `/api/media/${encodeURIComponent(media.id)}`;
      } else {
        const dataUrl = await readSmallFile(file, 1_500_000);
        if (!isLessonAudioDataUrl(dataUrl)) throw new Error("تعذر قراءة الملف الصوتي.");
        src = dataUrl;
      }
    } else if (mode !== "keep" || !existing) {
      throw new Error("اختر مصدرًا صالحًا للتسجيل.");
    }
    let cover = existing?.cover || "";
    const coverFile = data.get("coverFile");
    if (coverFile instanceof File && coverFile.size) {
      if (state.sessionActive && state.role === "teacher") {
        const { media } = await cloudflareUploadMedia(coverFile, title, "public");
        if (!media?.id) throw new Error("تعذر حفظ صورة غلاف التسجيل في مكتبة الوسائط.");
        cover = `/api/media/${encodeURIComponent(media.id)}`;
      } else {
        cover = await prepareLessonImage(coverFile);
      }
    }
    else if (String(data.get("coverUrl") || "").trim()) {
      cover = safeWebUrl(String(data.get("coverUrl") || "").trim());
      if (!cover) throw new Error("أدخل رابط صورة غلاف صالحًا.");
    }
    const previousAudio = page.audio;
    const recording = {
      id: existing?.id || `audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.slice(0, 120),
      description: String(data.get("description") || "").trim().slice(0, 500),
      src,
      cover,
      transcript: String(data.get("transcript") || "").slice(0, 20000),
      defaultSpeed: Math.max(0.5, Math.min(2, Number(data.get("defaultSpeed")) || 1)),
    };
    if (existingIndex >= 0) page.recordings[existingIndex] = recording;
    else page.recordings.push(recording);
    page.audio = "";
    if (!save()) {
      if (existingIndex >= 0) page.recordings[existingIndex] = existing;
      else page.recordings.pop();
      page.audio = previousAudio;
      return;
    }
    cleanupLessonAudioRecorder();
    closeModal();
    render();
    notify(existing ? "تم تحديث التسجيل الصوتي." : "تمت إضافة التسجيل الصوتي.");
  } catch (error) {
    notify(error.message || "تعذر حفظ التسجيل الصوتي.");
  }
}

async function startLessonAudioRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    notify("التسجيل الصوتي غير مدعوم في هذا المتصفح.");
    return;
  }
  try {
    lessonAudioRecorderBlob = null;
    lessonAudioRecorderChunks = [];
    discardLessonAudioRecording = false;
    lessonAudioRecorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!$(".modal form", $("#modal-root"))) {
      cleanupLessonAudioRecorder();
      return;
    }
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
    lessonAudioRecorder = new MediaRecorder(lessonAudioRecorderStream, mimeType ? { mimeType } : undefined);
    lessonAudioRecorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) lessonAudioRecorderChunks.push(event.data);
    });
    lessonAudioRecorder.addEventListener("stop", () => {
      if (!discardLessonAudioRecording && lessonAudioRecorderChunks.length) {
        lessonAudioRecorderBlob = new Blob(lessonAudioRecorderChunks, { type: lessonAudioRecorder.mimeType || "audio/webm" });
        const status = $("[data-audio-recording-status]", $("#modal-root"));
        if (status) status.textContent = `التسجيل جاهز للحفظ · ${Math.ceil(lessonAudioRecorderBlob.size / 1024)} كيلوبايت`;
      }
      const form = $(".modal form", $("#modal-root"));
      const submit = form && $("button[type='submit']", form);
      if (submit) submit.disabled = false;
      const stop = $('[data-action="stop-audio-recording"]', $("#modal-root"));
      if (stop) stop.disabled = true;
      lessonAudioRecorderChunks = [];
      lessonAudioRecorder = null;
    });
    lessonAudioRecorder.addEventListener("error", () => {
      cleanupLessonAudioRecorder();
      const form = $(".modal form", $("#modal-root"));
      const submit = form && $("button[type='submit']", form);
      if (submit) submit.disabled = false;
      notify("حدث خطأ أثناء تسجيل الصوت.");
    });
    lessonAudioRecorder.start();
    const status = $("[data-audio-recording-status]", $("#modal-root"));
    if (status) status.textContent = "جارٍ التسجيل… أوقف التسجيل قبل الحفظ.";
    $('[data-action="start-audio-recording"]', $("#modal-root")).disabled = true;
    $('[data-action="stop-audio-recording"]', $("#modal-root")).disabled = false;
    $("button[type='submit']", $(".modal form", $("#modal-root"))).disabled = true;
  } catch (error) {
    cleanupLessonAudioRecorder();
    notify(error.name === "NotAllowedError" ? "يجب السماح باستخدام الميكروفون لبدء التسجيل." : `تعذر بدء التسجيل: ${error.message || "تحقق من الميكروفون."}`);
  }
}

function stopLessonAudioRecording() {
  if (lessonAudioRecorder?.state === "recording") {
    lessonAudioRecorder.stop();
    const status = $("[data-audio-recording-status]", $("#modal-root"));
    if (status) status.textContent = "جارٍ إنهاء التسجيل…";
  }
  lessonAudioRecorderStream?.getTracks().forEach((track) => track.stop());
  lessonAudioRecorderStream = null;
  const start = $('[data-action="start-audio-recording"]', $("#modal-root"));
  const stop = $('[data-action="stop-audio-recording"]', $("#modal-root"));
  if (start) start.disabled = false;
  if (stop) stop.disabled = true;
}

function cleanupLessonAudioRecorder() {
  discardLessonAudioRecording = true;
  if (lessonAudioRecorder?.state === "recording") lessonAudioRecorder.stop();
  lessonAudioRecorderStream?.getTracks().forEach((track) => track.stop());
  lessonAudioRecorderStream = null;
  lessonAudioRecorderChunks = [];
  lessonAudioRecorderBlob = null;
}

function saveLessonAudioProgress(audio, force = false) {
  if (!audio.matches("[data-lesson-audio]")) return;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const position = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  const previousPosition = lessonAudioLastPositions.get(audio);
  if (!audio.paused && previousPosition !== undefined) {
    const elapsed = position - previousPosition;
    if (elapsed > 0 && elapsed <= 3.5 && duration > 0) {
      const key = lessonAudioProgressKey(audio.dataset.lessonId, audio.dataset.pageId, audio.dataset.recordingId);
      const previous = getLessonAudioProgress(audio.dataset.lessonId, audio.dataset.pageId, audio.dataset.recordingId);
      previous.listenedSeconds = Math.min(duration, (Number(previous.listenedSeconds) || 0) + elapsed);
      previous.duration = duration;
      previous.percent = Math.round(previous.listenedSeconds / duration * 100);
      previous.position = position;
      state.lessonReader.audioProgress[key] = previous;
    }
  }
  lessonAudioLastPositions.set(audio, position);
  if (duration > 0) {
    const key = lessonAudioProgressKey(audio.dataset.lessonId, audio.dataset.pageId, audio.dataset.recordingId);
    const progress = getLessonAudioProgress(audio.dataset.lessonId, audio.dataset.pageId, audio.dataset.recordingId);
    progress.position = position;
    progress.duration = duration;
    if (audio.ended) {
      progress.listenedSeconds = duration;
      progress.percent = 100;
    }
    state.lessonReader.audioProgress[key] = progress;
    const percent = Math.max(0, Math.min(100, Number(progress.percent) || 0));
    const display = audio.closest("[data-audio-card]");
    const progressBar = $("[data-audio-progress]", display);
    const progressLabel = $("[data-audio-listened]", display);
    if (progressBar) progressBar.value = percent;
    if (progressLabel) progressLabel.textContent = `${percent}% استماع`;
  }
  const now = Date.now();
  if (force || now - Number(audio.dataset.lastProgressSave || 0) > 10000) {
    audio.dataset.lastProgressSave = String(now);
    save();
  }
}

async function drawLessonAudioWaveform(button) {
  const card = button.closest("[data-audio-card]");
  const audio = $("audio[data-lesson-audio]", card);
  const canvas = $("[data-audio-waveform]", card);
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!audio || !canvas || !AudioContextConstructor) {
    notify("تحليل الموجة الصوتية غير مدعوم في هذا المتصفح.");
    return;
  }
  button.disabled = true;
  try {
    const response = await fetch(audio.currentSrc || audio.src);
    if (!response.ok) throw new Error("تعذر تحميل الملف لتحليل الموجة.");
    const maxSize = 10 * 1024 * 1024;
    if (Number(response.headers.get("content-length")) > maxSize) throw new Error("تحليل الموجة متاح للملفات حتى 10 ميغابايت.");
    const reader = response.body?.getReader();
    let bytes;
    if (reader) {
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxSize) {
          await reader.cancel();
          throw new Error("تحليل الموجة متاح للملفات حتى 10 ميغابايت.");
        }
        chunks.push(value);
      }
      bytes = new Uint8Array(total);
      let offset = 0;
      chunks.forEach((chunk) => {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      });
    } else {
      bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > maxSize) throw new Error("تحليل الموجة متاح للملفات حتى 10 ميغابايت.");
    }
    const context = new AudioContextConstructor();
    try {
      const buffer = await context.decodeAudioData(bytes.buffer);
      canvas.hidden = false;
      const width = Math.max(320, Math.floor(canvas.clientWidth * (window.devicePixelRatio || 1)));
      const height = Math.max(60, Math.floor(canvas.clientHeight * (window.devicePixelRatio || 1)));
      canvas.width = width;
      canvas.height = height;
      const drawing = canvas.getContext("2d");
      drawing.clearRect(0, 0, width, height);
      drawing.fillStyle = "#3976a8";
      const channel = buffer.getChannelData(0);
      const bars = Math.min(160, Math.floor(width / 3));
      const samplesPerBar = Math.max(1, Math.floor(channel.length / bars));
      for (let bar = 0; bar < bars; bar += 1) {
        let peak = 0;
        const start = bar * samplesPerBar;
        for (let index = start; index < Math.min(channel.length, start + samplesPerBar); index += 1) peak = Math.max(peak, Math.abs(channel[index]));
        const barHeight = Math.max(2, peak * height * 0.9);
        drawing.fillRect(bar * width / bars, (height - barHeight) / 2, Math.max(1, width / bars - 1), barHeight);
      }
    } finally {
      await context.close();
    }
  } catch (error) {
    notify(error.message || "تعذر تحليل الموجة الصوتية. قد يمنع مصدر الرابط الخارجي ذلك.");
  } finally {
    button.disabled = false;
  }
}

function renderLessonPageContent(lesson, page, pageIndex, zoom = 100, printable = false) {
  if (page.pageType === "youtube") return renderLessonYoutubePage(page, zoom);
  const layout = normalizeLessonPageLayout(page.layout);
  const hasContent = Boolean(page.html || typeof page.text === "string");
  const body = typeof page.text === "string"
    ? page.text.split(/\r?\n/).map((line) => `<p>${escapeHTML(line) || "<br>"}</p>`).join("")
    : sanitizeLessonEditorHtml(page.html || "");
  const content = hasContent
    ? `<div class="reader-rich-content" style="padding:${layout.margin}mm;font-family:${escapeHTML(lessonFontCss(layout.fontFamily))};font-size:${layout.fontSize}px;line-height:${layout.lineHeight}">
        <div class="reader-rich-body reader-selectable-content" data-reader-page-index="${pageIndex}" data-reader-page-id="${escapeHTML(page.id)}" style="--reader-paragraph-spacing:${layout.paragraphSpacing}px">${body}</div>
      </div>`
    : `<div class="lesson-page-empty">لا يوجد محتوى في هذه الصفحة.</div>`;
  const speechControl = page.textToSpeechEnabled && !printable
    ? `<div class="reader-page-speech-control"><button type="button" class="button small secondary" data-action="speak-lesson-page" data-page-id="${escapeHTML(page.id)}">نطق نص الصفحة</button></div>`
    : "";
  const recordings = (page.recordings || []).filter((recording) => isLessonAudioSource(recording.src));
  const audio = recordings.length
    ? `<section class="lesson-page-audio-list" aria-label="التسجيلات الصوتية">${recordings.map((recording) => renderLessonAudioPlayer(lesson, page, recording)).join("")}</section>`
    : "";
  const title = page.title ? `<h1 class="reader-page-heading">${escapeHTML(page.title)}</h1>` : "";
  return `<article class="lesson-paper content-page" data-orientation="${layout.orientation}" style="zoom:${zoom / 100};--page-background:${layout.backgroundColor};--page-border:${layout.borderColor}">
    ${page.description ? `<p class="lesson-page-description">${escapeHTML(page.description)}</p>` : ""}
    ${speechControl}${title}${content}${renderLessonPageMedia(page)}${audio}${renderLessonPageFlashcards(page, lesson)}${renderLessonPageMatching(page)}${renderLessonPageMultipleChoiceQuestions(lesson, page)}${renderLessonPageWritingQuestions(page)}
    ${page.layout?.footer ? `<footer class="lesson-page-custom-footer">${escapeHTML(page.layout.footer)}</footer>` : ""}
  </article>`;
}

function remapLessonReaderReferences(lessonId, remapIndex) {
  const bookmarks = getReaderBookmarks(lessonId)
    .map(remapIndex)
    .filter((index) => Number.isInteger(index) && index >= 0);
  state.lessonReader.bookmarks[lessonId] = [...new Set(bookmarks)].sort((a, b) => a - b);

  const notes = state.lessonReader.notes[lessonId] || {};
  const remappedNotes = {};
  Object.entries(notes).forEach(([index, note]) => {
    const nextIndex = remapIndex(Number(index));
    if (Number.isInteger(nextIndex) && nextIndex >= 0) remappedNotes[nextIndex] = note;
  });
  if (Object.keys(remappedNotes).length) state.lessonReader.notes[lessonId] = remappedNotes;
  else delete state.lessonReader.notes[lessonId];
  const savedPosition = state.lessonReader.positions[lessonId];
  if (Number.isInteger(savedPosition)) {
    const nextPosition = remapIndex(savedPosition);
    if (Number.isInteger(nextPosition) && nextPosition >= 0) state.lessonReader.positions[lessonId] = nextPosition;
    else delete state.lessonReader.positions[lessonId];
  }
}

function getReaderBookmarks(lessonId) {
  const bookmarks = state.lessonReader.bookmarks[lessonId];
  return Array.isArray(bookmarks) ? bookmarks : [];
}

function getReaderNote(lessonId, pageIndex) {
  return state.lessonReader.notes[lessonId]?.[pageIndex] || "";
}

const READER_BACKGROUNDS = {
  default: "الرمادي الفاتح",
  warm: "ورقي دافئ",
  green: "أخضر هادئ",
  dark: "داكن",
};
const READER_HIGHLIGHT_COLORS = [
  { value: "#fff2a8", label: "أصفر" },
  { value: "#bfe8c5", label: "أخضر" },
  { value: "#b9dcff", label: "أزرق" },
  { value: "#ffc9d4", label: "وردي" },
];
let pendingReaderAnnotationRange = null;

function getReaderPreferences() {
  const preferences = state.lessonReader.preferences;
  if (!["single", "double"].includes(preferences.displayMode)) preferences.displayMode = "single";
  if (!Object.prototype.hasOwnProperty.call(READER_BACKGROUNDS, preferences.background)) preferences.background = "default";
  if (typeof preferences.showHeader !== "boolean") preferences.showHeader = true;
  if (typeof preferences.showControls !== "boolean") preferences.showControls = true;
  if (typeof preferences.comfortMode !== "boolean") preferences.comfortMode = false;
  if (!Number.isFinite(preferences.textScale)) preferences.textScale = 100;
  preferences.textScale = Math.max(80, Math.min(160, Number(preferences.textScale) || 100));
  return preferences;
}

function setReaderPreferences(updates) {
  const preferences = getReaderPreferences();
  const previous = { ...preferences };
  Object.assign(preferences, updates);
  if (!save()) {
    Object.assign(preferences, previous);
    return false;
  }
  render();
  return true;
}

function setReaderPreference(key, value) {
  return setReaderPreferences({ [key]: value });
}

function saveReaderPosition(lessonId, pageIndex) {
  if (!lessonId || !Number.isInteger(pageIndex) || pageIndex < 0) return;
  const previous = state.lessonReader.positions[lessonId];
  state.lessonReader.positions[lessonId] = pageIndex;
  if (!save()) {
    if (previous === undefined) delete state.lessonReader.positions[lessonId];
    else state.lessonReader.positions[lessonId] = previous;
  }
  if (state.sessionActive && state.role === "student") {
    const lesson = lessonId === activeLessonId
      ? getActiveLesson()
      : state.lessons.find((item) => item.id === lessonId);
    const totalPages = lesson ? getLessonPages(lesson).length + 1 : 1;
    const progress = totalPages > 0 ? Math.round(((pageIndex + 1) / totalPages) * 100) : 0;
    cloudflareSaveLessonProgress(lessonId, progress, pageIndex, progress >= 100 ? "completed" : "started")
      .catch((error) => console.warn("تعذر مزامنة تقدم الدرس:", error.message));
  }
}

function getSavedReaderPosition(lesson, totalPages) {
  const position = state.lessonReader.positions[lesson.id];
  return Number.isInteger(position) && position >= 0 && position < totalPages ? position : 0;
}

function getReaderDisplayedPageIndices(startIndex, totalPages, displayMode = getReaderPreferences().displayMode) {
  if (displayMode !== "double" || startIndex === 0) return [startIndex];
  return [startIndex, startIndex + 1].filter((index) => index < totalPages);
}

function normalizeReaderPageIndex(pageIndex, totalPages, displayMode = getReaderPreferences().displayMode) {
  const index = Math.max(0, Math.min(Number(pageIndex) || 0, totalPages - 1));
  if (displayMode !== "double" || index === 0) return index;
  return 1 + Math.floor((index - 1) / 2) * 2;
}

function readerPageTitle(pageIndex, pageTitles) {
  return pageTitles[pageIndex]?.title || `صفحة ${pageIndex + 1}`;
}

function renderReaderAnnotations(lesson) {
  const pages = getLessonPages(lesson).filter((page) =>
    state.role === "teacher"
    || (!page.hidden && (!page.availableAt || Date.parse(page.availableAt) <= Date.now()))
  );
  const displayedPages = getReaderDisplayedPageIndices(readerPageIndex, pages.length + 1)
    .filter((index) => index > 0)
    .map((index) => ({ index, page: pages[index - 1] }))
    .filter((item) => item.page);
  if (!displayedPages.length) {
    return `<aside class="reader-panel"><div class="reader-panel-heading"><h2>تعليقات وتظليلات الصفحة</h2><button class="icon-button" data-action="close-reader-panel" aria-label="إغلاق">×</button></div><p class="reader-panel-empty">لا توجد تعليقات على الغلاف.</p></aside>`;
  }
  const groups = new Map();
  displayedPages.forEach(({ index, page }) => {
    const parsed = new DOMParser().parseFromString(sanitizeLessonEditorHtml(page.html || ""), "text/html");
    parsed.body.querySelectorAll("[data-reader-annotation-id]").forEach((element) => {
      const id = element.getAttribute("data-reader-annotation-id");
      if (!/^[\w-]{1,80}$/.test(id || "")) return;
      const key = `${index}:${id}`;
      const group = groups.get(key) || { id, pageIndex: index, text: "", comment: "", color: "" };
      group.text += element.textContent;
      group.comment = element.getAttribute("data-reader-comment") || group.comment;
      group.color = element.getAttribute("data-reader-highlight") || group.color;
      groups.set(key, group);
    });
  });
  const entries = [...groups.values()].map((item) => `<article class="reader-annotation-item">
    <span class="reader-annotation-swatch" ${item.color ? `style="background:${item.color}"` : ""}></span>
    <div><button class="reader-annotation-quote" data-action="go-to-reader-page" data-page-index="${item.pageIndex}" data-annotation-id="${escapeHTML(item.id)}">${escapeHTML(item.text.slice(0, 100))}</button>
    ${item.comment ? `<p>${escapeHTML(item.comment)}</p>` : ""}</div>
    <button class="icon-button" data-action="delete-reader-annotation" data-page-index="${item.pageIndex}" data-annotation-id="${escapeHTML(item.id)}" aria-label="حذف التعليق أو التظليل">×</button>
  </article>`).join("");
  return `<aside class="reader-panel"><div class="reader-panel-heading"><h2>تعليقات وتظليلات الصفحة ${readerPageIndex + 1}</h2><button class="icon-button" data-action="close-reader-panel" aria-label="إغلاق">×</button></div>
    <div class="reader-annotation-list">${entries || `<p class="reader-panel-empty">حدد نصًا ثم ظلله أو أضف تعليقًا ليظهر هنا.</p>`}</div></aside>`;
}

function renderReaderToc(lesson, pageTitles, totalPages) {
  if (readerPanel === "learning") return renderLessonLearningPanel(lesson);
  if (readerPanel === "annotations") return renderReaderAnnotations(lesson);
  if (readerPanel === "notes") {
    return `<aside class="reader-panel"><div class="reader-panel-heading"><h2>ملاحظاتي</h2><button class="icon-button" data-action="close-reader-panel" aria-label="إغلاق">×</button></div>
      <label class="reader-note-label" for="reader-note">ملاحظات الصفحة ${readerPageIndex + 1}</label>
      <textarea id="reader-note" data-reader-note data-lesson-id="${escapeHTML(lesson.id)}" data-page-index="${readerPageIndex}" placeholder="اكتب ملاحظة لهذه الصفحة...">${escapeHTML(getReaderNote(lesson.id, readerPageIndex))}</textarea>
      <p class="help-text">تُحفظ الملاحظات تلقائيًا على هذا الجهاز.</p></aside>`;
  }
  const bookmarks = getReaderBookmarks(lesson.id).filter((index) => Number.isInteger(index) && index >= 0 && index < totalPages);
  const entries = pageTitles.map(({ index, title }) => `<button class="reader-toc-link ${readerPageIndex === index ? "active" : ""}" data-action="go-to-reader-page" data-page-index="${index}"><span>${escapeHTML(title)}</span><small>صفحة ${index + 1}</small></button>`).join("");
  const structure = flattenBookStructure(ensureLessonBook(lesson)).map(({ node, depth }) => {
    const pageIndex = bookSectionPageIndex(lesson, node.id);
    if (pageIndex < 0 || pageIndex >= totalPages) return "";
    return `<button class="reader-toc-link" data-action="go-to-reader-page" data-page-index="${pageIndex}"><span>${"— ".repeat(depth)}${escapeHTML(getBookNodeType(node.type).label)}: ${escapeHTML(node.title)}</span><small>صفحة ${pageIndex + 1}</small></button>`;
  }).join("");
  const savedBookmarks = bookmarks.length
    ? bookmarks.map((index) => `<button class="reader-toc-link" data-action="go-to-reader-page" data-page-index="${index}"><span>${index === 0 ? "غلاف الدرس" : `صفحة ${index + 1}`}</span><small>انتقال</small></button>`).join("")
    : `<p class="reader-panel-empty">لا توجد علامات محفوظة بعد.</p>`;
  return `<aside class="reader-panel"><div class="reader-panel-heading"><h2>فهرس الدرس</h2><button class="icon-button" data-action="close-reader-panel" aria-label="إغلاق">×</button></div>
    <p class="reader-panel-count">${totalPages} صفحات</p><nav class="reader-toc-list" aria-label="فهرس صفحات الدرس">${entries}</nav>
    ${structure ? `<h3 class="reader-bookmark-heading">الهيكل العلمي</h3><nav class="reader-toc-list" aria-label="الهيكل العلمي">${structure}</nav>` : ""}
    <h3 class="reader-bookmark-heading">العلامات المرجعية</h3><div class="reader-toc-list">${savedBookmarks}</div></aside>`;
}

function renderLessonPage(lesson) {
  if (readerMode === "book-builder" && state.role === "teacher") return renderBookBuilder(lesson);
  if (readerMode === "book-preview" && state.role === "teacher") return renderBookPrintPreview(lesson);
  if (readerMode === "edit" && state.role === "teacher") return renderLessonEditor(lesson);
  const pages = getLessonPages(lesson).filter((page) =>
    state.role === "teacher"
    || (!page.hidden && (!page.availableAt || Date.parse(page.availableAt) <= Date.now()))
  );
  const totalPages = pages.length + 1;
  const isFullscreen = Boolean(document.fullscreenElement);
  const isTeacher = state.role === "teacher";
  readerPageIndex = Math.max(0, Math.min(readerPageIndex, totalPages - 1));
  const pageTitles = getReaderPageTitles(pages);
  const preferences = getReaderPreferences();
  const displayMode = isTeacher ? preferences.displayMode : "single";
  readerPageIndex = normalizeReaderPageIndex(readerPageIndex, totalPages, displayMode);
  const bookmarks = getReaderBookmarks(lesson.id);
  const isBookmarked = bookmarks.includes(readerPageIndex);
  const displayedIndices = getReaderDisplayedPageIndices(readerPageIndex, totalPages, displayMode);
  const lastDisplayedIndex = displayedIndices[displayedIndices.length - 1];
  const progress = Math.round(((lastDisplayedIndex + 1) / totalPages) * 100);
  const currentTitle = displayedIndices.map((index) => readerPageTitle(index, pageTitles)).join(" و ");
  const currentPages = displayedIndices.map((index) => index === 0
    ? renderBookCover(lesson, readerZoom)
    : renderLessonPageContent(lesson, pages[index - 1], index, readerZoom)).join("");
  const spreadClass = displayedIndices.length > 1 ? "reader-page-spread" : "";
  const summaryUrl = safeDownloadUrl(lesson.summaryUrl);

  return `<section class="lesson-screen reader-screen ${spreadClass}${preferences.comfortMode ? " reader-comfort-mode" : ""}" data-print-mode="" data-reading-background="${isTeacher ? preferences.background : "default"}" style="--reader-text-scale:${preferences.textScale / 100}">
    ${isTeacher ? (preferences.showHeader ? `<header class="reader-header">
      <div class="reader-header-start"><button class="button secondary" data-action="back-to-lessons">← العودة</button><button class="button secondary" data-action="reader-home">الرئيسية</button></div>
      <div class="reader-title"><strong>${escapeHTML(lesson.name)}</strong><span>${escapeHTML(currentTitle)} · ${readerPageIndex + 1}${lastDisplayedIndex > readerPageIndex ? `–${lastDisplayedIndex + 1}` : ""} من ${totalPages}</span></div>
      <div class="reader-header-actions">
        ${state.role === "teacher" ? `<button class="button small secondary" data-action="open-book-builder">بناء الدرس</button>` : ""}
        ${state.role === "teacher" ? `<button class="button small secondary" data-action="edit-lesson-pages">تحرير الصفحات</button>` : ""}
        <button class="button small secondary" data-action="toggle-reader-panel" data-panel="toc" aria-pressed="${readerPanel === "toc"}">الفهرس</button>
        <button class="button small secondary" data-action="toggle-reader-bookmark" aria-pressed="${isBookmarked}">${isBookmarked ? "إزالة العلامة" : "إضافة علامة"}</button>
        <button class="button small secondary" data-action="toggle-reader-panel" data-panel="notes" aria-pressed="${readerPanel === "notes"}">ملاحظاتي</button>
        <button class="button small secondary" data-action="toggle-reader-panel" data-panel="annotations" aria-pressed="${readerPanel === "annotations"}">تعليقاتي</button>
        <button class="button small secondary" data-action="toggle-reader-panel" data-panel="learning" aria-pressed="${readerPanel === "learning"}">التدريبات والبطاقات</button>
        <button class="button small secondary" data-action="toggle-reader-header" aria-pressed="${preferences.showHeader}">إخفاء الشريط العلوي</button>
        ${summaryUrl ? `<a class="button small secondary" href="${escapeHTML(summaryUrl)}" download="${escapeHTML(lesson.summaryName || "ملخص الدرس")}">الملخص</a>` : ""}
        <button class="button small secondary" data-action="print-reader-page">طباعة الصفحة</button>
        <button class="button small secondary" data-action="print-reader-lesson">طباعة الدرس</button>
        <button class="button small secondary" data-action="toggle-reader-fullscreen" aria-pressed="${isFullscreen}">${isFullscreen ? "إنهاء ملء الشاشة" : "ملء الشاشة"}</button>
      </div>
    </header>` : "") : `<header class="reader-header reader-student-header">
      <div class="reader-title"><strong>${escapeHTML(lesson.name)}</strong></div>
      <div class="reader-header-actions"><button class="button small secondary" data-action="toggle-reader-fullscreen" aria-pressed="${isFullscreen}">${isFullscreen ? "إنهاء ملء الشاشة" : "ملء الشاشة"}</button></div>
    </header>`}
    <div class="reader-layout">
      ${isTeacher && readerPanel ? renderReaderToc(lesson, pageTitles, totalPages) : ""}
      <div class="reader-main">
        ${isTeacher ? (preferences.showControls ? `<div class="reader-controls">
          <div class="reader-navigation-tools">
            <button class="button small secondary" data-action="reader-page-step" data-step="-1" ${readerPageIndex === 0 ? "disabled" : ""}>السابق</button>
            <span class="reader-page-count">صفحة ${readerPageIndex + 1}${lastDisplayedIndex > readerPageIndex ? `–${lastDisplayedIndex + 1}` : ""} / ${totalPages}</span>
            <button class="button small secondary" data-action="reader-page-step" data-step="1" ${lastDisplayedIndex === totalPages - 1 ? "disabled" : ""}>التالي</button>
            <label class="reader-page-jump">انتقل إلى <input type="number" min="1" max="${totalPages}" value="${readerPageIndex + 1}" data-reader-page-input aria-label="رقم الصفحة"></label>
            <button class="button small secondary" data-action="jump-to-reader-page">انتقال</button>
            <button class="button small secondary" data-action="reader-zoom" data-step="-10" aria-label="تصغير الصفحة">−</button>
            <span class="reader-zoom-value">${readerZoom}%</span>
            <button class="button small secondary" data-action="reader-zoom" data-step="10" aria-label="تكبير الصفحة">＋</button>
            <select data-reader-background aria-label="خلفية القراءة">${Object.entries(READER_BACKGROUNDS).map(([value, label]) => `<option value="${value}" ${preferences.background === value ? "selected" : ""}>${label}</option>`).join("")}</select>
            <button class="button small secondary" data-action="toggle-reader-display" aria-pressed="${preferences.displayMode === "double"}">${preferences.displayMode === "double" ? "صفحة واحدة" : "صفحتان"}</button>
            <button class="button small secondary" data-action="toggle-reader-controls" aria-pressed="${preferences.showControls}">إخفاء الأدوات</button>
          </div>
          <div class="reader-progress" role="group" aria-label="تقدم القراءة"><progress max="100" value="${progress}"></progress><span>${progress}% من الدرس</span></div>
          <div class="reader-annotation-toolbar" aria-label="أدوات التحديد والتظليل">
            <span>حدد نصًا:</span>
            ${READER_HIGHLIGHT_COLORS.map((item) => `<button class="reader-highlight-button" style="--highlight-color:${item.value}" data-action="highlight-reader-selection" data-color="${item.value}" aria-label="تظليل باللون ${item.label}"></button>`).join("")}
            <button class="button small secondary" data-action="comment-reader-selection">تعليق على التحديد</button>
            <button class="button small secondary" data-action="copy-reader-selection">نسخ التحديد</button>
          </div>
        </div>` : "") : `<div class="reader-controls reader-student-controls">
          <div class="reader-navigation-tools">
            <button class="button small secondary" data-action="reader-page-step" data-step="-1" ${readerPageIndex === 0 ? "disabled" : ""}>السابق</button>
            <span class="reader-page-count">صفحة ${readerPageIndex + 1} / ${totalPages}</span>
            <button class="button small secondary" data-action="reader-page-step" data-step="1" ${readerPageIndex === totalPages - 1 ? "disabled" : ""}>التالي</button>
            <button class="button small secondary" data-action="reader-zoom" data-step="-10" aria-label="تصغير الصفحة">−</button>
            <span class="reader-zoom-value">${readerZoom}%</span>
            <button class="button small secondary" data-action="reader-zoom" data-step="10" aria-label="تكبير الصفحة">＋</button>
            <button class="button small secondary" data-action="reader-text-scale" data-step="-10" aria-label="تصغير خط النص">خط −</button>
            <span class="reader-zoom-value">${preferences.textScale}%</span>
            <button class="button small secondary" data-action="reader-text-scale" data-step="10" aria-label="تكبير خط النص">خط ＋</button>
            <button class="button small secondary" data-action="toggle-reader-comfort" aria-pressed="${preferences.comfortMode}">${preferences.comfortMode ? "وضع عادي" : "قراءة مريحة"}</button>
            <button class="button small secondary" data-action="search-lesson-content">البحث في الدرس</button>
            <button class="button small secondary" data-action="copy-reader-selection">نسخ النص</button>
            <button class="button small secondary" data-action="save-reader-word">حفظ الكلمة</button>
            <button class="button small secondary" data-action="translate-reader-selection">ترجمة التحديد</button>
            <button class="button small secondary" data-action="speak-reader-selection">قراءة النص</button>
            <button class="button small secondary" data-action="print-reader-page">طباعة الصفحة</button>
          </div>
        </div>`}
        <div class="lesson-workspace"><div class="${displayedIndices.length > 1 ? "lesson-page-spread" : "lesson-page-single"}">${currentPages}</div></div>
      </div>
    </div>
    ${isTeacher && (!preferences.showHeader || !preferences.showControls) ? `<button class="reader-show-tools" data-action="show-reader-tools">إظهار أدوات القراءة</button>` : ""}
  </section>`;
}

function getReaderSelection() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const root = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? range.commonAncestorContainer.closest(".reader-selectable-content")
    : range.commonAncestorContainer.parentElement?.closest(".reader-selectable-content");
  if (!root || !$(".lesson-screen")?.contains(root)) return null;
  const pageId = root.dataset.readerPageId;
  const pageIndex = Number(root.dataset.readerPageIndex);
  const text = selection.toString().trim();
  if (!pageId || !Number.isInteger(pageIndex) || !text || text.length > 2000) return null;
  return { range: range.cloneRange(), pageId, pageIndex, text };
}

function addReaderAnnotation(selection, options = {}) {
  if (!selection?.range || !selection.pageId || (!options.color && !options.comment)) return false;
  const lesson = getActiveLesson();
  const page = lesson && getLessonPages(lesson).find((item) => item.id === selection.pageId);
  if (!lesson || !page || (options.color && !READER_HIGHLIGHT_COLORS.some((item) => item.value === options.color))) return false;
  const textNodes = [];
  const walker = document.createTreeWalker(selection.range.commonAncestorContainer, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.nodeValue.trim() && selection.range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  if (selection.range.commonAncestorContainer.nodeType === Node.TEXT_NODE
    && selection.range.intersectsNode(selection.range.commonAncestorContainer)) {
    textNodes.push(selection.range.commonAncestorContainer);
  }
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  if (!textNodes.length) {
    notify("حدد نصًا داخل صفحة الدرس أولًا.");
    return false;
  }
  const snapshot = JSON.parse(JSON.stringify(page));
  const id = `reader-note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  for (const textNode of textNodes.reverse()) {
    const start = textNode === selection.range.startContainer ? selection.range.startOffset : 0;
    const end = textNode === selection.range.endContainer ? selection.range.endOffset : textNode.length;
    if (end <= start) continue;
    const selected = textNode.splitText(start);
    selected.splitText(end - start);
    const wrapper = document.createElement(options.color ? "mark" : "span");
    wrapper.dataset.readerAnnotationId = id;
    if (options.color) wrapper.dataset.readerHighlight = options.color;
    if (options.comment) wrapper.dataset.readerComment = options.comment;
    selected.parentNode.insertBefore(wrapper, selected);
    wrapper.append(selected);
  }
  const readerBody = $$(".reader-rich-body").find((element) => element.closest("[data-reader-page-id]")?.dataset.readerPageId === selection.pageId);
  page.html = sanitizeLessonEditorHtml(readerBody?.innerHTML || "");
  page.text = undefined;
  page.richContent = true;
  if (!save()) {
    Object.assign(page, snapshot);
    return false;
  }
  readerPageIndex = normalizeReaderPageIndex(selection.pageIndex, getLessonPages(lesson).length + 1);
  saveReaderPosition(lesson.id, readerPageIndex);
  return true;
}

function openReaderCommentForm() {
  const selected = getReaderSelection();
  if (!selected) {
    notify("حدد نصًا داخل صفحة الدرس أولًا.");
    return;
  }
  pendingReaderAnnotationRange = selected;
  openModal("إضافة تعليق إلى النص المحدد", `<form>
    <p class="reader-comment-quote">${escapeHTML(selected.text.slice(0, 240))}</p>
    <label class="field"><span>التعليق (يظهر فوق النص)</span><textarea name="comment" maxlength="280" required></textarea></label>
    <div class="form-actions"><button class="button" type="submit">حفظ التعليق</button><button class="button ghost" type="button" data-action="close-modal">إلغاء</button></div>
  </form>`, (formData) => {
    const comment = String(formData.get("comment") || "").trim();
    if (!comment) {
      notify("اكتب تعليقًا قبل الحفظ.");
      return;
    }
    if (addReaderAnnotation(pendingReaderAnnotationRange, { comment })) {
      pendingReaderAnnotationRange = null;
      readerPanel = "annotations";
      closeModal();
      render();
      notify("تم ربط التعليق بالنص وحفظه محليًا.");
    }
  });
}

function removeReaderAnnotation(pageIndex, annotationId) {
  const lesson = getActiveLesson();
  const page = lesson && getLessonPages(lesson)[pageIndex - 1];
  if (!page || !/^[\w-]{1,80}$/.test(annotationId || "")) return;
  const parsed = new DOMParser().parseFromString(sanitizeLessonEditorHtml(page.html || ""), "text/html");
  const elements = [...parsed.body.querySelectorAll("[data-reader-annotation-id]")]
    .filter((element) => element.dataset.readerAnnotationId === annotationId);
  if (!elements.length) return;
  elements.forEach((element) => {
    element.removeAttribute("data-reader-annotation-id");
    element.removeAttribute("data-reader-highlight");
    element.removeAttribute("data-reader-comment");
    element.replaceWith(...element.childNodes);
  });
  const previous = page.html;
  page.html = sanitizeLessonEditorHtml(parsed.body.innerHTML);
  if (!save()) page.html = previous;
  else render();
}

function copyReaderSelection() {
  const selected = getReaderSelection();
  if (!selected) {
    notify("حدد نصًا داخل صفحة الدرس لنسخه.");
    return;
  }
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch (error) {
    console.error("تعذر نسخ التحديد:", error);
  }
  notify(copied ? "تم نسخ النص المحدد." : "تعذر النسخ تلقائيًا. استخدم Ctrl+C لنسخ النص المحدد.");
}

function searchLessonReaderContent() {
  const query = window.prompt("اكتب كلمة للبحث داخل الدرس:");
  if (!query?.trim()) return;
  const normalized = query.trim().toLocaleLowerCase();
  const roots = $$(".reader-rich-body");
  let firstMatch = null;
  roots.forEach((root) => {
    root.querySelectorAll("mark[data-reader-search]").forEach((mark) => mark.replaceWith(...mark.childNodes));
  });
  roots.forEach((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const matches = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.textContent.toLocaleLowerCase().includes(normalized)) matches.push(node);
    }
    matches.forEach((node) => {
      const text = node.textContent;
      const index = text.toLocaleLowerCase().indexOf(normalized);
      if (index < 0) return;
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + normalized.length);
      const mark = document.createElement("mark");
      mark.dataset.readerSearch = "true";
      range.surroundContents(mark);
      if (!firstMatch) firstMatch = mark;
    });
  });
  if (!firstMatch) {
    notify("لا توجد نتائج مطابقة.");
    return;
  }
  firstMatch.scrollIntoView({ behavior: "smooth", block: "center" });
  notify("تم الانتقال إلى أول نتيجة.");
}

function saveReaderSelectionWord() {
  const selected = getReaderSelection();
  if (!selected) {
    notify("حدد كلمة أو عبارة لحفظها.");
    return;
  }
  const word = selected.text.trim().slice(0, 300);
  if (!word) return;
  if (!state.lessonReader.savedWords || typeof state.lessonReader.savedWords !== "object") state.lessonReader.savedWords = {};
  const lesson = getActiveLesson();
  const key = `${lesson?.id || "lesson"}:${word.toLocaleLowerCase()}`;
  const previous = state.lessonReader.savedWords[key];
  state.lessonReader.savedWords[key] = { word, lessonId: lesson?.id || "", savedAt: new Date().toISOString() };
  if (!save()) {
    if (previous) state.lessonReader.savedWords[key] = previous;
    else delete state.lessonReader.savedWords[key];
    notify("تعذر حفظ الكلمة.");
    return;
  }
  notify("تم حفظ الكلمة في قائمة المفردات.");
}

function translateReaderSelection() {
  const selected = getReaderSelection();
  if (!selected) {
    notify("حدد كلمة أو نصًا لترجمته.");
    return;
  }
  const target = document.documentElement.dir === "rtl" ? "ar" : "ar";
  const url = `https://translate.google.com/?sl=auto&tl=${target}&text=${encodeURIComponent(selected.text)}&op=translate`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function speakReaderSelection() {
  const selected = getReaderSelection();
  if (!selected) {
    notify("حدد النص المراد نطقه.");
    return;
  }
  if (!("speechSynthesis" in window)) {
    notify("القراءة الصوتية غير مدعومة في هذا المتصفح.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new window.SpeechSynthesisUtterance(selected.text);
  utterance.lang = /[\u0600-\u06FF]/.test(selected.text) ? "ar-SA" : "en-US";
  window.speechSynthesis.speak(utterance);
}

function renderEditorMedia(page, pageIndex) {
  if (!page.media.length) return `<p class="editor-media-empty">لم تتم إضافة وسائط لهذه الصفحة.</p>`;
  return `<div class="editor-media-list">${page.media.map((item, mediaIndex) => `
    <div class="editor-media-item">
      ${item.type === "image" ? `<img src="${escapeHTML(item.src)}" alt="${escapeHTML(item.alt)}" loading="lazy" decoding="async">` : `<span class="editor-media-label">Pinterest</span>`}
      <span>${item.type === "image" ? escapeHTML(item.alt || "صورة مضافة") : item.type === "pinterest" ? `منشور Pinterest · ${escapeHTML(item.pinId)}` : item.type === "pinterest-short" ? "منشور Pinterest مختصر" : "صورة Pinterest"}</span>
      <button class="button small danger" data-action="remove-editor-media" data-page-index="${pageIndex}" data-media-index="${mediaIndex}">إزالة</button>
    </div>`).join("")}</div>`;
}

function renderYoutubePagePreview(page) {
  if (!page.videoId) {
    return `<div class="editor-youtube-preview-placeholder">${page.youtubeUrl ? "الرابط غير صالح. استخدم رابط YouTube كاملًا." : "أدخل رابط الفيديو لعرض معاينة هنا."}</div>`;
  }
  return `<div class="lesson-youtube-frame editor-youtube-preview">${youtubeIframeMarkup(page.videoId, page.title)}</div>`;
}

function renderEditorPageSettings(page) {
  const layout = normalizeLessonPageLayout(page.layout);
  return `<label class="field"><span>عنوان الصفحة (اختياري)</span><input type="text" maxlength="100" data-editor-page-title data-page-id="${escapeHTML(page.id)}" value="${escapeHTML(page.title)}"></label>
    <div class="editor-layout-settings">
      <label><span>نوع الصفحة</span><select data-editor-page-type>${LESSON_PAGE_TYPES.map(([value, label]) => `<option value="${value}" ${page.pageType === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <label><span>مقاس الصفحة</span><input value="A4 · 210 × 297 مم" readonly aria-label="مقاس الصفحة A4"></label>
      <label><span>الاتجاه</span><select data-editor-layout="orientation"><option value="portrait" ${layout.orientation === "portrait" ? "selected" : ""}>عمودي</option><option value="landscape" ${layout.orientation === "landscape" ? "selected" : ""}>أفقي</option></select></label>
      <label><span>لون الخلفية</span><input type="color" value="${layout.backgroundColor}" data-editor-layout="backgroundColor"></label>
      <label><span>لون الإطار</span><input type="color" value="${layout.borderColor}" data-editor-layout="borderColor"></label>
      <label><span>هامش أسفل الصفحة (اختياري)</span><input type="text" maxlength="300" data-editor-page-footer value="${escapeHTML(layout.footer)}"></label>
    </div>
    <label class="field"><span>وصف الصفحة (اختياري)</span><textarea rows="2" maxlength="500" data-editor-page-description>${escapeHTML(page.description || "")}</textarea></label>
    <div class="editor-layout-settings">
      <label><span>تاريخ الإتاحة</span><input type="datetime-local" data-editor-page-available value="${cloudDateInput(page.availableAt)}"></label>
      <label class="editor-page-speech-setting"><input type="checkbox" data-editor-page-hidden ${page.hidden ? "checked" : ""}><span>إخفاء عن الطالب</span></label>
      <label class="editor-page-speech-setting"><input type="checkbox" data-editor-page-locked ${page.locked ? "checked" : ""}><span>قفل الصفحة بعد النشر</span></label>
    </div>`;
}

function renderEditorPageNavigation(pageIndex, pageCount) {
  return `<div class="editor-page-footer"><span class="editor-save-state" aria-live="polite">يُحفظ التعديل تلقائيًا على هذا الجهاز.</span>
    <button class="button small secondary" data-action="navigate-editor-page" data-direction="-1" ${pageIndex === 0 ? "disabled" : ""}>الصفحة السابقة</button>
    <button class="button small secondary" data-action="navigate-editor-page" data-direction="1" ${pageIndex >= pageCount - 1 ? "disabled" : ""}>الصفحة التالية</button>
    <label class="editor-page-jump"><span>رقم الصفحة</span><input type="number" min="1" max="${pageCount}" data-go-editor-page value="${pageIndex + 1}" aria-label="رقم الصفحة"></label>
    <button class="button small" data-action="go-editor-page">انتقال</button>
    <button class="button" data-action="preview-editor-page">معاينة الصفحة</button></div>`;
}

function renderYoutubePageEditor(page, pageIndex, pageCount) {
  return `<div class="lesson-page-editor editor-youtube-page">
    ${renderEditorPageSettings(page)}
    <label class="field"><span>رابط فيديو YouTube</span><input type="url" maxlength="2048" data-editor-youtube-url data-page-id="${escapeHTML(page.id)}" value="${escapeHTML(page.youtubeUrl)}" placeholder="https://youtu.be/..."></label>
    <p class="help-text">الصق رابط YouTube عاديًا أو رابط مشاركة أو تضمين.</p>
    <div class="editor-youtube-preview-wrap" aria-live="polite">${renderYoutubePagePreview(page)}</div>
    ${renderEditorPageNavigation(pageIndex, pageCount)}
  </div>`;
}

const LESSON_PAGE_TYPES = [
  ["text", "محتوى نصي"],
  ["youtube", "محتوى فيديو YouTube"],
  ["image", "محتوى صورة"],
  ["html", "محتوى HTML"],
  ["multiple-choice", "أسئلة اختيار من متعدد"],
  ["true-false", "أسئلة صح وخطأ"],
  ["written", "أسئلة كتابية"],
  ["matching", "أسئلة مزاوجة"],
  ["flashcards", "بطاقات تفاعلية"],
  ["audio", "محتوى صوتي"],
];
let lessonEditorSection = "content";

function renderLessonSummaryEditor(lesson) {
  lesson.summary = lesson.summary && typeof lesson.summary === "object" ? lesson.summary : { concepts: "", definitions: "", rules: "", notes: "" };
  return `<section class="lesson-summary-editor">
    <h2>ملخص الدرس المنظم</h2>
    <div class="editor-layout-settings">
      <label class="field full"><span>المفاهيم</span><textarea rows="5" data-summary-field="concepts">${escapeHTML(lesson.summary.concepts || "")}</textarea></label>
      <label class="field full"><span>التعريفات</span><textarea rows="5" data-summary-field="definitions">${escapeHTML(lesson.summary.definitions || "")}</textarea></label>
      <label class="field full"><span>القواعد</span><textarea rows="5" data-summary-field="rules">${escapeHTML(lesson.summary.rules || "")}</textarea></label>
      <label class="field full"><span>ملاحظات مهمة</span><textarea rows="5" data-summary-field="notes">${escapeHTML(lesson.summary.notes || "")}</textarea></label>
    </div>
  </section>`;
}

function renderLessonEditor(lesson) {
  const pages = getLessonPages(lesson);
  const pageIndex = readerPageIndex - 1;
  const page = pages[pageIndex];
  const layout = page ? normalizeLessonPageLayout(page.layout) : null;
  const pageItems = pages.map((item, index) => `
    <div class="editor-page-row" draggable="true" data-editor-page-drag="${index}">
      <button class="editor-page-select ${index === pageIndex ? "active" : ""}" data-action="select-editor-page" data-page-index="${index}">
        <span>${escapeHTML(item.title || `صفحة ${index + 1}`)}</span><small>${escapeHTML(LESSON_PAGE_TYPES.find(([type]) => type === item.pageType)?.[1] || "محتوى نصي")} · صفحة ${index + 2}</small>
      </button>
      <div class="editor-page-order">
        <button class="icon-button" data-action="move-editor-page" data-page-index="${index}" data-direction="-1" aria-label="نقل الصفحة للأعلى" ${index === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-button" data-action="move-editor-page" data-page-index="${index}" data-direction="1" aria-label="نقل الصفحة للأسفل" ${index === pages.length - 1 ? "disabled" : ""}>↓</button>
        <button class="icon-button" data-action="copy-editor-page" data-page-index="${index}" aria-label="نسخ الصفحة">⧉</button>
        <button class="icon-button editor-delete-page" data-action="delete-editor-page" data-page-index="${index}" aria-label="حذف الصفحة">×</button>
      </div>
    </div>`).join("");
  const editor = page
    ? page.pageType === "youtube"
      ? renderYoutubePageEditor(page, pageIndex, pages.length)
      : `<div class="lesson-page-editor">
        ${renderEditorPageSettings(page)}
        ${page.pageType === "image" ? `<div class="editor-page-type-tools"><strong>محتوى صورة</strong><p class="help-text">أضف صورة أو أكثر ثم أدرجها داخل مساحة الصفحة.</p></div>` : ""}
        ${page.pageType === "html" ? `<label class="field"><span>محتوى HTML</span><input type="file" accept=".html,.htm,text/html" data-editor-html-import><small>استورد ملف HTML حتى 1 ميغابايت، أو اكتب المحتوى في مساحة التحرير أدناه.</small></label>` : ""}
        ${["multiple-choice", "true-false", "written", "matching", "flashcards"].includes(page.pageType) ? `<div class="editor-page-type-tools"><strong>${LESSON_PAGE_TYPES.find(([type]) => type === page.pageType)?.[1]}</strong><span>تُحفظ عناصر الصفحة وتُعرض كتفاعل للطالب.</span></div>` : ""}
        ${page.pageType === "audio" ? renderLessonAudioEditor(page) : ""}
        <section class="editor-format-section" aria-label="تنسيق المحتوى">
          <div class="editor-format-heading"><h3>تنسيق المحتوى</h3><span>حدد نصًا أو صورة أو خلية لتطبيق الأدوات</span></div>
          <div class="editor-toolbar">
            <button type="button" class="button small secondary" data-action="open-ai-assistant">مساعد الذكاء الاصطناعي</button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="bold" aria-label="عريض"><strong>ع</strong></button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="italic" aria-label="مائل"><em>م</em></button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="underline" aria-label="تحته خط"><u>خ</u></button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="strikeThrough" aria-label="يتوسطه خط"><s>ش</s></button>
            <button type="button" class="button small secondary" data-action="editor-direction" data-direction="rtl" aria-label="اتجاه من اليمين إلى اليسار">RTL</button>
            <button type="button" class="button small secondary" data-action="editor-direction" data-direction="ltr" aria-label="اتجاه من اليسار إلى اليمين">LTR</button>
            <select data-editor-format="fontFamily" aria-label="نوع الخط">${lessonFontOptionsMarkup(layout.fontFamily)}</select>
            <select data-editor-format="fontSize" aria-label="حجم الخط">${[12, 14, 16, 18, 20, 24, 28, 32, 36].map((size) => `<option value="${size}" ${layout.fontSize === size ? "selected" : ""}>${size}px</option>`).join("")}</select>
            <label class="editor-color-control" title="لون النص"><span>اللون</span><input type="color" value="#26384a" data-editor-format="color" aria-label="لون النص"></label>
            <label class="editor-color-control" title="لون خلفية النص"><span>الخلفية</span><input type="color" value="#fff2a8" data-editor-format="backgroundColor" aria-label="لون خلفية النص"></label>
            <select data-editor-block aria-label="نمط الفقرة"><option value="p">فقرة</option><option value="h1">عنوان 1</option><option value="h2">عنوان 2</option><option value="h3">عنوان 3</option></select>
            <div class="editor-alignment-tools" role="group" aria-label="محاذاة النص">
              <button type="button" class="button small secondary" data-action="editor-command" data-command="justifyRight" aria-label="محاذاة لليمين">يمين</button>
              <button type="button" class="button small secondary" data-action="editor-command" data-command="justifyCenter" aria-label="توسيط">وسط</button>
              <button type="button" class="button small secondary" data-action="editor-command" data-command="justifyLeft" aria-label="محاذاة لليسار">يسار</button>
              <button type="button" class="button small secondary" data-action="editor-command" data-command="justifyFull" aria-label="ضبط النص">ضبط</button>
            </div>
            <button type="button" class="button small secondary" data-action="editor-margin-note">هامش مرجعي</button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="insertUnorderedList" aria-label="قائمة نقطية">• قائمة</button>
            <button type="button" class="button small secondary" data-action="editor-command" data-command="insertOrderedList" aria-label="قائمة رقمية">١. قائمة</button>
            <button type="button" class="button small secondary" data-action="editor-insert-table">＋ جدول</button>
            <button type="button" class="button small secondary" data-action="editor-insert-link">روابط تشعبية</button>
            <button type="button" class="button small secondary" data-action="editor-insert-blockquote">اقتباس</button>
            <button type="button" class="button small secondary" data-action="editor-insert-callout" data-callout="info">معلومات</button>
            <button type="button" class="button small secondary" data-action="editor-insert-callout" data-callout="warning">تنبيه</button>
            <button type="button" class="button small secondary" data-action="editor-insert-callout" data-callout="definition">تعريف</button>
            <button type="button" class="button small secondary" data-action="editor-insert-callout" data-callout="example">مثال</button>
            <button type="button" class="button small secondary" data-action="editor-insert-equation">معادلة</button>
            <button type="button" class="button small secondary" data-action="editor-insert-code">مقطع برمجي</button>
            <button type="button" class="button small secondary" data-action="editor-table" data-table-action="add-row">＋ صف</button>
            <button type="button" class="button small secondary" data-action="editor-table" data-table-action="delete-row">− صف</button>
            <button type="button" class="button small secondary" data-action="editor-table" data-table-action="add-column">＋ عمود</button>
            <button type="button" class="button small secondary" data-action="editor-table" data-table-action="delete-column">− عمود</button>
            <button type="button" class="button small secondary" data-action="trigger-rich-editor-image">إدراج صورة</button>
            <input id="lesson-rich-image" type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-page-id="${escapeHTML(page.id)}" hidden>
            <select data-editor-image-size aria-label="حجم الصورة"><option value="">حجم الصورة</option><option value="25%">25%</option><option value="50%">50%</option><option value="75%">75%</option><option value="100%">100%</option></select>
            <button type="button" class="button small secondary" data-action="editor-image-align" data-alignment="right">صورة يمين</button>
            <button type="button" class="button small secondary" data-action="editor-image-align" data-alignment="center">صورة وسط</button>
            <button type="button" class="button small secondary" data-action="editor-image-align" data-alignment="left">صورة يسار</button>
            <button type="button" class="button small secondary" data-action="editor-insert-symbol" data-symbol="ﷺ">ﷺ</button>
            <button type="button" class="button small secondary" data-action="editor-insert-symbol" data-symbol="﷽">﷽</button>
            <button type="button" class="button small secondary" data-action="editor-insert-symbol" data-symbol="ﷻ">ﷻ</button>
          </div>
        </section>
        <section class="editor-layout-settings" aria-label="إعدادات الصفحة">
          <label><span>الهامش (مم)</span><input type="number" min="8" max="40" step="1" value="${layout.margin}" data-editor-layout="margin"></label>
          <label><span>تباعد السطر</span><input type="number" min="1.2" max="3" step="0.1" value="${layout.lineHeight}" data-editor-layout="lineHeight"></label>
          <label><span>مسافة الفقرات (بكسل)</span><input type="number" min="0" max="40" step="1" value="${layout.paragraphSpacing}" data-editor-layout="paragraphSpacing"></label>
          <label><span>خط الصفحة</span><select data-editor-layout="fontFamily">${lessonFontOptionsMarkup(layout.fontFamily)}</select></label>
          <label><span>حجم خط الصفحة</span><input type="number" min="12" max="36" step="1" value="${layout.fontSize}" data-editor-layout="fontSize"></label>
        </section>
        <label class="editor-page-speech-setting"><input type="checkbox" data-editor-page-speech ${page.textToSpeechEnabled ? "checked" : ""}><span>إضافة زر النطق الآلي لنص الصفحة</span></label>
        <p class="help-text editor-page-speech-help">عند تفعيل الخيار يظهر زر للطالب لقراءة نص هذه الصفحة آليًا.</p>
        <div class="editor-media-tools">
          <button class="button small secondary" data-action="trigger-editor-image">إضافة صورة</button>
          <input id="lesson-page-image" type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-page-id="${escapeHTML(page.id)}" hidden>
          <label class="editor-pinterest-field"><span>رابط صورة أو فيديو Pinterest</span><input type="url" class="editor-pinterest-url" placeholder="رابط المنشور أو صورة i.pinimg.com"><small>تُضمّن روابط Pinterest القياسية والمختصرة داخل الصفحة.</small></label>
          <button class="button small secondary" data-action="insert-editor-pinterest">إضافة من Pinterest</button>
        </div>
        <div class="field editor-text-field"><span>محتوى الصفحة</span></div>
        <section class="lesson-editor-paper" data-orientation="${layout.orientation}" style="--page-background:${layout.backgroundColor};--page-border:${layout.borderColor}" aria-label="محتوى ورقة الدرس — مقاس A4">
          <div class="lesson-editor-content" contenteditable="true" role="textbox" aria-multiline="true" data-page-index="${pageIndex}" data-page-id="${escapeHTML(page.id)}" data-placeholder="اكتب محتوى الصفحة..." style="padding:${layout.margin}mm;font-family:${escapeHTML(lessonFontCss(layout.fontFamily))};font-size:${layout.fontSize}px;line-height:${layout.lineHeight};--reader-paragraph-spacing:${layout.paragraphSpacing}px">${getEditorHtml(page)}</div>
          ${page.pageType === "flashcards" ? renderEditorFlashcards(page, pageIndex) : ""}
          ${page.pageType === "matching" ? renderEditorMatchingQuestions(page, pageIndex) : ""}
          ${["multiple-choice", "true-false"].includes(page.pageType) ? renderEditorMultipleChoiceQuestions(page, page.pageType === "true-false") : ""}
          ${page.pageType === "written" ? renderEditorWritingQuestions(page, pageIndex) : ""}
        </section>
        ${page.pageType === "html" ? `<label class="field"><span>مصدر HTML (اختياري)</span><textarea rows="8" data-editor-html-source>${escapeHTML(page.html || "")}</textarea><small>يُعقّم HTML تلقائيًا قبل عرضه للطلاب.</small></label>` : ""}
        ${page.pageType === "image" ? `<section class="editor-page-media"><h3>الوسائط المضافة</h3>${renderEditorMedia(page, pageIndex)}</section>` : ""}
        ${renderEditorPageNavigation(pageIndex, pages.length)}
      </div>`
    : `<div class="editor-empty-page"><strong>لا توجد صفحات محتوى</strong><span>أضف صفحة جديدة لبدء تحرير الدرس.</span><button class="button" data-action="add-editor-page">＋ إنشاء صفحة</button></div>`;

  const sectionContent = lessonEditorSection === "summary"
    ? renderLessonSummaryEditor(lesson)
    : lessonEditorSection === "book"
      ? `<section class="lesson-summary-editor"><h2>كتاب الدرس</h2><p class="help-text">يمكن إدارة مرجع الدرس وفصوله وصفحه من “بناء الدرس”.</p><button class="button" data-action="open-book-builder">فتح محرر كتاب الدرس</button></section>`
      : editor;

  return `<section class="lesson-screen lesson-editor-screen">
    <header class="reader-header">
      <div class="reader-header-start"><button class="button secondary" data-action="close-lesson-editor">العودة إلى القراءة</button><button class="button secondary" data-action="reader-home">الرئيسية</button></div>
      <nav class="editor-section-tabs" aria-label="أقسام الدرس">
        <button class="button small ${lessonEditorSection === "content" ? "" : "secondary"}" data-action="lesson-editor-section" data-section="content">محتوى الدرس</button>
        <button class="button small ${lessonEditorSection === "summary" ? "" : "secondary"}" data-action="lesson-editor-section" data-section="summary">ملخص الدرس</button>
        <button class="button small ${lessonEditorSection === "book" ? "" : "secondary"}" data-action="lesson-editor-section" data-section="book">كتاب الدرس</button>
      </nav>
      <div class="reader-title"><strong>تحرير: ${escapeHTML(lesson.name)}</strong><span>حفظ تلقائي · A4 · رقم الصفحة تلقائي</span></div>
      <div class="reader-header-actions"><button class="button small secondary" data-action="undo-editor-change">تراجع</button><button class="button small secondary" data-action="redo-editor-change">إعادة</button><button class="button small secondary" data-action="copy-editor-page-other-lesson" ${page ? "" : "disabled"}>استنساخ الصفحة</button></div>
    </header>
    <div class="lesson-editor-layout">
      <aside class="lesson-editor-pages">
        <div class="editor-pages-heading"><h2>صفحات الدرس</h2><div class="editor-page-add-actions"><select id="lesson-page-type-add">${LESSON_PAGE_TYPES.map(([value,label]) => `<option value="${value}">${label}</option>`).join("")}</select><button class="button small" data-action="add-editor-page" data-selected-page-type>＋ صفحة</button></div></div>
        <div class="editor-page-list">${pageItems || `<p class="editor-media-empty">لم تتم إضافة صفحات بعد.</p>`}</div>
      </aside>
      <div class="lesson-editor-workspace">${sectionContent}</div>
    </div>
  </section>`;
}

function addLessonPageImage(file, pageId) {
  if (!file) return;
  if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type)) {
    notify("اختر صورة بصيغة PNG أو JPEG أو GIF أو WebP.");
    return;
  }
  if (file.size > 1_000_000) {
    notify("الحد الأقصى لحجم الصورة 1 ميغابايت.");
    return;
  }
  readSmallFile(file, 1_000_000).then((source) => {
    const lesson = getActiveLesson();
    if (!lesson || readerMode !== "edit") return;
    const page = ensureLessonPages(lesson).find((item) => item.id === pageId);
    if (!page || !isLessonImageDataUrl(source)) {
      notify("تعذر إضافة الصورة إلى الصفحة.");
      return;
    }
    page.media.push({ id: createLessonMediaId(page, "image"), type: "image", src: source, alt: file.name });
    if (save()) notify("تمت إضافة الصورة إلى الصفحة.");
    render();
  }).catch((error) => notify(error.message));
}

function printLessonReader(mode) {
  const screen = $(".lesson-screen");
  if (!screen || typeof window.print !== "function") {
    notify("الطباعة غير متاحة في هذا المتصفح.");
    return;
  }
  if (mode === "all") {
    const lesson = getActiveLesson();
    if (!lesson) return;
    const printPages = renderBookPrintPages(lesson);
    screen.insertAdjacentHTML("beforeend", `<div class="reader-print-all" aria-hidden="true">${printPages}</div>`);
  }
  const printStyle = mode === "all" ? document.createElement("style") : null;
  if (printStyle) {
    printStyle.textContent = getBookPrintCss(getActiveLesson());
    document.head.append(printStyle);
  }
  screen.dataset.printMode = mode;
  try {
    window.print();
  } finally {
    screen.dataset.printMode = "";
    $(".reader-print-all")?.remove();
    printStyle?.remove();
  }
}

function toggleReaderFullscreen() {
  const screen = $(".app-shell");
  if (!screen || !screen.requestFullscreen || !document.exitFullscreen) {
    notify("وضع ملء الشاشة غير مدعوم في هذا المتصفح.");
    return;
  }
  const fullscreenAction = document.fullscreenElement ? document.exitFullscreen() : screen.requestFullscreen();
  fullscreenAction.catch((error) => {
    console.error("تعذر تغيير وضع ملء الشاشة:", error);
    notify("تعذر تغيير وضع ملء الشاشة.");
  });
}

function exitReaderFullscreen() {
  if (document.fullscreenElement !== $(".app-shell")) return;
  document.exitFullscreen().catch((error) => {
    console.error("تعذر إنهاء وضع ملء الشاشة:", error);
    notify("تعذر إنهاء وضع ملء الشاشة.");
  });
}

