import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "js", "lesson-matching.js"), "utf8");

function createMatchingContext() {
  const context = {
    state: {
      role: "student",
      currentStudentId: "student-1",
      cloudUser: null,
      lessons: [],
    },
    document: { addEventListener() {} },
    window: { addEventListener() {} },
    escapeHTML: (value) => String(value),
    $: () => null,
    $$: () => [],
    activeLessonId: "lesson-1",
  };
  context.getActiveLesson = () => context.state.lessons.find((item) => item.id === context.activeLessonId);
  vm.runInNewContext(source, context);
  return context;
}

test("matching grading counts incorrect, missing, and distractor selections", () => {
  const context = createMatchingContext();
  const question = {
    sectionA: [{ id: "a1" }, { id: "a2" }, { id: "a3" }],
    sectionB: [{ id: "b1" }, { id: "b2" }, { id: "b3" }, { id: "decoy" }],
    matches: { a1: "b1", a2: "b2", a3: "b3" },
    pairPoints: 2.5,
  };

  const result = context.gradeLessonMatchingAnswers(question, {
    a1: "b1",
    a2: "decoy",
  });

  assert.equal(result.correctCount, 1);
  assert.equal(result.incorrectCount, 2);
  assert.equal(result.pointsEarned, 2.5);
  assert.equal(result.maxPoints, 7.5);
  assert.equal(result.results.a2.correct, false);
  assert.equal(result.results.a3.selectedId, "");
});

test("matching student markup provides response controls without embedding the answer map", () => {
  const context = createMatchingContext();
  const question = {
    id: "question-1",
    title: "Match each word",
    answerMode: "lines",
    pairType: "word-translation",
    pairPoints: 1,
    immediateFeedback: false,
    randomizeOnAttempt: false,
    sectionA: [{ id: "a1", text: "hello", image: "", audio: "" }],
    sectionB: [{ id: "b1", text: "مرحبًا", image: "", audio: "" }],
    matches: { a1: "b1" },
  };
  const page = { id: "page-1" };
  context.state.lessons = [{ id: "lesson-1", pages: [page] }];
  context.getLessonPages = (lesson) => lesson.pages;

  const markup = context.renderLessonMatchingQuestion(page, question);

  assert.match(markup, /matching-connections/);
  assert.match(markup, /submit-page-matching/);
  assert.match(markup, /data-card-id="a1"/);
  assert.match(markup, /data-card-id="b1"/);
  assert.doesNotMatch(markup, /data-match-id|data-correct/);
  assert.doesNotMatch(markup, /"matches"\s*:/);
});
