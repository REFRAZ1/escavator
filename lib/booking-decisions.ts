import { database } from "./db.ts";
import type { Decision } from "./booking-status.ts";

export function decideBooking(id: string, decision: Decision, channel: "web" | "telegram", actor: string) {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const changed = db.prepare("UPDATE bookings SET status=? WHERE id=? AND status='new'").run(decision, id);
    if (changed.changes) {
      db.prepare(`
        INSERT INTO booking_decisions(booking_id, previous_status, status, channel, actor, decided_at, sync_at)
        SELECT id, 'new', status, ?, ?, ?, CASE WHEN notice='demo' THEN NULL ELSE 0 END
        FROM bookings WHERE id=?
      `).run(channel, actor, new Date().toISOString(), id);
    }
    const row = db.prepare("SELECT status FROM bookings WHERE id=?").get(id);
    db.exec("COMMIT");
    if (!row) return null;
    return { status: row.status as Decision, conflict: row.status !== decision };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
