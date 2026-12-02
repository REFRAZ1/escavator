"use client";
import { useEffect, useRef, useState } from "react";
import { enableMeasurement, preferenceKey, clearStoredVisit } from "@/lib/analytics-client";
type Choice="allow"|"deny";
export default function AnalyticsChoice() {
  const [choice,setChoice]=useState<Choice|null>(null);
  const [shown,setShown]=useState(false);
  const stop=useRef<((revoke?:boolean)=>void)|null>(null);
  function apply(value:Choice|null) {
    if(value==="allow" && !stop.current) stop.current=enableMeasurement();
    if(value!=="allow" && stop.current){stop.current(true);stop.current=null;}
    if(value==="deny") clearStoredVisit();
    setChoice(value);setShown(value===null);
  }
  useEffect(()=>{
    const load=()=>{
      let value=null;
      try {value=localStorage.getItem(preferenceKey);} catch {}
      apply(value==="allow"||value==="deny"?value:null);
    };
    load();
    const changed=(event:StorageEvent)=>{if(event.key===preferenceKey||event.key===null)load();};
    window.addEventListener("storage",changed);
    return ()=>{window.removeEventListener("storage",changed);stop.current?.();stop.current=null;};
  },[]);
  function choose(value:Choice) {
    try {localStorage.setItem(preferenceKey,value);} catch {}
    apply(value);
  }
  return <>
    <button type="button" className="analytics-settings" onClick={()=>setShown(v=>!v)} aria-expanded={shown}>Налаштування аналітики</button>
    {shown && <section className="consent-box" aria-label="Налаштування аналітики">
      <h2>Аналітика відвідувань</h2>
      <p>За вашої згоди ми рахуємо переходи, активний час і кроки калькулятора. Оренду можна оформити за будь-якого вибору.</p>
      <div><button className="btn dark" onClick={()=>choose("allow")}>{choice==="allow"?"Залишити увімкненою":"Дозволити"}</button>
        <button className="consent-decline" onClick={()=>choose("deny")}>{choice==="allow"?"Відкликати згоду":"Відмовитися"}</button></div>
    </section>}
  </>;
}
