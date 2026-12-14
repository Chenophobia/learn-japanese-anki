#!/usr/bin/env node
import { appendFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CdpSession } from "./lib/cdp.mjs";
import {
  buildClient,
  createVerifyUser,
  findFreePort,
  makeDataDir,
  openIsolatedTab,
  startChrome,
  startServer,
  stopChrome,
  stopServer,
  VERIFY_USER,
} from "./lib/harness.mjs";

const repoRoot = process.cwd();
const flowsDir = join(repoRoot, "tools/verify/flows");
const evidenceDir = join(repoRoot, ".verify-evidence");
const available = (await readdir(flowsDir))
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.slice(0, -4))
  .sort();
const wanted = process.argv[2];

if (!wanted || (wanted !== "all" && !available.includes(wanted))) {
  console.error(`usage: node tools/verify/drive.mjs <${available.join("|")}|all>`);
  process.exit(1);
}

await mkdir(evidenceDir, { recursive: true });

function logger(name) {
  const path = join(evidenceDir, `${name}.log`);
  return async (line) => {
    console.log(`[${name}] ${line}`);
    await appendFile(path, `[${new Date().toISOString()}] ${line}\n`);
  };
}

async function runFlow(name, context) {
  const log = logger(name);
  await writeFile(join(evidenceDir, `${name}.log`), "");
  const tab = await openIsolatedTab(context.cdpPort, CdpSession);
  const cdp = new CdpSession(tab.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  const shot = (label) => cdp.screenshot(join(evidenceDir, `${name}-${label}.png`));
  try {
    const flow = await import(pathToFileURL(join(flowsDir, `${name}.mjs`)).href);
    await flow.run({ ...context, cdp, log, shot });
    await log("PASS");
    return true;
  } catch (err) {
    await log(`FAIL: ${err.stack ?? err.message}`);
    await shot("failure").catch(() => {});
    return false;
  } finally {
    cdp.close();
    await tab.close();
  }
}

const names = wanted === "all" ? available : [wanted];
const dataDir = await makeDataDir();
let server;
let chrome;
let failed = 0;
try {
  buildClient(repoRoot);
  createVerifyUser(repoRoot, dataDir);
  const port = await findFreePort();
  server = await startServer(repoRoot, dataDir, port);
  const cdpPort = await findFreePort();
  chrome = await startChrome(cdpPort);
  const context = {
    baseUrl: `http://127.0.0.1:${port}`,
    cdpPort,
    repoRoot,
    dataDir,
    user: VERIFY_USER,
  };
  for (const name of names) {
    if (!(await runFlow(name, context))) failed++;
  }
} finally {
  await stopChrome(chrome);
  await stopServer(server);
  if (server && failed > 0)
    await writeFile(join(evidenceDir, "server-output.log"), server.output());
  await rm(dataDir, { recursive: true, force: true });
}

console.log(
  failed === 0
    ? `drive: ${names.length} flow(s) passed`
    : `drive: ${failed} of ${names.length} flow(s) failed`,
);
process.exit(failed === 0 ? 0 : 1);
