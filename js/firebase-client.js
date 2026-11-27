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
const FIREBASE_FUNCTIONS_REGION = "us-central1";

async function initializeItqanFirebase() {
  try {
    const sdkBase = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appSdk, authSdk, firestoreSdk, functionsSdk] = await Promise.all([
      import(`${sdkBase}/firebase-app.js`),
      import(`${sdkBase}/firebase-auth.js`),
      import(`${sdkBase}/firebase-firestore.js`),
      import(`${sdkBase}/firebase-functions.js`),
    ]);
    const app = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
    const db = firestoreSdk.getFirestore(app);
    const functions = functionsSdk.getFunctions(app, FIREBASE_FUNCTIONS_REGION);
    const callFunction = (name, data) => functionsSdk.httpsCallable(functions, name)(data);

    window.ItqanFirebase = {
      signInTeacher(email, password) {
        return authSdk.signInWithEmailAndPassword(auth, email, password);
      },
      async signInStudent(name, code) {
        const result = await callFunction("loginStudentWithCode", { name, code });
        return authSdk.signInWithCustomToken(auth, result.data.token);
      },
      signOut() {
        window.itqanFirebaseAuthError = "";
        return authSdk.signOut(auth);
      },
      async createStudent(data) {
        const result = await callFunction("createStudent", data);
        return result.data;
      },
      async changeStudentCode(studentId) {
        const result = await callFunction("changeStudentCode", { studentId });
        return result.data;
      },
      async updateStudentProfile(studentId, field, value) {
        const result = await callFunction("updateStudentProfile", { studentId, field, value });
        return result.data;
      },
      async updateMyProfile(data) {
        const result = await callFunction("updateMyProfile", data);
        return result.data;
      },
      async deleteStudent(studentId) {
        const result = await callFunction("deleteStudent", { studentId });
        return result.data;
      },
      getErrorMessage(error) {
        const code = String(error?.code || "").replace(/^functions\//, "");
        const messages = {
          "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
          "auth/too-many-requests": "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.",
          unauthenticated: "بيانات الدخول غير صحيحة أو انتهت الجلسة.",
          "permission-denied": "لا تملك صلاحية تنفيذ هذا الإجراء.",
          "resource-exhausted": "محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا.",
          "invalid-argument": "تحقق من البيانات المدخلة.",
          "not-found": "لم يتم العثور على الحساب المطلوب.",
          "failed-precondition": "تعذر تنفيذ الطلب الآن. حاول مرة أخرى.",
          unavailable: "تعذر الاتصال بالخدمة. تحقق من اتصال الإنترنت.",
        };
        return messages[code] || error?.message || "حدث خطأ. حاول مرة أخرى.";
      },
    };

    authSdk.onAuthStateChanged(auth, async (user) => {
      if (!user) {
        window.applyItqanFirebaseIdentity(null);
        return;
      }

      try {
        const token = await user.getIdTokenResult();
        const profileSnapshot = await firestoreSdk.getDoc(firestoreSdk.doc(db, "users", user.uid));
        if (!profileSnapshot.exists()) throw new Error("لا يوجد ملف صلاحيات لهذا الحساب.");
        const profile = profileSnapshot.data();
        if (!["teacher", "student"].includes(profile.role)) throw new Error("دور الحساب غير صالح.");
        if ((profile.role === "teacher" && token.signInProvider !== "password")
          || (profile.role === "student" && token.signInProvider !== "custom")) {
          throw new Error("طريقة الدخول لا تطابق نوع هذا الحساب.");
        }

        let students = [];
        if (profile.role === "teacher") {
          const teacherStudents = await firestoreSdk.getDocs(firestoreSdk.query(
            firestoreSdk.collection(db, "users"),
            firestoreSdk.where("createdBy", "==", user.uid),
            firestoreSdk.where("role", "==", "student"),
          ));
          students = teacherStudents.docs
            .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
            .filter((student) => student.role === "student");
        }
        window.itqanFirebaseAuthError = "";
        window.applyItqanFirebaseIdentity(user, profile, students);
      } catch (error) {
        console.error("تعذر تحميل صلاحيات حساب Firebase:", error);
        window.itqanFirebaseAuthError = "تعذر التحقق من صلاحيات الحساب. تواصل مع مسؤول المنصة.";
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
