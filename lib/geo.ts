import { deliveryFee, tariff, type Delivery, type Place } from "./rental";
import { pricing } from "./fleet";
import type { SharedRates } from "./rental";
import { sign } from "./db";
export type Point = Omit<Place, "token">;
const towns: [string, number, number][] = [
  ["Тернопіль", 49.56667, 25.6],
  ["Великі Гаї", 49.51944, 25.64417],
  ["Велика Березовиця", 49.49639, 25.60861],
  ["Збараж", 49.66667, 25.77778],
  ["Теребовля", 49.3, 25.69028],
  ["Зборів", 49.667, 25.15],
  ["Підволочиськ", 49.53, 26.14083],
  ["Бережани", 49.44583, 24.93611],
  ["Бучач", 49.08333, 25.4],
  ["Чортків", 49.0075, 25.79056],
  ["Кременець", 50.10806, 25.7275],
];
const directory: Point[] = towns.map(([locality, lat, lon]) => ({
  locality,
  label: locality,
  lat,
  lon,
  city: locality === "Тернопіль",
  street: false,
}));
export const withToken = (p: Point): Place => ({
  ...p,
  token: sign("ternopil:place", p),
});
export function localPlaces(query: string) {
  return directory
    .filter((p) => p.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 5);
}
type Feature = {
  geometry: { coordinates: number[] };
  properties: {
    countrycode?: string;
    state?: string;
    county?: string;
    city?: string;
    district?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    type?: string;
  };
};
export async function addresses(query: string) {
  const local = localPlaces(query);
  if (query.length < 3) return local.map(withToken);
  try {
    const url = new URL(
      "/api/",
      process.env.PHOTON_BASE_URL || "https://photon.komoot.io",
    );
    url.search = new URLSearchParams({
      q: query,
      limit: "7",
      lat: String(tariff.base.lat),
      lon: String(tariff.base.lon),
      bbox: "24.60,48.45,26.55,50.35",
    }).toString();
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      headers: { "Accept-Language": "uk,en;q=0.4" },
      cache: "no-store",
    });
    if (!res.ok) throw Error();
    const { features } = (await res.json()) as { features: Feature[] };
    for (const f of features) {
      const p = f.properties,
        [lon, lat] = f.geometry.coordinates;
      if (p.countrycode?.toLowerCase() !== "ua" || !Number.isFinite(lat + lon))
        continue;
      if (!/^(тернопільська область|ternopil(?:ska)? (?:oblast|region)|тернопольская область)$/iu.test(p.state?.trim() || ""))
        continue;
      const locality = p.city || p.name || "";
      const city = /^(тернопіль|ternopil|тернополь)$/iu.test(
        (p.city || (p.type === "city" ? p.name : "") || "").trim(),
      );
      const street = !!p.street || p.type === "street" || p.type === "house";
      const name = [p.street || p.name, p.housenumber]
        .filter(Boolean)
        .join(" ");
      const label = Array.from(new Set([locality, name].filter(Boolean))).join(
        ", ",
      );
      if (
        !label ||
        local.some((i) => i.label.toLowerCase() === label.toLowerCase())
      )
        continue;
      local.push({ label, locality, city, street, lat, lon });
    }
  } catch {
    /* The local directory also works without a geocoding service. */
  }
  return local.slice(0, 8).map(withToken);
}
function geodesic(lat: number, lon: number) {
  const r = Math.PI / 180,
    a = tariff.base;
  const h =
    Math.sin(((lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(lat * r) *
      Math.sin(((lon - a.lon) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export type SignedDelivery = {
  version: number;
  point: Point;
  km: number;
  fee: number;
  mode: Delivery["mode"];
};
export async function routeTo(point: Point): Promise<Delivery> {
  const a = tariff.base;
  let km = Math.ceil(geodesic(point.lat, point.lon) * 1.25);
  let mode: Delivery["mode"] = "approx";
  try {
    const url = new URL(
      "/route/v1/driving/" +
        [a.lon, a.lat].join(",") +
        ";" +
        [point.lon, point.lat].join(","),
      process.env.OSRM_BASE_URL || "https://router.project-osrm.org",
    );
    url.searchParams.set("overview", "false");
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (res.ok) {
      const result = await res.json();
      if (
        result.code === "Ok" &&
        Number.isFinite(result.routes?.[0]?.distance)
      ) {
        km = Math.ceil(result.routes[0].distance / 1000);
        mode = "road";
      }
    }
  } catch {
    /* Show the explicitly labelled distance estimate when routing is offline. */
  }
  const { version, rates } = pricing();
  return quoteDelivery(point, km, mode, version, rates);
}
export function quoteDelivery(point: Point, km: number, mode: Delivery["mode"], version: number, rates: SharedRates): Delivery {
  const fee = deliveryFee(point.city, km, rates);
  return {
    km,
    fee,
    mode,
    place: withToken(point),
    token: sign("ternopil:delivery", { point, km, fee, mode, version }),
  };
}
