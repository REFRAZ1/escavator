import { database } from "./db.ts";
import { jobs, money, type Booking } from "./rental.ts";
import { missing, receivedAt, type BookingStatus } from "./booking-status.ts";

export type Filters = { q: string; status: string; mode: string; from: string; to: string };
export const emptyFilters: Filters = { q: "", status: "", mode: "", from: "", to: "" };
const pageSize = 25;
const kyivClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Kyiv", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export function midnight(day: string, next = false) {
  const utc = Date.parse(day + "T00:00:00Z") + (next ? 86400000 : 0);
  // Kyiv is east of UTC. At the previous UTC noon the offset also applies at local midnight.
  const [hour, minute] = kyivClock.format(utc - 43200000).split(":").map(Number);
  return new Date(utc - ((hour - 12) * 60 + minute) * 60000).toISOString();
}
export function validDay(day: unknown) {
  if (day === "") return true;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().startsWith(day + "T");
}
export function validFilters(value: unknown): value is Filters {
  if (!value || typeof value !== "object") return false;
  const f = value as Filters;
  return typeof f.q === "string" && f.q.length <= 120
    && ["", "new", "ok", "busy"].includes(f.status) && ["", "demo", "work"].includes(f.mode)
    && validDay(f.from) && validDay(f.to) && (!f.from || !f.to || f.from <= f.to);
}
export function listBookings(f: Filters, requestedPage = 1) {
  const db = database();
  const where: string[] = [];
  const args: string[] = [];
  if (f.status) { where.push("status=?"); args.push(f.status); }
  if (f.mode) where.push(f.mode === "demo" ? "notice='demo'" : "notice!='demo'");
  if (f.from) { where.push("created_at>=?"); args.push(midnight(f.from)); }
  if (f.to) { where.push("created_at<?"); args.push(midnight(f.to, true)); }
  const term = f.q.trim().normalize("NFC").toLocaleLowerCase("uk-UA");
  if (term) {
    const fields = ["instr(booking_fold(id), ?)>0", "instr(booking_fold(json_extract(payload,'$.name')), ?)>0"];
    args.push(term, term);
    const digits = term.replace(/\D/g, "");
    if (digits && /^[\d+()\s.-]+$/.test(term)) {
      fields.push("instr(booking_digits(json_extract(payload,'$.phone')), ?)>0");
      args.push(digits);
    }
    where.push("(" + fields.join(" OR ") + ")");
  }
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const total = Number(db.prepare("SELECT count(*) AS n FROM bookings" + clause).get(...args)!.n);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const rows = db.prepare("SELECT id, created_at, status, notice, payload FROM bookings" + clause
    + " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?").all(...args, pageSize, (page-1)*pageSize);
  const counts = db.prepare("SELECT status, COUNT(*) AS n FROM bookings GROUP BY status").all();
  const totals = Object.fromEntries(counts.map(row => [String(row.status), Number(row.n)]));
  return { total, totals, page, pages, rows: rows.map(row => {
    const b = JSON.parse(String(row.payload)) as Partial<Booking>;
    return {
      id: String(row.id), received: receivedAt(String(row.created_at)), status: row.status as BookingStatus,
      demo: row.notice === "demo", job: jobs.find(job => job.id === b.plan?.job)?.short ?? missing,
      start: [b.date, b.time].filter(Boolean).join(" · ") || missing,
      place: b.place?.locality || b.place?.label || missing,
      amount: typeof b.cost?.total === "number" ? money(b.cost.total) : missing,
    };
  }) };
}
export type BookingList = ReturnType<typeof listBookings>;

export function getBooking(id: string) {
  const db = database();
  const row = db.prepare(`
    SELECT b.*, d.channel, d.decided_at FROM bookings b
    LEFT JOIN booking_decisions d ON b.id=d.booking_id WHERE b.id=?
  `).get(id);
  if (!row) return null;
  const photos = db.prepare("SELECT seq FROM photos WHERE booking_id=? ORDER BY seq").all(id);
  return { payload: JSON.parse(String(row.payload)) as Partial<Booking>, status: row.status as BookingStatus,
    created: String(row.created_at), channel: row.channel, decided: row.decided_at, notice: String(row.notice),
    photos: photos.map(photo => Number(photo.seq)) };
}
