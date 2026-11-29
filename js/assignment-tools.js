const ASSIGNMENT_TYPE_KEYS = {
  "اختيار من متعدد": "choice",
  "مزاوجة": "matching",
  "كتابة نص": "written",
  "رفع ملف": "file",
  "تسجيل صوت": "audio",
};
const ASSIGNMENT_SUPPORTED_FILE_TYPES = [".pdf", ".doc", ".docx", ".txt", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp3", ".wav", ".ogg", ".webm", ".aac", ".m4a", ".flac"];

let taskRecorder = null;
let taskRecordedFile = null;
let taskAudioStream = null;
let taskAudioChunks = [];
let taskAudioObjectUrl = "";
let taskRecordingTimer = 0;

function createAssignmentContentId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getAssignmentTypeData(task, type) {
  const key = ASSIGNMENT_TYPE_KEYS[type];
  return key ? task?.assignment?.[key] || {} : {};
}

function assignmentOptionMarkup(option, index, mode, correctOptionIds = []) {
  const id = typeof option?.id === "string" && option.id ? option.id : createAssignmentContentId("option");
  return `<div class="assignment-option-row" data-assignment-option-row data-option-id="${escapeHTML(id)}">
    <span class="assignment-option-number">${index + 1}</span>
    <input type="text" data-assignment-option-text value="${escapeHTML(option?.text || "")}" maxlength="300" placeholder="نص الخيار ${index + 1}" required>
    <label class="assignment-correct-option" ${mode === "quiz" ? "" : "hidden"}><input type="checkbox" data-assignment-choice-correct value="${escapeHTML(id)}" ${correctOptionIds.includes(id) ? "checked" : ""} ${mode === "quiz" ? "" : "disabled"}> صحيحة</label>
    <button class="button small danger" type="button" data-action="remove-assignment-option" aria-label="حذف الخيار ${index + 1}" ${index < 2 ? "disabled" : ""}>حذف</button>
  </div>`;
}

function assignmentPairMarkup(pair = {}, index = 0) {
  const id = typeof pair.id === "string" && pair.id ? pair.id : createAssignmentContentId("pair");
  const imageField = (side, label, image) => `<label class="assignment-image-field"><span>صورة ${label} (اختياري)</span><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-assignment-pair-image="${side}">${image ? `<img src="${escapeHTML(image)}" alt="الصورة الحالية للقسم ${label}">` : ""}</label>`;
  return `<article class="assignment-pair-row" data-assignment-pair data-pair-id="${escapeHTML(id)}">
    <div class="assignment-pair-heading"><strong>زوج ${index + 1}</strong><button class="button small danger" type="button" data-action="remove-assignment-pair" ${index < 2 ? "disabled" : ""}>حذف الزوج</button></div>
    <label class="field"><span>بطاقة القسم A</span><input type="text" data-assignment-pair-text="left" maxlength="300" value="${escapeHTML(pair.left || "")}" required></label>
    ${imageField("left", "A", pair.leftImage)}
    <label class="field"><span>بطاقة القسم B المطابقة</span><input type="text" data-assignment-pair-text="right" maxlength="300" value="${escapeHTML(pair.right || "")}" required></label>
    ${imageField("right", "B", pair.rightImage)}
  </article>`;
}

function renderAssignmentTypeFields(task, selectedType) {
  const choice = getAssignmentTypeData(task, "اختيار من متعدد");
  const choiceMode = ["quiz", "poll", "survey"].includes(choice.mode) ? choice.mode : "quiz";
  const choiceOptions = Array.isArray(choice.options) && choice.options.length >= 2
    ? choice.options
    : [{ text: "" }, { text: "" }];
  const correctOptionIds = Array.isArray(choice.correctOptionIds) ? choice.correctOptionIds : [];

  const matching = getAssignmentTypeData(task, "مزاوجة");
  const pairs = Array.isArray(matching.pairs) && matching.pairs.length >= 2
    ? matching.pairs
    : [{}, {}];
  const written = getAssignmentTypeData(task, "كتابة نص");
  const file = getAssignmentTypeData(task, "رفع ملف");
  const audio = getAssignmentTypeData(task, "تسجيل صوت");

  const panel = (type, title, content) => `<fieldset class="assignment-type-panel" data-assignment-type-panel="${escapeHTML(type)}" ${selectedType === type ? "" : "hidden disabled"}>
    <legend>${title}</legend>${content}
  </fieldset>`;

  return `<div class="assignment-type-fields">
    ${panel("اختيار من متعدد", "إعداد السؤال والخيارات", `
      <label class="field full"><span>نص السؤال</span><textarea data-assignment-choice-prompt maxlength="1000" required>${escapeHTML(choice.prompt || "")}</textarea></label>
      <div class="field full assignment-options-field"><div class="assignment-options-heading"><strong>الخيارات (من 2 إلى 10)</strong><button class="button small secondary" type="button" data-action="add-assignment-option">＋ إضافة خيار</button></div>
        <div class="assignment-options-list" data-assignment-options>${choiceOptions.map((option, index) => assignmentOptionMarkup(option, index, choiceMode, correctOptionIds)).join("")}</div>
      </div>
      <label class="field"><span>طريقة السؤال</span><select data-assignment-choice-mode><option value="quiz" ${choiceMode === "quiz" ? "selected" : ""}>اختبار</option><option value="poll" ${choiceMode === "poll" ? "selected" : ""}>تصويت</option><option value="survey" ${choiceMode === "survey" ? "selected" : ""}>استبانة</option></select></label>
      <label class="field assignment-multiple-control"><span><input type="checkbox" data-assignment-multiple-answers ${choice.multipleAnswers ? "checked" : ""}> السماح باختيار أكثر من إجابة</span></label>
      <label class="field full" data-assignment-explanation-label><span>الشرح بعد الإجابة (اختياري)</span><textarea data-assignment-choice-explanation maxlength="1000">${escapeHTML(choice.explanation || "")}</textarea></label>
      <label class="field"><span><input type="checkbox" data-assignment-choice-retry ${choice.allowRetry === false ? "" : "checked"}> السماح بإعادة المحاولة عند الخطأ</span></label>
      <label class="field" data-assignment-withdraw-label ${["poll", "survey"].includes(choiceMode) ? "" : "hidden"}><span><input type="checkbox" data-assignment-choice-withdraw ${choice.allowWithdrawal ? "checked" : ""}> السماح بسحب التصويت أو الاستبانة</span></label>
    `)}
    ${panel("مزاوجة", "بطاقات القسمين A وB", `
      <label class="field full"><span>تعليمات السؤال</span><input type="text" data-assignment-matching-prompt maxlength="500" value="${escapeHTML(matching.prompt || "صل كل بطاقة في القسم A بما يناسبها في القسم B.")}" required></label>
      <div class="field full assignment-pairs-field"><div class="assignment-pairs-heading"><strong>أزواج البطاقات</strong><button class="button small secondary" type="button" data-action="add-assignment-pair">＋ إضافة زوج</button></div>
        <div class="assignment-pairs-list" data-assignment-pairs>${pairs.map((pair, index) => assignmentPairMarkup(pair, index)).join("")}</div>
      </div>
      <label class="field"><span><input type="checkbox" data-assignment-matching-shuffle ${matching.shuffle === false ? "" : "checked"}> خلط بطاقات القسم B عشوائيًا</span></label>
      <label class="field"><span><input type="checkbox" data-assignment-matching-retry ${matching.allowRetry === false ? "" : "checked"}> السماح بإعادة المحاولة عند الخطأ</span></label>
    `)}
    ${panel("كتابة نص", "إعداد السؤال الكتابي", `
      <label class="field full"><span>نص السؤال</span><textarea data-assignment-written-prompt maxlength="1000" required>${escapeHTML(written.prompt || "")}</textarea></label>
      <label class="field full"><span>الإجابات المقبولة (كل إجابة في سطر)</span><textarea data-assignment-written-answers maxlength="1500" placeholder="اكتب إجابة مقبولة في كل سطر" required>${escapeHTML(Array.isArray(written.answers) ? written.answers.join("\\n") : "")}</textarea></label>
      <label class="field full"><span>تلميح اختياري</span><textarea data-assignment-written-hint maxlength="500">${escapeHTML(written.hint || "")}</textarea></label>
      <label class="field full"><span><input type="checkbox" data-assignment-written-retry ${written.allowRetry === false ? "" : "checked"}> السماح بإعادة المحاولة عند الخطأ</span></label>
    `)}
    ${panel("رفع ملف", "إعداد تسليم الملفات", `
      <label class="field full"><span>تعليمات رفع الملف</span><textarea data-assignment-file-instructions maxlength="1000">${escapeHTML(file.instructions || "")}</textarea></label>
      <label class="field full"><span>الامتدادات المسموحة (افصل بينها بفاصلة)</span><input type="text" data-assignment-file-types value="${escapeHTML(file.types || ".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp")}" placeholder=".pdf,.docx,.png" required></label>
      <label class="field"><span>الحجم الأقصى لكل ملف (ميغابايت، حتى 1.5 في النسخة المحلية)</span><input type="number" data-assignment-file-size min="0.1" max="1.5" step="0.1" value="${Number(file.maxSizeMb) || 1.5}" required></label>
      <label class="field"><span><input type="checkbox" data-assignment-file-multiple ${file.multiple ? "checked" : ""}> السماح برفع أكثر من ملف</span></label>
      <label class="field full"><span><input type="checkbox" data-assignment-file-required ${file.required === false ? "" : "checked"}> إلزام الطالب بإرفاق ملف</span></label>
    `)}
    ${panel("تسجيل صوت", "إعداد التسجيل الصوتي", `
      <label class="field full"><span>تعليمات التسجيل</span><textarea data-assignment-audio-instructions maxlength="1000">${escapeHTML(audio.instructions || "")}</textarea></label>
      <label class="field"><span>المدة القصوى (ثانية)</span><input type="number" data-assignment-audio-duration min="5" max="120" step="5" value="${Math.max(5, Math.min(120, Number(audio.maxDurationSeconds) || 60))}" required></label>
      <label class="field"><span><input type="checkbox" data-assignment-audio-retake ${audio.allowRetake === false ? "" : "checked"}> السماح بإعادة التسجيل قبل الإرسال</span></label>
      <label class="field full"><span><input type="checkbox" data-assignment-audio-required ${audio.required === false ? "" : "checked"}> إلزام الطالب بإرسال تسجيل</span></label>
      <p class="help-text full">يتطلب التسجيل إذن استخدام الميكروفون من المتصفح. يمكن إرفاق ملف صوتي بديل عند تعذر التسجيل.</p>
    `)}
  </div>`;
}

function updateAssignmentTaskTypePanels(form) {
  const type = $("[data-assignment-type-select]", form)?.value;
  $$("[data-assignment-type-panel]", form).forEach((panel) => {
    const active = panel.dataset.assignmentTypePanel === type;
    panel.hidden = !active;
    panel.disabled = !active;
  });
  updateAssignmentChoiceMode(form);
}

function updateAssignmentChoiceMode(form) {
  const panel = $('[data-assignment-type-panel="اختيار من متعدد"]', form);
  if (!panel) return;
  const mode = $("[data-assignment-choice-mode]", panel)?.value || "quiz";
  panel.querySelectorAll(".assignment-correct-option").forEach((label) => {
    label.hidden = mode !== "quiz";
    const input = $("[data-assignment-choice-correct]", label);
    if (input) input.disabled = mode !== "quiz";
  });
  const multiple = $("[data-assignment-multiple-answers]", panel);
  if (multiple) multiple.disabled = false;
  const explanation = $("[data-assignment-explanation-label]", panel);
  if (explanation) explanation.hidden = mode !== "quiz";
  const withdrawal = $("[data-assignment-withdraw-label]", panel);
  if (withdrawal) withdrawal.hidden = !["poll", "survey"].includes(mode);
}

function updateAssignmentOptionRows(list) {
  const rows = $$("[data-assignment-option-row]", list);
  rows.forEach((row, index) => {
    $(".assignment-option-number", row).textContent = String(index + 1);
    const input = $("[data-assignment-option-text]", row);
    input.placeholder = `نص الخيار ${index + 1}`;
    const remove = $('[data-action="remove-assignment-option"]', row);
    remove.disabled = rows.length <= 2;
    remove.setAttribute("aria-label", `حذف الخيار ${index + 1}`);
  });
}

function addAssignmentOption() {
  const list = $("[data-assignment-options]", $("#modal-root"));
  if (!list) return;
  const count = $$("[data-assignment-option-row]", list).length;
  if (count >= 10) {
    notify("يمكن إضافة 10 خيارات كحد أقصى.");
    return;
  }
  const mode = $("[data-assignment-choice-mode]", $("#modal-root"))?.value || "quiz";
  list.insertAdjacentHTML("beforeend", assignmentOptionMarkup({}, count, mode));
}

function removeAssignmentOption(target) {
  const list = target.closest("[data-assignment-options]");
  const rows = $$("[data-assignment-option-row]", list);
  if (rows.length <= 2) return;
  target.closest("[data-assignment-option-row]")?.remove();
  updateAssignmentOptionRows(list);
}

function updateAssignmentPairRows(list) {
  const rows = $$("[data-assignment-pair]", list);
  rows.forEach((row, index) => {
    $(".assignment-pair-heading strong", row).textContent = `زوج ${index + 1}`;
    $('[data-action="remove-assignment-pair"]', row).disabled = rows.length <= 2;
  });
}

function addAssignmentPair() {
  const list = $("[data-assignment-pairs]", $("#modal-root"));
  if (!list) return;
  const count = $$("[data-assignment-pair]", list).length;
  if (count >= 20) {
    notify("يمكن إضافة 20 زوجًا كحد أقصى.");
    return;
  }
  list.insertAdjacentHTML("beforeend", assignmentPairMarkup({}, count));
}

function removeAssignmentPair(target) {
  const list = target.closest("[data-assignment-pairs]");
  const rows = $$("[data-assignment-pair]", list);
  if (rows.length <= 2) return;
  target.closest("[data-assignment-pair]")?.remove();
  updateAssignmentPairRows(list);
}

function shuffleAssignmentMatching(target) {
  const question = target.closest("[data-assignment-matching-question]");
  const cards = [...$$("[data-assignment-match-card]", question)];
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[randomIndex]] = [cards[randomIndex], cards[index]];
  }
  const list = $("[data-assignment-match-list]", question);
  cards.forEach((card) => list.append(card));
  const optionLists = $$("[data-assignment-match-select]", question);
  optionLists.forEach((select) => {
    const selected = select.value;
    const placeholder = select.querySelector('option[value=""]');
    const options = [...select.options].filter((option) => option.value);
    for (let index = options.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [options[index], options[randomIndex]] = [options[randomIndex], options[index]];
    }
    select.replaceChildren(placeholder, ...options);
    select.value = selected;
  });
}

async function serializeAssignmentTaskData(form, type, task) {
  if (type === "اختيار من متعدد") {
    const panel = $('[data-assignment-type-panel="اختيار من متعدد"]', form);
    const prompt = $("[data-assignment-choice-prompt]", panel).value.trim();
    const mode = $("[data-assignment-choice-mode]", panel).value;
    const options = $$("[data-assignment-option-row]", panel).map((row) => ({
      id: row.dataset.optionId || createAssignmentContentId("option"),
      text: $("[data-assignment-option-text]", row).value.trim(),
      correct: $("[data-assignment-choice-correct]", row)?.checked || false,
    }));
    if (!prompt || options.length < 2 || options.length > 10 || options.some((option) => !option.text)) {
      notify("أدخل نص السؤال واكمل خيارين على الأقل، وبحد أقصى 10 خيارات.");
      return null;
    }
    const normalizedOptions = options.map((option) => normalizeLearningAnswer(option.text));
    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
      notify("يجب أن تكون خيارات السؤال مختلفة.");
      return null;
    }
    const correctOptionIds = mode === "quiz" ? options.filter((option) => option.correct).map((option) => option.id) : [];
    const multipleAnswers = $("[data-assignment-multiple-answers]", panel).checked;
    if (mode === "quiz" && (!correctOptionIds.length || (!multipleAnswers && correctOptionIds.length !== 1))) {
      notify(multipleAnswers ? "حدد إجابة صحيحة واحدة على الأقل." : "حدد إجابة صحيحة واحدة، أو فعّل تعدد الإجابات.");
      return null;
    }
    return { choice: {
      prompt, mode, options: options.map(({ id, text }) => ({ id, text })),
      correctOptionIds, multipleAnswers,
      explanation: $("[data-assignment-choice-explanation]", panel).value.trim(),
      allowRetry: $("[data-assignment-choice-retry]", panel).checked,
      allowWithdrawal: $("[data-assignment-choice-withdraw]", panel).checked,
    } };
  }

  if (type === "مزاوجة") {
    const panel = $('[data-assignment-type-panel="مزاوجة"]', form);
    const prompt = $("[data-assignment-matching-prompt]", panel).value.trim();
    const previousPairs = getAssignmentTypeData(task, type).pairs || [];
    const rows = $$("[data-assignment-pair]", panel);
    if (!prompt || rows.length < 2) {
      notify("أدخل تعليمات السؤال وزوجين على الأقل.");
      return null;
    }
    const pairs = [];
    let totalImageBytes = 0;
    try {
      for (const row of rows) {
        const id = row.dataset.pairId || createAssignmentContentId("pair");
        const previous = previousPairs.find((pair) => pair.id === id) || {};
        const left = $("[data-assignment-pair-text='left']", row).value.trim();
        const right = $("[data-assignment-pair-text='right']", row).value.trim();
        if (!left || !right) {
          notify("أكمل نصوص البطاقات في القسمين A وB.");
          return null;
        }
        const images = {};
        for (const side of ["left", "right"]) {
          const file = $(`[data-assignment-pair-image="${side}"]`, row).files?.[0];
          if (file) {
            if (!/^image\/(?:png|jpeg|gif|webp)$/i.test(file.type) || file.size > 1_000_000) {
              notify("صور بطاقات المزاوجة يجب أن تكون PNG أو JPEG أو GIF أو WebP وبحد أقصى 1 ميغابايت.");
              return null;
            }
            totalImageBytes += file.size;
            if (totalImageBytes > 1_500_000) {
              notify("مجموع صور بطاقات المزاوجة يجب ألا يتجاوز 1.5 ميغابايت في النسخة المحلية.");
              return null;
            }
            images[side] = await readSmallFile(file, 1_000_000);
          } else {
            images[side] = previous[`${side}Image`] || "";
          }
        }
        pairs.push({
          id, left, right,
          leftImage: images.left, leftImageName: $("[data-assignment-pair-image='left']", row).files?.[0]?.name || previous.leftImageName || "",
          rightImage: images.right, rightImageName: $("[data-assignment-pair-image='right']", row).files?.[0]?.name || previous.rightImageName || "",
        });
      }
    } catch (error) {
      notify(error.message);
      return null;
    }
    return { matching: {
      prompt, pairs,
      shuffle: $("[data-assignment-matching-shuffle]", panel).checked,
      allowRetry: $("[data-assignment-matching-retry]", panel).checked,
    } };
  }

  if (type === "كتابة نص") {
    const panel = $('[data-assignment-type-panel="كتابة نص"]', form);
    const prompt = $("[data-assignment-written-prompt]", panel).value.trim();
    const answers = $("[data-assignment-written-answers]", panel).value.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    if (!prompt || !answers.length) {
      notify("أدخل السؤال وإجابة مقبولة واحدة على الأقل.");
      return null;
    }
    return { written: {
      prompt, answers: [...new Set(answers)],
      hint: $("[data-assignment-written-hint]", panel).value.trim(),
      allowRetry: $("[data-assignment-written-retry]", panel).checked,
    } };
  }

  if (type === "رفع ملف") {
    const panel = $('[data-assignment-type-panel="رفع ملف"]', form);
    const types = $("[data-assignment-file-types]", panel).value.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
    const maxSizeMb = Number($("[data-assignment-file-size]", panel).value);
    if (!types.length || types.some((item) => !ASSIGNMENT_SUPPORTED_FILE_TYPES.includes(item)) || !Number.isFinite(maxSizeMb) || maxSizeMb < 0.1 || maxSizeMb > 1.5) {
      notify("أدخل امتدادات صحيحة وحجمًا أقصى بين 0.1 و1.5 ميغابايت.");
      return null;
    }
    return { file: {
      instructions: $("[data-assignment-file-instructions]", panel).value.trim(),
      types: [...new Set(types)].join(","),
      maxSizeMb,
      multiple: $("[data-assignment-file-multiple]", panel).checked,
      required: $("[data-assignment-file-required]", panel).checked,
    } };
  }

  if (type === "تسجيل صوت") {
    const panel = $('[data-assignment-type-panel="تسجيل صوت"]', form);
    const maxDurationSeconds = Number($("[data-assignment-audio-duration]", panel).value);
    if (!Number.isInteger(maxDurationSeconds) || maxDurationSeconds < 5 || maxDurationSeconds > 120) {
      notify("حدد مدة تسجيل بين 5 و120 ثانية.");
      return null;
    }
    return { audio: {
      instructions: $("[data-assignment-audio-instructions]", panel).value.trim(),
      maxDurationSeconds,
      allowRetake: $("[data-assignment-audio-retake]", panel).checked,
      required: $("[data-assignment-audio-required]", panel).checked,
    } };
  }

  return null;
}

function currentStudentTaskSubmission(task) {
  return (state.submissions[task.id] || []).filter((submission) => submission.studentId === state.currentStudentId).slice(-1)[0] || null;
}

function assignmentTaskAnswerMarkup(task) {
  const config = getAssignmentTypeData(task, task.type);
  if (!Object.keys(config).length) return "";
  const previous = currentStudentTaskSubmission(task);
  if (task.type === "اختيار من متعدد") {
    const options = Array.isArray(config.options) ? config.options : [];
    if (!config.prompt || options.length < 2) return "";
    const multiple = config.multipleAnswers === true;
    const selected = previous?.responseOptionIds || [];
    return `<section class="task-assignment-question">
      <span class="task-question-kind">${config.mode === "poll" ? "تصويت" : config.mode === "survey" ? "استبانة" : "اختيار من متعدد"}</span>
      <h3>${escapeHTML(config.prompt)}</h3>
      <div class="task-assignment-options">${options.map((option, index) => `<label class="task-assignment-option">
        <input type="${multiple ? "checkbox" : "radio"}" name="taskChoice" value="${escapeHTML(option.id)}" ${selected.includes(option.id) ? "checked" : ""}>
        <span>${escapeHTML(option.text)}</span><i>${index + 1}</i>
      </label>`).join("")}</div>
      ${config.explanation ? `<p class="task-assignment-explanation" data-task-explanation hidden>${escapeHTML(config.explanation)}</p>` : ""}
      ${config.mode === "poll" || config.mode === "survey" ? `<p class="help-text">${config.allowWithdrawal ? "يمكنك سحب مشاركتك قبل انتهاء المحاولات." : "لن تتمكن من سحب مشاركتك بعد الإرسال."}</p>` : ""}
      <p class="task-answer-feedback" data-task-answer-feedback role="status" aria-live="polite"></p>
    </section>`;
  }
  if (task.type === "مزاوجة") {
    const pairs = Array.isArray(config.pairs) ? config.pairs : [];
    if (!config.prompt || pairs.length < 2) return "";
    const order = [...pairs];
    if (config.shuffle !== false) {
      for (let index = order.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
      }
    }
    const previousMatches = previous?.matchingAnswers || {};
    return `<section class="task-assignment-question assignment-matching-question" data-assignment-matching-question>
      <h3>${escapeHTML(config.prompt)}</h3>
      <div class="assignment-matching-columns">
        <section><h4>القسم A — اختر المطابقة</h4><div class="assignment-matching-items">${pairs.map((pair) => `<label class="assignment-match-row">
          <span class="assignment-match-card">${pair.leftImage ? `<img src="${escapeHTML(pair.leftImage)}" alt="" loading="lazy" decoding="async">` : ""}${escapeHTML(pair.left)}</span>
          <select name="taskMatch-${escapeHTML(pair.id)}" data-assignment-match-select required><option value="">اختر البطاقة المناسبة</option>${order.map((choice) => `<option value="${escapeHTML(choice.id)}" ${previousMatches[pair.id] === choice.id ? "selected" : ""}>${escapeHTML(choice.right)}</option>`).join("")}</select>
        </label>`).join("")}</div></section>
        <section><div class="assignment-matching-heading"><h4>بطاقات القسم B</h4>${config.shuffle !== false ? `<button class="button small secondary" type="button" data-action="shuffle-assignment-matching">ترتيب عشوائي</button>` : ""}</div>
          <div class="assignment-matching-items" data-assignment-match-list>${order.map((pair) => `<div class="assignment-match-card" data-assignment-match-card data-assignment-card-id="${escapeHTML(pair.id)}">${pair.rightImage ? `<img src="${escapeHTML(pair.rightImage)}" alt="" loading="lazy" decoding="async">` : ""}${escapeHTML(pair.right)}</div>`).join("")}</div>
        </section>
      </div><p class="task-answer-feedback" data-task-answer-feedback role="status" aria-live="polite"></p>
    </section>`;
  }
  if (task.type === "كتابة نص") {
    if (!config.prompt || !Array.isArray(config.answers) || !config.answers.length) return "";
    const hintId = `${task.id}-assignment-hint`;
    return `<section class="task-assignment-question">
      <h3>${escapeHTML(config.prompt)}</h3>
      <label class="field full"><span>اكتب إجابتك</span><textarea name="taskWrittenAnswer" maxlength="1000" rows="4" required>${escapeHTML(previous?.answer || "")}</textarea></label>
      ${config.hint ? `<button class="button small secondary task-hint-toggle" type="button" data-action="toggle-assignment-hint" aria-expanded="false" aria-controls="${escapeHTML(hintId)}">عرض التلميح</button><p class="task-assignment-hint" id="${escapeHTML(hintId)}" hidden>${escapeHTML(config.hint)}</p>` : ""}
      <p class="task-answer-feedback" data-task-answer-feedback role="status" aria-live="polite"></p>
    </section>`;
  }
  if (task.type === "رفع ملف") {
    const accept = String(config.types || ".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp").replace(/[^a-z0-9.,]/gi, "");
    return `<section class="task-assignment-question">
      ${config.instructions ? `<p>${escapeHTML(config.instructions)}</p>` : ""}
      <label class="field full"><span>الملف المطلوب (${escapeHTML(config.types || "ملفات مسموحة")}, حد أقصى ${Number(config.maxSizeMb) || 1.5} ميغابايت لكل ملف)</span>
        <input name="taskFiles" type="file" accept="${escapeHTML(accept)}" ${config.multiple ? "multiple" : ""} ${config.required === false ? "" : "required"}>
      </label><p class="help-text">الحد الإجمالي لملفات التسليم في النسخة المحلية 1.5 ميغابايت.</p><p class="task-answer-feedback" data-task-answer-feedback role="status" aria-live="polite"></p>
    </section>`;
  }
  if (task.type === "تسجيل صوت") {
    const supported = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
    return `<section class="task-assignment-question task-audio-question">
      ${config.instructions ? `<p>${escapeHTML(config.instructions)}</p>` : ""}
      <p class="help-text">الحد الأقصى للتسجيل ${Math.max(5, Math.min(120, Number(config.maxDurationSeconds) || 60))} ثانية وحجم الملف 1.5 ميغابايت. ${supported ? "اسمح باستخدام الميكروفون لبدء التسجيل." : "تعذر استخدام التسجيل المباشر في هذا المتصفح؛ أرفق ملفًا صوتيًا."}</p>
      <div class="task-audio-controls">
        <button class="button small" type="button" data-action="start-task-recording" data-max-duration="${Math.max(5, Math.min(120, Number(config.maxDurationSeconds) || 60))}" ${supported ? "" : "disabled"}>بدء التسجيل</button>
        <button class="button small secondary" type="button" data-action="stop-task-recording" disabled>إيقاف التسجيل</button>
        ${config.allowRetake !== false ? `<button class="button small ghost" type="button" data-action="clear-task-recording">إعادة التسجيل</button>` : ""}
      </div>
      <p class="task-audio-status" data-task-recording-status role="status" aria-live="polite">لم يبدأ التسجيل.</p>
      <audio data-task-audio-preview controls hidden></audio>
      <label class="field full"><span>أو إرفاق ملف صوتي</span><input name="taskAudioFile" type="file" accept="audio/*" ${config.required === false ? "" : ""}></label>
      <p class="task-answer-feedback" data-task-answer-feedback role="status" aria-live="polite"></p>
    </section>`;
  }
  return "";
}

function showTaskAssignmentFeedback(form, message, correct = false) {
  const feedback = $("[data-task-answer-feedback]", form);
  if (!feedback) return;
  feedback.textContent = message;
  feedback.className = `task-answer-feedback ${correct ? "correct" : "incorrect"}`;
  const explanation = $("[data-task-explanation]", form);
  if (explanation) explanation.hidden = false;
  const submit = $('button[type="submit"]', form);
  if (submit && !correct) submit.textContent = "إعادة المحاولة";
}

function getTaskAssignmentResponse(task, formData, form) {
  const config = getAssignmentTypeData(task, task.type);
  if (!Object.keys(config).length) return null;

  let response = { answer: "", correct: null };
  if (task.type === "اختيار من متعدد") {
    const selectedIds = formData.getAll("taskChoice").map(String);
    if (!selectedIds.length) {
      notify("اختر إجابة قبل الإرسال.");
      return { invalid: true };
    }
    const options = config.options || [];
    response.responseOptionIds = selectedIds;
    response.answer = selectedIds.map((id) => options.find((option) => option.id === id)?.text || "").filter(Boolean).join("، ");
    response.mode = config.mode;
    if (config.mode === "quiz") {
      const correct = [...(config.correctOptionIds || [])].sort();
      response.correct = correct.length === selectedIds.length && correct.every((id, index) => id === [...selectedIds].sort()[index]);
      if (!response.correct && config.allowRetry !== false) {
        showTaskAssignmentFeedback(form, "إجابة غير صحيحة. راجع اختيارك وحاول مرة أخرى.");
        return { retry: true };
      }
      const correctAnswer = options.filter((option) => correct.includes(option.id)).map((option) => option.text).join("، ");
      showTaskAssignmentFeedback(form, response.correct ? "إجابة صحيحة." : `إجابة غير صحيحة. الإجابة الصحيحة: ${correctAnswer}`, response.correct);
      response.correctAnswer = correctAnswer;
    } else showTaskAssignmentFeedback(form, "تم تسجيل مشاركتك.", true);
    return response;
  }

  if (task.type === "مزاوجة") {
    const pairs = config.pairs || [];
    const matchingAnswers = {};
    pairs.forEach((pair) => { matchingAnswers[pair.id] = String(formData.get(`taskMatch-${pair.id}`) || ""); });
    if (Object.values(matchingAnswers).some((value) => !value)) {
      notify("أكمل مطابقة جميع بطاقات القسم A.");
      return { invalid: true };
    }
    response.matchingAnswers = matchingAnswers;
    response.correct = pairs.every((pair) => matchingAnswers[pair.id] === pair.id);
    response.answer = pairs.map((pair) => `${pair.left} ← ${pairs.find((item) => item.id === matchingAnswers[pair.id])?.right || ""}`).join("\n");
    response.correctAnswer = pairs.map((pair) => `${pair.left} ← ${pair.right}`).join("\n");
    if (!response.correct && config.allowRetry !== false) {
      showTaskAssignmentFeedback(form, "بعض المطابقات غير صحيحة. حاول مرة أخرى.");
      return { retry: true };
    }
    showTaskAssignmentFeedback(form, response.correct ? "جميع المطابقات صحيحة." : "توجد مطابقة غير صحيحة.", response.correct);
    return response;
  }

  if (task.type === "كتابة نص") {
    const answer = String(formData.get("taskWrittenAnswer") || "").trim();
    if (!answer) {
      notify("اكتب إجابتك قبل الإرسال.");
      return { invalid: true };
    }
    response.answer = answer;
    response.correct = (config.answers || []).some((accepted) => normalizeLearningAnswer(accepted) === normalizeLearningAnswer(answer));
    response.correctAnswer = config.answers[0] || "";
    if (!response.correct && config.allowRetry !== false) {
      showTaskAssignmentFeedback(form, config.hint ? `إجابة غير صحيحة. التلميح: ${config.hint}` : "إجابة غير صحيحة. حاول مرة أخرى.");
      return { retry: true };
    }
    showTaskAssignmentFeedback(form, response.correct ? "إجابة صحيحة." : "تم تسجيل الإجابة للمراجعة.", response.correct);
    return response;
  }

  if (task.type === "رفع ملف") {
    const files = formData.getAll("taskFiles").filter((file) => file instanceof File && file.size);
    if (config.required !== false && !files.length) {
      notify("أرفق الملف المطلوب قبل الإرسال.");
      return { invalid: true };
    }
    if (!config.multiple && files.length > 1) {
      notify("يسمح هذا الواجب بملف واحد فقط.");
      return { invalid: true };
    }
    const extensions = String(config.types || "").split(",").map((type) => type.trim().toLowerCase()).filter(Boolean);
    const maxSize = Math.min(1_500_000, Math.max(100_000, Number(config.maxSizeMb) * 1_000_000 || 1_500_000));
    if (files.some((file) => file.size > maxSize || !extensions.some((extension) => file.name.toLowerCase().endsWith(extension)))) {
      notify(`تحقق من امتداد الملف وحجمه؛ الحد الأقصى ${Number(config.maxSizeMb) || 1.5} ميغابايت.`);
      return { invalid: true };
    }
    response.files = files;
    response.answer = files.map((file) => file.name).join("، ");
    return response;
  }

  if (task.type === "تسجيل صوت") {
    const audio = taskRecordedFile || formData.get("taskAudioFile");
    if (!(audio instanceof File) || !audio.size) {
      if (config.required !== false) {
        notify("سجّل إجابتك أو أرفق ملفًا صوتيًا قبل الإرسال.");
        return { invalid: true };
      }
      return response;
    }
    if (!audio.type.startsWith("audio/") || audio.size > 1_500_000) {
      notify("أرفق ملفًا صوتيًا مدعومًا بحجم لا يتجاوز 1.5 ميغابايت.");
      return { invalid: true };
    }
    response.audio = audio;
    response.answer = `تسجيل صوتي: ${audio.name}`;
    return response;
  }
  return response;
}

function resetTaskRecording() {
  window.clearTimeout(taskRecordingTimer);
  taskRecordingTimer = 0;
  if (taskRecorder) {
    const recorder = taskRecorder;
    taskRecorder = null;
    if (recorder.state !== "inactive") recorder.stop();
  }
  taskAudioStream?.getTracks().forEach((track) => track.stop());
  taskAudioStream = null;
  taskAudioChunks = [];
  taskRecordedFile = null;
  if (taskAudioObjectUrl) URL.revokeObjectURL(taskAudioObjectUrl);
  taskAudioObjectUrl = "";
}

async function startTaskRecording(target) {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    notify("التسجيل المباشر غير مدعوم هنا. أرفق ملفًا صوتيًا بدلًا منه.");
    return;
  }
  if (taskRecorder) return;
  resetTaskRecording();
  const form = target.closest("form");
  const fileInput = $('[name="taskAudioFile"]', form);
  if (fileInput) fileInput.value = "";
  const status = $("[data-task-recording-status]", form);
  try {
    taskAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    taskAudioChunks = [];
    const recorder = new MediaRecorder(taskAudioStream);
    taskRecorder = recorder;
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) taskAudioChunks.push(event.data);
    });
    recorder.addEventListener("stop", () => {
      taskAudioStream?.getTracks().forEach((track) => track.stop());
      taskAudioStream = null;
      if (taskRecorder !== recorder) return;
      taskRecorder = null;
      const mimeType = (recorder.mimeType || "audio/webm").split(";")[0] || "audio/webm";
      const blob = new Blob(taskAudioChunks, { type: mimeType });
      taskAudioChunks = [];
      if (!blob.size || blob.size > 1_500_000) {
        taskRecordedFile = null;
        notify("تعذر حفظ التسجيل أو تجاوز حجمه 1.5 ميغابايت.");
        if (status) status.textContent = "تعذر حفظ التسجيل. أعد التسجيل بمدة أقصر.";
      } else {
        const extension = mimeType.includes("ogg") ? "ogg" : mimeType.includes("mpeg") ? "mp3" : "webm";
        taskRecordedFile = new File([blob], `تسجيل-${Date.now()}.${extension}`, { type: mimeType });
        const preview = $("[data-task-audio-preview]", form);
        if (taskAudioObjectUrl) URL.revokeObjectURL(taskAudioObjectUrl);
        taskAudioObjectUrl = URL.createObjectURL(blob);
        if (preview) {
          preview.src = taskAudioObjectUrl;
          preview.hidden = false;
        }
        if (status) status.textContent = "اكتمل التسجيل ويمكنك الاستماع إليه قبل الإرسال.";
      }
      const start = $('[data-action="start-task-recording"]', form);
      const stop = $('[data-action="stop-task-recording"]', form);
      const allowRetake = Boolean($('[data-action="clear-task-recording"]', form));
      if (start) start.disabled = !allowRetake && Boolean(taskRecordedFile);
      if (stop) stop.disabled = true;
    });
    recorder.addEventListener("error", () => {
      resetTaskRecording();
      notify("حدث خطأ أثناء تسجيل الصوت.");
    });
    recorder.start();
    target.disabled = true;
    const stop = $('[data-action="stop-task-recording"]', form);
    if (stop) stop.disabled = false;
    if (status) status.textContent = "جارٍ التسجيل...";
    const maxDuration = Math.max(5, Math.min(120, Number(target.dataset.maxDuration) || 60));
    taskRecordingTimer = window.setTimeout(() => {
      if (taskRecorder === recorder && recorder.state === "recording") recorder.stop();
    }, maxDuration * 1000);
  } catch (error) {
    resetTaskRecording();
    console.error("تعذر بدء تسجيل الواجب:", error);
    notify("تعذر الوصول إلى الميكروفون. تحقق من إذن المتصفح أو أرفق ملفًا صوتيًا.");
  }
}

function stopTaskRecording() {
  window.clearTimeout(taskRecordingTimer);
  taskRecordingTimer = 0;
  if (taskRecorder && taskRecorder.state === "recording") taskRecorder.stop();
}

function clearTaskRecording(target) {
  resetTaskRecording();
  const form = target.closest("form");
  const fileInput = $('[name="taskAudioFile"]', form);
  if (fileInput) fileInput.value = "";
  const preview = $("[data-task-audio-preview]", form);
  const status = $("[data-task-recording-status]", form);
  const start = $('[data-action="start-task-recording"]', form);
  const stop = $('[data-action="stop-task-recording"]', form);
  if (preview) {
    preview.removeAttribute("src");
    preview.hidden = true;
  }
  if (status) status.textContent = "لم يبدأ التسجيل.";
  if (start) start.disabled = false;
  if (stop) stop.disabled = true;
}

function withdrawTaskResponse(taskId) {
  const task = state.homework.find((item) => item.id === taskId);
  const choice = getAssignmentTypeData(task, "اختيار من متعدد");
  if (!task || !["poll", "survey"].includes(choice.mode) || !choice.allowWithdrawal) return;
  const records = state.submissions[taskId] || [];
  const removedCount = records.filter((record) => record.studentId === state.currentStudentId).length;
  if (!removedCount) return;
  const previousSubmissions = [...records];
  const previousCompletions = [...(state.completions[taskId] || [])];
  const attemptKey = `${state.currentStudentId}:${taskId}`;
  const previousAttempts = state.attempts[attemptKey] || 0;
  state.submissions[taskId] = records.filter((record) => record.studentId !== state.currentStudentId);
  state.completions[taskId] = previousCompletions.filter((studentId) => studentId !== state.currentStudentId);
  state.attempts[attemptKey] = Math.max(0, previousAttempts - removedCount);
  if (!state.submissions[taskId].length) delete state.submissions[taskId];
  if (!save()) {
    state.submissions[taskId] = previousSubmissions;
    state.completions[taskId] = previousCompletions;
    state.attempts[attemptKey] = previousAttempts;
    return;
  }
  if ($(".modal")) closeModal();
  render();
  notify("تم سحب المشاركة، ويمكنك الإجابة من جديد.");
}
