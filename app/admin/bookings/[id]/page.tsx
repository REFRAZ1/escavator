import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireOwner } from "@/lib/admin-http";
import { getBooking } from "@/lib/admin-bookings";
import { missing, notices, receivedAt, statuses } from "@/lib/booking-status";
import { fleet, jobs, machineFor, money } from "@/lib/rental";
import DecisionButtons from "./DecisionButtons";

function Fact({ label, children }: { label: string; children?: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children || missing}</dd></div>;
}
const amount = (n?: number) => typeof n === "number" ? money(n) : missing;
const unit = (n: number | undefined, label: string) => typeof n === "number" ? n + " " + label : missing;

export default async function BookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  await requireOwner();
  const { id } = await params;
  const row = getBooking(id);
  if (!row) notFound();
  const b = row.payload, p = b.plan, c = b.cost;
  const job = jobs.find(job => job.id === p?.job);
  const machine = p && job && typeof p.gate === "number" && typeof p.depth === "number" ? machineFor(p) : null;
  const gear = p && typeof p.hammer === "boolean" && typeof p.auger === "boolean"
    ? [p.hammer && "Гідромолот", p.auger && "Ямкобур"].filter(Boolean).join(", ") || "Без додаткового обладнання" : missing;
  const map = b.place && Number.isFinite(b.place.lat) && Number.isFinite(b.place.lon)
    ? "https://www.google.com/maps/search/?api=1&query=" + b.place.lat + "," + b.place.lon : null;
  const phone = b.phone?.replace(/[^\d+]/g, "");
  return <article className="admin-card booking-detail">
    <Link className="text-link" href="/admin/bookings">← До заявок</Link>
    <div className="admin-title"><h1>{id}</h1><span className={"booking-status status-" + row.status}>{statuses[row.status]}</span></div>
    <p>Надійшла {receivedAt(row.created)} · Київський час</p>
    <div className="booking-sections">
      <section><h2>Клієнт і ділянка</h2><dl className="booking-facts">
        <Fact label="Ім’я">{b.name}</Fact>
        <Fact label="Телефон">{phone && <a className="text-link" href={"tel:" + phone}>{b.phone}</a>}</Fact>
        <Fact label="Спосіб зв’язку">{b.contact}</Fact>
        <Fact label="Місце">{b.place?.label}</Fact><Fact label="Адреса й орієнтир">{b.address}</Fact>
        <Fact label="Точка на мапі">{map && <a className="text-link" href={map} target="_blank" rel="noreferrer">Відкрити мапу ↗</a>}</Fact>
      </dl></section>
      <section><h2>Роботи й техніка</h2><dl className="booking-facts">
        <Fact label="Бажаний початок">{[b.date, b.time].filter(Boolean).join(" · ")}</Fact>
        <Fact label="Вид робіт">{job?.name}</Fact><Fact label="Опис">{b.description}</Fact>
        <Fact label="Тип техніки">{b.unit ? b.unit.name + " · " + b.unit.model : machine && fleet[machine.machine].name}</Fact>
        {b.unit && <Fact label="Позначення машини">{b.unit.code ?? b.unit.id}</Fact>}
        <Fact label="Ківш">{b.bucket ?? machine?.bucket}</Fact><Fact label="Навісне обладнання">{gear}</Fact>
        <Fact label="Ширина заїзду">{unit(p?.gate, "м")}</Fact>
        {(!job || job.id === "trench" || job.id === "pit") && <Fact label="Глибина копання">{unit(p?.depth, "м")}</Fact>}
        {!b.unit && machine?.note && <Fact label="Примітка">{machine.note}</Fact>}
      </dl></section>
      <section><h2>Кошторис заявки</h2><dl className="booking-facts">
        <Fact label="Тривалість робіт">{unit(c?.hours, "год")}</Fact>
        <Fact label="Оренда з оператором і пальним">{amount(c?.rental)}</Fact>
        <Fact label="Гідромолот">{amount(c?.hammer)}</Fact><Fact label="Ямкобур">{amount(c?.auger)}</Fact>
        <Fact label={b.delivery?.mode === "approx" ? "Орієнтовна відстань" : "Відстань від бази"}>{unit(b.delivery?.km, "км")}</Fact>
        <Fact label="Подача техніки">{amount(c?.delivery)}</Fact><Fact label="Разом"><strong>{amount(c?.total)}</strong></Fact>
      </dl></section>
      <section><h2>Опрацювання</h2><dl className="booking-facts">
        <Fact label="Сповіщення в Telegram">{notices[row.notice]}</Fact>
        {row.status !== "new" && <><Fact label="Час рішення">{typeof row.decided === "string" && receivedAt(row.decided)}</Fact>
          <Fact label="Канал рішення">{row.channel === "web" ? "Кабінет власника" : row.channel === "telegram" ? "Telegram" : missing}</Fact></>}
      </dl><DecisionButtons id={id} status={row.status} /></section>
    </div>
    <section className="booking-photos"><h2>Фото ділянки</h2>
      {row.photos.length ? <ul>{row.photos.map((seq,index) => {
        const href = "/api/admin/bookings/" + encodeURIComponent(id) + "/photos/" + seq;
        return <li key={seq}><a href={href} target="_blank" rel="noreferrer"><img src={href} alt={"Фото ділянки " + (index+1)} loading="lazy" /></a></li>;
      })}</ul> : <p>Фото не додано.</p>}
    </section>
  </article>;
}
