import assert from "node:assert/strict";
import { test } from "node:test";
import { createViewCounter } from "../src/server/views.js";

const PHONE = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const reader = (headers = {}, method = "GET") => ({ method, headers: { "user-agent": PHONE, ...headers } });
const page = (id, more) => ({ type: "single", article: { id }, ...more });

test("readers are counted, others are not", async () => {
  const sent = [];
  const counter = createViewCounter(async (views) => { sent.push(views); });
  counter.count(reader(), page("a"));
  counter.count(reader({ cookie: "theme=dark" }), page("a"));
  counter.count(reader(), page("b"));
  for (const request of [
    reader({}, "HEAD"), reader({ "user-agent": undefined }), reader({ "user-agent": "curl/8.9.1 something long enough" }),
    reader({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }),
    reader({ "user-agent": "Mozilla/5.0 AppleWebKit/537.36 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" }),
    reader({ "user-agent": "facebookexternalhit/1.1 (+http://www.facebook.com/)" }), reader({ "user-agent": "WhatsApp/2.23.20.0 A long one" }),
    reader({ "sec-purpose": "prefetch;prerender" }), reader({ purpose: "prefetch" }), reader({ cookie: "a=b; session_id=x" }),
  ]) counter.count(request, page("a"));
  counter.count(reader(), page("a", { notice: "comment_received" }));
  counter.count(reader(), { type: "list", articles: [] });
  await counter.stop();
  assert.deepEqual(sent, [{ a: 2, b: 1 }]);
});

test("a failed batch is kept and sent later, and nothing is sent when idle", async () => {
  const sent = [];
  let broken = true;
  const quiet = console.error;
  console.error = () => {};
  const counter = createViewCounter(async (views) => { sent.push(views); if (broken) throw new Error("down"); }, { every: 20 });
  counter.count(reader(), page("a"));
  await new Promise((resolve) => { setTimeout(resolve, 70); });
  counter.count(reader(), page("a"));
  broken = false;
  await counter.stop();
  console.error = quiet;
  assert.ok(sent.length >= 2);
  assert.deepEqual(sent.at(-1), { a: 2 });
  await counter.stop();
  assert.deepEqual(sent.at(-1), { a: 2 });
});
