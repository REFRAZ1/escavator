"use client";
import { useState, type FormEvent } from "react";
import { jobs, money, type Job } from "@/lib/rental";
import type { FleetUnit, UnitInput } from "@/lib/fleet";

const states = {draft:"Чернетка",published:"В оренді",archived:"В архіві"};
const blank: UnitInput = {code:"", name:"", model:"", detail:"",kind:"mini",weight:0,gate:0,depth:0,
  jobs:[],hammer:false,auger:false,half:0,full:0};
export default function FleetEditor({initial,initialVersion}: {initial:FleetUnit[];initialVersion:number}) {
  const [units,setUnits]=useState(initial), [version,setVersion]=useState(initialVersion);
  const [q,setQ]=useState(""), [filter,setFilter]=useState("");
  const [selected,setSelected]=useState<FleetUnit|null>(null), [open,setOpen]=useState(false);
  const [form,setForm]=useState<UnitInput>(blank), [file,setFile]=useState<File|null>(null);
  const [error,setError]=useState(""), [busy,setBusy]=useState(false), [notice,setNotice]=useState("");
  const [conflict,setConflict]=useState(false),[fileKey,setFileKey]=useState(0);
  const field=<K extends keyof UnitInput>(k:K,v:UnitInput[K])=>setForm(p=>({...p,[k]:v}));
  function edit(u:FleetUnit|null) {
    setSelected(u);setForm(u??blank);setFile(null);setFileKey(k=>k+1);setOpen(true);setError("");setConflict(false);setNotice("");
  }
  async function reload() {
    const res=await fetch("/api/admin/fleet",{cache:"no-store"});
    if (res.status===401) {location.assign("/admin/login");throw Error("Увійдіть повторно.");}
    if (!res.ok) throw Error("Не вдалося оновити парк.");
    const data=await res.json() as {units:FleetUnit[];version:number};
    setUnits(data.units);setVersion(data.version);return data.units;
  }
  async function refresh() {
    setBusy(true);
    try {const list=await reload(); const fresh=list.find(u=>u.id===selected?.id); if(fresh) edit(fresh); else setOpen(false);setError("");setConflict(false);}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function save(action:string) {
    if (busy) return;
    if (action==="archive" && !window.confirm("Архівувати «"+selected?.name+"»? Майбутніх нових і підтверджених заявок: "+selected?.upcoming+".")) return;
    if (action==="delete" && !window.confirm("Видалити назавжди чернетку «"+selected?.name+"»?")) return;
    if (action==="restore" && !window.confirm("Повернути «"+selected?.name+"» в оренду? 4 год — "+money(selected!.half)+", 8 год — "+money(selected!.full)+".")) return;
    setBusy(true);setError("");setNotice("");setConflict(false);
    try {
      const body=new FormData();
      body.set("data",JSON.stringify({action,revision:selected?.revision,version,upcoming:selected?.upcoming,input:form}));
      if(file && (action==="edit"||action==="create"))body.set("photo",file);
      const res=await fetch("/api/admin/fleet"+(selected?"/"+selected.id:""),{method:selected?action==="delete"?"DELETE":"PATCH":"POST",body});
      if(res.status===401){location.assign("/admin/login");return;}
      const data=await res.json();
      if(!res.ok){setConflict(res.status===409);throw Error(data.error||"Перевірте картку.");}
      const list=await reload(), next=list.find(u=>u.id===data.id);
      if(next) edit(next); else {setOpen(false);setSelected(null);}
      setNotice(action==="delete"?"Чернетку видалено.":"Збережено.");
    } catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const filtered=units.filter(u=>(!filter||u.state===filter)&&(u.name+" "+u.code).toLocaleLowerCase().includes(q.toLocaleLowerCase().trim()));
  const dirty=JSON.stringify(form)!==JSON.stringify(selected??blank)||!!file;
  function submit(e:FormEvent){e.preventDefault();void save(selected?"edit":"create");}
  return <>
    {!units.some(u=>u.state==="published") && <p className="notice">Парк порожній для клієнтів. Опублікуйте машину, щоб приймати заявки.</p>}
    <div className="fleet-toolbar"><label>Пошук<input value={q} onChange={e=>setQ(e.target.value)} placeholder="Назва або позначення"/></label>
      <label>Статус<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Усі</option>
      {Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className="btn dark" disabled={busy} onClick={()=>edit(null)}>Додати техніку</button></div>
    <div className="fleet-cards">{filtered.map(u=><button className="fleet-item" key={u.id} disabled={busy} onClick={()=>edit(u)}>
      {u.image && <img src={u.image} alt=""/>}<span><b>{u.name}</b><small>{u.code} · {states[u.state]}</small>
      <small>{u.kind==="mini"?"Міні-екскаватор":"Екскаватор-навантажувач"}</small>
      <small>4 год · {money(u.half)} / 8 год · {money(u.full)}</small></span></button>)}</div>
    {!filtered.length && <p>Машин за цими умовами немає.</p>}
    {open && <form className="fleet-form" onSubmit={submit}><h2>{selected ? selected.name : "Нова машина"}</h2>
      <fieldset disabled={busy} className="fleet-fields">
      {([["name","Назва"],["code","Внутрішнє позначення"],["model","Модель"]] as const).map(([k,label])=>
        <label key={k}>{label}<input required={k!=="model"} maxLength={k==="code"?60:100} value={form[k]} onChange={e=>field(k,e.target.value)}/></label>)}
      <label>Тип<select value={form.kind} onChange={e=>field("kind",e.target.value as UnitInput["kind"])}><option value="mini">Міні-екскаватор</option><option value="backhoe">Екскаватор-навантажувач</option></select></label>
      <label>Опис<textarea maxLength={2000} value={form.detail} onChange={e=>field("detail",e.target.value)}/></label>
      <label>Фото до 4 МБ<input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      {([["weight","Маса, т"],["gate","Мінімальна ширина заїзду, м"],["depth","Глибина копання, м"],["half","Ставка за 4 год, грн"],["full","Ставка за 8 год, грн"]] as const).map(([k,label])=>
        <label key={k}>{label}<input type="number" min="0" step={["half","full"].includes(k)?1:"any"} value={form[k]||""} disabled={!!selected && selected.state!=="draft" && ["half","full"].includes(k)} onChange={e=>field(k,Number(e.target.value))}/></label>)}
      </fieldset>
      <fieldset disabled={busy} className="fleet-checks"><legend>Види робіт</legend>{jobs.map(j=><label key={j.id}><input type="checkbox" checked={form.jobs.includes(j.id)}
        onChange={e=>field("jobs",e.target.checked?[...form.jobs,j.id]:form.jobs.filter((x:Job)=>x!==j.id))}/>{j.name}</label>)}</fieldset>
      <fieldset disabled={busy} className="fleet-checks"><legend>Обладнання</legend>{([["hammer","Гідромолот"],["auger","Ямкобур"]] as const).map(([k,label])=><label key={k}><input type="checkbox" checked={form[k]} onChange={e=>field(k,e.target.checked)}/>{label}</label>)}</fieldset>
      <div className="booking-controls"><button className="btn dark" disabled={busy}>Зберегти {selected?"зміни":"чернетку"}</button>
      {selected && (selected.state==="draft"?[["publish","Опублікувати"],["delete","Видалити чернетку"]]:selected.state==="published"?[["archive","Архівувати"]]:[["restore","Відновити"]]).map(([k,label])=>
      <button type="button" className="admin-exit" key={k} disabled={busy||dirty} onClick={()=>void save(k)}>{label}</button>)}
      <button type="button" className="admin-exit" disabled={busy} onClick={()=>setOpen(false)}>Закрити</button></div></form>}
    <p role="status">{notice}</p>{error && <p role="alert" className="admin-error">{error} {conflict && <button className="text-link" onClick={()=>void refresh()}>Завантажити актуальну картку</button>}</p>}
  </>;
}
