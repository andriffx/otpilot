import assert from "node:assert/strict";
import test from "node:test";
import { pollLookup, refreshSeconds } from "../lib/lookup-window.ts";

test("lookup returns a code immediately if it is already available", async () => {
  const signal = new AbortController().signal;
  assert.equal(refreshSeconds, 6);
  assert.equal(await pollLookup(async () => "123456", Date.now() + 6000, signal), "123456");
});

test("an empty initial check retries at the deadline before reporting no code", async () => {
  const deadline = Date.now() + 40;
  let checks = 0;
  const result = await pollLookup(async () => { checks++; return null; }, deadline, new AbortController().signal);
  assert.ok(Date.now() >= deadline);
  assert.ok(checks >= 2);
  assert.equal(result, null);
});

test("a code from a cancelled lookup is discarded", async () => {
  const controller = new AbortController();
  const result = await pollLookup(async () => {
    controller.abort();
    return "123456";
  }, Date.now() + 6000, controller.signal);
  assert.equal(result, null);
});
