import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";

const root = process.cwd();
const migrationsDirectory = join(root, "migrations");
const performanceMigration = "0009_performance_indexes.sql";
const studentCount = 500;
const recordsPerStudent = 40;
const notificationCountPerStudent = 50;

const sql = {
  studentsBaseline: `
    SELECT s.id, s.name, s.stage, s.level, s.active, s.can_print, s.created_at,
           GROUP_CONCAT(cs.class_id) AS class_ids
    FROM students s
    LEFT JOIN class_students cs ON cs.student_id = s.id
    WHERE s.teacher_id = ?
    GROUP BY s.id
    ORDER BY s.name
    LIMIT 50 OFFSET 0
  `,
  studentsOptimized: `
    SELECT s.id, s.name, s.stage, s.level, s.active, s.can_print, s.created_at,
           (SELECT GROUP_CONCAT(cs.class_id)
            FROM class_students cs WHERE cs.student_id = s.id) AS class_ids
    FROM students s
    WHERE s.teacher_id = ?
    ORDER BY s.name
    LIMIT 50 OFFSET 0
  `,
  activities: `
    SELECT id, name, kind, created_at
    FROM activities
    WHERE teacher_id = ?
    ORDER BY created_at DESC
    LIMIT 50 OFFSET 0
  `,
  lessonsBaseline: `
    SELECT id, course_id, name, sort_order, updated_at
    FROM lessons
    WHERE teacher_id = ?
    ORDER BY COALESCE(course_id, ''), sort_order, updated_at DESC
    LIMIT 50 OFFSET 0
  `,
  lessonsOptimized: `
    SELECT id, course_id, name, sort_order, updated_at
    FROM lessons
    WHERE teacher_id = ?
    ORDER BY course_id, sort_order, updated_at DESC
    LIMIT 50 OFFSET 0
  `,
  progress: `
    SELECT lesson_id, status, progress_percent, updated_at
    FROM lesson_progress
    WHERE student_id = ?
    ORDER BY updated_at DESC
  `,
  submissions: `
    SELECT id, activity_id, status, submitted_at, updated_at
    FROM submissions
    WHERE student_id = ?
    ORDER BY COALESCE(submitted_at, updated_at) DESC
    LIMIT 50 OFFSET 0
  `,
  notifications: `
    SELECT id, text, read, created_at
    FROM notifications
    WHERE recipient_role = 'student' AND recipient_id = ?
    ORDER BY created_at DESC
    LIMIT 50 OFFSET 0
  `,
  classReport: `
    WITH class_members AS (
      SELECT st.id, st.name
      FROM class_students cs
      JOIN students st ON st.id = cs.student_id
      WHERE cs.class_id = ? AND st.teacher_id = ? AND st.active = 1
    ),
    student_scores AS (
      SELECT s.student_id, AVG(100.0 * g.score / g.max_score) AS average_percentage
      FROM class_members cm
      JOIN submissions s ON s.student_id = cm.id AND s.status != 'draft'
      JOIN activities a ON a.id = s.activity_id AND a.teacher_id = ?
      JOIN grades g ON g.submission_id = s.id AND g.max_score > 0
      GROUP BY s.student_id
    )
    SELECT cm.id, cm.name, ROUND(COALESCE(ss.average_percentage, 0)) AS averagePercentage
    FROM class_members cm
    LEFT JOIN student_scores ss ON ss.student_id = cm.id
    ORDER BY cm.name
  `,
  overviewReport: `
    WITH student_scores AS (
      SELECT st.id AS student_id,
             AVG(100.0 * g.score / g.max_score) AS average_percentage
      FROM students st
      JOIN submissions s ON s.student_id = st.id AND s.status != 'draft'
      JOIN activities a ON a.id = s.activity_id AND a.teacher_id = ?
      JOIN grades g ON g.submission_id = s.id AND g.max_score > 0
      WHERE st.teacher_id = ? AND st.active = 1
      GROUP BY st.id
    )
    SELECT c.id, c.name, ROUND(AVG(ss.average_percentage)) AS averagePercentage
    FROM classes c
    LEFT JOIN class_students cs ON cs.class_id = c.id
    LEFT JOIN students st ON st.id = cs.student_id
      AND st.teacher_id = c.teacher_id AND st.active = 1
    LEFT JOIN student_scores ss ON ss.student_id = st.id
    WHERE c.teacher_id = ? AND c.active = 1
    GROUP BY c.id, c.name
    ORDER BY c.name
  `,
};

function createDatabase(withPerformanceIndexes) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");

  const migrations = readdirSync(migrationsDirectory)
    .filter((name) => /^\d{4}_.*\.sql$/.test(name) && name < performanceMigration)
    .sort();
  for (const migration of migrations) {
    db.exec(readFileSync(join(migrationsDirectory, migration), "utf8"));
  }
  if (withPerformanceIndexes) {
    db.exec(readFileSync(join(migrationsDirectory, performanceMigration), "utf8"));
  }

  seedDatabase(db);
  db.exec("ANALYZE");
  return db;
}

function seedDatabase(db) {
  const teacherId = "benchmark-teacher";
  const classId = "benchmark-class";
  const insertTeacher = db.prepare(
    "INSERT INTO teachers (id, email, password_hash, name) VALUES (?, ?, ?, ?)",
  );
  const insertClass = db.prepare(
    "INSERT INTO classes (id, teacher_id, name) VALUES (?, ?, ?)",
  );
  const insertStudent = db.prepare(
    "INSERT INTO students (id, teacher_id, name, login_code_hash) VALUES (?, ?, ?, ?)",
  );
  const insertMembership = db.prepare(
    "INSERT INTO class_students (class_id, student_id) VALUES (?, ?)",
  );
  const insertLesson = db.prepare(
    "INSERT INTO lessons (id, teacher_id, name, sort_order, updated_at) VALUES (?, ?, ?, ?, ?)",
  );
  const insertActivity = db.prepare(
    "INSERT INTO activities (id, teacher_id, name, kind, created_at) VALUES (?, ?, ?, 'homework', ?)",
  );
  const insertProgress = db.prepare(`
    INSERT INTO lesson_progress (lesson_id, student_id, progress_percent, updated_at)
    VALUES (?, ?, ?, ?)
  `);
  const insertSubmission = db.prepare(`
    INSERT INTO submissions (id, activity_id, student_id, attempt_number, status, submitted_at, created_at, updated_at)
    VALUES (?, ?, ?, 1, 'submitted', ?, ?, ?)
  `);
  const insertGrade = db.prepare(`
    INSERT INTO grades (id, submission_id, teacher_id, score, max_score)
    VALUES (?, ?, ?, ?, 100)
  `);
  const insertNotification = db.prepare(
    "INSERT INTO notifications (id, recipient_role, recipient_id, text, read, created_at) VALUES (?, 'student', ?, ?, ?, ?)",
  );

  db.exec("BEGIN");
  insertTeacher.run(teacherId, "benchmark@example.invalid", "test-hash", "Benchmark Teacher");
  insertClass.run(classId, teacherId, "Benchmark Class");

  for (let index = 0; index < recordsPerStudent; index += 1) {
    const timestamp = new Date(Date.UTC(2026, 0, index + 1)).toISOString();
    insertLesson.run(`lesson-${index}`, teacherId, `Lesson ${index}`, index, timestamp);
    insertActivity.run(`activity-${index}`, teacherId, `Activity ${index}`, timestamp);
  }

  for (let studentIndex = 0; studentIndex < studentCount; studentIndex += 1) {
    const studentId = `student-${String(studentIndex).padStart(4, "0")}`;
    insertStudent.run(studentId, teacherId, `Student ${String(studentIndex).padStart(4, "0")}`, "test-hash");
    insertMembership.run(classId, studentId);

    for (let recordIndex = 0; recordIndex < recordsPerStudent; recordIndex += 1) {
      const timestamp = new Date(Date.UTC(2026, 0, recordIndex + 1)).toISOString();
      const lessonId = `lesson-${recordIndex}`;
      const activityId = `activity-${recordIndex}`;
      const submissionId = `submission-${studentIndex}-${recordIndex}`;
      insertProgress.run(lessonId, studentId, (recordIndex * 7) % 101, timestamp);
      insertSubmission.run(submissionId, activityId, studentId, timestamp, timestamp, timestamp);
      if (studentIndex % 10 !== 0) {
        insertGrade.run(`grade-${studentIndex}-${recordIndex}`, submissionId, teacherId, (studentIndex + recordIndex) % 101);
      }
    }

    for (let notificationIndex = 0; notificationIndex < notificationCountPerStudent; notificationIndex += 1) {
      const timestamp = new Date(Date.UTC(2026, 1, notificationIndex + 1)).toISOString();
      insertNotification.run(
        `notice-${studentIndex}-${notificationIndex}`,
        studentId,
        `Notice ${notificationIndex}`,
        notificationIndex % 2,
        timestamp,
      );
    }
  }
  db.exec("COMMIT");
}

function measure(run, samples = 20) {
  for (let index = 0; index < 3; index += 1) run();
  const durations = [];
  for (let index = 0; index < samples; index += 1) {
    const start = performance.now();
    run();
    durations.push(performance.now() - start);
  }
  durations.sort((left, right) => left - right);
  return {
    p50Ms: Number(durations[Math.floor(durations.length * 0.5)].toFixed(3)),
    p95Ms: Number(durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)].toFixed(3)),
  };
}

function explain(db, statement, params) {
  return db.prepare(`EXPLAIN QUERY PLAN ${statement}`)
    .all(...params)
    .map((row) => row.detail);
}

function runQueries(db, version) {
  const teacherId = "benchmark-teacher";
  const studentId = "student-0000";
  const students = db.prepare(version === "baseline" ? sql.studentsBaseline : sql.studentsOptimized);
  const lessonList = db.prepare(version === "baseline" ? sql.lessonsBaseline : sql.lessonsOptimized);
  const activities = db.prepare(sql.activities);
  const progress = db.prepare(sql.progress);
  const submissions = db.prepare(sql.submissions);
  const notifications = db.prepare(sql.notifications);

  return {
    students: () => students.all(teacherId),
    activities: () => activities.all(teacherId),
    lessons: () => lessonList.all(teacherId),
    progress: () => progress.all(studentId),
    submissions: () => submissions.all(studentId),
    notifications: () => notifications.all(studentId),
  };
}

function measureClassReport(db, optimized) {
  const teacherId = "benchmark-teacher";
  const classId = "benchmark-class";
  if (optimized) {
    const report = db.prepare(sql.classReport);
    return () => report.all(classId, teacherId, teacherId).map((student) => ({
      id: student.id,
      name: student.name,
      averagePercentage: Number(student.averagePercentage || 0),
    }));
  }

  const members = db.prepare(`
    SELECT st.id, st.name FROM class_students cs
    JOIN students st ON st.id = cs.student_id
    WHERE cs.class_id = ? AND st.teacher_id = ? AND st.active = 1
    ORDER BY st.name
  `);
  const scores = db.prepare(`
    SELECT g.score, g.max_score
    FROM submissions s
    JOIN activities a ON a.id = s.activity_id
    JOIN grades g ON g.submission_id = s.id
    WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
  `);
  return () => members.all(classId, teacherId).map((student) => {
    const gradeRows = scores.all(student.id, teacherId)
      .filter((row) => Number(row.max_score) > 0);
    const averagePercentage = gradeRows.length
      ? Math.round(gradeRows.reduce((total, row) => total + (Number(row.score) / Number(row.max_score)) * 100, 0) / gradeRows.length)
      : 0;
    return { ...student, averagePercentage };
  });
}

function measureOverviewReport(db, optimized) {
  const teacherId = "benchmark-teacher";
  if (optimized) {
    const counts = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM students WHERE teacher_id = ? AND active = 1) AS student_count,
        (SELECT COUNT(*) FROM classes WHERE teacher_id = ? AND active = 1) AS class_count
    `);
    const reports = db.prepare(sql.overviewReport);
    return () => {
      const countRow = counts.get(teacherId, teacherId);
      return {
        studentCount: Number(countRow.student_count),
        classCount: Number(countRow.class_count),
        classComparison: reports.all(teacherId, teacherId, teacherId).map((classroom) => ({
          ...classroom,
          averagePercentage: Number(classroom.averagePercentage || 0),
        })),
      };
    };
  }

  const students = db.prepare("SELECT id FROM students WHERE teacher_id = ? AND active = 1");
  const classes = db.prepare("SELECT id, name FROM classes WHERE teacher_id = ? AND active = 1 ORDER BY name");
  const roster = db.prepare(`
    SELECT st.id
    FROM class_students cs JOIN students st ON st.id = cs.student_id
    WHERE cs.class_id = ? AND st.teacher_id = ? AND st.active = 1
  `);
  const scores = db.prepare(`
    SELECT g.score, g.max_score
    FROM submissions s JOIN activities a ON a.id = s.activity_id
    JOIN grades g ON g.submission_id = s.id
    WHERE s.student_id = ? AND a.teacher_id = ? AND s.status != 'draft'
  `);
  return () => {
    const studentCount = students.all(teacherId).length;
    const classComparison = classes.all(teacherId).map((classroom) => {
      const averages = [];
      for (const student of roster.all(classroom.id, teacherId)) {
        const rows = scores.all(student.id, teacherId).filter((row) => Number(row.max_score) > 0);
        if (rows.length) {
          averages.push(rows.reduce((total, row) => total + (Number(row.score) / Number(row.max_score)) * 100, 0) / rows.length);
        }
      }
      return {
        id: classroom.id,
        name: classroom.name,
        averagePercentage: averages.length
          ? Math.round(averages.reduce((total, value) => total + value, 0) / averages.length)
          : 0,
      };
    });
    return { studentCount, classCount: classComparison.length, classComparison };
  };
}

function summarizeDatabase(db, version) {
  const queryRunners = runQueries(db, version);
  const plans = {
    students: explain(db, version === "baseline" ? sql.studentsBaseline : sql.studentsOptimized, ["benchmark-teacher"]),
    activities: explain(db, sql.activities, ["benchmark-teacher"]),
    lessons: explain(db, version === "baseline" ? sql.lessonsBaseline : sql.lessonsOptimized, ["benchmark-teacher"]),
    progress: explain(db, sql.progress, ["student-0000"]),
    submissions: explain(db, sql.submissions, ["student-0000"]),
    notifications: explain(db, sql.notifications, ["student-0000"]),
    classReport: explain(db, sql.classReport, ["benchmark-class", "benchmark-teacher", "benchmark-teacher"]),
    overviewReport: explain(db, sql.overviewReport, ["benchmark-teacher", "benchmark-teacher", "benchmark-teacher"]),
  };
  const timings = Object.fromEntries(
    Object.entries(queryRunners).map(([name, run]) => [name, measure(run)]),
  );
  timings.classReport = measure(measureClassReport(db, version === "optimized"));
  timings.overviewReport = measure(measureOverviewReport(db, version === "optimized"));
  return { plans, timings };
}

const baseline = createDatabase(false);
const optimized = createDatabase(true);
try {
  const baselineClassReport = measureClassReport(baseline, false);
  const optimizedClassReport = measureClassReport(optimized, true);
  if (!isDeepStrictEqual(baselineClassReport(), optimizedClassReport())) {
    throw new Error("Class report results differ between baseline and optimized queries.");
  }
  const baselineOverview = measureOverviewReport(baseline, false);
  const optimizedOverview = measureOverviewReport(optimized, true);
  if (!isDeepStrictEqual(baselineOverview(), optimizedOverview())) {
    throw new Error("Overview report results differ between baseline and optimized queries.");
  }
  const result = {
    dataset: {
      students: studentCount,
      lessonsPerStudent: recordsPerStudent,
      activitiesPerStudent: recordsPerStudent,
      submissions: studentCount * recordsPerStudent,
      lessonProgressRows: studentCount * recordsPerStudent,
      notifications: studentCount * notificationCountPerStudent,
    },
    baseline: summarizeDatabase(baseline, "baseline"),
    optimized: summarizeDatabase(optimized, "optimized"),
    reportQueryCount: {
      baselineClassReportStatements: studentCount + 2,
      optimizedClassReportStatements: 2,
      baselineOverviewStatements: studentCount + 3,
      optimizedOverviewStatements: 2,
      optimizedOverviewBatches: 1,
    },
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  baseline.close();
  optimized.close();
}
