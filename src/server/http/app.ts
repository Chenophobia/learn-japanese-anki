import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { routeForSession } from "../auth/guard.ts";
import { originAllowed } from "../auth/origin.ts";
import { verifyPassword } from "../auth/password.ts";
import { safeNextPath } from "../auth/safe-redirect.ts";
import {
  createSession,
  invalidateSession,
  SESSION_COOKIE,
  sessionMaxAge,
  validateSession,
} from "../auth/session.ts";
import { getUserByUsername } from "../auth/users.ts";
import type { Db } from "../db/connect.ts";
import { chapterProgress } from "../progress.ts";
import { queueCounts } from "../queue.ts";
import {
  clearedSessionCookieHeader,
  parseCookies,
  sessionCookieHeader,
  themeCookieHeader,
  themeOf,
} from "./cookies.ts";
import { renderIndex } from "./page.ts";
import { readAsset } from "./static.ts";

type AppConfig = { clientDir: string; db: Db };

const MAX_BODY_BYTES = 8192;

type LoginBody = { username: string; password: string; remember: boolean };

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("body too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function parseLoginBody(raw: unknown): LoginBody | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { username, password, remember } = raw as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string") return null;
  return { username: username.trim(), password, remember: remember === true };
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

async function currentUser(db: Db, req: IncomingMessage) {
  const sessionId = parseCookies(req.headers.cookie).get(SESSION_COOKIE);
  const user = sessionId ? await validateSession(db, sessionId) : null;
  const staleCookie = sessionId !== undefined && user === null;
  return { user, staleCookie };
}

function rejectCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean {
  if (originAllowed(req.headers.origin, req.headers.host)) return false;
  sendJson(res, 403, { error: "Forbidden" });
  return true;
}

async function handleLogin(config: AppConfig, req: IncomingMessage, res: ServerResponse, url: URL) {
  if (rejectCrossOrigin(req, res)) return;
  let body: LoginBody | null;
  try {
    body = parseLoginBody(await readJsonBody(req));
  } catch {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  if (!body) {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const user = getUserByUsername(config.db, body.username);
  const ok = user ? await verifyPassword(user.passwordHash, body.password) : false;
  if (!user || !ok) {
    sendJson(res, 400, { error: "Incorrect username or password.", username: body.username });
    return;
  }
  const session = await createSession(config.db, user.id, body.remember);
  sendJson(
    res,
    200,
    { redirectTo: safeNextPath(url.searchParams.get("next")) },
    { "set-cookie": sessionCookieHeader(SESSION_COOKIE, session.id, sessionMaxAge(body.remember)) },
  );
}

async function handleTheme(req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Malformed request." });
    return;
  }
  const theme =
    typeof body === "object" && body !== null && (body as Record<string, unknown>).theme === "dark"
      ? "dark"
      : "light";
  sendJson(res, 200, { theme }, { "set-cookie": themeCookieHeader(theme) });
}

async function handleMap(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const { user, staleCookie } = await currentUser(config.db, req);
  if (!user) {
    const headers = staleCookie ? { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) } : {};
    sendJson(res, 401, { error: "Unauthorized" }, headers);
    return;
  }
  sendJson(res, 200, {
    chapters: chapterProgress(config.db, user.id),
    counts: queueCounts(config.db, user.id),
  });
}

async function handleLogout(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const sessionId = parseCookies(req.headers.cookie).get(SESSION_COOKIE);
  if (sessionId) await invalidateSession(config.db, sessionId);
  sendJson(
    res,
    200,
    { redirectTo: "/login" },
    { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) },
  );
}

async function sendIndex(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
  extraHeaders: Record<string, string> = {},
) {
  const template = await readFile(join(config.clientDir, "index.html"), "utf8");
  const html = renderIndex(template, themeOf(parseCookies(req.headers.cookie)));
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(html);
}

async function handlePost(config: AppConfig, req: IncomingMessage, res: ServerResponse, url: URL) {
  if (url.pathname === "/api/login") {
    await handleLogin(config, req, res, url);
    return;
  }
  if (url.pathname === "/api/theme") {
    await handleTheme(req, res);
    return;
  }
  if (url.pathname === "/logout") {
    await handleLogout(config, req, res);
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

export async function handle(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "POST") {
    await handlePost(config, req, res, url);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/map") {
    await handleMap(config, req, res);
    return;
  }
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

  const { user, staleCookie } = await currentUser(config.db, req);
  const clearHeader: Record<string, string> = staleCookie
    ? { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) }
    : {};
  const redirectTo = routeForSession(url.pathname, url.search, user !== null);
  if (redirectTo) {
    res.writeHead(303, { location: redirectTo, "cache-control": "no-store", ...clearHeader });
    res.end();
    return;
  }
  await sendIndex(config, req, res, clearHeader);
}
