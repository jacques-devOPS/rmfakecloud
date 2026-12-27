// Unit tests for drawTurns.js: `node --test ui/src/pages/Documents/drawTurns.test.js` (CI runs it)
import { test } from "node:test";
import assert from "node:assert/strict";

import { makeTurns } from "./drawTurns.js";

// `later` kept by hand: `flush()` is the end of the moment
function setup(few = 2) {
  const queue = [];
  const turns = makeTurns(few, (run) => queue.push(run));
  const flush = () => {
    while (queue.length) queue.shift()();
  };
  const started = [];
  const ask = (name, rank) => turns.small(() => started.push(name), rank);
  return { turns, flush, started, ask };
}

test("pictures start two at a time, in the order asked", () => {
  const { turns, flush, started, ask } = setup();
  const jobs = ["a", "b", "c", "d"].map((n) => ask(n));
  assert.deepEqual(started, [], "nothing starts before the moment is over");
  flush();
  assert.deepEqual(started, ["a", "b"]);
  assert.deepEqual(turns.state(), { pages: 0, small: 2, waiting: 2 });
  jobs[0].done();
  flush();
  assert.deepEqual(started, ["a", "b", "c"]);
  jobs[1].done();
  jobs[2].done();
  flush();
  assert.deepEqual(started, ["a", "b", "c", "d"]);
  jobs[3].done();
  flush();
  assert.deepEqual(turns.state(), { pages: 0, small: 0, waiting: 0 });
});

test("how many at a time is the maker's say", () => {
  const { flush, started, ask } = setup(1);
  ask("a");
  ask("b");
  flush();
  assert.deepEqual(started, ["a"]);
});

test("a page asked for in the same moment as pictures goes first: no picture starts", () => {
  const { turns, flush, started, ask } = setup();
  ask("a");
  ask("b");
  const end = turns.page();
  flush();
  assert.deepEqual(started, []);
  end();
  flush();
  assert.deepEqual(started, ["a", "b"]);
});

test("while a page is being drawn no picture starts; those being drawn are not stopped", () => {
  const { turns, flush, started, ask } = setup();
  const a = ask("a");
  ask("b");
  ask("c");
  flush();
  assert.deepEqual(started, ["a", "b"]);
  const end = turns.page();
  a.done();
  flush();
  assert.deepEqual(started, ["a", "b"], "c waits for the page");
  assert.deepEqual(turns.state(), { pages: 1, small: 1, waiting: 1 });
  end();
  flush();
  assert.deepEqual(started, ["a", "b", "c"]);
});

test("two pages: pictures wait for both; ending a page twice counts once", () => {
  const { turns, flush, started, ask } = setup();
  const one = turns.page();
  const two = turns.page();
  ask("a");
  one();
  one();
  flush();
  assert.deepEqual(started, []);
  two();
  flush();
  assert.deepEqual(started, ["a"]);
});

test("pictures on screen (rank 0) go before those only near (rank 1)", () => {
  const { flush, started, ask } = setup(1);
  ask("near1", 1);
  ask("near2", 1);
  ask("seen1", 0);
  ask("seen2", 0);
  flush();
  assert.deepEqual(started, ["seen1"]);
});

test("a rank changed while waiting counts", () => {
  const { flush, started, ask } = setup(1);
  const first = ask("a", 0);
  ask("b", 1);
  const c = ask("c", 1);
  flush();
  c.rank(0);
  first.done();
  flush();
  assert.deepEqual(started, ["a", "c"]);
});

test("a picture no longer wanted while waiting is never started", () => {
  const { turns, flush, started, ask } = setup(1);
  const a = ask("a");
  const b = ask("b");
  ask("c");
  flush();
  b.done();
  b.done();
  a.done();
  flush();
  assert.deepEqual(started, ["a", "c"]);
  assert.deepEqual(turns.state(), { pages: 0, small: 1, waiting: 0 });
});

test("the default hand-out comes after the moment (a microtask)", async () => {
  const turns = makeTurns();
  const started = [];
  turns.small(() => started.push("a"));
  const end = turns.page();
  assert.deepEqual(started, []);
  await Promise.resolve();
  assert.deepEqual(started, [], "the page was asked for in the same moment");
  end();
  await Promise.resolve();
  assert.deepEqual(started, ["a"]);
});
