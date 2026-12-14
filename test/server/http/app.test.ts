import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { clientFixture, serve } from "./serve.ts";

let base = "";
let server: Server;

before(async () => {
  ({ base, server } = await serve(clientFixture()));
});

after(() => {
  server.close();
});

describe("app shell", () => {
  it("serves the page in the light theme by default, never cached", async () => {
    const res = await fetch(`${base}/`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const html = await res.text();
    assert.match(html, /class=""/);
    assert.match(html, /content="#f6f7f8"/);
  });

  it("paints the dark theme from the cookie before any script runs", async () => {
    const html = await (await fetch(`${base}/stats`, { headers: { cookie: "theme=dark" } })).text();
    assert.match(html, /class="dark"/);
    assert.match(html, /content="#14171c"/);
  });

  it("serves hashed assets as immutable and other files as revalidated", async () => {
    const asset = await fetch(`${base}/assets/app-abc.js`);
    assert.strictEqual(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.match(String(asset.headers.get("content-type")), /javascript/);
    const manifest = await fetch(`${base}/site.webmanifest`);
    assert.strictEqual(manifest.headers.get("cache-control"), "no-cache");
  });

  it("never serves a file outside the client folder", async () => {
    const res = await fetch(`${base}/%2e%2e/%2e%2e/etc/passwd`);
    assert.match(await res.text(), /id="root"/);
  });

  it("refuses methods it does not handle", async () => {
    const res = await fetch(`${base}/`, { method: "DELETE" });
    assert.strictEqual(res.status, 404);
  });
});
