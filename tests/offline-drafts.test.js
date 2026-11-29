import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "js", "offline-drafts.js"), "utf8");

function createDraftStore() {
  const entries = new Map();
  const localStorage = {
    getItem: (key) => entries.has(key) ? entries.get(key) : null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
    key: (index) => [...entries.keys()][index] ?? null,
    get length() { return entries.size; },
  };
  const window = {
    localStorage,
    crypto: { randomUUID: () => `uuid-${Math.random()}` },
  };
  runInNewContext(source, { window, Date, Error, JSON, encodeURIComponent });
  return window.ItqanOfflineDrafts;
}

test("offline drafts remain scoped to the student and preserve an idempotency key", () => {
  const drafts = createDraftStore();
  const answers = [{ questionId: "question-1", text: "hello" }];
  const first = drafts.save("student-a", "activity-1", answers);
  const updated = drafts.save("student-a", "activity-1", [{ questionId: "question-1", text: "hello!" }]);
  drafts.save("student-b", "activity-1", answers);

  assert.equal(updated.clientSubmissionId, first.clientSubmissionId);
  assert.equal(drafts.get("student-a", "activity-1").answers[0].text, "hello!");
  assert.equal(drafts.list("student-a").length, 1);
  assert.equal(drafts.list("student-b").length, 1);
});

test("offline queue waits for reconnection, syncs drafts, and retries pending submissions safely", async () => {
  const drafts = createDraftStore();
  const normalDraft = drafts.save("student-a", "activity-draft", [{ questionId: "q1", text: "draft" }]);
  const finalDraft = drafts.save(
    "student-a",
    "activity-submit",
    [{ questionId: "q2", text: "final" }],
    { pendingSubmission: true },
  );
  const calls = [];

  const offline = await drafts.sync("student-a", {
    online: false,
    saveDraft: async (draft) => calls.push(["draft", draft]),
    submit: async (draft) => calls.push(["submit", draft]),
  });
  assert.equal(offline.pending, 2);
  assert.equal(calls.length, 0);

  const firstReconnect = await drafts.sync("student-a", {
    online: true,
    saveDraft: async (draft) => calls.push(["draft", draft.clientSubmissionId]),
    submit: async (draft) => {
      calls.push(["submit", draft.clientSubmissionId]);
      throw new Error("temporary network failure");
    },
  });
  assert.deepEqual(calls, [
    ["draft", normalDraft.clientSubmissionId],
    ["submit", finalDraft.clientSubmissionId],
  ]);
  assert.equal(firstReconnect.synced, 1);
  assert.equal(firstReconnect.failures.length, 1);
  assert.equal(firstReconnect.pending, 2);
  assert.ok(drafts.get("student-a", "activity-draft").syncedAt);

  const secondReconnect = await drafts.sync("student-a", {
    online: true,
    saveDraft: async () => assert.fail("a previously synchronized draft should not be sent again"),
    submit: async (draft) => {
      assert.equal(draft.clientSubmissionId, finalDraft.clientSubmissionId);
    },
  });
  assert.equal(secondReconnect.submitted, 1);
  assert.equal(secondReconnect.pending, 1);
  assert.equal(drafts.get("student-a", "activity-submit"), null);
});
