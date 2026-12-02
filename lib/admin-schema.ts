import type { DatabaseSync } from "node:sqlite";
import { installAnalytics } from "./analytics-schema.ts";
import { fleet, jobs, tariff } from "./rental.ts";

export function migrateAdmin(db: DatabaseSync) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const version = db.prepare("PRAGMA user_version").get()!.user_version;
    if (![0, 1, 2, 3, 4].includes(Number(version))) throw Error("Невідома версія бази даних.");
    if (version === 0) {
      db.exec(`
        CREATE TABLE admin_owner (
          id INTEGER PRIMARY KEY CHECK(id=1), login TEXT NOT NULL,
          salt TEXT NOT NULL, password_hash TEXT NOT NULL
        );
        CREATE TABLE admin_sessions (
          digest TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
        );
        CREATE INDEX admin_session_expiry ON admin_sessions(expires_at);
        CREATE TABLE admin_login_window (
          id INTEGER PRIMARY KEY CHECK(id=1), since INTEGER NOT NULL, attempts INTEGER NOT NULL
        );
        CREATE TABLE pricing_versions (
          version INTEGER PRIMARY KEY, published_at TEXT NOT NULL, author TEXT NOT NULL, rates TEXT NOT NULL
        );
        CREATE INDEX bookings_created ON bookings(created_at);
        CREATE INDEX bookings_status_created ON bookings(status, created_at);
      `);
      const rates = {
        units: {
          mini: { half: fleet.mini.half, full: fleet.mini.full },
          backhoe: { half: fleet.backhoe.half, full: fleet.backhoe.full },
        },
        dispatch: tariff.dispatch, perKm: tariff.perKm,
        hammerRate: tariff.hammerRate, augerPerShift: tariff.augerPerShift,
      };
      db.prepare("INSERT INTO pricing_versions VALUES(1, ?, 'system', ?)").run(
        new Date().toISOString(), JSON.stringify(rates),
      );
      db.exec("PRAGMA user_version=1");
    }
    if (Number(version) < 2) {
      db.exec(`
        CREATE TABLE booking_decisions (
          booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
          previous_status TEXT NOT NULL CHECK(previous_status='new'),
          status TEXT NOT NULL CHECK(status IN ('ok','busy')),
          channel TEXT NOT NULL CHECK(channel IN ('web','telegram')),
          actor TEXT NOT NULL, decided_at TEXT NOT NULL,
          sync_at INTEGER
        );
        CREATE INDEX booking_decisions_sync ON booking_decisions(sync_at) WHERE sync_at IS NOT NULL;
        PRAGMA user_version=2;
      `);
    }
    if (Number(version) < 3) {
      db.exec(`
        CREATE TABLE fleet_units(id TEXT PRIMARY KEY, code TEXT UNIQUE COLLATE NOCASE NOT NULL,
          state TEXT NOT NULL CHECK(state IN ('draft','published','archived')), revision INTEGER NOT NULL,
          spec TEXT NOT NULL, draft_half INTEGER NOT NULL, draft_full INTEGER NOT NULL,
          stock_image TEXT, photo BLOB, mime TEXT);
        CREATE TABLE fleet_audit(id INTEGER PRIMARY KEY, unit_id TEXT NOT NULL, action TEXT NOT NULL,
          actor TEXT NOT NULL, at TEXT NOT NULL, revision INTEGER NOT NULL);
        CREATE INDEX bookings_unit ON bookings(json_extract(payload,'$.unit.id'));
      `);
      const insert = db.prepare("INSERT INTO fleet_units(id,code,state,revision,spec,draft_half,draft_full,stock_image) VALUES(?,?,'published',1,?,?,?,?)");
      for (const kind of ["mini", "backhoe"] as const) {
        const f = fleet[kind], small = kind === "mini";
        const spec = { name: f.name, model: f.name, kind, detail: f.detail, weight: small ? 3 : 8,
          gate: small ? 1.6 : 2.5, depth: small ? 2 : 5, hammer: true, auger: true,
          jobs: jobs.filter(j => !small || j.id !== "demolish").map(j => j.id) };
        insert.run(kind, small ? "MINI-01" : "BACKHOE-01", JSON.stringify(spec), f.half, f.full, "/images/" + f.image + ".webp");
      }
      db.exec("PRAGMA user_version=3");
    }
    if (Number(version) < 4) installAnalytics(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
