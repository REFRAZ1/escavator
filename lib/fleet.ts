import { randomUUID } from "node:crypto";
import { database } from "./db.ts";
import { jobs, kyivNow, type Catalog, type SharedRates, type ShiftRates, type UnitSpec, type PublicUnit } from "./rental.ts";
export type Rates = SharedRates & { units: Record<string, ShiftRates> };
export type FleetUnit = PublicUnit & { code: string; state: "draft" | "published" | "archived"; upcoming: number };
export class FleetError extends Error {
  status: number;
  field?: string;
  constructor(message: string, status = 400, field?: string) { super(message); this.status = status; this.field = field; }
}
export function atomic<T>(work: () => T) {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try { const result = work(); db.exec("COMMIT"); return result; }
  catch (e) { db.exec("ROLLBACK"); throw e; }
}
export function pricing() {
  const row = database().prepare("SELECT * FROM pricing_versions ORDER BY version DESC LIMIT 1").get()!;
  return { version: Number(row.version), published: String(row.published_at), rates: JSON.parse(String(row.rates)) as Rates };
}
function appendRates(rates: Rates, author: string) {
  database().prepare("INSERT INTO pricing_versions(published_at,author,rates) VALUES(?,?,?)")
    .run(new Date().toISOString(), author, JSON.stringify(rates));
}
function integer(value: unknown, field: string, min: number, max = 100000000) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max)
    throw new FleetError("Введіть ціле число від " + min + " до " + max + ".", 400, field);
  return value;
}
export function publishRates(expected: number, input: Rates, actor: string) {
  return atomic(() => {
    const { version, rates } = pricing();
    if (version !== expected) throw new FleetError("Тарифи змінилися. Завантажте актуальну версію.",409);
    if (!input || !input.units) throw new FleetError("Вкажіть ставки.");
    for (const key of ["dispatch","perKm","augerPerShift"] as const) rates[key] = integer(input[key],key,0);
    const pct = input.hammerRate * 100;
    if (typeof input.hammerRate !== "number" || Math.abs(pct - Math.round(pct)) > 1e-8)
      throw new FleetError("Вкажіть цілий відсоток.",400,"hammerRate");
    rates.hammerRate = integer(Math.round(pct),"hammerRate",0,100) / 100;
    for (const id of Object.keys(rates.units)) {
      const unit = input.units[id];
      rates.units[id] = { half: integer(unit?.half,id+".half",1), full: integer(unit?.full,id+".full",1) };
    }
    appendRates(rates, actor);
    return pricing();
  });
}
const selectUnits = "SELECT id, code, state, revision, spec, draft_half, draft_full, stock_image, photo IS NOT NULL AS uploaded FROM fleet_units";
function publicUnit(row: Record<string, unknown>, prices: Rates): PublicUnit {
  const id = String(row.id);
  return { ...JSON.parse(String(row.spec)) as UnitSpec, id, revision: Number(row.revision),
    ...(prices.units[id] ?? {half:Number(row.draft_half), full:Number(row.draft_full)}),
    image: row.uploaded ? "/api/fleet/" + id + "/photo?v=" + row.revision : String(row.stock_image ?? "") };
}
export function catalog(): Catalog {
  const db = database();
  // A savepoint also works inside the transaction that accepts a booking.
  db.exec("SAVEPOINT catalog_read");
  try {
    const {version, rates} = pricing();
    const {units: _prices, ...shared} = rates;
    const rows = db.prepare(selectUnits + " WHERE state='published' ORDER BY rowid").all();
    return { version, shared, units: rows.map(row => publicUnit(row, rates)) };
  } finally {
    db.exec("RELEASE catalog_read");
  }
}
export function adminFleet(): FleetUnit[] {
  const rates = pricing().rates;
  const now = kyivNow();
  const counts = database().prepare(`SELECT json_extract(payload,'$.unit.id') AS unit, count(*) AS n FROM bookings
    WHERE status IN ('new','ok') AND (json_extract(payload,'$.date') || ' ' || coalesce(json_extract(payload,'$.time'),'23:59')) >= ?
    GROUP BY unit`).all(now.date + " " + now.time);
  const totals = new Map(counts.map(r=>[r.unit,Number(r.n)]));
  return database().prepare(selectUnits+" ORDER BY rowid").all().map(row=>({...publicUnit(row,rates),
    code:String(row.code),state:row.state as FleetUnit["state"],upcoming:totals.get(row.id) ?? 0}));
}
export type Photo = { bytes: Uint8Array; mime: string };
export type UnitInput = UnitSpec & ShiftRates & { code: string };
export function changeUnit(id: string | null, action: string, revision: number, input: UnitInput | undefined, photo: Photo | null, actor: string, expectedVersion?: number, confirmedCount?: number) {
  return atomic(() => {
    const db = database();
    const row = id ? db.prepare(selectUnits+" WHERE id=?").get(id) : null;
    if (id && !row) throw new FleetError("Машину не знайдено.",404);
    if (row && revision !== row.revision) throw new FleetError("Картку вже змінили. Завантажте актуальні дані.",409);
    const key = id ?? randomUUID(), rev = Number(row?.revision ?? 0) + 1;
    if (action === "create" || action === "edit") {
      if ((action === "create") !== !id || !input) throw new FleetError("Невірна дія.");
      const {code,name,model,kind,detail,weight,gate,depth,hammer,auger} = input;
      if (typeof name !== "string" || !name.trim() || name.length>100 || typeof code !== "string" || !code.trim() || code.length>60)
        throw new FleetError("Вкажіть назву й унікальне позначення.");
      if (!["mini","backhoe"].includes(kind) || typeof model!=="string" || model.length>120 || typeof detail!=="string" || detail.length>2000 ||
        !Array.isArray(input.jobs) || input.jobs.some(j=>!jobs.some(job=>job.id===j)) ||
        typeof hammer!=="boolean" || typeof auger!=="boolean" || [weight,gate,depth].some(n=>!Number.isFinite(n)||n<0||n>1000))
        throw new FleetError("Перевірте характеристики техніки.");
      const spec: UnitSpec = {name:name.trim(),model:model.trim(),kind,detail:detail.trim(),weight,gate,depth,jobs:[...new Set(input.jobs)],hammer,auger};
      if (row?.state==="published") checkReady(spec);
      const duplicate = db.prepare("SELECT id FROM fleet_units WHERE code=? COLLATE NOCASE AND id!=?").get(code.trim(),key);
      if (duplicate) throw new FleetError("Це позначення вже використовується.",400,"code");
      const half = integer(input.half,"half",0), full = integer(input.full,"full",0);
      if (!id) db.prepare("INSERT INTO fleet_units(id,code,state,revision,spec,draft_half,draft_full) VALUES(?,?,'draft',1,?,?,?)")
        .run(key,code.trim(),JSON.stringify(spec),half,full);
      else db.prepare("UPDATE fleet_units SET code=?,spec=?,draft_half=?,draft_full=?,revision=? WHERE id=?")
        .run(code.trim(),JSON.stringify(spec),half,full,rev,key);
      if (photo) db.prepare("UPDATE fleet_units SET photo=?,mime=?,stock_image=NULL WHERE id=?").run(photo.bytes,photo.mime,key);
    } else if (action === "delete" && row?.state==="draft") {
      if (db.prepare("SELECT 1 FROM bookings WHERE json_extract(payload,'$.unit.id')=? LIMIT 1").get(key) ||
          db.prepare("SELECT 1 FROM pricing_versions, json_each(rates,'$.units') AS u WHERE u.key=? LIMIT 1").get(key))
        throw new FleetError("Ця машина має історію.",409);
      db.prepare("DELETE FROM fleet_units WHERE id=?").run(key);
    } else if (action === "archive" && row?.state==="published") {
      if (adminFleet().find(u=>u.id===key)?.upcoming !== confirmedCount)
        throw new FleetError("Кількість майбутніх заявок змінилася. Перевірте картку.",409);
      db.prepare("UPDATE fleet_units SET state='archived',revision=? WHERE id=?").run(rev,key);
    } else if ((action==="publish" && row?.state==="draft") || (action==="restore" && row?.state==="archived")) {
      const {rates,version} = pricing();
      if (version!==expectedVersion) throw new FleetError("Ставки змінилися. Перегляньте актуальні.",409);
      checkReady(JSON.parse(String(row.spec)));
      if (!row.uploaded && !row.stock_image) throw new FleetError("Додайте фото машини.");
      if (action==="publish") {
        rates.units[key]={half:integer(row.draft_half,"half",1),full:integer(row.draft_full,"full",1)};
        appendRates(rates,actor);
      }
      db.prepare("UPDATE fleet_units SET state='published',revision=? WHERE id=?").run(rev,key);
    } else throw new FleetError("Дія недоступна для поточного стану.",409);
    db.prepare("INSERT INTO fleet_audit(unit_id,action,actor,at,revision) VALUES(?,?,?,?,?)")
      .run(key,action,actor,new Date().toISOString(),rev);
    return key;
  });
}
function checkReady(s: UnitSpec) {
  if (!s.model || !s.detail || !s.jobs.length || !s.weight || !s.gate || !s.depth)
    throw new FleetError("Для публікації заповніть модель, опис, характеристики й види робіт.");
}
