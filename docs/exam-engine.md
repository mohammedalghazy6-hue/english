# محرك الاختبارات الإلكترونية

## البناء

يعتمد محرك الاختبارات على جدول `activities` الموجود حاليًا؛ الاختبارات تستخدم `kind = 'exam'` ولا تنشئ نظامًا متوازيًا للواجبات.

التوسعات:

- إعدادات العشوائية والمؤقت والنتيجة والاعتماد في `activities`.
- المحاولات في `submissions` مع `started_at` و`expires_at` و`submitted_at`.
- نسخ ثبات السؤال وترتيبه في `exam_attempt_questions`.
- ترتيب الخيارات الثابت في `exam_attempt_options`.
- سجل المراقبة المحدود في `exam_attempt_events`.
- بنوك الأسئلة في `question_banks`.
- ربط السؤال ببنك عبر `questions.bank_id`.

## المؤقت والصلاحيات

- الخادم ينشئ المحاولة ويحسب `expires_at`.
- استعادة المحاولة تعيد نسخ السؤال والترتيب نفسه.
- حفظ الإجابة يرفض بعد انتهاء الوقت ويحوّل المحاولة إلى تسليم.
- التسليم النهائي يستخدم توقيت الخادم ويمنع محاولتين نشطتين لنفس الطالب والاختبار.
- الإجابات الصحيحة لا تُدرج في صفحات الاستعادة والبدء للطالب.

## واجهات الخادم

- `POST /api/exams/:id/start`
- `GET /api/exams/:id/attempts/:attemptId/questions`
- `POST /api/exams/:id/random-questions`
- `GET /api/exams/:id/report`
- `GET /api/exams/:examId/attempts/:attemptId/events`
- `POST /api/exams/attempts/:attemptId/events`
- `GET/POST/PATCH/DELETE /api/question-banks`

تعمل واجهات الخادم عبر جلسات المعلم والطالب الحالية وعلاقات ملكية المعلم والفصول والطلاب.
