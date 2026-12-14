import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { motionDuration } from "../../src/shared/motion.ts";

describe("motionDuration", () => {
  it("passes the duration through when motion is welcome", () => {
    assert.strictEqual(motionDuration(250, false), 250);
  });

  it("collapses to zero under reduced motion", () => {
    assert.strictEqual(motionDuration(250, true), 0);
  });

  it("collapses every duration, including long ones", () => {
    assert.strictEqual(motionDuration(2000, true), 0);
  });
});
