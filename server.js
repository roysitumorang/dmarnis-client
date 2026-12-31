import { createApp } from "./src/server/app.js";

const { PORT = 4000, HOST = "0.0.0.0", API_URL = "http://127.0.0.1:3000", TRUST_PROXY, PUBLIC_SCRIPT_SRC } = process.env;

const server = createApp({ apiUrl: API_URL, trustProxy: TRUST_PROXY === "1", publicScriptSrc: PUBLIC_SCRIPT_SRC });
server.listen(Number(PORT), HOST, () => console.log(`Dmarnis client: http://localhost:${PORT} (API at ${API_URL})`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(async () => {
      await server.stopCounting();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
