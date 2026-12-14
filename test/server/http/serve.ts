import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handle } from "../../../src/server/http/app.ts";

export const INDEX =
  '<html class="__THEME_CLASS__"><meta name="theme-color" content="__THEME_COLOR__"><div id="root"></div></html>';

export function clientFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "client-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), INDEX);
  writeFileSync(join(dir, "assets", "app-abc.js"), "console.log(1)");
  writeFileSync(join(dir, "site.webmanifest"), "{}");
  return dir;
}

export async function serve(clientDir: string): Promise<{ base: string; server: Server }> {
  const server = createServer((req, res) => {
    void handle({ clientDir }, req, res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, server };
}
