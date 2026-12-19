import { existsSync, readFileSync } from "node:fs";

export type Override = { text?: string; kana?: string };

function isOverride(value: unknown): value is Override {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { text, kana } = value as Record<string, unknown>;
  return (
    (text === undefined || typeof text === "string") &&
    (kana === undefined || typeof kana === "string")
  );
}

export function loadOverrides(path: string): Record<string, Override> {
  if (!existsSync(path)) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`The overrides file ${path} is not valid JSON: ${reason}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`The overrides file ${path} must hold one JSON object keyed by card text`);
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (!isOverride(value)) {
      throw new Error(
        `The overrides file ${path} has a bad entry for "${key}": expected an object with an optional "text" or "kana" string`,
      );
    }
  }
  return parsed as Record<string, Override>;
}
