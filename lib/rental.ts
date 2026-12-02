export const jobs = [
  {
    id: "trench",
    name: "Траншеї",
    short: "Траншея",
    description: "Під воду, кабель, каналізацію та стрічковий фундамент.",
  },
  {
    id: "pit",
    name: "Котловани та ями",
    short: "Котлован або яма",
    description: "Під септик, басейн, льох чи фундамент будинку.",
  },
  {
    id: "level",
    name: "Планування ділянки",
    short: "Планування ділянки",
    description: "Вирівнювання рельєфу, зняття ґрунту та розподіл щебеню.",
  },
  {
    id: "demolish",
    name: "Демонтаж",
    short: "Демонтаж",
    description: "Розбирання бетону, старих фундаментів і корчування пнів.",
  },
  {
    id: "other",
    name: "Інше завдання",
    short: "Інше завдання",
    description: "Опишіть ділянку та додайте фото для диспетчера.",
  },
] as const;
export type Job = (typeof jobs)[number]["id"];
export type Shift = "half" | "full" | "multi";
export const fleet = {
  mini: {
    name: "Міні-екскаватор",
    weight: "3 т",
    half: 5000,
    full: 8000,
    image: "mini",
    detail:
      "Для невеликих ділянок і вузьких заїздів. Гумові гусениці та компактна база допомагають працювати біля будинку.",
  },
  backhoe: {
    name: "Екскаватор-навантажувач",
    weight: "8 т",
    half: 6500,
    full: 10000,
    image: "backhoe",
    detail:
      "Для глибоких котлованів, демонтажу й переміщення ґрунту. Поєднує копання та навантаження на одному майданчику.",
  },
} as const;
export const tariff = {
  dispatch: 1500,
  perKm: 25,
  hammerRate: 0.3,
  augerPerShift: 800,
  // Demonstration dispatch point until the operator supplies the depot address.
  base: { lat: 49.56667, lon: 25.6 },
};
export const initialPlan = {
  job: "trench" as Job,
  depth: 1.5,
  gate: 2.5,
  hammer: false,
  auger: false,
  shift: "full" as Shift,
  days: 2,
};
export type Plan = typeof initialPlan;
export const money = (n: number) =>
  new Intl.NumberFormat("uk-UA").format(n) + " грн";
export function machineFor(p: Plan) {
  const digs = p.job === "trench" || p.job === "pit";
  const deep = digs && p.depth > 2;
  const heavy = deep || p.job === "demolish";
  const machine = heavy && p.gate >= 2.5 ? "backhoe" : "mini";
  let note = "";
  if (deep && p.gate < 2.5)
    note =
      "За такої ширини заїзду велика машина не пройде. Диспетчер перевірить, чи можна досягти потрібної глибини.";
  if (p.gate < 1.6)
    note =
      "Дуже вузький заїзд. Диспетчер перевірить габарити міні-екскаватора або запропонує інший під’їзд.";
  return {
    machine,
    note,
    bucket:
      p.job === "trench"
        ? "Траншейний ківш 40 см"
        : p.job === "level"
          ? "Планувальний ківш 120 см"
          : "Універсальний ківш",
  } as const;
}
export type ShiftRates = { half: number; full: number };
export type SharedRates = { dispatch: number; perKm: number; hammerRate: number; augerPerShift: number };
export type UnitSpec = {
  name: string; model: string; kind: "mini" | "backhoe"; detail: string;
  weight: number; gate: number; depth: number; jobs: Job[]; hammer: boolean; auger: boolean;
};
export type PublicUnit = UnitSpec & ShiftRates & { id: string; image: string; revision: number };
export type Catalog = { version: number; shared: SharedRates; units: PublicUnit[] };
export function compatible(unit: UnitSpec, p: Plan) {
  return unit.jobs.includes(p.job) && unit.gate <= p.gate &&
    (!(p.job === "pit" || p.job === "trench") || unit.depth >= p.depth) &&
    (!p.hammer || unit.hammer) && (!p.auger || unit.auger);
}
export function estimate(p: Plan, delivery: number, model: ShiftRates = fleet[machineFor(p).machine], rates: SharedRates = tariff) {
  const shifts = p.shift === "multi" ? p.days : 1;
  const hours = (p.shift === "half" ? 4 : 8) * shifts;
  const rental = (p.shift === "half" ? model.half : model.full) * shifts;
  const hammer = p.hammer ? Math.round(rental * rates.hammerRate) : 0;
  const auger = p.auger ? rates.augerPerShift * (hours / 8) : 0;
  return {
    hours,
    rental,
    hammer,
    auger,
    delivery,
    total: rental + hammer + auger + delivery,
  };
}
export function deliveryFee(city: boolean, km: number, rates: SharedRates = tariff) {
  return rates.dispatch + (city ? 0 : Math.round(km * 2 * rates.perKm));
}
export function kyivNow() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (name: string) => parts.find((p) => p.type === name)?.value;
  return {
    date: get("year") + "-" + get("month") + "-" + get("day"),
    time: get("hour") + ":" + get("minute"),
  };
}
export function validSlot(date: string, time: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return false;
  const instant = new Date(date + "T12:00:00Z");
  if (!Number.isFinite(+instant) || instant.toISOString().slice(0, 10) !== date)
    return false;
  const now = kyivNow();
  return date > now.date || (date === now.date && time > now.time);
}
export type Place = {
  label: string;
  locality: string;
  lat: number;
  lon: number;
  city: boolean;
  street: boolean;
  token: string;
};
export type Delivery = {
  km: number;
  fee: number;
  mode: "road" | "approx";
  token: string;
  place: Place;
};
export type Cost = ReturnType<typeof estimate>;
export type Booking = {
  unit?: PublicUnit & { code?: string };
  pricingVersion?: number;
  bucket?: string;
  plan: Plan;
  description: string;
  address: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  contact: string;
  place: Place;
  delivery: Delivery;
  cost: Cost;
};
