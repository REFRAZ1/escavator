import { database } from "./db.ts";
import { telegram, syncDecision } from "./telegram.ts";
import { decideBooking } from "./booking-decisions.ts";
import { statuses } from "./booking-status.ts";
import type { Booking } from "./rental.ts";

type Callback = {
  id: string;
  data?: string;
  from?: { id: number };
  message?: { chat: { id: number } };
};
type Update = { update_id: number; callback_query?: Callback };

export function startCallbackPolling() {
  let offset = 0;
  async function poll() {
    let delay = 100;
    try {
      const updates: Update[] = await telegram("getUpdates", {
        offset, timeout: 6, allowed_updates: ["callback_query"],
      });
      for (const update of updates) {
        await handleCallback(update.callback_query);
        offset = update.update_id + 1;
      }
    } catch {
      delay = 10000;
      console.error("Не вдалося отримати або обробити натискання кнопок Telegram. Повтор через 10 с.");
    }
    setTimeout(poll, delay).unref();
  }
  void poll();
}

export async function handleCallback(q?: Callback) {
  const chatId = q?.message?.chat?.id;
  if (!q || String(chatId) !== process.env.TELEGRAM_CHAT_ID)
    return;
  const [action, id] = String(q.data || "").split(":");
  const db = database();
  const row = db.prepare("SELECT * FROM bookings WHERE id=?").get(id || "");
  if (!row || !["ok", "busy", "phone"].includes(action))
    return;

  if (action === "phone") {
    const b: Booking = JSON.parse(row.payload as string);
    await telegram("sendContact", {
      chat_id: chatId,
      phone_number: b.phone,
      first_name: b.name,
    });
    await telegram("answerCallbackQuery", { callback_query_id: q.id });
  } else {
    if (action !== "ok" && action !== "busy") return;
    const result = decideBooking(id, action, "telegram", String(q.from?.id ?? "dispatcher"))!;
    const label = (result.conflict ? "Заявку вже опрацьовано. " : "") + statuses[result.status];
    await telegram("answerCallbackQuery", {
      callback_query_id: q.id,
      text: label,
    });
    await syncDecision(id);
  }
}
