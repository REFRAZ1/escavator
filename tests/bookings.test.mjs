import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { database } from "../lib/db.ts";
import { decideBooking } from "../lib/booking-decisions.ts";
import { emptyFilters, getBooking, listBookings, validFilters } from "../lib/admin-bookings.ts";
import { initialPlan, money } from "../lib/rental.ts";
import { notifyOrder, drain, syncDecision } from "../lib/telegram.ts";
import { handleCallback } from "../lib/telegram-callbacks.ts";

test("Telegram group buttons update admin status and still sync when the callback toast expires", async t => {
  process.env.TELEGRAM_CHAT_ID = "-123";
  process.env.TELEGRAM_BOT_TOKEN = "test-only";
  t.after(() => { delete process.env.TELEGRAM_BOT_TOKEN; delete process.env.TELEGRAM_CHAT_ID; });
  const edits = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/answerCallbackQuery")) return Response.json({
      ok: false, error_code: 400, description: "Bad Request: query is too old",
    }, { status: 400 });
    edits.push(JSON.parse(init.body));
    return Response.json({ ok: true });
  });
  for (const action of ["busy", "ok"]) {
    const id = "CALLBACK-" + action;
    insert(id, undefined, {}, "sent");
    db.prepare("UPDATE bookings SET message_id=42 WHERE id=?").run(id);
    const callback = { id: "query", data: action + ":" + id, from: { id: 1 } };
    await handleCallback({ ...callback, message: { chat: { id: -456 } } });
    assert.equal(getBooking(id).status, "new");
    await handleCallback({ ...callback, message: { chat: { id: -123 } } });
    assert.equal(getBooking(id).status, action);
    assert.equal(getBooking(id).channel, "telegram");
    assert.equal(edits.at(-1).message_id, 42);
  }
});

const folder = mkdtempSync(join(tmpdir(), "grunt-bookings-test-"));
process.env.GRUNT_DATA_DIR = folder;
const db = database();
after(() => { db.close(); rmSync(folder, { recursive: true, force: true }); });

function insert(id, time = "2026-01-01T00:00:00.000Z", payload = {}, mode = "demo") {
  db.prepare("INSERT INTO bookings(id,request_key,payload,created_at,notice) VALUES(?,?,?,?,?)")
    .run(id, id, JSON.stringify(payload), time, mode);
}

test("Kyiv receipt dates include the last local minute across DST, searches handle Ukrainian and phone formatting", () => {
  const sample = { name: "Євгенія", phone: "+380 (67) 111-22-33", cost: { total: 777 } };
  insert("FILTER-BEFORE", "2026-03-28T21:59:59.999Z", sample);
  insert("FILTER-FIRST", "2026-03-28T22:00:00.000Z", sample, "sent");
  insert("FILTER-LAST", "2026-03-29T20:59:59.999Z", sample);
  insert("FILTER-AFTER", "2026-03-29T21:00:00.000Z", sample);
  const filters = { ...emptyFilters, from: "2026-03-29", to: "2026-03-29" };
  for (const q of ["єВГЕН", "0671112233".slice(1), "+380 67 111-22-33", "filter-"]) {
    assert.deepEqual(listBookings({ ...filters, q }).rows.map(row => row.id), ["FILTER-LAST", "FILTER-FIRST"]);
  }
  assert.equal(listBookings({ ...filters, mode: "demo" }).total, 1);
  assert.equal(listBookings({ ...filters, mode: "work" }).rows[0].amount, "777 грн");
  assert.equal(listBookings({ ...filters, status: "busy" }).total, 0);
  assert.equal(validFilters({ ...filters, from: "2026-02-30" }), false);
  assert.equal(validFilters({ ...filters, to: "2025-12-31" }), false);
});

test("Stable pagination and legacy bookings without optional fields", () => {
  for (let i=0; i<26; i++) insert("PAGE-" + String(i).padStart(2, "0"));
  const filters = { ...emptyFilters, q: "page-" };
  const first = listBookings(filters);
  assert.equal(first.rows.length, 25);
  assert.equal(first.rows[0].id, "PAGE-25");
  assert.equal(first.rows[0].amount, "Не вказано");
  assert.deepEqual(listBookings(filters, 2).rows.map(row => row.id), ["PAGE-00"]);
});

for (const count of [0, 1, 2]) {
  test(`Owner card with ${count} photos and manual contact`, async t => {
    t.mock.method(globalThis, "fetch", send);
    process.env.TELEGRAM_BOT_TOKEN = "test-only";
    process.env.TELEGRAM_CHAT_ID = "mock";
    t.after(() => { delete process.env.TELEGRAM_BOT_TOKEN; delete process.env.TELEGRAM_CHAT_ID; });
    const id = "CARD-" + count;
    const payload = {
      plan: { ...initialPlan, job: count ? "other" : "trench" },
      description: count ? "Викорчувати чотири горіхи." : "",
      place: { label: "Тернопіль" }, address: "Тестова, 1",
      date: "2026-12-01", time: "10:00", name: "Андрій", phone: "+380670000000", contact: "Дзвінок",
      delivery: { km: 14 }, cost: { rental: 5300, delivery: 500, total: 5800, hours: 8 },
    };
    insert(id, undefined, payload, "queued");
    for (let seq = 0; seq < count; seq++) {
      db.prepare("INSERT INTO photos(booking_id,seq,mime,bytes) VALUES(?,?,?,?)").run(id, seq, "image/png", Buffer.from([seq]));
    }
    const cards = [], captions = [], edits = [], replies = [];
    function send(url, init) {
      if (url.endsWith("/sendDocument")) {
        captions.push(init.body.get("caption"));
        replies.push(JSON.parse(init.body.get("reply_parameters")));
        if (count === 2 && captions.length === 2) return Response.json({ ok: false }, { status: 503 });
      } else {
        const body = JSON.parse(init.body);
        (url.endsWith("/sendMessage") ? cards : edits).push(body);
      }
      return Response.json({ ok: true, result: { message_id: 123 } });
    }
    await notifyOrder(id);
    if (count === 2) {
      assert.equal(getBooking(id).notice, "queued");
      assert.deepEqual(getBooking(id).photos, [0, 1]);
      assert.equal(getBooking(id).payload.description, payload.description);
      db.prepare("UPDATE bookings SET retry_at=0 WHERE id=?").run(id);
      await drain();
    }
    assert.equal(getBooking(id).notice, "sent");
    assert.equal(cards.length, 1);
    const [card] = cards;
    assert.ok(card.text.includes(payload.phone) && card.text.includes(money(5800)));
    assert.ok(card.reply_markup.inline_keyboard.flat().some(b => b.text === "📞 Показати контакт" && b.callback_data === "phone:" + id));
    assert.equal(card.text.includes("📝 Опис від клієнта"), count > 0);
    assert.equal(card.text.includes("📷"), count > 0);
    if (count) {
      assert.ok(card.text.startsWith("🚜 Нове замовлення: Спецзавдання (ІНШЕ)"));
      assert.ok(card.text.includes(payload.description));
      assert.ok(card.text.includes("Фото ділянки: " + count));
    } else {
      assert.ok(card.text.includes("Глибина " + initialPlan.depth));
    }
    const attempts = count === 2 ? [1, 2, 2] : count === 1 ? [1] : [];
    assert.deepEqual(captions, attempts.map(n => `Заявка №${id} · фото ${n} із ${count}`));
    assert.deepEqual(replies, attempts.map(() => ({ message_id: 123 })));
    decideBooking(id, "ok", "web", "owner");
    await syncDecision(id);
    assert.equal(edits.length, 1);
    assert.ok(edits[0].text.includes(card.text.slice(card.text.indexOf(" · №"))));
  });
}

test("Two connections deciding simultaneously record exactly one transition across channels", async () => {
  insert("RACE");
  const gate = new SharedArrayBuffer(4);
  const threads = ["ok","busy"].map((decision, i) => {
    const module = new URL("../lib/booking-decisions.ts", import.meta.url).href;
    const script = `
      import { parentPort, workerData } from 'node:worker_threads';
      import { decideBooking } from ${JSON.stringify(module)};
      const flag = new Int32Array(workerData.gate);
      parentPort.postMessage('ready');
      Atomics.wait(flag, 0, 0);
      parentPort.postMessage(decideBooking('RACE', workerData.decision, workerData.channel, 'tester'));
    `;
    const w = new Worker(new URL("data:text/javascript," + encodeURIComponent(script)), {
      workerData: { gate, decision, channel: i ? "telegram" : "web" },
    });
    const ready = new Promise((resolve, reject) => { w.once("error", reject); w.once("message", resolve); });
    const result = new Promise((resolve, reject) => {
      w.once("error", reject); w.on("message", msg => { if (msg !== "ready") resolve(msg); });
    });
    return { ready, result, stopped: new Promise(resolve => w.once("exit", resolve)) };
  });
  await Promise.all(threads.map(t => t.ready));
  Atomics.store(new Int32Array(gate), 0, 1);
  Atomics.notify(new Int32Array(gate), 0);
  const answers = await Promise.all(threads.map(t => t.result));
  await Promise.all(threads.map(t => t.stopped));
  assert.equal(answers[0].status, answers[1].status);
  assert.equal(answers.filter(a => a.conflict).length, 1);
  const [saved] = db.prepare("SELECT * FROM booking_decisions WHERE booking_id='RACE'").all();
  assert.deepEqual(decideBooking("RACE", saved.status, "web", "again"), { status: saved.status, conflict: false });
  assert.equal(saved.channel, saved.status === "ok" ? "web" : "telegram");
  assert.equal(saved.sync_at, null);
  assert.deepEqual(db.prepare("SELECT * FROM booking_decisions WHERE booking_id='RACE'").all(), [saved]);
});

test("A Telegram send racing a web decision is corrected; temporary failures retry and an identical edit completes", async t => {
  process.env.TELEGRAM_BOT_TOKEN = "test-only";
  process.env.TELEGRAM_CHAT_ID = "mock";
  t.after(() => { delete process.env.TELEGRAM_BOT_TOKEN; delete process.env.TELEGRAM_CHAT_ID; });
  insert("SEND", undefined, {}, "queued");
  let edits = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith("/sendMessage")) {
      assert.ok(body.reply_markup.inline_keyboard.flat().some(b => b.callback_data === "ok:SEND"));
      decideBooking("SEND", "busy", "web", "owner");
      await syncDecision("SEND");
      return Response.json({ ok: true, result: { message_id: 123 } });
    }
    assert.ok(url.endsWith("/editMessageText"));
    assert.ok(body.text.endsWith("Техніка зайнята"));
    assert.deepEqual(body.reply_markup.inline_keyboard.flat().map(b => b.callback_data), ["phone:SEND"]);
    edits++;
    return edits === 1 ? Response.json({ ok: false }, { status: 503 })
      : Response.json({ ok: false, error_code: 400, description: "Bad Request: message is not modified" }, { status: 400 });
  });
  await notifyOrder("SEND");
  assert.equal(edits, 1);
  assert.ok(db.prepare("SELECT sync_at FROM booking_decisions WHERE booking_id='SEND'").get().sync_at > 0);
  db.exec("UPDATE booking_decisions SET sync_at=0 WHERE booking_id='SEND'");
  await drain();
  await drain();
  assert.equal(edits, 2);
  assert.equal(db.prepare("SELECT notice FROM bookings WHERE id='SEND'").get().notice, "sent");
  assert.equal(db.prepare("SELECT sync_at FROM booking_decisions WHERE booking_id='SEND'").get().sync_at, null);
});
