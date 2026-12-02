"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useBookingRefresh } from "./useBookingRefresh";
import type { BookingList, Filters } from "@/lib/admin-bookings";
import { statuses } from "@/lib/booking-status";

export default function BookingSearch({ initial, defaults }: { initial: BookingList; defaults: Filters }) {
  const [result, setResult] = useState(initial);
  const [applied, setApplied] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const retry = useRef({ filters: defaults, page: 1 });
  const refreshing = useRef(false);
  useBookingRefresh(() => {
    if (!busy && !refreshing.current) {
      refreshing.current = true;
      void load(applied, result.page, true).finally(() => { refreshing.current = false; });
    }
  });
  function field(key: keyof Filters, value: string) { setDraft(prev => ({ ...prev, [key]: value })); }
  async function load(filters: Filters, page: number, background = false) {
    const request = ++sequence.current;
    if (!background) {
      retry.current = { filters, page };
      setBusy(true);
      setError("");
    }
    try {
      const response = await fetch("/api/admin/bookings/search", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filters, page }) });
      if (response.status === 401) { location.assign("/admin/login"); return; }
      if (!response.ok) throw Error();
      const data = await response.json() as BookingList;
      if (request === sequence.current) { setResult(data); setApplied(filters); }
    } catch {
      if (!background && request === sequence.current) setError("Не вдалося завантажити список.");
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void load(draft, 1);
  }
  return <>
    <p>За весь час, включно з демозаявками</p>
    <dl className="admin-counts">{[["new", "Нові"], ["ok", "Підтверджені"], ["busy", "Техніка зайнята"]].map(([key,label]) =>
      <div key={key}><dt>{label}</dt><dd>{result.totals[key] ?? 0}</dd></div>)}</dl>
    <form className="booking-filters" onSubmit={submit}>
      <label className="booking-query">Пошук<input type="search" maxLength={120} placeholder="Номер заявки, ім’я або телефон"
        value={draft.q} onChange={e => field("q", e.target.value)} /></label>
      <label>Статус<select value={draft.status} onChange={e => field("status", e.target.value)}>
        <option value="">Усі статуси</option>{Object.entries(statuses).map(([key,label]) =>
          <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Режим<select value={draft.mode} onChange={e => field("mode", e.target.value)}>
        <option value="">Усі заявки</option><option value="work">Робочі</option><option value="demo">Демо</option></select></label>
      <label>Надійшла з<input type="date" value={draft.from} max={draft.to || undefined} onChange={e => field("from", e.target.value)} /></label>
      <label>Надійшла по<input type="date" value={draft.to} min={draft.from || undefined} onChange={e => field("to", e.target.value)} /></label>
      <div className="booking-controls"><button className="btn" disabled={busy}>Застосувати</button>
        <button className="admin-exit" type="button" onClick={() => { setDraft(defaults); void load(defaults, 1); }}>Скинути</button></div>
    </form>
    {error && <p role="alert" className="admin-error">{error} <button className="text-link" onClick={() =>
      void load(retry.current.filters, retry.current.page)}>Повторити</button></p>}
    <div aria-live="polite" className="booking-results">{busy ? "Завантаження…" : "Знайдено заявок: " + result.total}</div>
    <div className="booking-list" aria-busy={busy}>
      {result.rows.map(row => <Link className="booking-row" key={row.id} href={"/admin/bookings/" + encodeURIComponent(row.id)} prefetch={false}>
        <div className="booking-row-title"><strong>{row.id}</strong><small>{row.received}</small></div>
        <div><b>{row.job}</b><small>{row.place}</small></div>
        <div><small>Початок робіт</small>{row.start}</div>
        <div className="booking-row-amount"><b>{row.amount}</b><small>{row.demo ? "Демозаявка" : "Робоча заявка"}</small></div>
        <span className={"booking-status status-" + row.status}>{statuses[row.status]}</span>
      </Link>)}
      {!result.rows.length && <p className="booking-empty">{Object.values(applied).some(Boolean)
        ? "За цими фільтрами заявок немає. Змініть умови пошуку." : "Заявок поки немає. Тут з’явиться перша заявка із сайту."}</p>}
    </div>
    {result.pages > 1 && <nav className="booking-pager" aria-label="Сторінки заявок">
      <button className="admin-exit" disabled={busy || result.page === 1} onClick={() => void load(applied, result.page-1)}>Назад</button>
      <span>{result.page} з {result.pages}</span>
      <button className="admin-exit" disabled={busy || result.page === result.pages} onClick={() => void load(applied, result.page+1)}>Далі</button>
    </nav>}
  </>;
}
