"use client";
import { useState, useEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import {
  Calculator,
  MapPin,
  Clock3,
  Fuel,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Plus,
  Minus,
  Layers3,
  HardHat,
  SlidersHorizontal,
  ClipboardList,
  Ruler,
  MessageCircle,
} from "lucide-react";
import { jobs, money, type Catalog, type SharedRates, type Job } from "@/lib/rental";
import { ArtDefs, WorkArt, Topography } from "./Artwork";
import AnalyticsChoice from "./AnalyticsChoice";
import Wizard from "./Wizard";
const questions = (tariff: SharedRates) => [
  [
    "Що входить у вартість оренди?",
    "Робота машини, послуги оператора та пальне. У кошторисі окремо побачите подачу на об’єкт і вартість додаткового обладнання.",
  ],
  [
    "Як рахується подача за місто?",
    `Міська подача коштує ${money(tariff.dispatch)}. За межами Тернополя до неї додається ${money(tariff.perKm)} за кілометр в обидва боки від розрахункової точки в Тернополі. Введіть адресу в калькуляторі, щоб побачити суму.`,
  ],
  [
    "Що робити, якщо на ділянці вузький заїзд?",
    "Виміряйте найвужче місце проїзду та вкажіть ширину у формі. Калькулятор покаже машини, які проходять за вказаною шириною. Якщо є сумніви, оберіть «Інше завдання» й додайте фото.",
  ],
  [
    "Коли замовлення буде підтверджено?",
    "Після отримання заявки диспетчер перевірить доступність техніки, уточнить умови на ділянці та зв’яжеться з вами обраним способом.",
  ],
];
function Brand() {
  return (
    <a className="brand" href="#top" aria-label="ҐРУНТ — на початок">
      <img src="/brand.svg" alt="" width="38" height="38" />
      <strong>
        ҐРУНТ<span>.</span>
      </strong>
    </a>
  );
}
export default function Home({catalog}: {catalog: Catalog}) {
  const faqs = questions(catalog.shared);
  const slides = [{ image:"/images/hero.webp", name:"Земляні роботи", alt:"Екскаватор на ділянці" },
    ...catalog.units.map(u=>({image:u.image,name:u.name,alt:u.name}))];
  const [unitId, setUnitId] = useState<string>();
  const [menu, setMenu] = useState(false),
    [slide, setSlide] = useState(0),
    [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<Job | undefined>(),
    [faq, setFaq] = useState<number | null>(0);
  const currentSlide = slide % slides.length;
  const opener = useRef<HTMLElement | null>(null);
  const reduce = useReducedMotion();
  const start = (job?: Job, id?: string) => {
    setUnitId(id);
    opener.current = document.activeElement as HTMLElement;
    setMenu(false);
    setSelection(job);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  };
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [menu]);
  const shift = (dir: number) =>
    setSlide((n) => (n + dir + slides.length) % slides.length);
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#services">
        Перейти до послуг
      </a>
      <div id="top" />
      <ArtDefs />
      <header className="header">
        <div className="wrap navrow">
          <Brand />
          <nav
            className={menu ? "navlinks shown" : "navlinks"}
            id="primary-nav"
            aria-label="Головна навігація"
          >
            {[
              ["#services", "Послуги"],
              ["#fleet", "Техніка"],
              ["#process", "Як це працює"],
              ["#faq", "Питання"],
            ].map(([link, label]) => (
              <a href={link} key={link} onClick={() => setMenu(false)}>
                {label}
              </a>
            ))}
          </nav>
          <div className="nav-actions">
            <button className="btn nav-cta" onClick={() => start()}>
              <Calculator size={17} /> <span>Калькулятор</span>
            </button>
            <button
              className="hamburger"
              aria-label={menu ? "Закрити меню" : "Відкрити меню"}
              aria-controls="primary-nav"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero" aria-labelledby="headline">
          <div className="hero-photo">
            <AnimatePresence initial={false}>
              <motion.img
                key={slide}
                className={"photo-" + currentSlide}
                src={slides[currentSlide].image}
                alt={slides[currentSlide].alt}
                fetchPriority="high"
                initial={{ opacity: 0, "--photo-scale": reduce ? 1 : 1.035 }}
                animate={{ opacity: 1, "--photo-scale": 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduce ? 0 : 0.5 }}
              />
            </AnimatePresence>
          </div>
          <div className="hero-shade" />
          <Topography />
          <div className="wrap hero-inner">
            <motion.div
              className="hero-copy"
              initial={reduce ? false : { y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.48, ease: "easeOut" }}
            >
              <div className="hero-place">
                <MapPin size={15} />
                <span>Тернопіль та область</span>
              </div>
              <h1 id="headline">
                Оренда
                <br />
                екскаватора<span>.</span>
              </h1>
              <p>
                Земляні роботи з оператором і пальним. Підберіть техніку для
                своєї ділянки та одразу дізнайтеся вартість.
              </p>
              <div className="hero-actions">
                <button className="btn orange" onClick={() => start()}>
                  <Calculator size={19} />
                  Розрахувати вартість
                </button>
                <a href="#fleet" className="ghost-link">
                  Наша техніка
                </a>
              </div>
            </motion.div>
            <div className="hero-control">
              <div className="slide-caption" aria-live="polite">
                <ScanLine size={16} />
                <span>{slides[currentSlide].name}</span>
              </div>
              <div className="carousel-controls">
                <span className="counter">
                  <b>{String(currentSlide + 1).padStart(2,"0")}</b> / {String(slides.length).padStart(2,"0")}
                </span>
                <button aria-label="Попереднє фото" onClick={() => shift(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <button aria-label="Наступне фото" onClick={() => shift(1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>
        </section>
        <div className="facts">
          <div className="wrap facts-inner">
            {[
              [Clock3, "Від 4 годин", "Мінімальна оренда"],
              [HardHat, "Оператор і пальне", "Включено у вартість"],
              [MapPin, "Тернопіль та область", "Подача на вашу ділянку"],
            ].map(([Icon, title, sub]) => {
              const I = Icon as typeof Fuel;
              return (
                <div className="fact" key={String(title)}>
                  <div className="fact-icon">
                    <I size={25} />
                  </div>
                  <div>
                    <strong>{String(title)}</strong>
                    <span>{String(sub)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <section className="section services" id="services">
          <div className="wrap">
            <div className="section-intro">
              <div>
                <div className="eyebrow">
                  <i />
                  Наші послуги
                </div>
                <h2>Що потрібно зробити?</h2>
              </div>
              <p>
                Оберіть вид робіт, щоб перейти до підбору техніки та розрахунку.
              </p>
            </div>
            <div className="service-grid">
              {jobs.slice(0, 4).map((j) => (
                <motion.button
                  key={j.id}
                  className="service"
                  whileHover={{ y: reduce ? 0 : -4 }}
                  whileTap={{ scale: reduce ? 1 : 0.99 }}
                  onClick={() => start(j.id)}
                >
                  <div className="art-panel">
                    <WorkArt type={j.id} />
                  </div>
                  <div className="service-copy">
                    <h3>{j.name}</h3>
                    <p>{j.description}</p>
                    <span className="service-action">
                      Розрахувати <Calculator size={14} />
                    </span>
                  </div>
                </motion.button>
              ))}
            </div>
            <div className="other-bar">
              <span>
                <Layers3 size={21} />
                <b>Маєте нестандартне завдання?</b>
              </span>
              <button onClick={() => start("other")}>
                Описати завдання <Plus size={17} />
              </button>
            </div>
          </div>
        </section>
        <section className="section fleet" id="fleet">
          <div className="wrap">
            <div className="section-intro">
              <div>
                <div className="eyebrow">
                  <i />
                  Парк техніки
                </div>
                <h2>Техніка для вашої ділянки</h2>
              </div>
            </div>
            <div className="fleet-grid">
              {!catalog.units.length && <p>Зараз немає техніки в оренді.</p>}
              {catalog.units.map(m => (
                <article className="machine" key={m.id}>
                  <div className="machine-photo">
                    <img
                      src={m.image}
                      loading="lazy"
                      alt={m.name}
                    />
                    <span className="weight">
                      <Layers3 size={14} /> {m.weight} т
                    </span>
                  </div>
                  <div className="machine-copy">
                    <div className="machine-eyebrow">
                      {m.kind === "backhoe" ? "Колісна техніка" : "Гусенична техніка"}
                    </div>
                    <h3>{m.name}</h3>
                    <p>{m.detail}</p><small>{m.model} · Заїзд від {m.gate} м · Копання до {m.depth} м</small>
                    <div className="machine-bottom">
                      <span>
                        Від <b>{money(m.half)}</b> / 4 год
                      </span>
                      <button onClick={() => start(undefined,m.id)}>Підібрати техніку</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="section process" id="process">
          <div className="wrap">
            <div className="section-intro">
              <div>
                <div className="eyebrow">
                  <i />
                  Як це працює
                </div>
                <h2>Від задуму до робіт</h2>
              </div>
              <button className="btn orange" onClick={() => start()}>
                <Calculator size={18} />
                Відкрити калькулятор
              </button>
            </div>
            <div className="process-grid">
              {[
                [
                  SlidersHorizontal,
                  "Укажіть параметри",
                  "Виберіть завдання, глибину та ширину заїзду. Ми підберемо машину й ківш.",
                ],
                [
                  ClipboardList,
                  "Перегляньте кошторис",
                  "Додайте адресу, дату й тривалість. Побачите окремо оренду, обладнання та подачу.",
                ],
                [
                  MessageCircle,
                  "Узгодьте виїзд",
                  "Залиште контакт. Диспетчер уточнить деталі та підтвердить доступність машини.",
                ],
              ].map(([Icon, title, sub]) => {
                const I = Icon as typeof Ruler;
                return (
                  <div key={String(title)}>
                    <I size={26} />
                    <h3>{String(title)}</h3>
                    <p>{String(sub)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section className="section faq" id="faq">
          <div className="wrap faq-grid">
            <div>
              <div className="eyebrow">
                <i />
                Запитання й відповіді
              </div>
              <h2>
                Перед <br />
                замовленням
              </h2>
            </div>
            <div>
              {faqs.map(([q, a], i) => (
                <div className="faq-item" key={q}>
                  <h3>
                    <button
                      onClick={() => setFaq(faq === i ? null : i)}
                      aria-expanded={faq === i}
                      aria-controls={"faq-" + i}
                    >
                      {q}
                      {faq === i ? <Minus /> : <Plus />}
                    </button>
                  </h3>
                  <div id={"faq-" + i} hidden={faq !== i}>
                    <p>{a}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap footer-inner">
          <Brand />
          <span>Оренда спецтехніки · Тернопіль та область</span>
          <AnalyticsChoice />
          <a href="#top">На початок</a>
        </div>
      </footer>
      {open && <Wizard initialCatalog={catalog} initialUnit={unitId} initialJob={selection} onClose={close} />}
    </MotionConfig>
  );
}
