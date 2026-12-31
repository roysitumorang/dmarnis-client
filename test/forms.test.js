import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

// The browser finds shared code at /_app/shared; Node has to be told.
register(`data:text/javascript,${encodeURIComponent(`
export const resolve = (name, context, next) =>
  next(name.startsWith("/_app/") ? new URL(name.replace("/_app/", "../src/"), ${JSON.stringify(import.meta.url)}).href : name, context);`)}`);
const { input, options, select, textarea } = await import("../src/admin/forms.js");

test("choices keep false and zero as values", () => {
  const text = String(html(options([{ value: false, label: "Blog" }, { value: 0, label: "Always" }], false)));
  assert.equal(text, '<option value="false" selected>Blog</option><option value="0">Always</option>');
});

test("fields are labelled, described and escaped", () => {
  const text = String(input("title", "Title", `"><b>`, { required: true, hint: "Short" }));
  assert.match(text, /<label for="f-title">Title<\/label>/);
  assert.match(text, /aria-describedby="h-title"/);
  assert.match(text, /value="&quot;&gt;&lt;b&gt;" required>/);
  assert.match(String(textarea("body", "Body", "</textarea>")), /&lt;\/textarea&gt;<\/textarea>/);
  assert.match(String(select("x", "X", 7, [{ value: 7, label: "Week" }])), /value="7" selected/);
});

const html = (parts) => parts.join("");
