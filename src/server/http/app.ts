import { readFile } from "node:fs/promises";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { join } from "node:path";
import { parseCardFaces } from "../../shared/cards.ts";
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
import { parsePracticeKind, practiceCards, practiceCounts } from "../practice.ts";
import { chapterProgress } from "../progress.ts";
import { currentUnitId, nextDueTime, nextQueueItem, queueCounts, recordReview } from "../queue.ts";
import { previewRatings } from "../scheduler.ts";
import { userStats } from "../stats.ts";
import { utcDayStart } from "../utc-day.ts";
import {
  clearedSessionCookieHeader,
  parseCookies,
  sessionCookieHeader,
  themeCookieHeader,
  themeOf,
} from "./cookies.ts";
import type { ErrorReporter } from "./error-reporter.ts";
import { renderIndex } from "./page.ts";
import { type Asset, parseRange, readAsset } from "./static.ts";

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

async function requireUser(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<{ id: number; username: string } | null> {
  const { user, staleCookie } = await currentUser(config.db, req);
  if (user) return user;
  const headers = staleCookie ? { "set-cookie": clearedSessionCookieHeader(SESSION_COOKIE) } : {};
  sendJson(res, 401, { error: "Unauthorized" }, headers);
  return null;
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
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    chapters: chapterProgress(config.db, user.id),
    counts: queueCounts(config.db, user.id),
  });
}

async function handleStats(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  sendJson(res, 200, {
    stats: userStats(config.db, user.id),
    chapters: chapterProgress(config.db, user.id),
  });
}

async function handleStudy(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  const now = new Date();
  const counts = queueCounts(config.db, user.id, now);
  const queueItem = nextQueueItem(config.db, user.id, now);

  if (!queueItem) {
    const curriculumFinished = currentUnitId(config.db, user.id) === null;
    const next = curriculumFinished ? null : nextDueTime(config.db, user.id, now);
    const laterToday = next && next < utcDayStart(now, 1) ? next.toISOString() : null;
    sendJson(res, 200, { counts, item: null, curriculumFinished, laterToday });
    return;
  }

  const { front, back } = parseCardFaces(queueItem.frontJson, queueItem.backJson);
  sendJson(res, 200, {
    counts,
    curriculumFinished: false,
    laterToday: null,
    item: {
      cardId: queueItem.cardId,
      unitTitle: queueItem.unitTitle,
      unitKind: queueItem.unitKind,
      isNew: queueItem.isNew,
      front,
      back,
      previews: previewRatings(queueItem.row, now),
    },
  });
}

async function handlePractice(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
) {
  const user = await requireUser(config, req, res);
  if (!user) return;
  const kind = parsePracticeKind(url.searchParams.get("kind"));
  const cards = practiceCards(config.db, user.id, kind).map((row) => ({
    cardId: row.cardId,
    unitKind: row.unitKind,
    ...parseCardFaces(row.frontJson, row.backJson),
  }));
  sendJson(res, 200, { kind, counts: practiceCounts(config.db, user.id), cards });
}

type RateBody = { cardId: number; rating: number };

function parseRateBody(raw: unknown): RateBody | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { cardId, rating } = raw as Record<string, unknown>;
  if (typeof cardId !== "number" || !Number.isInteger(cardId)) return null;
  if (typeof rating !== "number" || ![1, 2, 3, 4].includes(rating)) return null;
  return { cardId, rating };
}

async function handleRate(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  if (rejectCrossOrigin(req, res)) return;
  const user = await requireUser(config, req, res);
  if (!user) return;

  let body: RateBody | null;
  try {
    body = parseRateBody(await readJsonBody(req));
  } catch {
    sendJson(res, 400, { error: "Invalid review." });
    return;
  }
  if (!body) {
    sendJson(res, 400, { error: "Invalid review." });
    return;
  }

  const now = new Date();
  const expected = nextQueueItem(config.db, user.id, now);
  if (!expected || expected.cardId !== body.cardId) {
    sendJson(res, 409, { error: "That card already moved on — showing your current card." });
    return;
  }

  recordReview(config.db, user.id, body.cardId, body.rating, now);
  sendJson(res, 200, { ok: true });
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
  if (url.pathname === "/api/study/rate") {
    await handleRate(config, req, res);
    return;
  }
  if (url.pathname === "/logout") {
    await handleLogout(config, req, res);
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

function sendAsset(res: ServerResponse, req: IncomingMessage, asset: Asset) {
  const cacheControl = asset.immutable ? "public, max-age=31536000, immutable" : "no-cache";
  const range = parseRange(req.headers.range, asset.body.length);
  if (!range) {
    res.writeHead(200, { "content-type": asset.type, "cache-control": cacheControl });
    res.end(asset.body);
    return;
  }
  res.writeHead(206, {
    "content-type": asset.type,
    "cache-control": cacheControl,
    "accept-ranges": "bytes",
    "content-range": `bytes ${range.start}-${range.end}/${asset.body.length}`,
    "content-length": String(range.end - range.start + 1),
  });
  res.end(asset.body.subarray(range.start, range.end + 1));
}

async function handleGetApi(
  config: AppConfig,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  if (url.pathname === "/api/map") {
    await handleMap(config, req, res);
    return true;
  }
  if (url.pathname === "/api/study") {
    await handleStudy(config, req, res);
    return true;
  }
  if (url.pathname === "/api/stats") {
    await handleStats(config, req, res);
    return true;
  }
  if (url.pathname === "/api/practice") {
    await handlePractice(config, req, res, url);
    return true;
  }
  return false;
}

export async function handle(config: AppConfig, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "POST") {
    await handlePost(config, req, res, url);
    return;
  }
  if (req.method === "GET" && (await handleGetApi(config, req, res, url))) {
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const asset = await readAsset(config.clientDir, url.pathname);
  if (asset) {
    sendAsset(res, req, asset);
    return;
  }

  if (url.pathname.startsWith("/audio/")) {
    sendText(res, 404, "Not found");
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

function sendText(res: ServerResponse, status: number, text: string) {
  if (!res.headersSent) res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(text);
}

export function requestListener(config: AppConfig, report: ErrorReporter): RequestListener {
  return (req, res) => {
    if (!URL.canParse(req.url ?? "/", "http://localhost")) {
      sendText(res, 400, "Bad request");
      return;
    }
    handle(config, req, res).catch((error: unknown) => {
      console.error(error);
      sendText(res, 500, "Internal error");
      report(error, req.method ?? "", new URL(req.url ?? "/", "http://localhost").pathname);
    });
  };
}
