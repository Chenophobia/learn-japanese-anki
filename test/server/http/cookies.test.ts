import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCookies, themeOf } from "../../../src/server/http/cookies.ts";

describe("parseCookies", () => {
  it("reads every cookie and decodes values", () => {
    const cookies = parseCookies("session=abc; theme=dark; next=%2Fstats");
    assert.strictEqual(cookies.get("session"), "abc");
    assert.strictEqual(cookies.get("next"), "/stats");
  });

  it("keeps the first of two cookies with one name and survives junk", () => {
    const cookies = parseCookies("a=1; a=2; junk; b=%E0%A4%A");
    assert.strictEqual(cookies.get("a"), "1");
    assert.strictEqual(cookies.get("b"), "%E0%A4%A");
  });

  it("is empty without a header", () => {
    assert.strictEqual(parseCookies(undefined).size, 0);
  });
});

describe("themeOf", () => {
  it("is dark only for an exact dark cookie", () => {
    assert.strictEqual(themeOf(parseCookies("theme=dark")), "dark");
    assert.strictEqual(themeOf(parseCookies("theme=DARK")), "light");
    assert.strictEqual(themeOf(parseCookies("")), "light");
  });
});
