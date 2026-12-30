import http from "node:http";
import { createHash } from "node:crypto";
import { ApiUnavailable, createApi } from "./api.js";
import { assetUrl, serveAsset } from "./assets.js";
import { compress } from "./compress.js";
import { createViewCounter } from "./views.js";
import { html } from "../shared/html.js";
import { renderDocument } from "../shared/page.js";

const FORM_LIMIT = 200_000;
// Data the API serves under its own addresses.
const DATA = /^(\/feed\/.+|\/sitemap\.xml|\/robots\.txt|\/admin\/overview\.xml|\/rails\/active_storage\/.+|.+\/(comments|changes)\.xml)$/;
const ADMIN = /^\/(admin|account)(\/|$)/;

class BadRequest extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const createApp = ({ apiUrl, trustProxy = false, publicScriptSrc = "'none'", sendViewsEvery }) => {
  const api = createApi(apiUrl);
  const views = createViewCounter(async (counts) => {
    const { status, data } = await api.call({ host: "localhost", protocol: "http", addresses: "127.0.0.1" }, "POST", "/views", { headers: { "x-dmarnis-client": "1" }, body: { views: counts } });
    if (status >= 500) throw new ApiUnavailable(data?.error ?? `answered ${status}`);
  }, { every: sendViewsEvery });
  const cssUrl = assetUrl("/_app/site.css");

  // Scripts written into articles don't run unless PUBLIC_SCRIPT_SRC allows
  // them: they would act with the rights of any author who is logged in.
  const publicHeaders = {
    "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin",
    "content-security-policy": `script-src ${publicScriptSrc}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`,
  };

  const sendPage = (request, response, page, { status = 200, state } = {}) => {
    const body = renderDocument(page, { cssUrl, state });
    const etag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
    const headers = { ...publicHeaders, "cache-control": status === 200 && !state ? "public, no-cache" : "no-store", etag };
    if (status === 200 && request.headers["if-none-match"]?.includes(etag)) return response.writeHead(304, headers).end();
    return compress(request, response, status, headers, body);
  };

  const fetchPage = async (visitor, path, query) => {
    const search = new URLSearchParams({ path });
    for (const name of ["q", "page"]) if (query?.has(name)) search.set(name, query.get(name));
    const { status, data } = await api.call(visitor, "GET", `/page?${search}`);
    if (!data?.type) throw new ApiUnavailable(data?.error ?? `answered ${status}`);
    return data;
  };

  const showPage = async (request, response, visitor) => {
    const page = await fetchPage(visitor, visitor.path, visitor.query);
    if (page.type === "redirect") return response.writeHead(301, { location: page.location.replace(/[^\x21-\x7e]+/g, encodeURIComponent) }).end();
    views.count(request, page);
    return sendPage(request, response, page, { status: page.type === "error" ? 404 : 200 });
  };

  // The comment form works without any JavaScript in the visitor's browser.
  const postComment = async (request, response, visitor) => {
    const page = await fetchPage(visitor, visitor.path.replace(/\/comments$/, ""));
    if (page.type !== "single") return sendPage(request, response, page.type === "redirect" ? await fetchPage(visitor, "//") : { ...page, type: "error" }, { status: 404 });

    const form = new URLSearchParams(await readBody(request));
    const submitted = Object.fromEntries(["author", "author_email", "author_url", "body"].map((name) => [name, form.get(name) ?? ""]));
    const headers = { "user-agent": request.headers["user-agent"] ?? "" };
    // Only a form on our own page may be credited to whoever is logged in.
    if (sameOrigin(request, visitor)) Object.assign(headers, { "x-dmarnis-client": "1", cookie: request.headers.cookie ?? "" });

    const { status, data } = await api.call(visitor, "POST", "/comments", {
      headers, body: { article_id: page.article.id, comment: submitted, preview: form.has("preview") || undefined, referrer: request.headers.referer },
    });
    if (status === 201) {
      const location = data.approved ? data.url : data.url.replace(/#.*/, "#comment-message");
      return response.writeHead(303, { location }).end();
    }
    const state = data.comment ? { submitted, preview: data.comment } : { submitted, errors: data.fields ? fieldMessages(data.fields) : [data.error] };
    return sendPage(request, response, page, { status: status === 200 ? 200 : status, state });
  };

  const showAdmin = (request, response, visitor) => {
    const app = `${visitor.host}/_app/`;
    const body = String(html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Admin</title>
<link rel="stylesheet" href="${assetUrl("/_app/admin.css")}">
<script type="module" src="/_app/admin/main.js"></script>
</head>
<body><div id="app"><p class="loading">Loading…</p></div><noscript>The admin needs JavaScript.</noscript></body>
</html>`);
    return compress(request, response, 200, {
      "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer",
      "content-security-policy": `default-src 'none'; script-src ${app}; style-src ${app}; style-src-attr 'unsafe-inline'; connect-src 'self'; img-src * data:; media-src *; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }, body);
  };

  const route = (request, response, visitor) => {
    const { path } = visitor;
    const reading = request.method === "GET" || request.method === "HEAD";
    if (/(^|\/)\.{1,2}(\/|$)/.test(path)) throw new BadRequest("Not found", 404);
    // Counts come from this server alone; anyone could make them up otherwise.
    if (/^\/+api\/+v1\/+views/i.test(path)) throw new BadRequest("Not found", 404);
    if (path.startsWith("/api/")) return api.proxy(request, response, visitor);
    if (!reading && request.method !== "POST") throw new BadRequest("Method not allowed", 405);
    if (reading && path.startsWith("/_app/")) return serveAsset(request, response, visitor);
    if (reading && path === "/up") return response.writeHead(200, { "content-type": "text/plain" }).end("ok");
    if (reading && path === "/favicon.ico") return response.writeHead(204, { "cache-control": "public, max-age=86400" }).end();
    if (reading && DATA.test(path)) return api.proxy(request, response, visitor);
    if (reading && ADMIN.test(path)) return showAdmin(request, response, visitor);
    if (reading && path.length > 1 && path.endsWith("/")) {
      return response.writeHead(301, { location: visitor.url.replace(/^([^?]*?)\/+(\?|$)/, "$1$2") || "/" }).end();
    }
    if (reading) return showPage(request, response, visitor);
    if (path.endsWith("/comments")) return postComment(request, response, visitor);
    throw new BadRequest("Not found", 404);
  };

  const server = http.createServer(async (request, response) => {
    try {
      await route(request, response, describeVisitor(request, trustProxy));
    } catch (error) {
      if (response.headersSent) return response.destroy();
      const status = error instanceof BadRequest ? error.status : error instanceof ApiUnavailable ? 503 : 500;
      if (status >= 500) console.error(`${request.method} ${request.url}: ${error instanceof ApiUnavailable ? `API ${error.message}` : error.stack}`);
      const message = status === 503 ? "This site is taking a short break. Please try again in a moment." : status === 500 ? "Something went wrong." : error.message;
      response.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", connection: "close", ...(status === 503 && { "retry-after": "30" }) }).end(message);
    }
  });
  server.stopCounting = views.stop;
  return server;
};

const last = (value) => value?.split(",").pop().trim();

const describeVisitor = (request, trustProxy) => {
  const trusted = trustProxy ? request.headers : {};
  const host = last(trusted["x-forwarded-host"]) || request.headers.host || "";
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new BadRequest("Bad host");

  // Leading slashes are collapsed so a redirect can never become //other-site.
  const url = request.url.replace(/^\/{2,}/, "/");
  if (!url.startsWith("/")) throw new BadRequest("Bad address");
  const [pathname, search = ""] = url.split(/\?(.*)/s);
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    throw new BadRequest("Bad address");
  }
  const address = request.socket.remoteAddress?.replace(/^::ffff:/, "") ?? "";
  return {
    host, url, path, query: new URLSearchParams(search),
    protocol: last(trusted["x-forwarded-proto"]) === "https" ? "https" : "http",
    addresses: [trusted["x-forwarded-for"], address].filter(Boolean).join(", "),
  };
};

const sameOrigin = (request, { host }) => {
  try {
    return new URL(request.headers.origin).host === new URL(`http://${host}`).host || request.headers.origin === `https://${host}`;
  } catch {
    return false;
  }
};

const readBody = async (request) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > FORM_LIMIT) throw new BadRequest("That's too long.", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
};

const LABELS = { author: "Name", author_email: "Email", author_url: "Website", body: "Comment" };
const fieldMessages = (fields) => Object.entries(fields).flatMap(([name, messages]) => messages.map((message) => `${LABELS[name] ?? name} ${message}`));
