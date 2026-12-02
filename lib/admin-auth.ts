import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { database } from "./db.ts";

export const sessionCookie = "grunt_owner_session";
export const sessionSeconds = 12 * 60 * 60;
const windowMs = 10 * 60 * 1000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function setOwner(login: string, password: string, reset = false) {
  login = login.trim();
  if (!login || login.length > 80 || password.length < 12 || password.length > 256)
    throw Error("Введіть логін до 80 символів і пароль від 12 до 256 символів.");
  const salt = randomBytes(24).toString("hex");
  const hash = (await derive(password, salt)).toString("hex");
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!reset && db.prepare("SELECT id FROM admin_owner WHERE id=1").get())
      throw Error("Власник уже налаштований. Для заміни пароля додайте --reset.");
    db.prepare("INSERT OR REPLACE INTO admin_owner VALUES(1, ?, ?, ?)").run(login, salt, hash);
    db.exec("DELETE FROM admin_sessions; DELETE FROM admin_login_window; COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function loginOwner(login: string, password: string) {
  const db = database();
  const now = Date.now();
  // Reserve the attempt before hashing, including simultaneous requests.
  const slot = db.prepare(`
    INSERT INTO admin_login_window VALUES(1, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      attempts=CASE WHEN since<=? THEN 1 ELSE attempts+1 END,
      since=CASE WHEN since<=? THEN excluded.since ELSE since END
    WHERE since<=? OR attempts<8
  `).run(now, now-windowMs, now-windowMs, now-windowMs);
  if (!slot.changes) return { status: 429 } as const;
  const owner = db.prepare("SELECT * FROM admin_owner WHERE id=1").get();
  const hash = await derive(password, String(owner?.salt ?? "unconfigured"));
  const expected = owner ? Buffer.from(String(owner.password_hash), "hex") : Buffer.alloc(64);
  if (!timingSafeEqual(hash, expected) || !owner || login.trim() !== owner.login)
    return { status: 401 } as const;

  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM admin_sessions WHERE expires_at<=?").run(now);
  // A password reset during scrypt also invalidates this attempt.
  const added = db.prepare(`
    INSERT INTO admin_sessions SELECT ?, ?, ? FROM admin_owner WHERE id=1 AND password_hash=?
  `).run(digest(token), now, now + sessionSeconds * 1000, owner.password_hash);
  if (!added.changes) return { status: 401 } as const;
  db.exec("DELETE FROM admin_login_window");
  return { status: 200, token } as const;
}

export function sessionOwner(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = database().prepare(`
    SELECT o.login FROM admin_sessions s JOIN admin_owner o ON o.id=1
    WHERE s.digest=? AND s.expires_at>?
  `).get(digest(token), Date.now());
  return row ? String(row.login) : null;
}

export function revokeSession(token?: string) {
  if (token) database().prepare("DELETE FROM admin_sessions WHERE digest=?").run(digest(token));
}
