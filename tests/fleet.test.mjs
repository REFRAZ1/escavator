import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../lib/db.ts";
import { migrateAdmin } from "../lib/admin-schema.ts";
import { pricing, changeUnit, catalog, publishRates, adminFleet } from "../lib/fleet.ts";
import { compatible, estimate, initialPlan } from "../lib/rental.ts";

const dir=mkdtempSync(join(tmpdir(),"fleet-regression-"));
process.env.GRUNT_DATA_DIR=dir;
const db=database();
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
const initial={...catalog().units[0],name:"Тестова машина",model:"Model 3",code:"TEST-03",half:6500,full:9500};
const photo={bytes:new Uint8Array([1]),mime:"image/png"};
const owner="tester";

test("Migration preserves tariff v1 and never seeds a unit twice",()=>{
  migrateAdmin(db);migrateAdmin(db);
  assert.deepEqual(catalog().units.map(u=>u.id),["mini","backhoe"]);
  assert.equal(pricing().version,1);
  const [small,large]=catalog().units;
  assert.equal(compatible(small,{...initialPlan,depth:3}),false);
  assert.equal(compatible(large,{...initialPlan,depth:3}),true);
  assert.equal(compatible(large,{...initialPlan,gate:2}),false);
});

test("Only unpublished unreferenced drafts can be deleted; changes are audited and checked for concurrency",()=>{
  const draft=changeUnit(null,"create",0,initial,null,owner);
  assert.ok(!catalog().units.some(u=>u.id===draft));
  assert.throws(()=>changeUnit(draft,"publish",1,undefined,null,owner,pricing().version),/фото/);
  assert.throws(()=>changeUnit(null,"create",0,initial,null,owner),/позначення/);
  changeUnit(draft,"delete",1,undefined,null,owner);
  assert.ok(!adminFleet().some(u=>u.id===draft));
  const id=changeUnit(null,"create",0,initial,photo,owner);
  changeUnit(id,"publish",1,undefined,null,owner,pricing().version);
  assert.equal(catalog().units.find(u=>u.id===id).half,6500);
  const edited={...initial,depth:1.2,auger:false};
  changeUnit(id,"edit",2,edited,null,owner);
  assert.throws(()=>changeUnit(id,"edit",2,initial,null,owner),/вже змінили/);
  const unit=catalog().units.find(u=>u.id===id);
  assert.equal(compatible(unit,initialPlan),false);
  assert.equal(compatible(unit,{...initialPlan,depth:1,auger:true}),false);
  assert.throws(()=>changeUnit(id,"archive",3,undefined,null,owner,undefined,1),/змінилася/);
  changeUnit(id,"archive",3,undefined,null,owner,undefined,0);
  assert.ok(!catalog().units.some(u=>u.id===id));
  assert.throws(()=>changeUnit(id,"delete",4,undefined,null,owner));
  changeUnit(id,"restore",4,undefined,null,owner,pricing().version,0);
  assert.ok(catalog().units.some(u=>u.id===id));
  assert.deepEqual(db.prepare("SELECT action FROM fleet_audit WHERE unit_id=? ORDER BY id").all(id).map(r=>r.action),
    ["create","publish","edit","archive","restore"]);
});

test("Publishing all prices is atomic and a stale editor cannot overwrite a later version",()=>{
  const before=pricing(), rates=structuredClone(before.rates);
  rates.units.mini.full=8500;
  const invalid=structuredClone(rates);invalid.dispatch=-1;
  assert.throws(()=>publishRates(before.version,invalid,owner),e=>e.field==="dispatch");
  assert.equal(pricing().version,before.version);
  const after=publishRates(before.version,rates,owner);
  assert.equal(estimate(initialPlan,after.rates.dispatch,after.rates.units.mini,after.rates).total,10000);
  assert.equal(estimate(initialPlan,before.rates.dispatch,before.rates.units.mini,before.rates).total,9500);
  assert.throws(()=>publishRates(before.version,before.rates,owner),e=>e.status===409);
  assert.equal(pricing().version,after.version);
});
