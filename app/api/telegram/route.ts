import { timingSafeEqual } from "node:crypto";
import { telegramActive } from "@/lib/telegram";
import { handleCallback } from "@/lib/telegram-callbacks";
export async function POST(req: Request) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  const provided = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (
    !expected ||
    !telegramActive() ||
    Buffer.byteLength(provided) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
  )
    return new Response(null, { status: 403 });
  const update = await req.json().catch(() => null);
  await handleCallback(update?.callback_query);
  return Response.json({ ok: true });
}
