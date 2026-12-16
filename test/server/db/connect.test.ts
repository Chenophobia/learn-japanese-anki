import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";
import { at } from "../../../src/server/db/rows.ts";

const dirs: string[] = [];

function tempDbPath(): string {
  const dir = mkdtempSync(join(tmpdir(), "connect-test-"));
  dirs.push(dir);
  return join(dir, "app.db");
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("connect", () => {
  it("does not use WAL, whose -shm index is unreliable on the production bind mount", () => {
    const file = tempDbPath();
    connect(file);

    const probe = new Database(file, { readonly: true });
    const rows = probe.pragma("journal_mode") as Array<{ journal_mode: string }>;
    const mode = at(rows, 0).journal_mode;
    probe.close();

    assert.strictEqual(mode, "delete");
  });

  it("leaves no -wal/-shm sidecar files that a second process could unlink", () => {
    const file = tempDbPath();
    const db = connect(file);

    db.run(sql`create table probe (id integer primary key)`);
    db.run(sql`insert into probe values (1)`);

    assert.strictEqual(existsSync(`${file}-wal`), false);
    assert.strictEqual(existsSync(`${file}-shm`), false);
  });

  it("persists committed writes to app.db itself, so a restart cannot lose them", () => {
    const file = tempDbPath();
    const db = connect(file);
    db.run(sql`create table probe (id integer primary key)`);
    db.run(sql`insert into probe values (42)`);

    assert.deepStrictEqual(readdirSync(join(file, "..")), ["app.db"]);
    const reopened = new Database(file, { readonly: true });
    const row = reopened.prepare("select id from probe").get() as { id: number };
    reopened.close();

    assert.strictEqual(row.id, 42);
  });
});
