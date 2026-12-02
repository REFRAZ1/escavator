import Link from "next/link";
import AdminNav from "../AdminNav";
import { requireOwner } from "@/lib/admin-http";
import { analyticsReport,reportPeriod } from "@/lib/analytics-report";
import { money } from "@/lib/rental";

const percent=(n:number,d:number)=>d?new Intl.NumberFormat("uk-UA",{maximumFractionDigits:1}).format(100*n/d)+"%":"—";
const shortDate=(date:string)=>date.split("-").reverse().join(".");
function duration(ms:number,n:number) {
  if(!n)return "—";
  const seconds=Math.round(ms/1000/n);
  return Math.floor(seconds/60)+" хв "+seconds%60+" с";
}
export default async function AnalyticsPage({searchParams}:PageProps<"/admin/analytics">) {
  await requireOwner();
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(await searchParams))if(typeof value==="string")params.set(key,value);
  const period=reportPeriod(params);
  if(!period) return <section className="admin-card"><AdminNav active="analytics"/><h1>Перевірте дати звіту</h1>
    <Link href="/admin/analytics">Показати останні 7 днів</Link></section>;
  const {sinceDay,webAvailable,summary,totals,days,sources,sparse}=analyticsReport(period);
  const funnel=[summary.visits,...summary.steps,summary.converted];
  const labels=["Відвідування","Відкрили калькулятор","Умови ділянки","Адреса","Дата і час","Побачили кошторис","Надіслали заявку"];
  const preset=params.has("from")||params.has("to")?"custom":params.get("period")??"7";
  const web=(v:number|string)=>webAvailable?v:"—";
  return <section className="admin-card bookings-card report"><AdminNav active="analytics"/><h1>Аналітика</h1>
    <p>{shortDate(period.from)} — {shortDate(period.to)} · Київський час</p>
    <nav className="report-ranges" aria-label="Період звіту">{[["today","Сьогодні"],["7","7 днів"],["30","30 днів"]].map(([key,label])=>
      <Link key={key} aria-current={preset===key?"page":undefined} href={"?period="+key+"&mode="+period.mode}>{label}</Link>)}</nav>
    <form className="fleet-toolbar" method="get" key={JSON.stringify(period)}>
      <label>Власний період з<input type="date" required name="from" defaultValue={period.from}/></label>
      <label>По дату<input type="date" required name="to" defaultValue={period.to}/></label>
      <label>Заявки<select name="mode" defaultValue={period.mode}><option value="work">Робочі</option><option value="demo">Демо</option><option value="all">Усі</option></select></label>
      <button className="btn dark">Застосувати</button></form>
    <h2>Заявки</h2><dl className="report-cards">{[["Отримано",totals.total],["Нові",totals.new],["Підтверджені",totals.ok],["Техніка зайнята",totals.busy],["Орієнтовна сума підтверджених",money(totals.amount)]].map(([label,n])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    <h2>Відвідування</h2><p>Враховано сеанси зі згодою відвідувача. Початок збору — {shortDate(sinceDay)}.</p>
    {!webAvailable && <p>Дані ще не збиралися.</p>}
    <dl className="report-cards">{[["Сеанси",web(summary.visits)],["Середній активний час",web(duration(summary.activeMs,summary.visits))],
      ["Конверсія в заявку",web(percent(summary.converted,summary.visits))]].map(([label,n])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    <h2>Проходження калькулятора</h2><p>Кожен крок враховано один раз за сеанс. Частка — від попереднього кроку.</p>
    <ol className="report-funnel">{funnel.map((n,i)=><li key={labels[i]}><span>{labels[i]}</span>
      <span className="report-bar" aria-hidden="true"><i style={{width:percent(n,summary.visits).replace(",",".").replace("—","0%")}}/></span>
      <b>{web(n)}</b><small>{i?web(percent(n,funnel[i-1])):"—"}</small></li>)}</ol>
    <h2>Джерела переходів</h2><p>Заявки згруповано за датою надходження. Конверсію обчислено для сеансів, які почалися в обраному періоді.</p>
    {sources.length?<div className="report-table" tabIndex={0} aria-label="Джерела переходів"><table><thead><tr>{["Джерело","Канал","Кампанія","Сеанси","Заявки","Конверсія"].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{sources.map(s=><tr key={JSON.stringify([s.source,s.medium,s.campaign])}><th>{s.source}</th><td>{s.medium||"—"}</td><td>{s.campaign||"—"}</td>
        <td>{web(s.visits)}</td><td>{s.bookings}</td><td>{web(percent(s.converted,s.visits))}</td></tr>)}</tbody></table></div>:<p>За вибраний період джерел немає.</p>}
    <h2>Денна динаміка</h2>{sparse && <p>Показано дні з активністю.</p>}
    <div className="report-table" tabIndex={0} aria-label="Денна динаміка"><table><thead><tr><th>Дата</th><th>Сеанси</th><th>Отримані заявки</th><th>Конверсія</th></tr></thead>
      <tbody>{days.map(d=><tr key={d.day}><th>{shortDate(d.day)}</th><td>{d.day<sinceDay?"—":d.visits}</td><td>{d.bookings}</td><td>{percent(d.converted,d.visits)}</td></tr>)}</tbody></table></div>
  </section>;
}
