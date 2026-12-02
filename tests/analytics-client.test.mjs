import test from "node:test";
import assert from "node:assert/strict";
import {enableMeasurement,bookingSession,viewedCalculatorStep} from "../lib/analytics-client.ts";

test("Consent, active time, refresh, direct calculator entry, inactivity and withdrawal in a tab", async t=>{
  const page=new EventTarget(), doc=new EventTarget(), mem=new Map(), packets=[];
  let now=10000, interval;
  t.mock.method(Date,"now",()=>now);
  const original=new Map();
  function global(name,value) {
    original.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{configurable:true,value});
  }
  Object.assign(doc,{visibilityState:"visible",referrer:"https://www.google.com/private?contact=never-stored"});
  Object.assign(page,{setInterval:fn=>{interval=fn;return 1;}});
  global("window",page);global("document",doc);global("navigator",{});
  global("performance",{getEntriesByType:()=>[{type:"reload"}]});
  global("location",{search:"?utm_source=Instagram&utm_medium=social&utm_campaign=ads&phone=secret",hostname:"local.test"});
  global("sessionStorage",{setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k),removeItem:k=>mem.delete(k)});
  global("fetch",async (_url,opts)=>{packets.push(JSON.parse(opts.body));return {ok:true,status:204};});
  t.after(()=>{for(const [k,v] of original){if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];}});
  viewedCalculatorStep(null);
  assert.equal(bookingSession(),undefined);
  assert.equal(packets.length,0);
  let stop=enableMeasurement();
  const first=bookingSession();
  viewedCalculatorStep(1);viewedCalculatorStep(2);viewedCalculatorStep(1);viewedCalculatorStep(2);
  assert.deepEqual(packets.at(-1).steps,["open","conditions","address"]);
  assert.equal(packets.at(-1).source,"instagram");assert.equal(JSON.stringify(packets).includes("secret"),false);
  now+=15000;interval();now+=15000;
  doc.visibilityState="hidden";doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(packets.at(-1).activeMs,30000);
  now+=300000;interval();doc.visibilityState="visible";doc.dispatchEvent(new Event("visibilitychange"));
  interval();assert.equal(packets.at(-1).activeMs,30000);
  stop();stop=enableMeasurement();assert.equal(bookingSession(),first);
  now+=90000;interval();assert.equal(packets.at(-1).activeMs,90000);
  now+=1800000;page.dispatchEvent(new Event("pointerdown"));
  assert.notEqual(bookingSession(),first);assert.equal(packets.at(-1).activeMs,0);
  stop(true);assert.equal(bookingSession(),undefined);assert.equal(mem.size,0);
  const length=packets.length;
  viewedCalculatorStep(4);page.dispatchEvent(new Event("keydown"));assert.equal(packets.length,length);
});
