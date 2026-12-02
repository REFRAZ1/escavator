import test, {after} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {database} from "../lib/db.ts";
import {analyticsReport,reportPeriod} from "../lib/analytics-report.ts";
import {collectPacket,compactAnalytics,isPacket,linkBooking} from "../lib/analytics-store.ts";
import {campaignLabel,externalHost} from "../lib/analytics-common.ts";

const folder=mkdtempSync(join(tmpdir(),"grunt-analytics-"));
process.env.GRUNT_DATA_DIR=folder;
const db=database();
after(()=>{db.close();rmSync(folder,{recursive:true,force:true});});
const start=Date.parse("2026-03-28T21:58:00Z");
db.prepare("UPDATE settings SET value=? WHERE key='analytics_since'").run(new Date(start).toISOString());
const period={from:"2026-03-28",to:"2026-03-29",mode:"work"};
function packet(id,seq=1,activeMs=0,steps=[]) {return {id,seq,activeMs,steps,source:"Instagram",medium:"social",campaign:"spring"};}
function booking(id,session,notice="sent",at=start+6000) {
  db.prepare("INSERT INTO bookings(id,request_key,payload,created_at,status,notice) VALUES(?,?,?,?,'ok',?)")
    .run(id,id,JSON.stringify({cost:{total:1000}}),new Date(at).toISOString(),notice);
  linkBooking(id,session,at);
}

test("First touch, actual calculator steps, idempotent pulses, late bookings and 90-day aggregation",()=>{
  const visits=Array.from({length:10},()=>randomUUID());
  for(const id of visits)assert.equal(collectPacket(packet(id),"example.test",start),204);
  const first=visits[0];
  const p=packet(first,2,15000,["open","conditions","address"]);
  p.source="later";
  collectPacket(p,"example.test",start+15000);
  collectPacket(p,"example.test",start+16000);
  collectPacket({...p,seq:3,activeMs:30000},"example.test",start+30000);
  collectPacket({...p,seq:4,activeMs:30000},"example.test",start+330000);
  assert.equal(db.prepare("SELECT count(*) n FROM web_steps").get().n,3);
  assert.equal(db.prepare("SELECT active_ms FROM web_sessions WHERE id=?").get(first).active_ms,30000);
  booking("w1",first);booking("w2",first);booking("w3",visits[1]);booking("unlinked",undefined);
  booking("demo",first,"demo");
  const report=analyticsReport(period,start+400000);
  assert.equal(report.totals.total,4);
  assert.equal(report.totals.amount,4000);
  assert.equal(report.summary.visits,10);
  assert.equal(report.summary.converted,2);
  assert.equal(report.summary.activeMs,30000);
  assert.deepEqual(report.summary.steps,[1,1,1,0,0]);
  assert.equal(report.sources.find(s=>s.source==="instagram").bookings,3);
  assert.equal(report.sources.find(s=>s.source==="Без даних").bookings,1);
  for(const [mode,n,converted] of [["demo",1,1],["all",5,2]]) {
    const r=analyticsReport({...period,mode},start+400000);
    assert.equal(r.totals.total,n);assert.equal(r.summary.converted,converted);
  }
  booking("after-midnight",visits[2],"sent",start+140000);
  const cohort=analyticsReport({...period,to:period.from},start+400000);
  assert.equal(cohort.summary.converted,3);assert.equal(cohort.totals.total,4);
  const next=analyticsReport({...period,from:period.to},start+400000);
  assert.equal(next.summary.visits,0);assert.equal(next.sources[0].bookings,1);
  const later=start+91*86400000;
  compactAnalytics(later);compactAnalytics(later);
  assert.deepEqual(analyticsReport({...period,to:period.from},later),cohort);
  assert.deepEqual(analyticsReport({...period,from:period.to},later),next);
  for(const table of ["web_sessions","web_steps","web_booking_links"])
    assert.equal(db.prepare("SELECT count(*) n FROM "+table).get().n,0);
});

test("Period validation, pre-collection dates and source privacy",()=>{
  assert.equal(reportPeriod(new URLSearchParams("from=2026-02-30&to=2026-03-01")),null);
  assert.equal(reportPeriod(new URLSearchParams("mode=unexpected")),null);
  assert.equal(reportPeriod(new URLSearchParams("period=today"),start).from,period.from);
  assert.equal(analyticsReport({...period,from:"2025-01-01",to:"2025-01-01"}).webAvailable,false);
  for(const invalid of ["user@example.org","380 67 123 45 67","https://host/path?q=user","127.0.0.1"])
    assert.equal(campaignLabel(invalid),"");
  assert.equal(externalHost("www.search.example","our.example"),"search.example");
  assert.equal(externalHost("www.our.example","our.example"),"");
  assert.equal(isPacket({...packet(randomUUID()),address:"sensitive"}),false);
  assert.equal(isPacket(packet(randomUUID(),1,0,["submit"])),false);
});
test("Server bounds received active time and rate, ignores expired session linkage",()=>{
  const id=randomUUID(), now=Date.now();
  collectPacket(packet(id),"local",now);
  collectPacket(packet(id,2,999999),"local",now+1000);
  assert.equal(db.prepare("SELECT active_ms FROM web_sessions WHERE id=?").get(id).active_ms,1000);
  let res;
  for(let i=3;i<=40;i++)res=collectPacket(packet(id,i,999999),"local",now+1100);
  assert.equal(res,429);
  assert.equal(collectPacket(packet(id,50),"local",now+1900000),410);
  booking("expired",id,"sent",now+1900000);
  assert.equal(db.prepare("SELECT count(*) n FROM web_booking_links WHERE booking='expired'").get().n,0);
});
