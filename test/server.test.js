import assert from "node:assert/strict";
import http from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { createApp } from "../src/server/app.js";

const site = {
  title: "Tea & co", subtitle: null, lang: "en", timezone: "UTC", search_url: "/search",
  sections: [{ name: "Home", url: "/", home: true, current: false, feed_url: "/feed/atom.xml" }], tags: [], months: [],
};
const article = {
  id: "a1", title: "Green <tea>", url: "/2026/1/1/tea", author: "ann", published_at: "2026-01-01T00:00:00Z", comments_count: 0, tags: [],
  content_html: "<p>Leaves</p>", accepts_comments: true, comments: [],
};
const meta = { title: article.title, canonical_url: "http://tea.example/2026/1/1/tea", type: "article", description: `Say "hi"`, noindex: false };
const pages = {
  "/": { type: "list", meta: { ...meta, title: site.title, type: "website" }, site, section: site.sections[0], articles: [{ ...article, has_more: true }] },
  "/2026/1/1/tea": { type: "single", meta, site, section: null, article },
  "/old": { type: "redirect", location: "/2026/1/1/tea" },
};
const missing = { type: "error", meta: { title: site.title, noindex: true }, site, section: null };

let api, app, origin, seen, onComment;
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));
const reply = (response, status, data) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));

before(async () => {
  api = http.createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    seen.push({ method: request.method, url: request.url, headers: request.headers, body });
    const url = new URL(request.url, "http://api");
    if (url.pathname === "/api/v1/page") {
      const page = pages[url.searchParams.get("path")];
      return reply(response, page ? 200 : 404, page ?? missing);
    }
    if (url.pathname === "/api/v1/comments") return onComment(response, JSON.parse(body));
    response.writeHead(200, { "content-type": "text/plain", "set-cookie": "a=b; HttpOnly" }).end(`proxied ${request.url} ${body}`);
  });
  app = createApp({ apiUrl: await listen(api) });
  origin = await listen(app);
});
beforeEach(() => { seen = []; });
after(() => { app.closeAllConnections(); app.close(); api.closeAllConnections(); api.close(); });

const get = (path, options) => fetch(origin + path, { redirect: "manual", ...options });
const post = (path, fields, headers) => get(path, { method: "POST", body: new URLSearchParams(fields), headers });

// fetch() tidies addresses and headers, so odd ones go over a plain request.
const rough = (path, headers = {}, method = "GET") => new Promise((resolve) => {
  const { hostname, port } = new URL(origin);
  http.request({ hostname, port, path, headers, method }, (response) => { response.resume(); resolve(response); }).end();
});

test("public pages arrive as finished, escaped HTML", async () => {
  const response = await get("/2026/1/1/tea");
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.match(body, /<h1>Green &lt;tea&gt;<\/h1>/);
  assert.match(body, /<p>Leaves<\/p>/);
  assert.match(body, /<link rel="canonical" href="http:\/\/tea\.example\/2026\/1\/1\/tea">/);
  assert.match(body, /<meta name="description" content="Say &quot;hi&quot;">/);
  assert.match(body, /<title>Green &lt;tea&gt; · Tea &amp; co<\/title>/);
  assert.doesNotMatch(body, /<script/);
  assert.match(response.headers.get("content-security-policy"), /script-src 'none'/);
});

test("unchanged pages answer 304, HEAD has no body", async () => {
  const etag = (await get("/")).headers.get("etag");
  assert.equal((await get("/", { headers: { "if-none-match": etag } })).status, 304);
  const head = await get("/", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("missing pages are 404 and hidden from search, moved ones redirect", async () => {
  const response = await get("/nope");
  assert.equal(response.status, 404);
  assert.match(await response.text(), /<meta name="robots" content="noindex">/);
  const moved = await get("/old");
  assert.deepEqual([moved.status, moved.headers.get("location")], [301, "/2026/1/1/tea"]);
});

test("odd addresses can't redirect elsewhere or crash the server", async () => {
  assert.equal((await rough("//evil.example/")).headers.location, "/evil.example");
  assert.equal((await rough("/about/?x=1")).headers.location, "/about?x=1");
  assert.equal((await rough("/%zz")).statusCode, 400);
  assert.equal((await rough("/", { host: "a b" })).statusCode, 400);
  assert.equal((await rough("/", { host: `x"><script>` })).statusCode, 400);
  assert.equal((await rough("/_app/../server.js")).statusCode, 404);
  assert.equal((await rough("/_app/%2e%2e/server.js")).statusCode, 404);
});

test("a visitor can't forge forwarding headers", async () => {
  await rough("/", { "x-forwarded-for": "1.2.3.4", "x-forwarded-host": "evil.example", "x-forwarded-proto": "https", forwarded: "for=1.2.3.4" });
  await rough("/api/v1/session", { "x-forwarded-for": "1.2.3.4", "x-forwarded-host": "evil.example", "x-real-ip": "1.2.3.4", "client-ip": "1.2.3.4" });
  assert.equal(seen.length, 2);
  for (const { headers } of seen) {
    assert.equal(headers["x-forwarded-for"], "127.0.0.1");
    assert.equal(headers["x-forwarded-proto"], "http");
    assert.match(headers["x-forwarded-host"], /^(localhost|127\.0\.0\.1)/);
    for (const name of ["forwarded", "x-real-ip", "client-ip"]) assert.equal(headers[name], undefined);
  }
});

test("behind a trusted proxy its headers are used", async () => {
  const trusting = createApp({ apiUrl: `http://127.0.0.1:${api.address().port}`, trustProxy: true });
  const address = await listen(trusting);
  await fetch(address, { headers: { "x-forwarded-for": "203.0.113.5", "x-forwarded-host": "tea.example", "x-forwarded-proto": "https" } });
  assert.deepEqual(["for", "host", "proto"].map((name) => seen[0].headers[`x-forwarded-${name}`]), ["203.0.113.5, 127.0.0.1", "tea.example", "https"]);
  trusting.closeAllConnections();
  trusting.close();
});

test("the API, feeds and uploads pass through, and only reading works outside the API", async () => {
  const response = await get("/api/v1/session", { method: "POST", body: "{}", headers: { "x-dmarnis-client": "1" } });
  assert.equal(await response.text(), "proxied /api/v1/session {}");
  assert.equal(response.headers.get("set-cookie"), "a=b; HttpOnly");
  assert.equal(seen[0].headers["x-dmarnis-client"], "1");
  for (const path of ["/feed/atom.xml", "/sitemap.xml", "/robots.txt", "/admin/overview.xml", "/rails/active_storage/x", "/2026/1/1/tea/comments.xml"]) {
    assert.equal(await (await get(path)).text(), `proxied ${path} `);
  }
  assert.equal((await get("/rails/active_storage/direct_uploads", { method: "POST" })).status, 404);
  assert.equal((await get("/", { method: "DELETE" })).status, 405);
});

test("visitors can't make up view counts", async () => {
  for (const path of ["/api/v1/views", "/api/v1/views/", "/api//v1/views", "//api/v1/views", "/api/v1/%76iews", "/api/v1/Views", "/api/v1/views.json", "/api/v1/x/../views"]) {
    assert.equal((await rough(path, {}, "POST")).statusCode, 404, path);
  }
  assert.equal(seen.length, 0);
});

test("the admin shell only runs its own scripts", async () => {
  const response = await get("/admin/articles/new");
  assert.match(response.headers.get("content-security-policy"), /script-src 127\.0\.0\.1:\d+\/_app\/;/);
  const script = await get("/_app/admin/main.js");
  assert.match(script.headers.get("content-type"), /javascript/);
  const css = (await response.text()).match(/href="([^"]+admin\.css[^"]+)"/)[1];
  assert.match((await get(css)).headers.get("cache-control"), /immutable/);
});

test("comments work without JavaScript", async () => {
  const fields = { author: "Vic", body: `</textarea><script>x</script>` };
  onComment = (response) => reply(response, 201, { approved: false, url: "/2026/1/1/tea/comments/c1#comment-c1" });
  const sent = await post("/2026/1/1/tea/comments", fields);
  assert.deepEqual([sent.status, sent.headers.get("location")], [303, "/2026/1/1/tea/comments/c1#comment-message"]);
  assert.equal(JSON.parse(seen[1].body).article_id, "a1");

  onComment = (response) => reply(response, 422, { error: "x", fields: { author: ["can't be blank"] } });
  const refused = await post("/2026/1/1/tea/comments", fields);
  const body = await refused.text();
  assert.equal(refused.status, 422);
  assert.match(body, /<li>Name can&#39;t be blank<\/li>/);
  assert.match(body, /&lt;\/textarea&gt;&lt;script&gt;/);

  onComment = (response, data) => reply(response, 200, { comment: { id: null, author: data.comment.author, body_html: "<p>shown</p>", by: "guest", created_at: null } });
  assert.match(await (await post("/2026/1/1/tea/comments", { ...fields, preview: "1" })).text(), /preview, not posted yet/);
  assert.equal((await post("/nope/comments", fields)).status, 404);
  assert.equal((await post("/2026/1/1/tea/comments", { body: "x".repeat(300_000) })).status, 413);
});

test("a login is only passed on for forms from this site", async () => {
  onComment = (response) => reply(response, 201, { approved: true, url: "/x" });
  const send = async (from) => {
    seen = [];
    await post("/2026/1/1/tea/comments", { author: "V", body: "x" }, { cookie: "session_id=s", ...(from && { origin: from }) });
    return [seen[1].headers["x-dmarnis-client"], seen[1].headers.cookie];
  };
  assert.deepEqual(await send(origin), ["1", "session_id=s"]);
  assert.deepEqual(await send("https://evil.example"), [undefined, undefined]);
  assert.deepEqual(await send(null), [undefined, undefined]);
  assert.deepEqual(await send("null"), [undefined, undefined]);
});

test("a missing API gives a polite 503", async () => {
  const quiet = console.error;
  console.error = () => {};
  const lonely = createApp({ apiUrl: "http://127.0.0.1:1" });
  const response = await fetch(await listen(lonely));
  assert.deepEqual([response.status, response.headers.get("retry-after")], [503, "30"]);
  console.error = quiet;
  lonely.closeAllConnections();
  lonely.close();
});
