import { database } from "./db.ts";
import { midnight, validDay } from "./admin-bookings.ts";
import { kyivDay, missingSource } from "./analytics-common.ts";
import { metricColumns, compactAnalytics } from "./analytics-store.ts";
export type ReportMode="work"|"all"|"demo";
export type ReportPeriod={from:string;to:string;mode:ReportMode};
export function offsetDay(day:string,offset:number) {
  return new Date(Date.parse(day+"T12:00:00Z")+offset*86400000).toISOString().slice(0,10);
}
export function reportPeriod(params:URLSearchParams, now=Date.now()):ReportPeriod|null {
  const today=kyivDay(now), preset=params.get("period")??"7", mode=params.get("mode")??"work";
  if(mode!=="work" && mode!=="all" && mode!=="demo") return null;
  if(preset==="custom" || params.has("from") || params.has("to")) {
    const from=params.get("from"),to=params.get("to");
    if(!from||!to||!validDay(from)||!validDay(to)||from>to || from<"0001" || to>"9998-12-31") return null;
    return {from,to,mode};
  }
  if(!["today","7","30"].includes(preset)) return null;
  return {from:preset==="today"?today:offsetDay(today,1-Number(preset)),to:today,mode};
}
type Metrics={visits:number;activeMs:number;converted:number;steps:number[]};
function emptyMetrics():Metrics{return {visits:0,activeMs:0,converted:0,steps:[0,0,0,0,0]};}
type Source=Metrics & {source:string;medium:string;campaign:string;bookings:number};
type Day={day:string;visits:number;bookings:number;converted:number};
export function analyticsReport(period:ReportPeriod,now=Date.now()) {
  compactAnalytics(now);
  const db=database(), {from,to,mode}=period;
  const cols=metricColumns.join(",");
  db.exec("SAVEPOINT report_read");
  try {
    const since=String(db.prepare("SELECT value FROM settings WHERE key='analytics_since'").get()!.value);
    const sinceDay=kyivDay(since);
    const summary=emptyMetrics(), sources=new Map<string,Source>(),days=new Map<string,Day>();
    function daily(day:string) {
      let d=days.get(day);
      if(!d){d={day,visits:0,converted:0,bookings:0};days.set(day,d);}
      return d;
    }
    function group(source:string,medium:string,campaign:string) {
      const key=JSON.stringify([source,medium,campaign]);
      let row=sources.get(key);
      if(!row){row={source,medium,campaign,bookings:0,...emptyMetrics()};sources.set(key,row);}
      return row;
    }
    const totals={new:0,ok:0,busy:0,total:0,amount:0};
    const [start,end]=[midnight(from),midnight(to,true)];
    const modeFilter=mode==="all"?"":mode==="demo"?" AND b.notice='demo'":" AND b.notice!='demo'";
    const bookings=db.prepare(`SELECT kyiv_day(b.created_at) AS day,b.status,count(*) AS n,
      sum(CASE WHEN b.status='ok' THEN coalesce(json_extract(b.payload,'$.cost.total'),0) ELSE 0 END) AS amount
      FROM bookings b WHERE b.created_at>=? AND b.created_at<? ${modeFilter} GROUP BY day,b.status`).all(start,end);
    for(const b of bookings) {
      const n=Number(b.n);
      totals[b.status as "new"|"busy"|"ok"]+=n;totals.total+=n;totals.amount+=Number(b.amount);
      daily(String(b.day)).bookings+=n;
    }
    const sumCols=metricColumns.map(k=>"sum("+k+") AS "+k).join(",");
    const visits=db.prepare(`SELECT day,source,medium,campaign,${sumCols} FROM (
      SELECT day,source,medium,campaign,${cols} FROM web_visit_metrics WHERE day BETWEEN ? AND ?
      UNION ALL SELECT day,source,medium,campaign,${cols} FROM web_daily WHERE day BETWEEN ? AND ?
    ) GROUP BY day,source,medium,campaign`).all(from,to,from,to);
    for(const v of visits) {
      const converted=Number(v[mode==="all"?"any_conv":mode==="work"?"work_conv":"demo_conv"]);
      const count=Number(v.visits),d=daily(String(v.day));
      d.visits+=count;d.converted+=converted;
      for(const target of [summary,group(String(v.source),String(v.medium),String(v.campaign))]) {
        target.visits+=count;target.converted+=converted;target.activeMs+=Number(v.active_ms);
        ["opened","conditions","address","schedule","estimate"].forEach((k,i)=>{target.steps[i]+=Number(v[k]);});
      }
    }
    const archiveMode=mode==="all"?"":mode==="demo"?" AND demo=1":" AND demo=0";
    const attributed=db.prepare(`SELECT source,medium,campaign,sum(n) AS n FROM (
      SELECT s.source,s.medium,s.campaign,count(*) AS n FROM bookings b JOIN web_booking_links l ON l.booking=b.id
      JOIN web_sessions s ON s.id=l.session WHERE b.created_at>=? AND b.created_at<? ${modeFilter}
      GROUP BY s.source,s.medium,s.campaign
      UNION ALL SELECT source,medium,campaign,n FROM web_booking_daily WHERE day BETWEEN ? AND ? ${archiveMode}
    ) GROUP BY source,medium,campaign`).all(start,end,from,to);
    let linked=0;
    for(const a of attributed) {
      const n=Number(a.n);
      linked+=n;group(String(a.source),String(a.medium),String(a.campaign)).bookings+=n;
    }
    if(totals.total>linked)group(missingSource,"","").bookings=totals.total-linked;
    const sparse=Date.parse(to)-Date.parse(from)>366*86400000;
    if(!sparse) for(let day=from;day<=to;day=offsetDay(day,1))daily(day);
    return {period,sinceDay,webAvailable:to>=sinceDay,totals,summary,
      sources:[...sources.values()].sort((a,b)=>b.visits-a.visits || b.bookings-a.bookings || a.source.localeCompare(b.source)),
      days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),sparse};
  } finally {db.exec("RELEASE report_read");}
}
