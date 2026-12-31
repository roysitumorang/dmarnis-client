// Talks to the Dmarnis API: page data for the server, and a pass-through for the
// browser. The API believes our X-Forwarded headers, so a visitor's own are
// always dropped first.
import http from "node:http";
import https from "node:https";
import { pipeline } from "node:stream";

const TIMEOUT = 15_000;
const DROPPED = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade",
  "host", "forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-port", "x-forwarded-ssl", "x-forwarded-scheme",
  "x-real-ip", "client-ip", "expect"]);

export class ApiUnavailable extends Error {}

export const createApi = (apiUrl) => {
  const base = new URL(apiUrl);
  const transport = base.protocol === "https:" ? https : http;
  const agent = new transport.Agent({ keepAlive: true, maxSockets: 100 });

  const open = (method, path, visitor, headers) => transport.request({
    agent, method, path, headers, hostname: base.hostname, port: base.port || undefined, timeout: TIMEOUT,
    ...(base.protocol === "https:" && { servername: base.hostname }),
  });

  const forwarded = (visitor) => ({ host: base.host, "x-forwarded-host": visitor.host, "x-forwarded-proto": visitor.protocol, "x-forwarded-for": visitor.addresses });

  // Resolves to { status, data } for any answer the API gives.
  const call = (visitor, method, path, { body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const request = open(method, `/api/v1${path}`, visitor, {
      ...headers, ...forwarded(visitor), accept: "application/json",
      ...(payload !== undefined && { "content-type": "application/json", "content-length": Buffer.byteLength(payload) }),
    });
    request.on("timeout", () => request.destroy(new Error("timed out")));
    request.on("error", (error) => reject(new ApiUnavailable(error.message)));
    request.on("response", (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", (error) => reject(new ApiUnavailable(error.message)));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString();
        try {
          resolve({ status: response.statusCode, data: text ? JSON.parse(text) : null });
        } catch {
          reject(new ApiUnavailable(`answered ${response.statusCode} without JSON`));
        }
      });
    });
    request.end(payload);
  });

  const proxy = (request, response, visitor) => {
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !DROPPED.has(name)));
    const upstream = open(request.method, visitor.url, visitor, { ...headers, ...forwarded(visitor) });
    const fail = () => {
      if (response.headersSent) return response.destroy();
      response.writeHead(502, { "content-type": "application/json" }).end('{"error":"The server can\'t be reached. Try again in a moment."}');
    };
    upstream.on("timeout", () => upstream.destroy(new Error("timed out")));
    upstream.on("error", fail);
    upstream.on("response", (answer) => {
      const kept = Object.fromEntries(Object.entries(answer.headers).filter(([name]) => !["connection", "keep-alive", "transfer-encoding", "strict-transport-security"].includes(name)));
      response.writeHead(answer.statusCode, kept);
      pipeline(answer, response, () => {});
    });
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  };

  return { call, proxy };
};
