import { analyticsSteps, campaignLabel, externalHost, idleLimit, type AnalyticsStep } from "./analytics-common.ts";

const storageKey = "grunt-analytics-tab-v1";
export const preferenceKey = "grunt-analytics-choice";
type Visit = {
  id:string; tab:string; seq:number; activeMs:number; lastInteraction:number; steps:AnalyticsStep[];
  source:string; medium:string; campaign:string; host:string;
};
let visit:Visit|null=null;
let currentStep:number|null=null;
let ready=false;
let tabKey="";
let enabled=false, lastTick=0, visible=false, lastSent=-1;
let pending:AbortController|null=null;
let retryNeeded=false;
let releaseLock:(()=>void)|undefined;
let generation=0;

function save() {
  try {
    if (visit) sessionStorage.setItem(storageKey,JSON.stringify(visit));
    else sessionStorage.removeItem(storageKey);
  } catch { /* Storage may be disabled. Measurement can continue in this tab. */ }
}
function newVisit(now:number,tab=crypto.randomUUID() as string):Visit {
  const query=new URLSearchParams(location.search);
  let host="";
  try {host=externalHost(new URL(document.referrer).hostname,location.hostname);} catch {}
  return {id:crypto.randomUUID(),tab,seq:0,activeMs:0,lastInteraction:now,steps:[],
    source:campaignLabel(query.get("utm_source")),medium:campaignLabel(query.get("utm_medium")),
    campaign:campaignLabel(query.get("utm_campaign")),host};
}
function sample(now:number) {
  if (visit && visible) visit.activeMs+=Math.max(0,Math.min(now,visit.lastInteraction+60000)-lastTick);
  lastTick=now;
}
function send(force=false, leaving=false) {
  if (!enabled || !visit) return;
  if (!force && !retryNeeded && visit.activeMs===lastSent) return;
  const v=visit;
  lastSent=v.activeMs;
  retryNeeded=false;
  v.seq++;
  save();
  const {lastInteraction: _local, tab: _tab, ...packet}=v;
  const sequence=v.seq;
  // Each packet contains cumulative counters and stages. A newer packet covers an older in-flight one.
  const controller=pending;
  void fetch("/api/analytics/events",{method:"POST",credentials:"omit",referrerPolicy:"origin",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(packet),keepalive:leaving,signal:controller?.signal})
    .then(response=>{
      if (!enabled || visit!==v || sequence!==v.seq) return;
      if(response.status===410){visit=null;save();}
      else if(!response.ok) retryNeeded=true;
    }).catch(()=>{if(enabled && visit===v && sequence===v.seq) retryNeeded=true;});
}
function markStep() {
  if(!visit || currentStep===null) return false;
  const stages:AnalyticsStep[]=currentStep===0?["open"]:["open",analyticsSteps[currentStep]];
  const before=visit.steps.length;
  for(const s of stages) if(s && !visit.steps.includes(s)) visit.steps.push(s);
  return visit.steps.length!==before;
}
export function viewedCalculatorStep(step:number|null) {
  currentStep=step;
  if(enabled && markStep()){sample(Date.now());send(true);}
}
function begin(now:number,previous?:Visit) {
  visit=previous??newVisit(now,tabKey);
  tabKey=visit.tab;
  ready=true;
  lastTick=now;
  lastSent=-1;
  visible=document.visibilityState==="visible";
  visit.lastInteraction=now;
  markStep();send(true);
}
function interact() {
  if(!enabled || !ready || document.visibilityState!=="visible") return;
  const now=Date.now();
  if(!visit || now-visit.lastInteraction>=idleLimit) {
    if(visit){sample(now);send();}
    begin(now);
  } else {
    sample(now);
    visit.lastInteraction=now;
  }
}
function tick() {sample(Date.now());send();}
function visibility() {
  const now=Date.now();
  sample(now);
  visible=document.visibilityState==="visible";
  if(!visible) send(false,true);
}
function leave() {sample(Date.now());visible=false;send(false,true);save();}
function resume() { lastTick=Date.now();visible=document.visibilityState==="visible"; }
function restore(now:number) {
  try {
    const raw=sessionStorage.getItem(storageKey);
    if(!raw) return;
    const v=JSON.parse(raw) as Visit;
    if(!Number.isFinite(v.lastInteraction) || now-v.lastInteraction>=idleLimit ||
       typeof v.id!=="string" || typeof v.tab!=="string" || !Array.isArray(v.steps) || !Number.isFinite(v.activeMs) || !Number.isSafeInteger(v.seq)) return;
    return v;
  } catch {return;}
}
export function enableMeasurement() {
  if (typeof globalThis.crypto?.randomUUID !== "function" || typeof fetch !== "function") return () => {};
  const epoch=++generation;
  enabled=true;
  pending=new AbortController();
  const now=Date.now();
  const previous=restore(now);
  // Duplicating a tab may clone sessionStorage. Only one live document may resume its ID.
  function claim(v:Visit) {
    if(!navigator.locks){begin(Date.now(),v);return;}
    void navigator.locks.request("grunt-visit-"+v.tab,{ifAvailable:true},async lock=>{
      if(!enabled || epoch!==generation) return;
      if(!lock){claim(newVisit(Date.now()));return;}
      begin(Date.now(),v);
      await new Promise<void>(resolve=>{releaseLock=resolve;});
    }).catch(()=>{if(enabled && epoch===generation) begin(Date.now(),v);});
  }
  const nav=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined;
  const canResume=previous && (navigator.locks || nav?.type==="reload" || nav?.type==="back_forward");
  claim(canResume?previous:newVisit(now));
  const events=["pointerdown","pointermove","keydown","scroll","touchstart","input"];
  for(const name of events) window.addEventListener(name,interact,{passive:true,capture:true});
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",leave);
  window.addEventListener("pageshow",resume);
  const timer=window.setInterval(tick,15000);
  return (revoke=false)=>{
    if(!revoke) leave();
    enabled=false;ready=false;generation++;
    if(revoke) pending?.abort();
    pending=null;
    releaseLock?.();releaseLock=undefined;
    visit=null;
    if(revoke) save();
    clearInterval(timer);
    for(const name of events)window.removeEventListener(name,interact,true);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("pagehide",leave);window.removeEventListener("pageshow",resume);
  };
}
export function clearStoredVisit() {
  try {sessionStorage.removeItem(storageKey);} catch {}
}
export function bookingSession() {
  if(!enabled || !visit) return undefined;
  return Date.now()-visit.lastInteraction<idleLimit ? visit.id : undefined;
}
