import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "js", "lesson-writing.js"), "utf8");

function createWritingContext() {
  const context = {
    state: { sessionActive: true, role: "student" },
    escapeHTML: (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]),
  };
  vm.runInNewContext(source, context);
  return context;
}

test("cloud writing assignment cards expose edit, retry, and feedback actions by policy", () => {
  const context = createWritingContext();
  const markup = context.renderCloudWritingQuestions([
    {
      id: "question-1",
      prompt: "Write a paragraph",
      lessonName: "Lesson one",
      responseType: "paragraph",
      minWords: 20,
      maxWords: 100,
      maxAttempts: 3,
      attemptCount: 1,
      allowEditAfterSubmit: true,
      allowResubmission: true,
      latestSubmission: {
        status: "submitted",
        score: null,
        feedback: "",
      },
    },
    {
      id: "question-2",
      prompt: "Write an essay",
      lessonName: "Lesson two",
      responseType: "essay",
      minWords: 50,
      maxWords: 500,
      maxAttempts: 1,
      attemptCount: 1,
      allowEditAfterSubmit: false,
      allowResubmission: false,
      latestSubmission: {
        status: "graded",
        score: 90,
        feedback: "Clear argument.",
      },
    },
  ]);

  assert.match(markup, /data-writing-mode="edit"/);
  assert.match(markup, /data-writing-mode="new"/);
  assert.match(markup, /data-writing-mode="view"/);
  assert.match(markup, /90 \/ 100/);
  assert.match(markup, /Clear argument\./);
});

test("writing response history escapes student text before displaying it", () => {
  const context = createWritingContext();
  const markup = context.writingResponseHistoryMarkup([{
    attempt_number: 1,
    status: "submitted",
    response_text: "<script>alert(1)</script>",
    word_count: 1,
    submitted_at: "2026-11-29T00:00:00Z",
  }]);

  assert.match(markup, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(markup, /<script>/);
});
