import { createServer } from "node:http";
import { resolve } from "node:path";
import { db } from "./db/index.ts";
import { handle } from "./http/app.ts";

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const config = { clientDir: resolve(process.env.CLIENT_DIR ?? "build/client"), db };

const server = createServer((req, res) => {
  handle(config, req, res).catch((error: unknown) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end("Internal error");
  });
});

server.listen(port, host, () => {
  console.log(`learn-japanese on http://${host}:${port}`);
});
