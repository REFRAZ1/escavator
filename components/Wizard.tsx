"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  X,
  Check,
  Calculator,
  ChevronLeft,
  Camera,
  Info,
  Clock3,
  Shovel,
  SquareDashed,
  Layers3,
  Hammer,
  Ellipsis,
  LoaderCircle,
  CheckCircle2,
  Trash2,
  HardHat,
} from "lucide-react";
import {
  jobs,
  compatible, type Catalog,
  money,
  initialPlan,
  machineFor,
  estimate,
  kyivNow,
  validSlot,
  type Plan,
  type Job,
  type Delivery,
} from "@/lib/rental";
import { bookingSession, viewedCalculatorStep } from "@/lib/analytics-client";
import Location from "./Location";
const icons = [Shovel, SquareDashed, Layers3, Hammer, Ellipsis];
const steps = ["Завдання", "Техніка", "Адреса", "Час", "Кошторис"];
const titles = [
  "Що потрібно зробити?",
  "Які умови на ділянці?",
  "Куди подати техніку?",
  "Коли потрібна техніка?",
  "Кошторис і контакти",
];
const helps = [
  "Оберіть один вид земляних робіт.",
  "За параметрами підберемо машину та ківш.",
  "Виберіть адресу з підказок і вкажіть точний заїзд.",
  "Укажіть бажаний початок і тривалість робіт.",
  "Перевірте розрахунок і залиште контакт для підтвердження.",
];
function localTomorrow() {
  const d = new Date(kyivNow().date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function phoneMask(digits: string) {
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(" ");
}
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bill-line">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}
function focusDescription(field: HTMLTextAreaElement | null) {
  if (!field) return;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center", behavior: "instant" });
}
function Photos({
  files,
  onChange,
  onError,
}: {
  files: File[];
  onChange: (f: File[]) => void;
  onError: (e: string) => void;
}) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const v = files.map((f) => URL.createObjectURL(f));
    setUrls(v);
    return () => v.forEach(URL.revokeObjectURL);
  }, [files]);
  return (
    <div className="upload">
      <label>
        <Camera size={19} />
        <span>
          <b>Додати фото ділянки</b>
          <small>До 3 фото JPG, PNG або WebP · до 4 МБ кожне</small>
        </span>
        <input
          aria-label="Додати фото ділянки"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const all = Array.from(e.target.files || []);
            e.target.value = "";
            if (files.length + all.length > 3)
              return onError("Можна додати щонайбільше три фото.");
            if (
              all.some(
                (f) =>
                  f.size > 4194304 ||
                  !["image/jpeg", "image/png", "image/webp"].includes(f.type),
              )
            )
              return onError("Виберіть JPG, PNG або WebP до 4 МБ.");
            onError("");
            onChange([...files, ...all]);
          }}
        />
      </label>
      <div className="thumbs">
        {files.map((f, i) => (
          <div key={f.name + i}>
            {urls[i] && <img alt={"Фото ділянки " + (i + 1)} src={urls[i]} />}
            <button
              type="button"
              aria-label={"Видалити фото " + (i + 1)}
              onClick={() => onChange(files.filter((_, n) => n !== i))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export default function Wizard({
  initialJob, initialCatalog, initialUnit,
  onClose,
}: {
  initialJob?: Job;
  initialCatalog: Catalog; initialUnit?: string;
  onClose: () => void;
}) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [unitId, setUnitId] = useState(initialUnit ?? "");
  const tariff = catalog.shared;
  const [step, setStep] = useState(
      initialJob && initialJob !== "other" ? 1 : 0,
    ),
    [plan, setPlan] = useState<Plan>({
      ...initialPlan,
      job: initialJob || "trench",
      hammer: initialJob === "demolish",
    });
  const [chosen, setChosen] = useState(!!initialJob),
    [description, setDescription] = useState(""),
    [photos, setPhotos] = useState<File[]>([]);
  const [delivery, setDelivery] = useState<Delivery | null>(null),
    [address, setAddress] = useState(""),
    [date, setDate] = useState(localTomorrow),
    [time, setTime] = useState("09:00");
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [contact, setContact] = useState("Дзвінок");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState<{ id: string; mode: string; total?: number } | null>(null);
  const [requestKey] = useState(() => crypto.randomUUID());
  const dialog = useRef<HTMLDialogElement>(null),
    body = useRef<HTMLDivElement>(null),
    title = useRef<HTMLHeadingElement>(null),
    descriptionField = useRef<HTMLTextAreaElement>(null),
    sending = useRef(false);
  const showDescription = step === 0 && chosen && plan.job === "other";
  useEffect(() => {
    viewedCalculatorStep(done ? null : step);
    return () => viewedCalculatorStep(null);
  }, [step, done]);
  const reduced = useReducedMotion();
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = was;
      d.close();
    };
  }, []);
  useEffect(() => {
    if (descriptionField.current) return;
    body.current?.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, [step, done]);
  useEffect(() => {
    if (showDescription) focusDescription(descriptionField.current);
  }, [showDescription]);
  const update = <K extends keyof Plan>(key: K, value: Plan[K]) =>
    setPlan((p) => ({ ...p, [key]: value }));
  const go = (s: number) => {
    setError("");
    setStep(s);
  };
  const options = catalog.units.filter(u=>compatible(u,plan));
  const model = options.find(u=>u.id===unitId) ?? (!unitId ? options[0] : undefined);
  const m = {bucket: machineFor(plan).bucket, note: ""};
  const bill = estimate(plan, delivery?.fee || 0, model ?? {half:0,full:0},tariff);
  const digs = plan.job === "trench" || plan.job === "pit";
  async function next() {
    if (sending.current) return;
    let problem = "";
    if (step === 0 && !chosen) problem = "Оберіть вид робіт.";
    else if (
      step === 0 &&
      plan.job === "other" &&
      description.trim().length < 10
    )
      problem = "Опишіть завдання щонайменше десятьма символами.";
    else if (
      step === 1 &&
      (!(plan.gate >= 0.5 && plan.gate <= 20) ||
        (digs && !(plan.depth >= 0.2 && plan.depth <= 5)))
    )
      problem = "Укажіть ширину від 0,5 до 20 м та глибину від 0,2 до 5 м.";
    else if (step === 1 && !model) problem = "Виберіть сумісну машину або змініть параметри.";
    else if (step === 2 && (!delivery || address.trim().length < 2))
      problem =
        "Виберіть місце з підказок, дочекайтеся розрахунку й укажіть вулицю або орієнтир.";
    else if (
      step === 3 &&
      (!validSlot(date, time) ||
        (plan.shift === "multi" &&
          (!Number.isInteger(plan.days) || plan.days < 2 || plan.days > 30)))
    )
      problem =
        "Виберіть майбутню дату й час. Для кількох днів доступно від 2 до 30 змін.";
    else if (step === 4 && (name.trim().length < 2 || phone.length !== 9))
      problem = "Укажіть ім’я та 9 цифр телефону після +380.";
    if (problem) {
      setError(problem);
      return;
    }
    if (step < 4) {
      go(step + 1);
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const f = new FormData();
      f.set(
        "booking",
        JSON.stringify({
          plan,
          description,
          address,
          date,
          time,
          name,
          phone: "+380" + phone,
          contact,
          version:catalog.version, unitId:model?.id, unitRevision:model?.revision,
          analyticsSession: bookingSession(),
          deliveryToken: delivery?.token,
        }),
      );
      if (plan.job === "other") photos.forEach((p) => f.append("photo", p));
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": requestKey },
        body: f,
      });
      const result = await res.json();
      if (res.status === 409 && result.catalog) {
        setCatalog(result.catalog); setDelivery(result.delivery);
        if (result.reason === "unit") { setUnitId(model?.id ?? ""); setStep(1); }
        setError(result.error); return;
      }
      if (!res.ok) throw Error(result.error || "Не вдалося зберегти заявку.");
      setDone(result);
    } catch (e) {
      setError(
        e instanceof Error && e.message !== "Failed to fetch"
          ? e.message
          : "Зв’язок перервався. Ваші дані на екрані — спробуйте надіслати ще раз.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="wizard"
      aria-labelledby="wizard-title"
      onCancel={(e) => e.preventDefault()}
    >
      <div className="wiz-head">
        <span>
          <Calculator size={18} /> Калькулятор оренди
        </span>
        <button
          type="button"
          disabled={busy}
          className="icon-btn"
          aria-label="Закрити калькулятор"
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </div>
      {done ? (
        <div className="success">
          <CheckCircle2 size={52} />
          <h2 id="wizard-title" tabIndex={-1} ref={title}>
            Заявку збережено
          </h2>
          <p>
            Номер заявки <strong>{done.id}</strong>
          </p>
          <div className="success-total">
            Орієнтовна вартість <b>{money(done.total ?? bill.total)}</b>
          </div>
          <p>
            {done.mode === "demo"
              ? "Демонстраційний режим. Заявка збережена локально. Сповіщення диспетчеру вимкнені."
              : "Диспетчер отримає ваші параметри й зв’яжеться з вами, щоб підтвердити виїзд."}
          </p>
        </div>
      ) : (
        <>
          <ol className="progress-steps">
            {steps.map((s, i) => (
              <li
                key={s}
                className={i <= step ? "passed" : ""}
                aria-current={i === step ? "step" : undefined}
              >
                <button
                  type="button"
                  disabled={i >= step || busy}
                  onClick={() => go(i)}
                >
                  {i < step ? <Check size={13} /> : <span>{i + 1}</span>} {s}
                </button>
              </li>
            ))}
          </ol>
          <div className="wiz-body" ref={body}>
            <motion.div
              key={step}
              initial={reduced ? false : { opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="eyebrow">
                <i />
                Крок {step + 1} з 5
              </div>
              <h2 id="wizard-title" tabIndex={-1} ref={title}>
                {titles[step]}
              </h2>
              <p className="wiz-help">{helps[step]}</p>
              {step === 0 && (
                <>
                  <div className="job-options">
                    {jobs.map((j, i) => {
                      const Icon = icons[i];
                      const selected = chosen && plan.job === j.id;
                      return (
                        <button
                          key={j.id}
                          className={"job-option " + (selected ? "sel" : "")}
                          aria-pressed={selected}
                          onClick={() => {
                            if (selected && j.id === "other") focusDescription(descriptionField.current);
                            setChosen(true);
                            setPlan((p) => ({
                              ...p,
                              job: j.id,
                              depth:
                                p.depth >= 0.2 && p.depth <= 5
                                  ? p.depth
                                  : initialPlan.depth,
                              hammer: j.id === "demolish",
                            }));
                            setError("");
                          }}
                        >
                          <Icon size={23} />
                          <span>
                            <b>{j.short}</b>
                            <small>{j.description}</small>
                          </span>
                          <i>{selected && <Check size={12} />}</i>
                        </button>
                      );
                    })}
                  </div>
                  {showDescription && (
                    <motion.div
                      className="extra"
                      initial={reduced ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <label className="field">
                        Опишіть завдання
                        <textarea
                          ref={descriptionField}
                          maxLength={1200}
                          value={description}
                          placeholder="Наприклад, розчистити берег ставка. Біля заїзду ростуть дерева…"
                          onChange={(e) => setDescription(e.target.value)}
                        />
                      </label>
                      <Photos
                        files={photos}
                        onChange={setPhotos}
                        onError={setError}
                      />
                      <p className="notice">
                        <Info size={17} />
                        {catalog.units.length > 0 && "Від " + money(Math.min(...catalog.units.map(u=>u.half))) + " за мінімальну зміну."}
                        Остаточну ціну диспетчер узгодить після перегляду опису
                        та фото.
                      </p>
                    </motion.div>
                  )}
                </>
              )}
              {step === 1 && (
                <>
                  <div className="two-fields">
                    {digs && (
                      <label className="field">
                        Глибина копання, м
                        <input
                          type="number"
                          min=".2"
                          max="5"
                          step=".1"
                          inputMode="decimal"
                          value={plan.depth || ""}
                          onChange={(e) =>
                            update("depth", Number(e.target.value))
                          }
                        />
                      </label>
                    )}
                    <label className="field">
                      Ширина заїзду, м
                      <input
                        type="number"
                        min=".5"
                        max="20"
                        step=".1"
                        inputMode="decimal"
                        value={plan.gate || ""}
                        onChange={(e) => update("gate", Number(e.target.value))}
                      />
                    </label>
                  </div>
                  <label className="field">Машина для цих робіт
                    <select value={model?.id ?? ""} onChange={e=>setUnitId(e.target.value)}>
                      {!model && <option value="">Виберіть машину</option>}
                      {options.map(u=><option key={u.id} value={u.id}>{u.name} · {u.model} · {money(u.half)} / 4 год</option>)}
                    </select>
                  </label>
                  {model ? <div className="rec"><img src={model.image} alt="" /><div><b>{model.name} · {model.weight} т</b>
                    <span>{m.bucket} · {money(model.full)} / 8 год</span></div></div> :
                    <p className="notice">{options.length ? "Виберіть доступну машину." : "Немає сумісної техніки. Перевірте вид робіт, ширину заїзду, глибину та обладнання."}</p>}
                  {m.note && (
                    <p className="notice">
                      <Info size={17} />
                      {m.note}
                    </p>
                  )}
                  <fieldset>
                    <legend>Додаткове обладнання</legend>
                    {[
                      [
                        "hammer",
                        "Гідромолот",
                        "+" +
                          Math.round(tariff.hammerRate * 100) +
                          "% до оренди",
                      ],
                      [
                        "auger",
                        "Ямкобур",
                        "+" + money(tariff.augerPerShift) + " / 8 год",
                      ],
                    ].map(([key, label, cost]) => (
                      <label className="check-option" key={key}>
                        <input
                          type="checkbox"
                          checked={plan[key as "hammer" | "auger"]}
                          onChange={(e) =>
                            update(key as "hammer" | "auger", e.target.checked)
                          }
                        />
                        <span>{label}</span>
                        <small>{cost}</small>
                      </label>
                    ))}
                  </fieldset>
                </>
              )}
              {step === 2 && (
                <Location tariff={tariff}
                  value={delivery}
                  onChange={setDelivery}
                  address={address}
                  onAddress={setAddress}
                />
              )}
              {step === 3 && (
                <>
                  <div className="two-fields">
                    <label className="field">
                      Дата початку
                      <input
                        type="date"
                        min={kyivNow().date}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Бажаний час
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                      />
                    </label>
                  </div>
                  <fieldset>
                    <legend>Тривалість оренди</legend>
                    <div className="shift-grid">
                      {[
                        ["half", "4 години", "Пів зміни"],
                        ["full", "8 годин", "Повна зміна"],
                        ["multi", "Кілька днів", "Від 2 змін"],
                      ].map(([key, title, sub]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={plan.shift === key}
                          className={plan.shift === key ? "sel" : ""}
                          onClick={() => update("shift", key as Plan["shift"])}
                        >
                          <Clock3 size={18} />
                          <strong>{title}</strong>
                          <small>{sub}</small>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  {plan.shift === "multi" && (
                    <label className="field">
                      Кількість змін
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={plan.days || ""}
                        onChange={(e) => update("days", Number(e.target.value))}
                      />
                      <small>Можливу спецціну узгодить диспетчер.</small>
                    </label>
                  )}
                  <p className="notice">
                    <HardHat size={19} />
                    Послуги оператора та пальне вже включені у вартість.
                  </p>
                </>
              )}
              {step === 4 && delivery && (
                <>
                  <div className="receipt">
                    <div className="receipt-title">
                      <Calculator size={19} />
                      <b>Попередній кошторис</b>
                    </div>
                    <p>
                      {model?.name} · {m.bucket}
                      <br />
                      {jobs.find((j) => j.id === plan.job)?.name} ·{" "}
                      {date.split("-").reverse().join(".")} о {time}
                      <br />
                      {delivery.place.label}, {address}
                    </p>
                    <Line
                      label={"Оренда з оператором · " + bill.hours + " год"}
                    >
                      {money(bill.rental)}
                    </Line>
                    {plan.hammer && (
                      <Line label="Гідромолот">{money(bill.hammer)}</Line>
                    )}
                    {plan.auger && (
                      <Line label="Ямкобур">{money(bill.auger)}</Line>
                    )}
                    <Line
                      label={
                        "Подача · " +
                        (delivery.mode === "approx" ? "≈ " : "") +
                        delivery.km +
                        " км"
                      }
                    >
                      {money(bill.delivery)}
                    </Line>
                    <div className="bill-total">
                      <span>Разом орієнтовно</span>
                      <b>{money(bill.total)}</b>
                    </div>
                  </div>
                  {(m.note || plan.job === "other") && (
                    <p className="notice">
                      <Info size={17} />
                      {m.note ||
                        "Вартість нестандартних робіт підтвердить диспетчер."}
                    </p>
                  )}
                  <div className="two-fields">
                    <label className="field">
                      Ваше ім’я
                      <input
                        autoComplete="given-name"
                        maxLength={80}
                        value={name}
                        placeholder="Ім’я"
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Телефон
                      <div className="phone-input">
                        <span>+380</span>
                        <input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          aria-label="Телефон після +380"
                          placeholder="97 123 45 67"
                          value={phoneMask(phone)}
                          onChange={(e) => {
                            let n = e.target.value.replace(/\D/g, "");
                            if (n.length > 9) n = n.replace(/^(380|0)/, "");
                            setPhone(n.slice(0, 9));
                          }}
                        />
                      </div>
                    </label>
                  </div>
                  <fieldset>
                    <legend>Як із вами зв’язатися?</legend>
                    <div className="contact-opts">
                      {["Дзвінок", "Telegram", "Viber"].map((v) => (
                        <button
                          key={v}
                          aria-pressed={v === contact}
                          className={v === contact ? "sel" : ""}
                          onClick={() => setContact(v)}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
            </motion.div>
          </div>
          {error && (
            <div role="alert" className="wizard-error">
              <Info size={16} />
              {error}
            </div>
          )}
          <div className="wiz-foot">
            {step > 0 ? (
              <button
                type="button"
                className="back"
                disabled={busy}
                onClick={() => go(step - 1)}
              >
                <ChevronLeft size={16} />
                Назад
              </button>
            ) : (
              <span className="foot-note">Крок 1 з 5</span>
            )}
            <button
              className="btn orange"
              type="button"
              disabled={busy}
              onClick={next}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={16} />
                  Надсилаємо…
                </>
              ) : step === 4 ? (
                "Підтвердити замовлення"
              ) : step === 3 ? (
                "Переглянути кошторис"
              ) : (
                "Продовжити"
              )}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
