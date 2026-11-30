import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "js", "lesson-multiple-choice.js"), "utf8");

function createContext() {
  const lesson = {
    id: "lesson-1",
    pages: [{
      id: "page-1",
      pageType: "true-false",
      shuffleQuestions: false,
      maxAttempts: 2,
      feedbackTiming: "afterQuestion",
      correctionMode: "automatic",
      multipleChoiceQuestions: [{
        id: "tf-1",
        number: 1,
        version: 1,
        prompt: "الماء سائل.",
        mode: "quiz",
        options: ["صح", "خطأ"],
        correctOptions: [0],
        allowMultiple: false,
        explanation: "الماء يمكن أن يكون سائلًا.",
        imageUrl: "https://example.com/water.jpg",
        audioUrl: "https://example.com/water.mp3",
        youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
      }],
    }],
  };
  const context = {
    state: {
      role: "student",
      currentStudentId: "student-1",
      lessonLearning: { pageChoiceResponses: {} },
    },
    escapeHTML: (value) => String(value),
    $: () => null,
    $$: () => [],
    youtubeVideoIdFromUrl: (url) => "dQw4w9WgXcQ",
  };
  context.getActiveLesson = () => lesson;
  context.ensureLessonPages = (item) => item.pages;
  context.currentStudent = () => ({ id: "student-1" });
  vm.runInNewContext(source, context);
  return { context, lesson };
}

test("true-false student markup exposes media and answer controls", () => {
  const { context, lesson } = createContext();
  const page = lesson.pages[0];

  const markup = context.renderLessonPageMultipleChoiceQuestions(lesson, page);

  assert.match(markup, /الماء سائل/);
  assert.match(markup, /<img[^>]+water\.jpg/);
  assert.match(markup, /<audio[^>]+water\.mp3/);
  assert.match(markup, /youtube\.com\/embed\/dQw4w9WgXcQ/);
  assert.match(markup, /submit-page-multiple-choice/);
});
