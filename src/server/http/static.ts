import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
};

type Asset = { body: Buffer; type: string; immutable: boolean };

export async function readAsset(clientDir: string, pathname: string): Promise<Asset | null> {
  if (pathname === "/" || pathname.endsWith("/") || pathname === "/index.html") return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const root = normalize(clientDir) + sep;
  const file = normalize(join(clientDir, decoded));
  if (!file.startsWith(root)) return null;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  return {
    body: await readFile(file),
    type: TYPES[extname(file)] ?? "application/octet-stream",
    immutable: decoded.startsWith("/assets/"),
  };
}
