// The client's own files, read once at start. Only what is listed here is ever
// served, so a request can't reach anything else on disk.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { compress } from "./compress.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8" };

const files = new Map();
const add = (url, path) => {
  const body = readFileSync(join(ROOT, path));
  files.set(url, { body, type: TYPES[path.split(".").pop()], hash: createHash("sha256").update(body).digest("base64url").slice(0, 16) });
};

for (const directory of ["shared", "admin", "admin/views"]) {
  for (const name of readdirSync(join(ROOT, directory)).filter((file) => file.endsWith(".js"))) add(`/_app/${directory}/${name}`, `${directory}/${name}`);
}
for (const name of ["site.css", "admin.css"]) add(`/_app/${name}`, `styles/${name}`);

export const assetUrl = (url) => `${url}?v=${files.get(url).hash}`;

export const serveAsset = (request, response, { path, query }) => {
  const file = files.get(path);
  if (!file) return response.writeHead(404).end();

  const etag = `"${file.hash}"`;
  // Modules import each other without a version, so those are checked every time.
  const headers = { "content-type": file.type, etag, "x-content-type-options": "nosniff",
    "cache-control": query.get("v") === file.hash ? "public, max-age=31536000, immutable" : "no-cache" };
  if (request.headers["if-none-match"]?.includes(etag)) return response.writeHead(304, headers).end();
  compress(request, response, 200, headers, file.body);
};
