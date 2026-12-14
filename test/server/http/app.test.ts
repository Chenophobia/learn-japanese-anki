import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { createSession, SESSION_COOKIE, sessionMaxAge } from "../../../src/server/auth/session.ts";
import type { Db } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import { cards, chapters, sessions, units, users } from "../../../src/server/db/schema.ts";
import { clientFixture, serve } from "./serve.ts";

let base = "";
let server: Server;
let db: Db;

before(async () => {
  ({ base, server, db } = await serve(clientFixture()));
});

after(() => {
  server.close();
});

function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}`;
}

async function seedUser(username: string, password: string) {
  const user = first(
    db
      .insert(users)
      .values({
        username,
        passwordHash: await hashPassword(password),
        createdAt: new Date().toISOString(),
      })
      .returning()
      .all(),
  );
  return user;
}

async function signIn(username: string, password: string, remember = false) {
  const res = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ username, password, remember }),
  });
  return res;
}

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

describe("the auth guard", () => {
  it("sends an anonymous visitor to /login with the path and query as next", async () => {
    const res = await fetch(`${base}/stats?range=30`, { redirect: "manual" });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/login?next=%2Fstats%3Frange%3D30");
  });

  it("lets an anonymous visitor reach /login", async () => {
    const res = await fetch(`${base}/login`, { redirect: "manual" });
    assert.strictEqual(res.status, 200);
  });

  it("lets a signed-in visitor reach any other page", async () => {
    const user = await seedUser("guard-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/stats`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 200);
  });

  it("bounces a signed-in visitor away from /login", async () => {
    const user = await seedUser("guard-bounce", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/login`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/");
  });

  it("treats a made-up session cookie as signed out and clears it", async () => {
    const res = await fetch(`${base}/`, {
      headers: { cookie: sessionCookie("totally-made-up") },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/login?next=%2F");
    assert.match(String(res.headers.get("set-cookie")), /session=; .*Max-Age=0/);
  });
});

describe("POST /api/login", () => {
  it("rejects a wrong password but preserves the typed username", async () => {
    await seedUser("login-wrong-pw", "right-password");
    const res = await signIn("login-wrong-pw", "wrong");
    assert.strictEqual(res.status, 400);
    assert.deepStrictEqual(await res.json(), {
      error: "Incorrect username or password.",
      username: "login-wrong-pw",
    });
  });

  it("rejects an unknown username the same way", async () => {
    const res = await signIn("login-nobody", "whatever");
    assert.strictEqual(res.status, 400);
  });

  it("creates a session and sets the cookie on success", async () => {
    await seedUser("login-ok", "right-password");
    const res = await signIn("login-ok", "right-password");
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { redirectTo: "/" });
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, /^session=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, new RegExp(`Max-Age=${sessionMaxAge(false)}\\b`));
  });

  it("extends the session lifetime when remember-me is checked", async () => {
    await seedUser("login-remember", "right-password");
    const res = await signIn("login-remember", "right-password", true);
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, new RegExp(`Max-Age=${sessionMaxAge(true)}\\b`));
  });

  it("honors a same-origin next target", async () => {
    await seedUser("login-next", "right-password");
    const res = await fetch(`${base}/api/login?next=${encodeURIComponent("/stats?range=30")}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ username: "login-next", password: "right-password", remember: false }),
    });
    assert.deepStrictEqual(await res.json(), { redirectTo: "/stats?range=30" });
  });

  it("falls back to / for an off-site next target", async () => {
    await seedUser("login-offsite", "right-password");
    const res = await fetch(
      `${base}/api/login?next=${encodeURIComponent("https://evil.example")}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: base },
        body: JSON.stringify({
          username: "login-offsite",
          password: "right-password",
          remember: false,
        }),
      },
    );
    assert.deepStrictEqual(await res.json(), { redirectTo: "/" });
  });

  it("refuses a request from another origin and creates no session", async () => {
    const user = await seedUser("login-cross-origin", "right-password");
    const res = await fetch(`${base}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({
        username: "login-cross-origin",
        password: "right-password",
        remember: false,
      }),
    });
    assert.strictEqual(res.status, 403);
    const rows = db.select().from(sessions).where(eq(sessions.userId, user.id)).all();
    assert.strictEqual(rows.length, 0);
  });
});

describe("POST /api/theme", () => {
  async function setTheme(body: unknown, origin = base) {
    return fetch(`${base}/api/theme`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    });
  }

  it("stores the dark theme in a readable, year-long, SameSite=Lax cookie", async () => {
    const res = await setTheme({ theme: "dark" });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { theme: "dark" });
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, /^theme=dark;/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Max-Age=31536000\b/);
    assert.doesNotMatch(setCookie, /HttpOnly/);
  });

  it("coerces a missing or unknown theme to light", async () => {
    assert.deepStrictEqual(await (await setTheme({})).json(), { theme: "light" });
    assert.deepStrictEqual(await (await setTheme({ theme: "chartreuse" })).json(), {
      theme: "light",
    });
    const res = await setTheme({ theme: "light" });
    assert.match(String(res.headers.get("set-cookie")), /^theme=light;/);
  });

  it("refuses a request from another origin", async () => {
    const res = await setTheme({ theme: "dark" }, "https://evil.example");
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.headers.get("set-cookie"), null);
  });
});

describe("GET /api/map", () => {
  it("refuses an anonymous visitor", async () => {
    const res = await fetch(`${base}/api/map`);
    assert.strictEqual(res.status, 401);
    assert.deepStrictEqual(await res.json(), { error: "Unauthorized" });
  });

  it("reports chapter progress and queue counts for the signed-in user, never cached", async () => {
    const user = await seedUser("map-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const ch = first(
      db.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
    );
    const unit = first(
      db
        .insert(units)
        .values({ chapterId: ch.id, order: 1, title: "U1", kind: "kana", dailyCap: 5 })
        .returning()
        .all(),
    );
    db.insert(cards)
      .values({
        unitId: unit.id,
        order: 1,
        frontJson: '{"char":"あ"}',
        backJson: '{"romaji":"a","mnemonic":"m"}',
      })
      .run();

    const res = await fetch(`${base}/api/map`, { headers: { cookie: sessionCookie(session.id) } });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const body = await res.json();
    assert.strictEqual(body.chapters.length, 1);
    assert.strictEqual(body.chapters[0].title, "Ch1");
    assert.strictEqual(body.chapters[0].units[0].status, "current");
    assert.deepStrictEqual(body.counts, { due: 0, newAvailable: 1 });
  });
});

describe("POST /logout", () => {
  it("invalidates the session, clears the cookie, and reports /login", async () => {
    const user = await seedUser("logout-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/logout`, {
      method: "POST",
      headers: { cookie: sessionCookie(session.id), origin: base },
    });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { redirectTo: "/login" });
    assert.match(String(res.headers.get("set-cookie")), /session=; .*Max-Age=0/);

    const guarded = await fetch(`${base}/`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(guarded.status, 303);
  });

  it("still succeeds when no session cookie is present", async () => {
    const res = await fetch(`${base}/logout`, { method: "POST", headers: { origin: base } });
    assert.strictEqual(res.status, 200);
  });

  it("refuses a request from another origin", async () => {
    const user = await seedUser("logout-cross-origin", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/logout`, {
      method: "POST",
      headers: { cookie: sessionCookie(session.id), origin: "https://evil.example" },
    });
    assert.strictEqual(res.status, 403);
  });
});
