"use client";
import { useState, useEffect, useRef } from "react";
import { Search, MapPin, LocateFixed, LoaderCircle, Map } from "lucide-react";
import { money, type SharedRates, type Delivery, type Place } from "@/lib/rental";
type Props = {
  tariff: SharedRates;
  value: Delivery | null;
  onChange: (v: Delivery | null) => void;
  address: string;
  onAddress: (v: string) => void;
};
export default function Location({
  tariff,
  value,
  onChange,
  address,
  onAddress,
}: Props) {
  const [query, setQuery] = useState(value?.place.label || ""),
    [options, setOptions] = useState<Place[]>([]),
    [searching, setSearching] = useState(false),
    [routing, setRouting] = useState(false),
    [error, setError] = useState("");
  const [active, setActive] = useState(!value);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!active) return;
    const c = new AbortController();
    setSearching(true);
    setOptions([]);
    const t = setTimeout(
      async () => {
        try {
          const r = await fetch("/api/places?q=" + encodeURIComponent(query), {
            signal: c.signal,
          });
          if (!r.ok) throw Error();
          const data = await r.json();
          if (!c.signal.aborted) {
            setOptions(data.places);
            setError("");
          }
        } catch {
          if (!c.signal.aborted)
            setError(
              "Не вдалося завантажити підказки. Перевірте підключення й повторіть пошук.",
            );
        } finally {
          if (!c.signal.aborted) setSearching(false);
        }
      },
      query.length >= 3 ? 360 : 0,
    );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [query, active]);
  async function choose(place: Place) {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setQuery(place.label);
    setActive(false);
    setError("");
    setRouting(true);
    onChange(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: place.token }),
        signal: c.signal,
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (!c.signal.aborted) onChange(data);
    } catch {
      if (!c.signal.aborted) {
        setActive(true);
        setError("Не вдалося розрахувати подачу. Виберіть адресу ще раз.");
      }
    } finally {
      if (!c.signal.aborted) setRouting(false);
    }
  }
  return (
    <>
      <label className="field">
        Населений пункт або адреса
        <div className="input-icon">
          <Search size={18} />
          <input
            value={query}
            maxLength={140}
            placeholder="Наприклад, Великі Гаї"
            autoComplete="off"
            onChange={(e) => {
              controller.current?.abort();
              setRouting(false);
              setQuery(e.target.value);
              onChange(null);
              setActive(true);
              setError("");
            }}
          />
        </div>
      </label>
      {active && (
        <div className="places" aria-label="Підказки адреси">
          {searching ? (
            <p role="status">
              <LoaderCircle className="spin" size={16} /> Пошук адреси…
            </p>
          ) : options.length ? (
            options.map((p) => (
              <button
                type="button"
                key={p.label + p.lat}
                onClick={() => choose(p)}
              >
                <MapPin size={15} />
                {p.label}
              </button>
            ))
          ) : (
            <p>
              Адресу не знайдено. Спробуйте назву населеного пункту українською.
            </p>
          )}
        </div>
      )}
      {routing && (
        <div className="notice" role="status">
          <LoaderCircle className="spin" size={16} /> Розраховуємо подачу…
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <label className="field">
        {value?.place.street
          ? "Будинок, корпус або орієнтир"
          : "Вулиця, будинок або орієнтир"}
        <input
          value={address}
          maxLength={240}
          onChange={(e) => onAddress(e.target.value)}
          placeholder="вул. Польова, 12, заїзд зліва"
          autoComplete="street-address"
        />
      </label>
      {value && (
        <div className="route-result">
          <div className="route-heading">
            <LocateFixed size={20} />
            <strong>Подача техніки</strong>
            <b>{money(value.fee)}</b>
          </div>
          <p>
            {value.place.city
              ? "Фіксований тариф у межах Тернополя."
              : money(tariff.dispatch) +
                " + " +
                value.km +
                " км × 2 боки × " +
                money(tariff.perKm) +
                "."}
          </p>
          <p>
            {value.mode === "road"
              ? "Автомаршрут"
              : "Орієнтовна відстань без дорожнього маршруту"}{" "}
            від бази — {value.km} км
            {value.place.street ? "." : " до центру населеного пункту."}{" "}
            Диспетчер уточнить під’їзд.
          </p>
          <a
            href={
              "https://www.openstreetmap.org/?mlat=" +
              value.place.lat +
              "&mlon=" +
              value.place.lon +
              "#map=15/" +
              value.place.lat +
              "/" +
              value.place.lon
            }
            target="_blank"
            rel="noreferrer"
          >
            <Map size={14} /> Переглянути точку на мапі
          </a>
        </div>
      )}
      <small className="attribution">
        Адреси й маршрути ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </small>
    </>
  );
}
