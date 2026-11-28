import { createItqanCloudStore, withFirestoreReadContext } from "./firestore-sync.js";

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
const allowedStages = new Set(["المرحلة الابتدائية", "المرحلة المتوسطة", "المرحلة الثانوية"]);
const allowedLevels = new Set(["المستوى الأول", "المستوى الثاني", "المستوى الثالث", "المستوى الرابع"]);
let authStateRevision = 0;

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
      signInTeacher(email, password) {
        return authSdk.signInWithEmailAndPassword(auth, email, password);
      },
      signInStudent(email, password) {
        return authSdk.signInWithEmailAndPassword(auth, String(email || "").trim(), password);
      },
      sendStudentPasswordReset(email) {
        const normalizedEmail = String(email || "").trim();
        if (!normalizedEmail) throw new Error("أدخل البريد الإلكتروني أولًا.");
        return authSdk.sendPasswordResetEmail(auth, normalizedEmail);
      },
      signOut() {
        window.itqanFirebaseAuthError = "";
        return authSdk.signOut(auth);
      },
      async createStudent(data) {
        const name = typeof data?.name === "string" ? data.name.trim().normalize("NFC") : "";
        const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
        const password = typeof data?.password === "string" ? data.password : "";
        const stage = data?.stage;
        const level = data?.level;
        if (!name || name.length > 80
          || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          || password.length < 8
          || password.length > 128
          || !allowedStages.has(stage)
          || !allowedLevels.has(level)) {
          throw new Error("تحقق من اسم الطالب والبريد وكلمة المرور والمرحلة والمستوى.");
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
        try {
          await authSdk.setPersistence(provisioningAuth, authSdk.inMemoryPersistence);
          credential = await authSdk.createUserWithEmailAndPassword(provisioningAuth, email, password);

          const student = {
            id: credential.user.uid,
            name,
            stage,
            level,
            canPrint: true,
            avatar: "",
          };
          try {
            await firestoreSdk.setDoc(firestoreSdk.doc(db, "users", student.id), {
              role: "student",
              name,
              stage,
              level,
              canPrint: true,
              avatar: "",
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
          return { student };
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
          "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
          "auth/user-not-found": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
          "auth/too-many-requests": "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.",
          "auth/email-already-in-use": "يوجد حساب مسجل بهذا البريد الإلكتروني.",
          "auth/operation-not-allowed": "فعّل موفر البريد الإلكتروني/كلمة المرور في Firebase Authentication؛ تفعيل Anonymous وحده لا يكفي.",
          "auth/admin-restricted-operation": "إنشاء حساب الطالب غير مفعّل. فعّل موفر البريد الإلكتروني/كلمة المرور في Firebase Authentication.",
          "auth/invalid-email": "أدخل بريدًا إلكترونيًا صالحًا.",
          "auth/weak-password": "كلمة المرور ضعيفة. استخدم 8 أحرف أو أرقام على الأقل.",
          "auth/unauthorized-domain": "أضف نطاق الموقع إلى النطاقات المسموح بها في Firebase Authentication.",
          "auth/network-request-failed": "تعذر الاتصال بخدمات Firebase. تحقق من اتصال الإنترنت.",
          "permission-denied": error?.firestoreOperation
            ? `رفضت قواعد Firestore العملية: ${error.firestoreOperation}.`
            : "رفضت قواعد Firestore العملية. تحقق من نشر القواعد وصلاحية الحساب.",
          "unavailable": "تعذر الاتصال بالخدمة. تحقق من اتصال الإنترنت.",
        };
        return messages[code] || error?.message || "حدث خطأ. حاول مرة أخرى.";
      },
    };

    authSdk.onAuthStateChanged(auth, async (user) => {
      const stateRevision = ++authStateRevision;
      if (!user) {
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
        if ((profile.role === "teacher" && token.signInProvider !== "password")
          || (profile.role === "student" && !["password", "custom"].includes(token.signInProvider))) {
          throw new Error("طريقة الدخول لا تطابق نوع هذا الحساب.");
        }

        let studentsPromise = Promise.resolve([]);
        if (profile.role === "teacher") {
          authPhase = "تحميل قائمة الطلاب";
          studentsPromise = withFirestoreReadContext("قائمة الطلاب", () => firestoreSdk.getDocs(firestoreSdk.query(
            firestoreSdk.collection(db, "users"),
            firestoreSdk.where("createdBy", "==", user.uid),
            firestoreSdk.where("role", "==", "student"),
          ))).then((teacherStudents) => teacherStudents.docs
              .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
              .filter((student) => student.role === "student"));
        }
        authPhase = "تحميل بيانات الصف";
        const [students, classData] = await Promise.all([
          studentsPromise,
          window.ItqanFirebase.loadClassData(user, profile, studentsPromise),
        ]);
        if (stateRevision !== authStateRevision || auth.currentUser?.uid !== user.uid) return;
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
