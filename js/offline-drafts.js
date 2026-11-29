(function (global) {
  const PREFIX = "itqan-offline-draft-v1:";

  function getKey(studentId, activityId) {
    if (typeof studentId !== "string" || !studentId || typeof activityId !== "string" || !activityId) {
      throw new Error("تعذر تحديد الطالب والنشاط لحفظ المسودة.");
    }
    return `${PREFIX}${encodeURIComponent(studentId)}:${encodeURIComponent(activityId)}`;
  }

  function read(key) {
    const raw = global.localStorage.getItem(key);
    if (raw === null) return null;
    const draft = JSON.parse(raw);
    if (!draft || typeof draft !== "object" || !Array.isArray(draft.answers)
      || typeof draft.studentId !== "string" || typeof draft.activityId !== "string"
      || typeof draft.clientSubmissionId !== "string") {
      throw new Error("تعذر استعادة مسودة محفوظة على هذا الجهاز.");
    }
    return draft;
  }

  function get(studentId, activityId) {
    return read(getKey(studentId, activityId));
  }

  function save(studentId, activityId, answers, options = {}) {
    if (!Array.isArray(answers)) throw new Error("تعذر حفظ إجابات المسودة بصيغة غير صالحة.");
    const key = getKey(studentId, activityId);
    const existing = read(key);
    const draft = {
      studentId,
      activityId,
      answers,
      clientSubmissionId: existing?.clientSubmissionId || `offline-${global.crypto.randomUUID()}`,
      pendingSubmission: options.pendingSubmission === undefined
        ? Boolean(existing?.pendingSubmission)
        : Boolean(options.pendingSubmission),
      updatedAt: new Date().toISOString(),
      revision: global.crypto.randomUUID(),
      syncedAt: null,
    };
    global.localStorage.setItem(key, JSON.stringify(draft));
    return draft;
  }

  function markSynced(studentId, activityId, expectedRevision) {
    const key = getKey(studentId, activityId);
    const draft = read(key);
    if (!draft || draft.revision !== expectedRevision || draft.pendingSubmission) return false;
    draft.syncedAt = new Date().toISOString();
    global.localStorage.setItem(key, JSON.stringify(draft));
    return true;
  }

  function remove(studentId, activityId) {
    global.localStorage.removeItem(getKey(studentId, activityId));
  }

  function list(studentId) {
    if (typeof studentId !== "string" || !studentId) {
      throw new Error("تعذر تحديد حساب الطالب لاستعادة المسودات.");
    }
    const studentPrefix = `${PREFIX}${encodeURIComponent(studentId)}:`;
    const drafts = [];
    for (let index = 0; index < global.localStorage.length; index += 1) {
      const key = global.localStorage.key(index);
      if (!key?.startsWith(studentPrefix)) continue;
      const draft = read(key);
      if (draft.studentId !== studentId) throw new Error("تعذر التحقق من ملكية مسودة محفوظة.");
      drafts.push(draft);
    }
    return drafts;
  }

  async function sync(studentId, { online, saveDraft, submit, excludeActivityIds = [] }) {
    const excluded = new Set(excludeActivityIds);
    const drafts = list(studentId).filter((draft) =>
      draft.pendingSubmission || (!draft.syncedAt && !excluded.has(draft.activityId)));
    if (!online) return { synced: 0, submitted: 0, failures: [], pending: drafts.length };
    const failures = [];
    let synced = 0;
    let submitted = 0;
    for (const draft of drafts) {
      try {
        if (draft.pendingSubmission) {
          await submit(draft);
          remove(studentId, draft.activityId);
          submitted += 1;
        } else {
          await saveDraft(draft);
          markSynced(studentId, draft.activityId, draft.revision);
        }
        synced += 1;
      } catch (error) {
        failures.push({ activityId: draft.activityId, error });
      }
    }
    return { synced, submitted, failures, pending: list(studentId).length };
  }

  global.ItqanOfflineDrafts = Object.freeze({ get, list, markSynced, remove, save, sync });
})(window);
