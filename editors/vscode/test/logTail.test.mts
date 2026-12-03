import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_BYTES, newest, nextStep, wholeLines } from "../src/laravel/logTail.ts";

const file = (path: string, modified: number, size: number) => ({ path, modified, size });

test("the log written last is the one shown", () => {
  assert.equal(newest([]), undefined);
  const logs = [file("laravel-2026-01-01.log", 10, 5), file("laravel-2026-01-02.log", 20, 5), file("worker.log", 15, 5)];
  assert.equal(newest(logs)?.path, "laravel-2026-01-02.log");
  // Written in the same instant: the later name.
  assert.equal(newest([file("b.log", 1, 0), file("a.log", 1, 0)])?.path, "b.log");
});

test("a log is followed from where it was read to", () => {
  assert.equal(nextStep(undefined, []), undefined);
  // First: the end of the file.
  assert.deepEqual(nextStep(undefined, [file("laravel.log", 1, 100)]), { path: "laravel.log", from: 0, to: 100, restarted: true });
  const long = FIRST_BYTES + 500;
  assert.deepEqual(nextStep(undefined, [file("laravel.log", 1, long)]), { path: "laravel.log", from: 500, to: long, restarted: true });
  // Then what was appended, and nothing when nothing was.
  const shown = { path: "laravel.log", offset: 100 };
  assert.deepEqual(nextStep(shown, [file("laravel.log", 2, 160)]), { path: "laravel.log", from: 100, to: 160, restarted: false });
  assert.equal(nextStep(shown, [file("laravel.log", 2, 100)]), undefined);
  // Cleared, it starts again; so does the next day's file.
  assert.deepEqual(nextStep(shown, [file("laravel.log", 3, 40)]), { path: "laravel.log", from: 0, to: 40, restarted: true });
  assert.deepEqual(nextStep(shown, [file("laravel.log", 2, 100), file("laravel-2.log", 3, 7)]), {
    path: "laravel-2.log",
    from: 0,
    to: 7,
    restarted: true,
  });
});

test("a file shown from its end starts at a whole line", () => {
  assert.equal(wholeLines("ception\n[2026] next\n", 500), "[2026] next\n");
  assert.equal(wholeLines("[2026] first\n", 0), "[2026] first\n");
  assert.equal(wholeLines("no line end", 500), "");
});
