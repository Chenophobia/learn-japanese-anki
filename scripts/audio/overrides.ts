import { readFileSync } from "node:fs";

export type Override = { text?: string; kana?: string };

export function loadOverrides(path: string): Record<string, Override> {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}
