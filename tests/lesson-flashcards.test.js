import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "js", "lesson-flashcards.js"), "utf8");

function createFlashcardContext() {
  const context = {
    state: {
      role: "student",
      currentStudentId: "student-1",
      cloudUser: null,
      lessons: [],
      lessonReader: { flashcardReviews: {}, flashcardMissed: {} },
    },
    activeLessonId: "",
  };
  context.getActiveLesson = () => context.state.lessons.find((item) => item.id === context.activeLessonId);
  vm.runInNewContext(source, context);
  return context;
}

test("flashcard CSV import parses quoted commas, newlines, and Arabic headers", () => {
  const context = createFlashcardContext();
  const result = context.parseFlashcardCsv(
    "front,back,group,example,definition,note\r\n"
    + '"take care, please","اعتنِ بنفسك","عبارات","Take care,\nplease.","ملاحظة","تذكّرها"',
  );
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [{
    text: "take care, please",
    translation: "اعتنِ بنفسك",
    group: "عبارات",
    example: "Take care,\nplease.",
    definition: "ملاحظة",
    note: "تذكّرها",
  }]);

  const arabicHeaders = context.parseFlashcardCsv("الكلمة,الترجمة\nhello,مرحبًا");
  assert.deepEqual(JSON.parse(JSON.stringify(arabicHeaders)), [{ text: "hello", translation: "مرحبًا", group: "", example: "", definition: "", note: "" }]);
});

test("spaced-repetition deck shows only cards due now and respects groups", () => {
  const context = createFlashcardContext();
  const lesson = { id: "lesson-1" };
  const page = {
    id: "page-1",
    flashcardOrder: "manual",
    flashcards: [
      { id: "card-due", group: "A", text: "due" },
      { id: "card-later", group: "A", text: "later" },
      { id: "card-other", group: "B", text: "other" },
    ],
  };
  const key = context.flashcardReviewKey(lesson.id, page.id, "card-later");
  context.state.lessonReader.flashcardReviews[key] = {
    dueAt: new Date(Date.now() + 60_000).toISOString(),
  };
  const session = context.getLessonFlashcardSession(lesson, page);
  session.mode = "due";
  session.group = "A";
  const dueCards = context.getLessonFlashcardDeck(lesson, page, session);
  assert.deepEqual(dueCards.map((card) => card.id), ["card-due"]);
});

test("malformed quoted CSV is rejected", () => {
  const context = createFlashcardContext();
  assert.throws(() => context.parseFlashcardCsv('front,back\n"unfinished,translation'), /علامة اقتباس غير مكتملة/);
});

test("flashcard ratings save review schedules and maintain the missed-card queue", () => {
  const context = createFlashcardContext();
  const card = { id: "card-1", text: "hello", translation: "مرحبًا" };
  const page = { id: "page-1", flashcards: [card], flashcardOrder: "manual" };
  const lesson = { id: "lesson-1", pages: [page] };
  context.state.lessons = [lesson];
  context.activeLessonId = lesson.id;
  context.getLessonPages = (item) => item.pages;
  context.save = () => true;
  context.render = () => {};

  context.rateLessonFlashcard({ dataset: { pageId: page.id, cardId: card.id, rating: "again" } });
  const missedKey = context.flashcardMissedKey(lesson.id, page.id);
  const reviewKey = context.flashcardReviewKey(lesson.id, page.id, card.id);
  assert.deepEqual(JSON.parse(JSON.stringify(context.state.lessonReader.flashcardMissed[missedKey])), [card.id]);
  assert.equal(context.state.lessonReader.flashcardReviews[reviewKey].repetitions, 0);

  context.rateLessonFlashcard({ dataset: { pageId: page.id, cardId: card.id, rating: "good" } });
  assert.deepEqual(JSON.parse(JSON.stringify(context.state.lessonReader.flashcardMissed[missedKey])), []);
  assert.equal(context.state.lessonReader.flashcardReviews[reviewKey].repetitions, 1);
  assert.equal(context.state.lessonReader.flashcardReviews[reviewKey].intervalDays, 1);
});

test("interactive flashcard page renders front, back, grouping, and review controls", () => {
  const context = createFlashcardContext();
  context.escapeHTML = (value) => String(value);
  const lesson = { id: "lesson-1" };
  const page = {
    id: "page-1",
    flashcardDirection: "vertical",
    flashcardOrder: "manual",
    flashcards: [{
      id: "card-1",
      text: "hello",
      translation: "مرحبًا",
      group: "تحيات",
      example: "Hello, Sara!",
      definition: "A greeting.",
      note: "Remember the capital letter.",
      speechEnabled: true,
    }],
  };
  const markup = context.renderInteractiveLessonFlashcards(page, lesson);
  assert.match(markup, /data-flip-direction="vertical"/);
  assert.match(markup, /hello/);
  assert.match(markup, /مرحبًا/);
  assert.match(markup, /تحيات/);
  assert.match(markup, /data-action="rate-page-flashcard"/);
  assert.match(markup, /data-action="speak-page-flashcard"/);
});
