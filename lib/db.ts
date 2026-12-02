import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { kyivDay } from "./analytics-common.ts";
import { migrateAdmin } from "./admin-schema.ts";
let connection: DatabaseSync | undefined;
export function database() {
  if (connection) return connection;
  const folder = resolve(process.env.GRUNT_DATA_DIR || "data");
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(join(folder, "bookings.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, request_key TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', notice TEXT NOT NULL DEFAULT 'queued', retry_at INTEGER NOT NULL DEFAULT 0, message_id INTEGER);
    CREATE TABLE IF NOT EXISTS photos (booking_id TEXT NOT NULL REFERENCES bookings(id), seq INTEGER NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(booking_id,seq));`);
  db.prepare(
    "INSERT OR IGNORE INTO settings(key,value) VALUES ('quote_key',?)",
  ).run(randomBytes(32).toString("hex"));
  try {
    migrateAdmin(db);
    db.function("kyiv_day", { deterministic: true }, value => kyivDay(String(value)));
    db.function("booking_fold", { deterministic: true }, (value) =>
      String(value ?? "").normalize("NFC").toLocaleLowerCase("uk-UA"));
    db.function("booking_digits", { deterministic: true }, (value) => String(value ?? "").replace(/\D/g, ""));
  } catch (error) {
    db.close();
    throw error;
  }
  connection = db;
  return db;
}
function mac(data: string) {
  const row = database()
    .prepare("SELECT value FROM settings WHERE key='quote_key'")
    .get()!;
  return createHmac("sha256", row.value as string)
    .update(data)
    .digest("base64url");
}
export function sign<T>(purpose: string, data: T) {
  const encoded = Buffer.from(
    JSON.stringify({ purpose, data, expires: Date.now() + 86400000 }),
  ).toString("base64url");
  return encoded + "." + mac(encoded);
}
export function verified<T>(purpose: string, token: unknown): T | null {
  if (typeof token !== "string" || token.length > 6000) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const theirs = Buffer.from(sig),
    ours = Buffer.from(mac(encoded));
  if (theirs.length !== ours.length || !timingSafeEqual(theirs, ours))
    return null;
  try {
    const record = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    );
    return record.purpose === purpose && record.expires > Date.now()
      ? (record.data as T)
      : null;
  } catch {
    return null;
  }
}
