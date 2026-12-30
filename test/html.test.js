import assert from "node:assert/strict";
import { test } from "node:test";
import { html, raw } from "../src/shared/html.js";
import { formatDate, formatMonth } from "../src/shared/dates.js";

test("values are escaped, markup and lists are not doubled", () => {
  const evil = `"><script>alert('x')</script>&`;
  assert.equal(String(html`<a title="${evil}">${evil}</a>`),
    `<a title="&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;">&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;</a>`);
  assert.equal(String(html`${["<", html`<b>${"<"}</b>`, raw("<i>")]}`), "&lt;<b>&lt;</b><i>");
  assert.equal(String(html`${null}${undefined}${false}${true}${0}`), "0");
});

test("dates use the site's zone and survive bad settings", () => {
  assert.equal(formatDate("2026-12-31T20:00:00Z", { lang: "en", timezone: "Asia/Jakarta" }), "January 1, 2027");
  assert.equal(formatDate("2026-12-31T20:00:00Z", { lang: "not a language", timezone: "Nowhere" }), "December 31, 2026");
  assert.equal(formatMonth(2026, 1, { lang: "id" }), "Januari 2026");
});
