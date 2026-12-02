import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { database } from "../lib/db.ts";
import { migrateAdmin } from "../lib/admin-schema.ts";
import { loginOwner, setOwner, sessionOwner, revokeSession } from "../lib/admin-auth.ts";

const folder = mkdtempSync(join(tmpdir(), "grunt-auth-test-"));
process.env.GRUNT_DATA_DIR = folder;
const db = database();
after(() => {
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

test("Repeated migrations preserve the initial tariff and historical bookings", () => {
  db.prepare("INSERT INTO bookings(id,request_key,payload,created_at) VALUES(?,?,?,?)")
    .run("legacy", "legacy-key", "{}", "2026-01-01");
  migrateAdmin(db);
  migrateAdmin(db);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM pricing_versions").get().n, 1);
  assert.equal(db.prepare("SELECT payload FROM bookings WHERE id='legacy'").get().payload, "{}");
});

test("Owner login, logout, expiry, password reset and bounded attempts", async () => {
  const password = randomUUID();
  await setOwner("owner", password);
  await assert.rejects(setOwner("different", randomUUID()));
  assert.equal((await loginOwner("wrong", password)).status, 401);
  const first = await loginOwner("owner", password);
  assert.equal(sessionOwner(first.token), "owner");
  revokeSession(first.token);
  assert.equal(sessionOwner(first.token), null);
  const second = await loginOwner("owner", password);
  db.exec("UPDATE admin_sessions SET expires_at=0");
  assert.equal(sessionOwner(second.token), null);
  const third = await loginOwner("owner", password);
  const replacement = randomUUID();
  await setOwner("owner", replacement, true);
  assert.equal(sessionOwner(third.token), null);
  for (let i = 0; i < 8; i++)
    assert.equal((await loginOwner("owner", password)).status, 401);
  assert.equal((await loginOwner("owner", replacement)).status, 429);
  db.exec("UPDATE admin_login_window SET since=0");
  assert.equal((await loginOwner("owner", replacement)).status, 200);
});
