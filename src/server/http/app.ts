import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { parseCookies, themeOf } from "./cookies.ts";
import { renderIndex } from "./page.ts";
import { readAsset } from "./static.ts";

type AppConfig = { clientDir: string };

async function sendIndex(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const template = await readFile(join(config.clientDir, "index.html"), "utf8");
  const html = renderIndex(template, themeOf(parseCookies(req.headers.cookie)));
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(html);
}

export async function handle(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const asset = await readAsset(config.clientDir, url.pathname);
  if (asset) {
    res.writeHead(200, {
      "content-type": asset.type,
      "cache-control": asset.immutable ? "public, max-age=31536000, immutable" : "no-cache",
    });
    res.end(asset.body);
    return;
  }
  await sendIndex(config, req, res);
}
