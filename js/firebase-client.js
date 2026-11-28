import { createItqanCloudStore } from "./firestore-sync.js";

const firebaseConfig = {
  apiKey: "AIzaSyB3-5pJCeeg88zj4NXvB3sLZQ17p4GRdag",
  authDomain: "itqan-1119e.firebaseapp.com",
  projectId: "itqan-1119e",
  storageBucket: "itqan-1119e.firebasestorage.app",
  messagingSenderId: "278135164278",
  appId: "1:278135164278:web:157763a5ada4a5600ffe57",
  measurementId: "G-E6WQ4SXPE5",
};
const FIREBASE_SDK_VERSION = "12.6.0";
const STUDENT_CODE_LENGTH = 12;
const allowedStages = new Set(["المرحلة الابتدائية", "المرحلة المتوسطة", "المرحلة الثانوية"]);
const allowedLevels = new Set(["المستوى الأول", "المستوى الثاني", "المستوى الثالث", "المستوى الرابع"]);
let pendingStudentName = "";
let authStateRevision = 0;

function normalizeStudentCode(value) {
  return String(value || "")
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function createStudentCode() {
  let code = "";
  while (code.length < STUDENT_CODE_LENGTH) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    bytes.forEach((byte) => {
      if (byte < 250 && code.length < STUDENT_CODE_LENGTH) code += String(byte % 10);
    });
  }
  return code;
}

async function getStudentAuthEmail(code) {
  if (!globalThis.crypto?.subtle) throw new Error("يتطلب إنشاء حساب الطالب اتصالًا آمنًا عبر HTTPS.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  const localPart = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${localPart}@students.itqan-1119e.firebaseapp.com`;
}

async function initializeItqanFirebase() {
  try {
    const sdkBase = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appSdk, authSdk, firestoreSdk] = await Promise.all([
      import(`${sdkBase}/firebase-app.js`),
      import(`${sdkBase}/firebase-auth.js`),
      import(`${sdkBase}/firebase-firestore.js`),
    ]);
    const app = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
    const db = firestoreSdk.getFirestore(app);
    const cloudStore = createItqanCloudStore(db, firestoreSdk);

    window.ItqanFirebase = {
      normalizeStudentCode,
      signInTeacher(email, password) {
        return authSdk.signInWithEmailAndPassword(auth, email, password);
      },
      async signInStudent(name, code) {
        const normalizedName = String(name || "").trim().normalize("NFC");
        const normalizedCode = normalizeStudentCode(code);
        if (!normalizedName || !new RegExp(`^\\d{${STUDENT_CODE_LENGTH}}$`).test(normalizedCode)) {
          throw new Error("أدخل اسم الطالب ورمز الدخول كاملًا.");
        }

        pendingStudentName = normalizedName;
        let credential;
        try {
          credential = await authSdk.signInWithEmailAndPassword(
            auth,
            await getStudentAuthEmail(normalizedCode),
            normalizedCode,
          );
          const profileSnapshot = await firestoreSdk.getDoc(
            firestoreSdk.doc(db, "users", credential.user.uid),
          );
          const profile = profileSnapshot.data();
          const profileName = String(profile?.name || "").trim().normalize("NFC");
          if (!profileSnapshot.exists()
            || profile?.role !== "student"
            || profileName !== normalizedName
            || (typeof profile?.accessCode === "string" && profile.accessCode !== normalizedCode)) {
            await authSdk.signOut(auth);
            throw new Error("اسم الطالب أو رمز الدخول غير صحيح.");
          }
          pendingStudentName = "";
          return credential;
        } catch (error) {
          if (!credential) pendingStudentName = "";
          throw error;
        }
      },
      signOut() {
        window.itqanFirebaseAuthError = "";
        return authSdk.signOut(auth);
      },
      async createStudent(data) {
        const name = typeof data?.name === "string" ? data.name.trim().normalize("NFC") : "";
        const stage = data?.stage;
        const level = data?.level;
        if (!name || name.length > 80 || !allowedStages.has(stage) || !allowedLevels.has(level)) {
          throw new Error("تحقق من اسم الطالب والمرحلة والمستوى.");
        }
        const creator = auth.currentUser;
        if (!creator) throw new Error("يجب تسجيل الدخول بحساب المعلم أولًا.");
        const creatorProfile = await firestoreSdk.getDoc(firestoreSdk.doc(db, "users", creator.uid));
        if (!creatorProfile.exists() || creatorProfile.data()?.role !== "teacher") {
          throw new Error("إضافة الطلاب متاحة لحسابات المعلمين فقط.");
        }

        const provisioningApp = appSdk.initializeApp(firebaseConfig, `student-provision-${crypto.randomUUID()}`);
        const provisioningAuth = authSdk.getAuth(provisioningApp);
        let credential = null;
        let code = "";
        try {
          await authSdk.setPersistence(provisioningAuth, authSdk.inMemoryPersistence);
          for (let attempt = 0; attempt < 5; attempt += 1) {
            code = createStudentCode();
            try {
              credential = await authSdk.createUserWithEmailAndPassword(
                provisioningAuth,
                await getStudentAuthEmail(code),
                code,
              );
              break;
            } catch (error) {
              if (error?.code !== "auth/email-already-in-use" || attempt === 4) throw error;
            }
          }
          if (!credential) throw new Error("تعذر إنشاء حساب الطالب. حاول مرة أخرى.");

          const student = {
            id: credential.user.uid,
            name,
            stage,
            level,
            canPrint: true,
            avatar: "",
            accessCode: code,
          };
          try {
            await firestoreSdk.setDoc(firestoreSdk.doc(db, "users", student.id), {
              role: "student",
              name,
              stage,
              level,
              canPrint: true,
              avatar: "",
              accessCode: code,
              createdBy: creator.uid,
              createdAt: firestoreSdk.serverTimestamp(),
            });
          } catch (error) {
            try {
              await authSdk.deleteUser(credential.user);
            } catch (cleanupError) {
              console.error("تعذر تنظيف حساب الطالب بعد فشل إنشاء ملفه:", cleanupError);
              throw new Error("تعذر حفظ ملف الطالب، وقد يتطلب تنظيف حساب تسجيل الدخول يدويًا.");
            }
            throw error;
          }
          return { student, code };
        } finally {
          try {
            await appSdk.deleteApp(provisioningApp);
          } catch (error) {
            console.error("تعذر إغلاق تطبيق تسجيل الطالب المؤقت:", error);
          }
        }
      },
      async updateStudentProfile(studentId, field, value) {
        const updates = typeof field === "string" ? { [field]: value } : field;
        if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
          throw new Error("بيانات الطالب غير صالحة للتحديث.");
        }
        await firestoreSdk.updateDoc(firestoreSdk.doc(db, "users", studentId), updates);
        return { studentId, updates };
      },
      async updateMyProfile(data) {
        const user = auth.currentUser;
        const name = String(data?.name || "").trim().normalize("NFC");
        if (!user || !name || name.length > 80) throw new Error("أدخل اسمًا صحيحًا لا يتجاوز 80 حرفًا.");

        const userRef = firestoreSdk.doc(db, "users", user.uid);
        const profileSnapshot = await firestoreSdk.getDoc(userRef);
        if (!profileSnapshot.exists()) throw new Error("لا يوجد ملف صلاحيات لهذا الحساب.");
        const profile = profileSnapshot.data();
        const updates = { name };
        if (profile.role === "teacher") {
          const specialization = String(data?.specialization || "").trim();
          if (specialization.length > 100) throw new Error("التخصص أطول من الحد المسموح.");
          updates.specialization = specialization;
        }
        await firestoreSdk.updateDoc(userRef, updates);
        return updates;
      },
      async deleteStudent(studentId) {
        await firestoreSdk.deleteDoc(firestoreSdk.doc(db, "users", studentId));
        return { studentId };
      },
      loadClassData(user, profile, students) {
        return cloudStore.loadClassData(user, profile, students);
      },
      saveClassData(ownerId, role, data) {
        return cloudStore.saveClassData(ownerId, role, data);
      },
      clearCloudSession() {
        cloudStore.clearSession();
      },
      getErrorMessage(error) {
        const code = String(error?.code || "");
        const messages = {
          "auth/invalid-credential": "الاسم أو رمز الدخول غير صحيح.",
          "auth/user-not-found": "الاسم أو رمز الدخول غير صحيح.",
          "auth/too-many-requests": "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.",
          "auth/email-already-in-use": "تعذر إنشاء رمز دخول فريد. حاول إضافة الطالب مرة أخرى.",
          "auth/operation-not-allowed": "فعّل موفر البريد الإلكتروني/كلمة المرور في Firebase Authentication؛ تفعيل Anonymous وحده لا يكفي.",
          "auth/admin-restricted-operation": "إنشاء حساب الطالب غير مفعّل. فعّل موفر البريد الإلكتروني/كلمة المرور في Firebase Authentication.",
          "auth/invalid-email": "تعذر إنشاء حساب الطالب بسبب إعداد البريد الداخلي. تحقق من إعدادات Firebase Authentication.",
          "auth/weak-password": "تعذر إنشاء كلمة مرور رمز الدخول. أنشئ الرمز من جديد وحاول مجددًا.",
          "auth/unauthorized-domain": "أضف نطاق الموقع إلى النطاقات المسموح بها في Firebase Authentication.",
          "auth/network-request-failed": "تعذر الاتصال بخدمات Firebase. تحقق من اتصال الإنترنت.",
          "permission-denied": "رفضت قواعد Firestore العملية. تحقق من نشر القواعد المحدّثة وصلاحية المعلم.",
          "unavailable": "تعذر الاتصال بالخدمة. تحقق من اتصال الإنترنت.",
        };
        return messages[code] || error?.message || "حدث خطأ. حاول مرة أخرى.";
      },
    };

    authSdk.onAuthStateChanged(auth, async (user) => {
      const stateRevision = ++authStateRevision;
      if (!user) {
        pendingStudentName = "";
        window.ItqanFirebase.clearCloudSession();
        window.applyItqanFirebaseIdentity(null);
        return;
      }

      let authPhase = "قراءة ملف الحساب";
      try {
        const [token, profileSnapshot] = await Promise.all([
          user.getIdTokenResult(),
          firestoreSdk.getDoc(firestoreSdk.doc(db, "users", user.uid)),
        ]);
        if (stateRevision !== authStateRevision || auth.currentUser?.uid !== user.uid) return;
        if (!profileSnapshot.exists()) throw new Error("لا يوجد ملف صلاحيات لهذا الحساب.");
        const profile = profileSnapshot.data();
        if (!["teacher", "student"].includes(profile.role)) throw new Error("دور الحساب غير صالح.");
        const validStudentName = profile.role !== "student"
          || !pendingStudentName
          || String(profile.name || "").trim().normalize("NFC") === pendingStudentName;
        if (!validStudentName) throw new Error("اسم الطالب أو رمز الدخول غير صحيح.");
        if ((profile.role === "teacher" && token.signInProvider !== "password")
          || (profile.role === "student" && !["password", "custom"].includes(token.signInProvider))) {
          throw new Error("طريقة الدخول لا تطابق نوع هذا الحساب.");
        }

        let studentsPromise = Promise.resolve([]);
        if (profile.role === "teacher") {
          authPhase = "تحميل قائمة الطلاب";
          studentsPromise = firestoreSdk.getDocs(firestoreSdk.query(
            firestoreSdk.collection(db, "users"),
            firestoreSdk.where("createdBy", "==", user.uid),
            firestoreSdk.where("role", "==", "student"),
          )).then((teacherStudents) => teacherStudents.docs
              .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
              .filter((student) => student.role === "student"));
        }
        authPhase = "تحميل بيانات الصف";
        const [students, classData] = await Promise.all([
          studentsPromise,
          window.ItqanFirebase.loadClassData(user, profile, studentsPromise),
        ]);
        if (stateRevision !== authStateRevision || auth.currentUser?.uid !== user.uid) return;
        pendingStudentName = "";
        window.itqanFirebaseAuthError = "";
        authPhase = "عرض بيانات الحساب";
        window.applyItqanFirebaseIdentity(user, profile, students, classData);
      } catch (error) {
        if (stateRevision !== authStateRevision || auth.currentUser?.uid !== user.uid) return;
        console.error(`تعذر تحميل صلاحيات أو بيانات حساب Firebase أثناء ${authPhase}:`, error);
        const errorLocation = String(error?.stack || "").split("\n").find((line) => line.includes("/js/"))?.trim();
        const locationSuffix = errorLocation ? ` (${errorLocation})` : "";
        window.itqanFirebaseAuthError = `تعذر تحميل بيانات المنصة أثناء ${authPhase}: ${window.ItqanFirebase.getErrorMessage(error)}${locationSuffix}`;
        try {
          await authSdk.signOut(auth);
        } catch (signOutError) {
          console.error("تعذر إنهاء جلسة Firebase غير الصالحة:", signOutError);
        }
        window.applyItqanFirebaseIdentity(null);
      }
    });
  } catch (error) {
    console.error("تعذر تهيئة Firebase:", error);
    window.itqanFirebaseAuthReady = true;
    window.itqanFirebaseAuthError = error?.code === "auth/unsupported-persistence-type"
      || error?.code === "auth/operation-not-supported-in-this-environment"
      ? "تعذر حفظ جلسة الدخول على هذا الجهاز. اسمح للموقع باستخدام التخزين المحلي وملفات الارتباط."
      : "تعذر الاتصال بخدمات Firebase. تحقق من إعداد المشروع ونطاق الموقع.";
    render();
  }
}

initializeItqanFirebase();
