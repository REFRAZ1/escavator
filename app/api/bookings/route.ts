import { randomUUID } from "node:crypto";
import { imageType } from "@/lib/image-type";
import { linkBooking } from "@/lib/analytics-store";
import { catalog } from "@/lib/fleet";
import { compatible, machineFor } from "@/lib/rental";
import { database, verified } from "@/lib/db";
import {
  estimate,
  jobs,
  validSlot,
  type Booking,
  type Plan,
} from "@/lib/rental";
import { quoteDelivery, withToken, type SignedDelivery } from "@/lib/geo";
import { notifyOrder, telegramActive } from "@/lib/telegram";
import { after } from "next/server";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const limit = 13 * 1024 * 1024;
function validPlan(p: Plan) {
  return (
    p &&
    jobs.some((j) => j.id === p.job) &&
    Number.isFinite(p.gate) &&
    p.gate >= 0.5 &&
    p.gate <= 20 &&
    Number.isFinite(p.depth) &&
    p.depth >= 0.2 &&
    p.depth <= 5 &&
    typeof p.hammer === "boolean" &&
    typeof p.auger === "boolean" &&
    ["half", "full", "multi"].includes(p.shift) &&
    Number.isInteger(p.days) &&
    p.days >= 2 &&
    p.days <= 30
  );
}

function receipt(id: string) {
  const stored = database().prepare("SELECT notice, json_extract(payload,'$.cost.total') AS total FROM bookings WHERE id=?").get(id)!;
  return Response.json(
    { id, mode: stored.notice === "demo" ? "demo" : "queued", total: stored.total },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    new URL(req.url).host !== new URL(origin).host &&
    req.headers.get("x-forwarded-host") !== new URL(origin).host
  )
    return fail("Невірне джерело запиту.", 403);
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data"))
    return fail("Невірний формат заявки.", 415);
  const length = Number(req.headers.get("content-length"));
  if (length > limit) return fail("Файли завеликі.", 413);
  const key = req.headers.get("idempotency-key");
  if (!key || !/^[\da-f-]{36}$/i.test(key))
    return fail("Оновіть сторінку та повторіть.");
  const db = database();
  const existing = db
    .prepare("SELECT id FROM bookings WHERE request_key=?")
    .get(key);
  if (existing) return receipt(existing.id as string);
  let form: FormData;
  try {
    const reader = req.body?.getReader();
    if (!reader) return fail("Порожня заявка.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return fail("Файли завеликі.", 413);
      }
      chunks.push(part.value);
    }
    form = await new Response(Buffer.concat(chunks), {
      headers: { "Content-Type": req.headers.get("content-type")! },
    }).formData();
  } catch {
    return fail("Не вдалося прочитати заявку.");
  }
  let data;
  try {
    data = JSON.parse(String(form.get("booking")));
  } catch {
    return fail("Не вдалося прочитати параметри.");
  }
  if (!data || !validPlan(data.plan))
    return fail("Перевірте параметри техніки.");
  const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const name = clean(data.name),
    phone = clean(data.phone),
    address = clean(data.address);
  const description = data.plan.job === "other" ? clean(data.description) : "";
  if (
    name.length < 2 ||
    name.length > 80 ||
    !/^\+380\d{9}$/.test(phone) ||
    !["Дзвінок", "Telegram", "Viber"].includes(data.contact)
  )
    return fail("Перевірте ім’я, номер і спосіб зв’язку.");
  if (!validSlot(clean(data.date), clean(data.time)))
    return fail("Виберіть майбутню дату й час.");
  if (address.length < 2 || address.length > 240)
    return fail("Укажіть точну адресу чи орієнтир.");
  if (
    data.plan.job === "other" &&
    (description.length < 10 || description.length > 1200)
  )
    return fail("Опишіть завдання (10–1200 символів).");
  const signed = verified<SignedDelivery>("ternopil:delivery", data.deliveryToken);
  if (!signed)
    return fail(
      "Розрахунок подачі застарів. Поверніться до адреси й виберіть її знову.",
    );

  const files = form.getAll("photo");
  if (files.length > 3 || (files.length && data.plan.job !== "other"))
    return fail("Можна додати до трьох фото для нестандартного завдання.");
  const photos: { mime: string; bytes: Buffer }[] = [];
  for (const file of files) {
    if (typeof file === "string" || file.size > 4 * 1024 * 1024)
      return fail("Максимальний розмір фото — 4 МБ.");
    const bytes = Buffer.from(await file.arrayBuffer()),
      mime = imageType(bytes);
    if (!mime) return fail("Додайте зображення JPG, PNG або WebP.");
    photos.push({ mime, bytes });
  }
  const id = "GR-" + randomUUID().slice(0, 8).toUpperCase();
  db.exec("BEGIN IMMEDIATE");
  try {
    const again = db
      .prepare("SELECT id FROM bookings WHERE request_key=?")
      .get(key);
    if (again) {
      db.exec("COMMIT");
      return receipt(again.id as string);
    }
    const current = catalog();
    const unit = current.units.find(u=>u.id===data.unitId);
    const available = unit && compatible(unit, data.plan);
    if (!available || unit.revision !== data.unitRevision || data.version !== current.version || signed.version !== current.version) {
      const delivery = quoteDelivery(signed.point, signed.km, signed.mode, current.version, current.shared);
      db.exec("COMMIT");
      return Response.json({ error: available ? "Умови оренди оновилися. Перевірте кошторис і підтвердьте заявку ще раз." :
        "Обрана машина більше не доступна для цих робіт. Перевірте параметри та виберіть іншу.",
        reason: available ? "quote" : "unit", catalog: current, delivery }, { status: 409 });
    }
    const place = withToken(signed.point);
    const cost = estimate(data.plan, signed.fee, unit, current.shared);
    const booking: Booking = {
      unit: { ...unit, code: String(db.prepare("SELECT code FROM fleet_units WHERE id=?").get(unit.id)!.code) },
      pricingVersion: current.version,
      bucket: machineFor(data.plan).bucket,
      plan: data.plan,
      name,
      phone,
      address,
      contact: data.contact,
      description,
      date: data.date,
      time: data.time,
      place,
      delivery: {
        place,
        km: signed.km,
        fee: signed.fee,
        mode: signed.mode,
        token: "",
      },
      cost,
    };
    db.prepare(
      "INSERT INTO bookings(id,request_key,payload,created_at,notice) VALUES(?,?,?,?,?)",
    ).run(
      id,
      key,
      JSON.stringify(booking),
      new Date().toISOString(),
      telegramActive() ? "queued" : "demo",
    );
    linkBooking(id, data.analyticsSession);
    const insert = db.prepare(
      "INSERT INTO photos(booking_id,seq,mime,bytes) VALUES(?,?,?,?)",
    );
    photos.forEach((photo, i) => insert.run(id, i, photo.mime, photo.bytes));
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return fail("Не вдалося зберегти заявку. Спробуйте ще раз.", 503);
  }
  if (telegramActive()) after(() => notifyOrder(id));
  return receipt(id);
}
