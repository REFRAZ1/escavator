import { database } from "./db.ts";
import { analyticsSteps, campaignLabel, externalHost, directSource, idleLimit, kyivDay, type AnalyticsStep } from "./analytics-common.ts";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const metricColumns = ["visits","active_ms","opened","conditions","address","schedule","estimate","work_conv","demo_conv","any_conv"] as const;
type Packet = { id:string; seq:number; activeMs:number; steps:AnalyticsStep[]; source?:string; medium?:string; campaign?:string; host?:string };
export function isPacket(input: unknown): input is Packet {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const p = input as Packet;
  return Object.keys(p).every(k=>["id","seq","activeMs","steps","source","medium","campaign","host"].includes(k)) &&
    typeof p.id==="string" && uuid.test(p.id) && Number.isSafeInteger(p.seq) && p.seq>0 &&
    Number.isSafeInteger(p.activeMs) && p.activeMs>=0 &&
    Array.isArray(p.steps) && p.steps.length<=analyticsSteps.length && p.steps.every(s=>analyticsSteps.includes(s)) &&
    [p.source,p.medium,p.campaign,p.host].every(v=>v===undefined || (typeof v==="string" && v.length<=512));
}
export function collectPacket(packet: Packet, ownHost:string, now=Date.now()) {
  const db=database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const quota=db.prepare(`INSERT INTO web_rate_window VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET
      since=CASE WHEN since<=? THEN excluded.since ELSE since END,
      packets=CASE WHEN since<=? THEN 1 ELSE packets+1 END WHERE since<=? OR packets<1800`)
      .run(now,now-60000,now-60000,now-60000);
    let status=204;
    if (!quota.changes) status=429;
    else {
      db.prepare(`INSERT OR IGNORE INTO web_sessions
        (id,started,last_seen,day,source,medium,campaign,budget_since) VALUES(?,?,?,?,?,?,?,?)`).run(
        packet.id,now,now,kyivDay(now),campaignLabel(packet.source)||externalHost(packet.host,ownHost)||directSource,
        campaignLabel(packet.medium),campaignLabel(packet.campaign),now);
      const session=db.prepare("SELECT * FROM web_sessions WHERE id=?").get(packet.id)!;
      if (packet.seq<=Number(session.seq)) status=204;
      else if (now-Number(session.last_seen)>=idleLimit) status=410;
      else if (now-Number(session.budget_since)<60000 && Number(session.packets)>=36) status=429;
      else {
        const credited=Math.min(Math.max(0,packet.activeMs-Number(session.reported_ms)),Math.max(0,now-Number(session.last_seen)));
        const freshWindow=now-Number(session.budget_since)>=60000;
        db.prepare(`UPDATE web_sessions SET seq=?,last_seen=?,active_ms=active_ms+?,reported_ms=max(reported_ms,?),
            budget_since=?,packets=? WHERE id=?`).run(packet.seq,now,credited,packet.activeMs,
            freshWindow?now:session.budget_since,freshWindow?1:Number(session.packets)+1,packet.id);
        const mark=db.prepare("INSERT OR IGNORE INTO web_steps(session,step,at) VALUES(?,?,?)");
        for (const step of packet.steps) mark.run(packet.id,step,now);
      }
    }
    db.exec("COMMIT");
    return status;
  } catch(error) { db.exec("ROLLBACK"); throw error; }
}
// Runs inside the successful booking transaction. Optional measurement must never reject the order.
export function linkBooking(booking:string, session:unknown, now=Date.now()) {
  if (typeof session!=="string" || !uuid.test(session)) return;
  try {
    database().prepare(`INSERT OR IGNORE INTO web_booking_links(booking,session)
      SELECT ?, id FROM web_sessions WHERE id=? AND last_seen>?`).run(booking,session,now-idleLimit);
  } catch { /* Booking storage remains independent of measurement. */ }
}
export function compactAnalytics(now=Date.now()) {
  const db=database(), cutoff=now-90*86400000;
  if (!db.prepare("SELECT 1 FROM web_sessions WHERE last_seen<? LIMIT 1").get(cutoff)) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    const keys="day,source,medium,campaign";
    db.prepare(`INSERT INTO web_daily SELECT ${keys},${metricColumns.map(k=>"sum("+k+")").join(",")}
      FROM web_visit_metrics WHERE last_seen<? GROUP BY ${keys}
      ON CONFLICT(${keys}) DO UPDATE SET ${metricColumns.map(k=>k+"="+k+"+excluded."+k).join(",")}`).run(cutoff);
    db.prepare(`INSERT INTO web_booking_daily
      SELECT kyiv_day(b.created_at) AS booking_day,s.source,s.medium,s.campaign,b.notice='demo' AS demo,count(*)
      FROM web_booking_links l JOIN web_sessions s ON s.id=l.session JOIN bookings b ON b.id=l.booking
      WHERE s.last_seen<? GROUP BY booking_day,s.source,s.medium,s.campaign,demo
      ON CONFLICT(day,source,medium,campaign,demo) DO UPDATE SET n=n+excluded.n`).run(cutoff);
    db.prepare("DELETE FROM web_sessions WHERE last_seen<?").run(cutoff);
    db.exec("COMMIT");
  } catch(error) {db.exec("ROLLBACK");throw error;}
}
