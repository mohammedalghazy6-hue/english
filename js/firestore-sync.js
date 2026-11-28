const CLOUD_CHUNK_BYTES = 384 * 1024;
const CLOUD_RECORD_CONCURRENCY = 8;
const HIDDEN_CONTENT_DATE = new Date("9999-12-31T23:59:59.999Z");

export async function withFirestoreReadContext(operation, read) {
  try {
    return await read();
  } catch (error) {
    if (error?.code !== "permission-denied" || error.firestoreOperation) throw error;
    const contextualError = new Error(`رفضت قواعد Firestore قراءة ${operation}.`);
    contextualError.code = error.code;
    contextualError.firestoreOperation = operation;
    throw contextualError;
  }
}

function classRecordId(kind, id) {
  return `${kind}_${encodeURIComponent(String(id))}`;
}

function classRecordPath(reference) {
  return reference.path;
}

function bytesToBase64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += step) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + step, bytes.length)));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function checksumText(value) {
  if (!globalThis.crypto?.subtle) throw new Error("يتطلب حفظ البيانات اتصالًا آمنًا عبر HTTPS.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getPublishDate(item, hidden = false) {
  if (hidden) return HIDDEN_CONTENT_DATE;
  const value = item.startAt || item.date;
  if (!value) return new Date(0);
  const date = item.startAt ? new Date(value) : new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createItqanCloudStore(db, firestoreSdk) {
  const {
    Timestamp,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    where,
    writeBatch,
  } = firestoreSdk;
  const checksumCache = new Map();
  const knownRecordIds = new Map();
  let activeUserId = "";
  let activeClassOwnerId = "";
  let activeRole = "";
  let queuedSave = null;
  let queuedWaiters = [];
  let saveTimer = 0;
  let isSaving = false;

  function setSyncStatus(status, message = "") {
    window.itqanCloudSyncStatus = status;
    window.itqanCloudSyncMessage = message;
    window.refreshItqanCloudStatusNotice?.();
  }

  function storageRef(ownerId, collectionName, recordId) {
    return doc(db, "classrooms", ownerId, collectionName, recordId);
  }

  async function commitDeletes(references) {
    for (let offset = 0; offset < references.length; offset += 400) {
      const batch = writeBatch(db);
      references.slice(offset, offset + 400).forEach((reference) => batch.delete(reference));
      await batch.commit();
    }
  }

  async function deletePayloadRecord(reference) {
    const revisions = await getDocs(collection(reference, "payloads"));
    const referencesToDelete = [];
    for (const revision of revisions.docs) {
      const chunks = await getDocs(collection(revision.ref, "chunks"));
      referencesToDelete.push(...chunks.docs.map((chunk) => chunk.ref), revision.ref);
    }
    referencesToDelete.push(reference);
    await commitDeletes(referencesToDelete);
    checksumCache.delete(classRecordPath(reference));
  }

  async function cleanOldRevisions(reference, activeRevision) {
    const revisions = await getDocs(collection(reference, "payloads"));
    const oldRevisions = revisions.docs
      .filter((revision) => revision.id !== activeRevision)
      .sort((left, right) => right.id.localeCompare(left.id))
      .slice(1);
    const referencesToDelete = [];
    for (const revision of oldRevisions) {
      const chunks = await getDocs(collection(revision.ref, "chunks"));
      referencesToDelete.push(...chunks.docs.map((chunk) => chunk.ref), revision.ref);
    }
    await commitDeletes(referencesToDelete);
  }

  async function readPayloadRecord(snapshot) {
    const metadata = snapshot.data();
    if (!metadata || typeof metadata.revision !== "string" || !Number.isSafeInteger(metadata.chunkCount)) {
      throw new Error(`بيانات Firestore غير مكتملة في ${snapshot.ref.path}.`);
    }
    const revisionRef = doc(collection(snapshot.ref, "payloads"), metadata.revision);
    const chunkSnapshot = await withFirestoreReadContext(
      `أجزاء السجل ${snapshot.ref.path}/payloads/${metadata.revision}/chunks`,
      () => getDocs(collection(revisionRef, "chunks")),
    );
    const chunks = chunkSnapshot.docs.sort((left, right) => left.id.localeCompare(right.id));
    if (chunks.length !== metadata.chunkCount) {
      throw new Error(`تعذر تحميل جميع أجزاء البيانات من ${snapshot.ref.path}.`);
    }
    const parts = chunks.map((chunk) => {
      const value = chunk.data()?.value;
      if (typeof value !== "string") throw new Error(`جزء بيانات غير صالح في ${chunk.ref.path}.`);
      return base64ToBytes(value);
    });
    const totalBytes = parts.reduce((total, part) => total + part.length, 0);
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    parts.forEach((part) => {
      bytes.set(part, offset);
      offset += part.length;
    });
    const serialized = new TextDecoder().decode(bytes);
    if (await checksumText(serialized) !== metadata.checksum) {
      throw new Error(`فشل التحقق من سلامة البيانات في ${snapshot.ref.path}.`);
    }
    checksumCache.set(classRecordPath(snapshot.ref), {
      checksum: metadata.checksum,
      metaSignature: recordMetadataSignature(metadata),
    });
    return JSON.parse(serialized);
  }

  function recordMetadataSignature(metadata) {
    const publishAt = metadata.publishAt instanceof Timestamp ? metadata.publishAt.toMillis() : "";
    return `${metadata.kind || ""}|${metadata.id || ""}|${publishAt}`;
  }

  async function writePayloadRecord(reference, payload, metadata = {}) {
    const serialized = JSON.stringify(payload);
    if (typeof serialized !== "string") throw new Error(`تعذر تحويل البيانات إلى صيغة Firestore في ${reference.path}.`);
    const checksum = await checksumText(serialized);
    const metaSignature = recordMetadataSignature(metadata);
    const cached = checksumCache.get(classRecordPath(reference));
    if (cached?.checksum === checksum && cached.metaSignature === metaSignature) return;

    const bytes = new TextEncoder().encode(serialized);
    const encodedChunks = [];
    for (let offset = 0; offset < bytes.length; offset += CLOUD_CHUNK_BYTES) {
      encodedChunks.push(bytesToBase64(bytes.subarray(offset, Math.min(offset + CLOUD_CHUNK_BYTES, bytes.length))));
    }
    const revision = `${Date.now()}-${crypto.randomUUID()}`;
    const revisionRef = doc(collection(reference, "payloads"), revision);
    const chunksRef = collection(revisionRef, "chunks");
    for (let offset = 0; offset < encodedChunks.length; offset += 400) {
      const batch = writeBatch(db);
      encodedChunks.slice(offset, offset + 400).forEach((value, index) => {
        const chunkId = String(offset + index).padStart(6, "0");
        batch.set(doc(chunksRef, chunkId), { value });
      });
      await batch.commit();
    }
    await setDoc(reference, {
      ...metadata,
      checksum,
      revision,
      chunkCount: encodedChunks.length,
      updatedAt: serverTimestamp(),
    });
    checksumCache.set(classRecordPath(reference), { checksum, metaSignature });
    await cleanOldRevisions(reference, revision);
  }

  function getContentRecords(data) {
    const lessons = Array.isArray(data.lessons) ? data.lessons : [];
    const homework = Array.isArray(data.homework) ? data.homework : [];
    const exams = Array.isArray(data.exams) ? data.exams : [];
    const questions = Array.isArray(data.questions) ? data.questions : [];
    const questionDates = new Map();
    const registerQuestions = (ids, date) => {
      ids.forEach((id) => {
        if (typeof id !== "string" || !id) return;
        const existing = questionDates.get(id);
        if (!existing || date.getTime() < existing.getTime()) questionDates.set(id, date);
      });
    };
    lessons.forEach((lesson) => {
      if (!lesson.hidden && lesson.visibility !== "draft") {
        const codes = new Set(Array.isArray(lesson.questionCodes) ? lesson.questionCodes : []);
        registerQuestions(
          questions.filter((question) => codes.has(question.code)).map((question) => question.id),
          getPublishDate(lesson),
        );
      }
    });
    [...homework, ...exams].forEach((task) => {
      if (!task.hidden) registerQuestions(task.questionIds || [], getPublishDate(task));
    });
    const records = [];
    lessons.forEach((item) => records.push({ kind: "lesson", item, publishAt: getPublishDate(item, item.hidden || item.visibility === "draft") }));
    homework.forEach((item) => records.push({ kind: "homework", item, publishAt: getPublishDate(item, item.hidden) }));
    exams.forEach((item) => records.push({ kind: "exam", item, publishAt: getPublishDate(item, item.hidden) }));
    questions.forEach((item) => records.push({
      kind: "question",
      item,
      publishAt: questionDates.get(item.id) || HIDDEN_CONTENT_DATE,
    }));
    return records.map(({ kind, item, publishAt }) => ({
      id: classRecordId(kind, item.id),
      metadata: {
        kind,
        id: String(item.id),
        publishAt: Timestamp.fromDate(publishAt),
      },
      payload: item,
    }));
  }

  function getPublicConfiguration(data) {
    return {
      reportItems: data.reportItems || {},
      reportMaxScores: data.reportMaxScores || {},
      settings: data.settings || {},
    };
  }

  function getTeacherConfiguration(data) {
    return {
      bookTemplates: data.bookTemplates || [],
      lessonFonts: data.lessonFonts || {},
      bookPresetFonts: data.bookPresetFonts || {},
    };
  }

  function studentWorkFor(data, studentId) {
    const submissions = {};
    Object.entries(data.submissions || {}).forEach(([taskId, records]) => {
      const ownRecords = (Array.isArray(records) ? records : []).filter((record) => record.studentId === studentId);
      if (ownRecords.length) submissions[taskId] = ownRecords;
    });
    const completions = {};
    Object.entries(data.completions || {}).forEach(([taskId, ids]) => {
      if (Array.isArray(ids) && ids.includes(studentId)) completions[taskId] = [studentId];
    });
    const attempts = Object.fromEntries(Object.entries(data.attempts || {}).filter(([key]) => key.startsWith(`${studentId}:`)));
    const lessonLearning = {
      responses: Object.fromEntries(Object.entries(data.lessonLearning?.responses || {}).filter(([key]) => key.startsWith(`${studentId}:`))),
      pageChoiceResponses: Object.fromEntries(Object.entries(data.lessonLearning?.pageChoiceResponses || {}).filter(([key]) => key.startsWith(`${studentId}:`))),
    };
    return { submissions, completions, attempts, lessonLearning };
  }

  function mergeStudentWork(data, studentId, work) {
    Object.entries(work.submissions || {}).forEach(([taskId, records]) => {
      if (!Array.isArray(data.submissions[taskId])) data.submissions[taskId] = [];
      data.submissions[taskId].push(...records);
    });
    Object.entries(work.completions || {}).forEach(([taskId, ids]) => {
      if (!Array.isArray(data.completions[taskId])) data.completions[taskId] = [];
      if (ids.includes(studentId) && !data.completions[taskId].includes(studentId)) data.completions[taskId].push(studentId);
    });
    Object.assign(data.attempts, work.attempts || {});
    Object.assign(data.lessonLearning.responses, work.lessonLearning?.responses || {});
    Object.assign(data.lessonLearning.pageChoiceResponses, work.lessonLearning?.pageChoiceResponses || {});
  }

  function emptyClassData() {
    return {
      lessons: [],
      homework: [],
      exams: [],
      questions: [],
      reportItems: {},
      reportMaxScores: {},
      settings: {},
      bookTemplates: [],
      lessonFonts: {},
      bookPresetFonts: {},
      scores: {},
      submissions: {},
      completions: {},
      attempts: {},
      lessonLearning: { responses: {}, pageChoiceResponses: {} },
    };
  }

  async function syncRecordCollection(ownerId, collectionName, records) {
    const recordsRef = collection(db, "classrooms", ownerId, collectionName);
    const collectionPath = recordsRef.path;
    const knownIds = knownRecordIds.get(collectionPath) || new Set();
    const nextIds = new Set(records.map((record) => record.id));
    for (let offset = 0; offset < records.length; offset += CLOUD_RECORD_CONCURRENCY) {
      await Promise.all(records.slice(offset, offset + CLOUD_RECORD_CONCURRENCY).map((record) => {
        const reference = doc(recordsRef, record.id);
        return writePayloadRecord(reference, record.payload, record.metadata);
      }));
    }
    const staleIds = [...knownIds].filter((id) => !nextIds.has(id));
    for (let offset = 0; offset < staleIds.length; offset += CLOUD_RECORD_CONCURRENCY) {
      await Promise.all(staleIds.slice(offset, offset + CLOUD_RECORD_CONCURRENCY)
        .map((id) => deletePayloadRecord(doc(recordsRef, id))));
    }
    knownRecordIds.set(collectionPath, nextIds);
  }

  async function syncStudentRecords(ownerId, collectionName, records) {
    const recordsRef = collection(db, "classrooms", ownerId, collectionName);
    const knownIds = knownRecordIds.get(recordsRef.path) || new Set();
    const nextIds = new Set(records.map((record) => record.id));
    for (let offset = 0; offset < records.length; offset += CLOUD_RECORD_CONCURRENCY) {
      await Promise.all(records.slice(offset, offset + CLOUD_RECORD_CONCURRENCY)
        .map((record) => writePayloadRecord(doc(recordsRef, record.id), record.payload, record.metadata)));
    }
    const staleIds = [...knownIds].filter((id) => !nextIds.has(id));
    for (let offset = 0; offset < staleIds.length; offset += CLOUD_RECORD_CONCURRENCY) {
      await Promise.all(staleIds.slice(offset, offset + CLOUD_RECORD_CONCURRENCY)
        .map((id) => deletePayloadRecord(doc(recordsRef, id))));
    }
    knownRecordIds.set(recordsRef.path, nextIds);
  }

  async function persistClassData(ownerId, role, data) {
    if (!ownerId || !activeUserId || !activeClassOwnerId || activeClassOwnerId !== ownerId || activeRole !== role) {
      throw new Error("انتهت جلسة المنصة قبل حفظ البيانات السحابية.");
    }
    const classData = data;
    if (role === "teacher") {
      const studentIds = new Set((classData.students || []).map((student) => student.id).filter(Boolean));
      const gradeRecords = [...studentIds].map((studentId) => ({
        id: studentId,
        payload: { scores: classData.scores?.[studentId] || [] },
        metadata: { studentId },
      }));
      await Promise.all([
        syncRecordCollection(ownerId, "content", getContentRecords(classData)),
        syncStudentRecords(ownerId, "configuration", [
          { id: "public", payload: getPublicConfiguration(classData), metadata: { kind: "public" } },
          { id: "teacher", payload: getTeacherConfiguration(classData), metadata: { kind: "teacher" } },
        ]),
        syncStudentRecords(ownerId, "grades", gradeRecords),
      ]);
      await writePayloadRecord(
        storageRef(ownerId, "configuration", "migration"),
        { version: 1, complete: true },
        { kind: "migration" },
      );
      return;
    }
    if (role !== "student" || activeUserId !== data.currentStudentId) {
      throw new Error("صلاحية مزامنة بيانات الطالب غير صالحة.");
    }
    const studentId = activeUserId;
    await writePayloadRecord(
      storageRef(ownerId, "studentWork", studentId),
      studentWorkFor(data, studentId),
      { studentId },
    );
    const ids = knownRecordIds.get(collection(db, "classrooms", ownerId, "studentWork").path) || new Set();
    ids.add(studentId);
    knownRecordIds.set(collection(db, "classrooms", ownerId, "studentWork").path, ids);
  }

  async function loadRecordCollection(ownerId, collectionName, options = {}) {
    const recordsRef = collection(db, "classrooms", ownerId, collectionName);
    let documents = options.documents;
    if (!documents) {
      const recordsQuery = options.studentOnly
        ? query(recordsRef, where("publishAt", "<=", Timestamp.fromMillis(Date.now() - 60_000)))
        : recordsRef;
      documents = (await withFirestoreReadContext(
        `سجلات classrooms/${ownerId}/${collectionName}`,
        () => getDocs(recordsQuery),
      )).docs;
    }
    if (!Array.isArray(documents)) {
      throw new Error(`تعذر قراءة سجلات Firestore في classrooms/${ownerId}/${collectionName}.`);
    }
    knownRecordIds.set(recordsRef.path, new Set(documents.map((item) => item.id)));
    const records = [];
    for (let offset = 0; offset < documents.length; offset += CLOUD_RECORD_CONCURRENCY) {
      const page = await Promise.all(documents.slice(offset, offset + CLOUD_RECORD_CONCURRENCY).map(async (item) => ({
        metadata: item.data(),
        payload: await readPayloadRecord(item),
      })));
      records.push(...page);
    }
    return records;
  }

  function getLegacyState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("تعذر استيراد البيانات المحلية لأنها غير صالحة.");
    }
    return parsed;
  }

  async function loadClassData(user, profile, studentsResult) {
    const ownerId = profile.role === "teacher" ? user.uid : profile.createdBy;
    if (typeof ownerId !== "string" || !ownerId) throw new Error("لا توجد مساحة صف مرتبطة بهذا الحساب.");
    if (activeUserId && (activeUserId !== user.uid || activeClassOwnerId !== ownerId || activeRole !== profile.role)) {
      clearSession();
    }
    activeUserId = user.uid;
    activeClassOwnerId = ownerId;
    activeRole = profile.role;
    checksumCache.clear();
    knownRecordIds.clear();

    const [contentRecords, publicConfigRef, teacherConfigRef, migrationRef, gradeDocs, workDocs] = await Promise.all([
      withFirestoreReadContext(
        "محتوى الصف",
        () => loadRecordCollection(ownerId, "content", { studentOnly: profile.role === "student" }),
      ),
      withFirestoreReadContext(
        "الإعدادات العامة للصف",
        () => getDoc(storageRef(ownerId, "configuration", "public")),
      ),
      profile.role === "teacher"
        ? withFirestoreReadContext(
          "إعدادات المعلم",
          () => getDoc(storageRef(ownerId, "configuration", "teacher")),
        )
        : Promise.resolve(null),
      profile.role === "teacher"
        ? withFirestoreReadContext(
          "بيانات ترحيل الصف",
          () => getDoc(storageRef(ownerId, "configuration", "migration")),
        )
        : Promise.resolve(null),
      profile.role === "teacher"
        ? withFirestoreReadContext(
          "درجات الطلاب",
          () => getDocs(collection(db, "classrooms", ownerId, "grades")),
        )
        : Promise.resolve(null),
      profile.role === "teacher"
        ? withFirestoreReadContext(
          "أعمال الطلاب",
          () => getDocs(collection(db, "classrooms", ownerId, "studentWork")),
        )
        : Promise.resolve(null),
    ]);

    const students = await studentsResult;
    let teacherGradeDocuments = [];
    let teacherWorkDocuments = [];
    if (profile.role === "teacher") {
      const currentStudentIds = new Set(students.map((student) => student.id));
      const staleDocuments = [...gradeDocs.docs, ...workDocs.docs]
        .filter((snapshot) => !currentStudentIds.has(snapshot.id));
      for (let offset = 0; offset < staleDocuments.length; offset += CLOUD_RECORD_CONCURRENCY) {
        await Promise.all(staleDocuments.slice(offset, offset + CLOUD_RECORD_CONCURRENCY)
          .map((snapshot) => deletePayloadRecord(snapshot.ref)));
      }
      teacherGradeDocuments = gradeDocs.docs.filter((item) => currentStudentIds.has(item.id));
      teacherWorkDocuments = workDocs.docs.filter((item) => currentStudentIds.has(item.id));
      knownRecordIds.set(
        collection(db, "classrooms", ownerId, "grades").path,
        new Set(teacherGradeDocuments.map((item) => item.id)),
      );
      knownRecordIds.set(
        collection(db, "classrooms", ownerId, "studentWork").path,
        new Set(teacherWorkDocuments.map((item) => item.id)),
      );
      const hasCloudData = contentRecords.length > 0 || publicConfigRef.exists() || gradeDocs.size > 0 || workDocs.size > 0;
      const migration = migrationRef?.exists() ? await readPayloadRecord(migrationRef) : null;
      if ((!hasCloudData || migration?.complete === false) && migration?.complete !== true) {
        const legacy = getLegacyState();
        if (legacy) {
          setSyncStatus("syncing", "جارٍ نقل البيانات المحلية الحالية إلى Firestore…");
          try {
            await writePayloadRecord(
              storageRef(ownerId, "configuration", "migration"),
              { version: 1, complete: false },
              { kind: "migration" },
            );
            await persistClassData(ownerId, "teacher", { ...legacy, students });
            return loadClassData(user, profile, students);
          } catch (error) {
            console.error("تعذر ترحيل البيانات المحلية إلى Firestore؛ سيُفتح الحساب باستخدام النسخة المحلية:", error);
            window.itqanSkipNextCloudSave = true;
            window.itqanPendingMigrationError = "تم فتح المنصة ببيانات هذا الجهاز، لكن تعذرت مزامنتها مع Firestore. لا تعتبر التغييرات محفوظة سحابيًا حتى إصلاح الصلاحيات.";
            return legacy;
          }
        }
      }
    }

    const [publicConfig, teacherConfig, teacherRecords] = await Promise.all([
      publicConfigRef.exists() ? readPayloadRecord(publicConfigRef) : Promise.resolve(null),
      teacherConfigRef?.exists() ? readPayloadRecord(teacherConfigRef) : Promise.resolve(null),
      profile.role === "teacher"
        ? Promise.all([
            loadRecordCollection(ownerId, "grades", { documents: teacherGradeDocuments }),
            loadRecordCollection(ownerId, "studentWork", { documents: teacherWorkDocuments }),
          ])
        : Promise.resolve(null),
    ]);

    const result = emptyClassData();
    contentRecords.forEach(({ metadata, payload }) => {
      if (metadata.kind === "lesson") result.lessons.push(payload);
      else if (metadata.kind === "homework") result.homework.push(payload);
      else if (metadata.kind === "exam") result.exams.push(payload);
      else if (metadata.kind === "question") result.questions.push(payload);
      else throw new Error(`نوع محتوى غير معروف في Firestore: ${metadata.kind || "غير محدد"}.`);
    });
    if (publicConfig) Object.assign(result, publicConfig);
    if (teacherConfig) Object.assign(result, teacherConfig);

    if (profile.role === "teacher") {
      const [gradeRecords, workRecords] = teacherRecords;
      const studentIds = new Set(students.map((student) => student.id));
      gradeRecords.forEach(({ metadata, payload }) => {
        if (studentIds.has(metadata.studentId)) result.scores[metadata.studentId] = payload.scores || [];
      });
      workRecords.forEach(({ metadata, payload }) => {
        if (studentIds.has(metadata.studentId)) mergeStudentWork(result, metadata.studentId, payload);
      });
      students.forEach((student) => {
        if (!Array.isArray(result.scores[student.id])) result.scores[student.id] = [];
      });
    } else {
      const [gradeSnapshot, workSnapshot] = await Promise.all([
        withFirestoreReadContext(`درجة الطالب classrooms/${ownerId}/grades/${user.uid}`, () => getDoc(storageRef(ownerId, "grades", user.uid))),
        withFirestoreReadContext(`أعمال الطالب classrooms/${ownerId}/studentWork/${user.uid}`, () => getDoc(storageRef(ownerId, "studentWork", user.uid))),
      ]);
      if (gradeSnapshot.exists()) {
        result.scores[user.uid] = (await readPayloadRecord(gradeSnapshot)).scores || [];
      }
      if (workSnapshot.exists()) {
        knownRecordIds.set(collection(db, "classrooms", ownerId, "studentWork").path, new Set([user.uid]));
        mergeStudentWork(result, user.uid, await readPayloadRecord(workSnapshot));
      }
    }
    setSyncStatus("synced");
    return result;
  }

  async function flushQueuedSave() {
    if (isSaving || !queuedSave) return;
    isSaving = true;
    const queued = queuedSave;
    const currentSave = { ...queued, data: cloneValue(queued.data) };
    const currentWaiters = queuedWaiters;
    queuedSave = null;
    queuedWaiters = [];
    let succeeded = false;
    try {
      await persistClassData(currentSave.ownerId, currentSave.role, currentSave.data);
      currentWaiters.forEach((waiter) => waiter.resolve());
      succeeded = true;
      if (!queuedSave) {
        window.itqanCloudSyncErrorNotified = false;
        setSyncStatus("synced");
      }
    } catch (error) {
      currentWaiters.forEach((waiter) => waiter.reject(error));
      if (!queuedSave && activeUserId === currentSave.data.currentStudentId && currentSave.role === "student") {
        queuedSave = currentSave;
      } else if (!queuedSave && activeClassOwnerId === currentSave.ownerId && activeRole === currentSave.role) {
        queuedSave = currentSave;
      }
      setSyncStatus("error", "تعذرت مزامنة البيانات مع Firestore. تحقق من الاتصال وقواعد قاعدة البيانات.");
    } finally {
      isSaving = false;
      if (queuedSave && succeeded) {
        setSyncStatus("syncing", "جارٍ مزامنة تغييرات المنصة مع Firestore…");
        flushQueuedSave();
      }
    }
  }

  function saveClassData(ownerId, role, data) {
    if (!ownerId || !data || typeof data !== "object") {
      return Promise.reject(new Error("تعذر تجهيز بيانات المنصة للحفظ السحابي."));
    }
    return new Promise((resolve, reject) => {
      queuedSave = { ownerId, role, data };
      queuedWaiters.push({ resolve, reject });
      setSyncStatus("syncing", "جارٍ مزامنة تغييرات المنصة مع Firestore…");
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(flushQueuedSave, 500);
    });
  }

  function clearSession() {
    activeUserId = "";
    activeClassOwnerId = "";
    activeRole = "";
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    queuedSave = null;
    const waiters = queuedWaiters;
    queuedWaiters = [];
    waiters.forEach((waiter) => waiter.reject(new Error("أُلغيت المزامنة بعد انتهاء جلسة الحساب.")));
  }

  window.addEventListener("online", () => {
    if (!queuedSave || isSaving || !activeUserId) return;
    setSyncStatus("syncing", "استؤنف الاتصال. جارٍ إعادة محاولة المزامنة…");
    flushQueuedSave();
  });

  return { clearSession, loadClassData, saveClassData };
}
