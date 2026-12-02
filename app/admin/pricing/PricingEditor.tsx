"use client";
import { useState, type FormEvent } from "react";
import type { pricing, Rates } from "@/lib/fleet";
import { estimate, initialPlan, money } from "@/lib/rental";
import { receivedAt } from "@/lib/booking-status";

type Version = ReturnType<typeof pricing>;
const extras = [["dispatch","Міська подача, грн"],["perKm","Заміська подача, грн/км"],["hammerRate","Гідромолот, % оренди"],["augerPerShift","Ямкобур, грн / 8 год"]] as const;
function values(r: Rates) {
  const data: Record<string,string> = {};
  for (const [k] of extras) data[k]=String(k==="hammerRate"?Math.round(r[k]*100):r[k]);
  for (const [id,rates] of Object.entries(r.units)) {
    data[id+".half"]=String(rates.half);data[id+".full"]=String(rates.full);
  }
  return data;
}
export default function PricingEditor({initial,names}:{initial:Version;names:Record<string,string>}) {
  const [current,setCurrent]=useState(initial),[form,setForm]=useState(()=>values(initial.rates));
  const [issue,setIssue]=useState({message:"",field:""}),[busy,setBusy]=useState(false),[conflict,setConflict]=useState(false);
  const [preview,setPreview]=useState(Object.keys(initial.rates.units)[0]),[notice,setNotice]=useState("");
  const old=values(current.rates);
  function input(key:string,label:string) {
    const changed=old[key]!==form[key];
    return <label key={key}>{label}<input type="number" required min={key.includes(".")?1:0} max={key==="hammerRate"?100:100000000} step="1"
      aria-invalid={issue.field===key} value={form[key]} onChange={e=>{setForm({...form,[key]:e.target.value});setNotice("");}}/>
      {changed && <small>{old[key]} → {form[key]||"—"}</small>}{issue.field===key && <small className="admin-error">{issue.message}</small>}</label>;
  }
  const rates:Rates={ dispatch:Number(form.dispatch),perKm:Number(form.perKm),hammerRate:Number(form.hammerRate)/100,
    augerPerShift:Number(form.augerPerShift),units:Object.fromEntries(Object.keys(current.rates.units).map(id=>[id,{half:Number(form[id+".half"]),full:Number(form[id+".full"])}]))};
  const quote=(r:Rates)=>estimate(initialPlan,r.dispatch,r.units[preview],r).total;
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setIssue({message:"",field:""});setNotice("");
    try {
      const res=await fetch("/api/admin/pricing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:current.version,rates})});
      if(res.status===401){location.assign("/admin/login");return;}
      const result=await res.json();
      if(!res.ok){setConflict(res.status===409);setIssue({message:result.error||"Помилка публікації.",field:result.field||""});return;}
      setCurrent(result);setForm(values(result.rates));setNotice("Нові ставки опубліковано.");
    }catch{setIssue({message:"Не вдалося опублікувати. Спробуйте ще раз.",field:""});}
    finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="fleet-form"><p>Версія {current.version} · Опубліковано {receivedAt(current.published)}</p>
    <fieldset disabled={busy} className="fleet-fields"><legend>Подача й обладнання</legend>{extras.map(([k,label])=>input(k,label))}</fieldset>
    {Object.keys(current.rates.units).map(id=><fieldset key={id} disabled={busy} className="fleet-fields"><legend>{names[id]??id}</legend>
      {input(id+".half","Оренда за 4 год, грн")}{input(id+".full","Оренда за 8 год, грн")}</fieldset>)}
    <section className="price-preview"><h2>Приклад кошторису</h2>
      <label>Машина<select value={preview} onChange={e=>setPreview(e.target.value)}>{Object.keys(rates.units).map(id=><option key={id} value={id}>{names[id]??id}</option>)}</select></label>
      <p>8 годин у Тернополі без навісного обладнання</p><strong>{money(quote(current.rates))} → {money(quote(rates))}</strong></section>
    <button className="btn dark" disabled={busy||conflict||Object.keys(form).every(k=>old[k]===form[k])}>{busy?"Публікуємо…":"Опублікувати тарифи"}</button>
    {!!issue.message && !issue.field && <p className="admin-error" role="alert">{issue.message}</p>}
    {conflict && <button className="admin-exit" type="button" onClick={()=>location.reload()}>Завантажити актуальну версію</button>}
    <p role="status">{notice}</p></form>;
}
