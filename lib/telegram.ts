import { database } from "./db.ts";
import { fleet, jobs, machineFor, money, type Booking } from "./rental.ts";
import { statuses, missing, type BookingStatus } from "./booking-status.ts";
export const telegramActive = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
export async function telegram(
  method: string,
  body: Record<string, unknown> | FormData,
) {
  const multipart = body instanceof FormData;
  const response = await fetch(
    "https://api.telegram.org/bot" +
      process.env.TELEGRAM_BOT_TOKEN +
      "/" +
      method,
    {
      method: "POST",
      headers: multipart ? undefined : { "Content-Type": "application/json" },
      body: multipart ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    },
  );
  const data = await response.json();
  if (!response.ok || !data.ok) {
    if (method === "answerCallbackQuery" && data.error_code === 400 && /query is too old|query id is invalid/i.test(data.description))
      return;
    if (method === "editMessageText" && data.error_code === 400 && /message is not modified/i.test(data.description))
      return;
    throw Error("Telegram delivery unavailable");
  }
  return data.result;
}
export function message(id: string, b: Booking, status: BookingStatus = "new", photoCount = 0) {
  const photoLine = photoCount > 0 ? "📷 Фото ділянки: " + photoCount : "";
  if (!b.plan || !b.cost || !b.place || !b.delivery) {
    return ["Заявка " + id, b.description, photoLine, b.name, b.phone, b.address, statuses[status]].filter(Boolean).join("\n");
  }
  const p = b.plan,
    m = machineFor(p),
    c = b.cost;
  const job = p.job === "other" ? "Спецзавдання (ІНШЕ)" : jobs.find(j => j.id === p.job)?.name ?? missing;
  return [
    (status === "new" ? "🚜 Нове замовлення: " : "🚜 Замовлення: ") + job + " · №" + id,
    b.description && "📝 Опис від клієнта:\n«" + b.description + "»",
    photoLine,
    "Техніка: " + (b.unit ? b.unit.name + " · " + b.unit.model + " (" + (b.unit.code ?? b.unit.id) + ")" : fleet[m.machine].name) + " · " + (b.bucket ?? m.bucket),
    (p.job === "trench" || p.job === "pit"
      ? "Глибина " + p.depth + " м · "
      : "") +
      "Заїзд " +
      p.gate +
      " м",
    b.unit ? "" : m.note,
    "📍 Адреса: " + b.place.label + ", " + b.address,
    "Від бази: " +
      b.delivery.km +
      " км" +
      (b.delivery.mode === "approx" ? " (оцінка)" : ""),
    "📅 Бажаний початок: " + b.date + " о " + b.time + " · " + c.hours + " год",
    "Робота з оператором і пальним: " + money(c.rental),
    p.hammer ? "Гідромолот: " + money(c.hammer) : "",
    p.auger ? "Ямкобур: " + money(c.auger) : "",
    "Подача: " + money(c.delivery),
    "💰 Орієнтовна сума з подачею: " + money(c.total),
    "👤 Клієнт: " + b.name + " · " + b.phone,
    "Спосіб зв’язку: " + b.contact,
    status !== "new" ? statuses[status] : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function photoCountFor(id: string) {
  const row = database().prepare("SELECT count(*) AS total FROM photos WHERE booking_id=?").get(id)!;
  return Number(row.total);
}
function messageBody(id: string, payload: string, status: BookingStatus, photoCount: number) {
  const buttons = status === "new" ? [[
    { text: "✓ Підтвердити", callback_data: "ok:" + id },
    { text: "Зайнято", callback_data: "busy:" + id },
  ]] : [];
  buttons.push([{ text: "📞 Показати контакт", callback_data: "phone:" + id }]);
  return {
    chat_id: process.env.TELEGRAM_CHAT_ID, text: message(id, JSON.parse(payload), status, photoCount),
    reply_markup: { inline_keyboard: buttons },
  };
}

export async function syncDecision(id: string) {
  if (!telegramActive()) return;
  const db = database();
  const now = Date.now(), lease = now + 60000;
  const claimed = db.prepare(`
    UPDATE booking_decisions SET sync_at=? WHERE booking_id=? AND sync_at<=?
    AND EXISTS (SELECT 1 FROM bookings WHERE id=? AND message_id IS NOT NULL)
  `).run(lease, id, now, id);
  if (!claimed.changes) return;
  const row = db.prepare("SELECT payload, status, message_id FROM bookings WHERE id=?").get(id)!;
  try {
    await telegram("editMessageText", {
      ...messageBody(id, String(row.payload), row.status as BookingStatus, photoCountFor(id)), message_id: row.message_id,
    });
    db.prepare("UPDATE booking_decisions SET sync_at=NULL WHERE booking_id=? AND sync_at=?").run(id, lease);
  } catch {
    // The lease becomes due again after a failed edit or process restart.
  }
}

export async function notifyOrder(id: string) {
  if (!telegramActive()) return;
  const db = database(),
    chat = process.env.TELEGRAM_CHAT_ID!;
  const claimed = db
    .prepare(
      "UPDATE bookings SET notice='sending',retry_at=? WHERE id=? AND notice IN ('queued','sending') AND retry_at<=?",
    )
    .run(Date.now() + 180000, id, Date.now());
  if (!claimed.changes) return;
  try {
    const row = db.prepare("SELECT * FROM bookings WHERE id=?").get(id)!;
    const totalPhotos = photoCountFor(id);
    let messageId = row.message_id;
    if (!messageId) {
      const m = await telegram("sendMessage", messageBody(id, String(row.payload), row.status as BookingStatus, totalPhotos));
      messageId = m.message_id;
      db.prepare("UPDATE bookings SET message_id=? WHERE id=?").run(
        m.message_id,
        id,
      );
    }
    await syncDecision(id);
    const photos = db
      .prepare(
        "SELECT seq,mime,bytes FROM photos WHERE booking_id=? AND sent=0 ORDER BY seq",
      )
      .all(id);
    for (const photo of photos) {
      const form = new FormData();
      form.set("chat_id", chat);
      form.set("reply_parameters", JSON.stringify({ message_id: messageId }));
      form.set("caption", "Заявка №" + id + " · фото " + (Number(photo.seq) + 1) + " із " + totalPhotos);
      form.set(
        "document",
        new Blob([new Uint8Array(photo.bytes as Uint8Array)], {
          type: String(photo.mime),
        }),
        "site." +
          (photo.mime === "image/webp"
            ? "webp"
            : photo.mime === "image/png"
              ? "png"
              : "jpg"),
      );
      // Send as document to preserve original pixels and support all accepted formats.

      await telegram("sendDocument", form);
      db.prepare("UPDATE photos SET sent=1 WHERE booking_id=? AND seq=?").run(
        id,
        photo.seq,
      );
    }
    db.prepare("UPDATE bookings SET notice='sent' WHERE id=?").run(id);
  } catch {
    db.prepare("UPDATE bookings SET notice='queued',retry_at=? WHERE id=?").run(
      Date.now() + 60000,
      id,
    );
  }
}
export async function drain() {
  if (!telegramActive()) return;
  const due = database().prepare(`
    SELECT booking_id FROM booking_decisions JOIN bookings ON id=booking_id
    WHERE sync_at<=? AND message_id IS NOT NULL ORDER BY sync_at LIMIT 10
  `).all(Date.now());
  for (const row of due) await syncDecision(String(row.booking_id));
  for (const row of database()
    .prepare(
      "SELECT id FROM bookings WHERE notice IN ('queued','sending') AND retry_at<=? ORDER BY created_at LIMIT 10",
    )
    .all(Date.now()))
    await notifyOrder(row.id as string);
}
