import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "../components/layout/SiteHeader";
import SiteFooter from "../components/layout/SiteFooter";
import ScrollChrome from "../components/layout/ScrollChrome";
import HeroCarousel from "../components/landing/HeroCarousel";
import Marquee from "../components/landing/Marquee";
import CountUp from "../components/landing/CountUp";
import NewsTimeline from "../components/landing/NewsTimeline";
import ContactForm from "../components/landing/ContactForm";
import { SOCIALS } from "../components/Icons";
import { usePageTitle } from "../hooks/usePageTitle";
import { useAuth } from "../hooks/useAuth";
import { isEshopAvailable } from "../utils/eshop";
import { EMAIL, EMAIL_HREF, MAPS_EMBED, MAPS_ROUTE, MAPS_SEARCH, PHONE, PHONE_HREF, SECTIONS } from "../constants/site";

const SERVICES = [
  {
    title: "Bezkontaktní mytí 24/7",
    text: (
      <>
        Moderní mycí technologie a kvalitní autokosmetika pro důkladné a zároveň šetrné mytí Vašeho vozu. K dispozici
        jsme Vám <strong>24 hodin denně, 7 dní v týdnu</strong>.
      </>
    ),
  },
  {
    title: "6 mycích programů",
    text: "Od čištění disků a aktivní pěny přes hlavní mytí až po voskování a finální oplach. Jednotlivé programy na sebe navazují tak, abyste dosáhli co nejlepšího výsledku.",
  },
  {
    title: "Pohodlné možnosti platby",
    text: (
      <>
        Za mytí můžete pohodlně zaplatit <strong>platební kartou nebo hotově</strong>. Pro pravidelné zákazníky nabízíme
        také předplacené karty.
      </>
    ),
  },
  {
    title: "Předplacené karty",
    text: "Praktické řešení pro pravidelné mytí nebo jako originální dárek. Karty nabízíme v několika hodnotách a můžete je opakovaně využívat při návštěvách našeho mycího centra.",
  },
  {
    title: "Program pro firmy",
    text: (
      <>
        Pro firmy a jejich vozové parky nabízíme{" "}
        <strong>mytí na fakturu, individuální karty, možnost nastavení limitů a pravidelné reporty čerpání</strong>.
      </>
    ),
  },
  {
    title: "Péče o interiér",
    text: "Po umytí karoserie můžete využít také naše vybavení pro úklid interiéru vozidla. Vše potřebné tak máte pohodlně na jednom místě.",
  },
  {
    title: "Zákaznické zázemí",
    text: "Myslíme také na Váš komfort. Součástí areálu je venkovní posezení, kde si můžete odpočinout nebo počkat s výhledem přímo na mycí centrum.",
  },
  {
    title: "Čistota a kvalita každý den",
    text: (
      <>
        Pravidelně kontrolujeme kvalitu mycích programů, používanou chemii, technologie i čistotu celého areálu. Chceme,
        abyste při každé návštěvě dostali{" "}
        <strong>stejně kvalitní výsledek a službu, na kterou se můžete spolehnout</strong>.
      </>
    ),
  },
];

const WHY = [
  ["Bezkontaktní mytí", "Minimalizuje riziko poškrábání laku a je šetrné k povrchu vozidla."],
  [
    "Programová flexibilita",
    "Kombinace různých mycích programů podle stupně znečištění vozu. Speciální program na mytí disků kol.",
  ],
  ["Rychlost a úspora času", "Efektivní proces mytí, který šetří čas ve srovnání s tradičními mycími linkami."],
  ["Finanční úspora", "Možnost umýt auto za nižší náklady."],
  ["Moderní platební možnosti", "Platební nebo předplacené karty pro pohodlné platby."],
  ["Hotovostní platby", "Mycí centrum je vybaveno měničkou peněz."],
];

type Dot = "disky" | "pena" | "hlavni";
const PROGRAMS: { title: string; dot: Dot; tag: string; text: string; hint: string }[] = [
  {
    title: "Mytí disků",
    dot: "disky",
    tag: "Žlutý program",
    text: "Začněte důkladným očištěním kol. Speciální přípravek pomáhá odstranit brzdový prach a další odolné nečistoty z disků.",
    hint: "Použijte pistoli na disky – žlutá hadice.",
  },
  {
    title: "Aktivní pěna",
    dot: "pena",
    tag: "Červený program",
    text: "Naneste aktivní pěnu rovnoměrně na celé vozidlo zdola nahoru a nechte ji přibližně 30 sekund působit. Aktivní pěna změkčí a uvolní nečistoty před hlavním mytím.",
    hint: "Použijte pistoli na pěnu – červená hadice.",
  },
  {
    title: "Hlavní mytí",
    dot: "hlavni",
    tag: "Modrý program",
    text: "Pomocí vysokého tlaku a horké vody s čisticím prostředkem důkladně umyjte celé vozidlo a odstraňte nečistoty uvolněné aktivní pěnou.",
    hint: "Použijte hlavní mycí pistoli – modrá hadice.",
  },
  {
    title: "Oplach vodou",
    dot: "hlavni",
    tag: "Modrý program",
    text: "Čistou vodou důkladně opláchněte z vozidla zbytky čisticích prostředků a nečistot.",
    hint: "Použijte hlavní mycí pistoli – modrá hadice.",
  },
  {
    title: "Voskování",
    dot: "hlavni",
    tag: "Modrý program",
    text: "Nanesením horkého vosku vytvoříte na povrchu ochrannou vrstvu, která pomáhá chránit lak před vnějšími vlivy a zároveň podporuje jeho lesk.",
    hint: "Použijte hlavní mycí pistoli – modrá hadice.",
  },
  {
    title: "Závěrečný oplach / leštění",
    dot: "hlavni",
    tag: "Modrý program",
    text: "Posledním krokem je oplach demineralizovanou vodou s přísadou pro lepší výsledek sušení. Díky tomu může vůz přirozeně uschnout bez nežádoucích skvrn a map po kapkách vody.",
    hint: "Použijte hlavní mycí pistoli – modrá hadice.",
  },
];

const BENEFITS = [
  ["Firemní mytí na fakturu", "veškerá čerpání jednoduše vyúčtujeme jednou souhrnnou fakturou."],
  ["Pravidelný přehled využití", "získáte report s informací, která karta byla použita, kdy, a v jaké hodnotě."],
  ["Individuální limity karet", "pro jednotlivé karty lze nastavit vlastní limit čerpání podle Vašich potřeb."],
  [
    "Karty pro jednotlivá vozidla",
    "jednotlivé karty lze evidovat například podle SPZ nebo konkrétního uživatele pro snadnou kontrolu nákladů.",
  ],
  ["Firemní benefit pro zaměstnance", "předplacené karty můžete využít také jako praktický zaměstnanecký benefit."],
  [
    "Dárek pro zákazníky a obchodní partnery",
    "předplacená karta F.X. CarWash může být originálním a praktickým firemním dárkem.",
  ],
  ["Karty s vlastním designem", "zajistíme potisk karet na míru Vaší společnosti, například s logem nebo firemní grafikou."],
];

const IMG = "/assets/images";

function SectionHead({ index, label, title, children }: { index: string; label: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="section-head reveal">
      <span className="section-index">{index}</span>
      <div>
        <p className="section-label">{label}</p>
        <h2 className="section-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function LandingPage() {
  usePageTitle("F.X. CarWash Horní Bříza — bezkontaktní automyčka nonstop 24/7", true);
  const [activeId, setActiveId] = useState<string>("uvod");
  const { user } = useAuth();
  const eshop = isEshopAvailable();

  /* scrollspy */
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const ids = new Set<string>(SECTIONS.map((s) => s.id));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActiveId(e.target.id);
        });
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    document.querySelectorAll("main section[id]").forEach((s) => {
      if (ids.has(s.id)) io.observe(s);
    });
    return () => io.disconnect();
  }, []);

  /* subtle 3D tilt on service cards (fine pointers only) */
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".service-card"));
    const offs = cards.map((card) => {
      const move = (e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) skewX(var(--skew)) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
      };
      const leave = () => {
        card.style.transform = "";
      };
      card.addEventListener("pointermove", move);
      card.addEventListener("pointerleave", leave);
      return () => {
        card.removeEventListener("pointermove", move);
        card.removeEventListener("pointerleave", leave);
      };
    });
    return () => offs.forEach((f) => f());
  }, []);

  const cardsCta = eshop ? (
    <div className="actions">
      <Link to={user ? "/objednat-kartu" : "/register"} className="btn btn-white">
        Objednat F.X. kartu <span aria-hidden="true">→</span>
      </Link>
      <Link to={user ? "/dobit-kartu" : "/login"} className="btn btn-ghost">
        {user ? "Dobít kredit" : "Přihlásit se"}
      </Link>
    </div>
  ) : (
    <a href={`${EMAIL_HREF}?subject=F.X.%20karta`} className="btn btn-white">
      Chci F.X. kartu <span aria-hidden="true">→</span>
    </a>
  );

  return (
    <>
      <a className="skip-link" href="#obsah">
        Přeskočit na obsah
      </a>
      <ScrollChrome />
      <SiteHeader variant="landing" activeId={activeId} />

      <main id="obsah">
        <HeroCarousel />
        <Marquee />

        {/* ============ O NÁS ============ */}
        <section className="section section-white" id="o-nas">
          <div className="container">
            <SectionHead index="01" label="O nás" title="Moderní mycí centrum" />
            <div className="about-grid">
              <div className="about-copy reveal">
                <p className="lead">
                  Společnost F.X. CarWash s.r.o. byla založena v roce 2025, samotná cesta k mycímu centru ale začala už v
                  roce 2023. Od začátku jsme měli jasnou představu: nabídnout zákazníkům vysokou kvalitu mytí, moderní
                  technologie, příjemné prostředí, a především spolehlivou službu, dostupnou kdykoli.
                </p>
                <p>
                  Velkou pozornost jsme proto věnovali výběru technologického partnera. Hledali jsme společnost, která nám
                  pomůže vybudovat nejen moderní mycí centrum, ale zároveň dokáže zajistit prvotřídní technologickou
                  podporu a servis během jeho každodenního provozu.
                </p>
                <p>
                  Po dlouhém výběru jsme navázali spolupráci se společností <strong>My Wash Technology s.r.o.</strong>,
                  která má s realizací bezkontaktních mycích center dlouholeté zkušenosti. Použité technologie a kvalitní
                  komponenty zajišťují vysokou účinnost jednotlivých mycích programů s důrazem na šetrnost k vozidlu,
                  ekologický provoz, úsporu vody a maximální komfort zákazníků. To vše doplňuje moderní a nadčasový design
                  celého mycího centra.
                </p>
                <p>
                  Naši samoobslužnou automyčku F.X. CarWash jsme otevřeli v Horní Bříze nedaleko Plzně — při silnici č.
                  27, a tedy snadno dostupnou i z Plzně, Třemošné a Kaznějova. Od zahájení provozu se neustále věnujeme
                  ladění jednotlivých mycích programů, kvality používané chemie i celkového zázemí tak, abychom zákazníkům
                  nabídli co nejlepší výsledek při každé návštěvě.
                </p>
                <p>
                  Naším cílem je budovat značku, která bude synonymem pro kvalitní bezkontaktní mytí, moderní prostředí a
                  spolehlivý zákaznický servis.
                </p>
                <p className="about-cta">
                  Přijeďte se k nám podívat.{" "}
                  <a href="#kontakt" className="link-underline">
                    Máme otevřeno 24/7.
                  </a>
                </p>
              </div>

              <div className="about-stats reveal">
                <div className="stat">
                  <span className="stat-num">24/7</span>
                  <span className="stat-label">Nonstop provoz</span>
                </div>
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={3} />
                  </span>
                  <span className="stat-label">Samoobslužné mycí boxy</span>
                </div>
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={2} />
                  </span>
                  <span className="stat-label">Výkonné vysavače</span>
                </div>
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={100} suffix="%" />
                  </span>
                  <span className="stat-label">Bezkontaktní technologie</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ NABÍDKA ============ */}
        <section className="section section-black" id="nabidka">
          <div className="container">
            <SectionHead index="02" label="Nabídka" title="Naše služby" />
            <div className="offer-intro reveal">
              <p className="lead">
                V F.X. CarWash Vám chceme nabídnout nejen kvalitní bezkontaktní mytí, ale také moderní a příjemné prostředí
                s vybavením, které Vám usnadní kompletní péči o Váš vůz.
              </p>
            </div>

            <div className="services-grid services-grid--4 reveal">
              {SERVICES.map((s, i) => (
                <article className="service-card" key={s.title}>
                  <span className="service-num">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="service-title">{s.title}</h3>
                  <p className="service-text">{s.text}</p>
                </article>
              ))}
            </div>

            <div className="why reveal">
              <div className="why-head">
                <h3 className="why-title">Proč právě k nám</h3>
                <p className="why-sub">Šest důvodů, proč je bezkontaktní mytí to pravé pro Váš vůz.</p>
              </div>
              <ol className="why-list">
                {WHY.map(([t, d], i) => (
                  <li key={t}>
                    <span className="why-idx">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h4>{t}</h4>
                      <p>{d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <p className="offer-claim reveal">F.X. CarWash – více než jen čisté auto.</p>
          </div>
        </section>

        {/* ============ PROGRAMY ============ */}
        <section className="section section-white" id="programy">
          <div className="container">
            <SectionHead index="03" label="Programy na mytí" title="Postupujte krok za krokem" />
            <div className="prog-intro reveal">
              <p className="lead">
                Pro dosažení nejlepšího výsledku doporučujeme postupovat podle jednotlivých mycích programů v uvedeném
                pořadí. Pro snadnou orientaci jsou programy na ovládacím panelu barevně rozlišeny.
              </p>
              <ul className="prog-legend" aria-label="Barevné rozlišení programů">
                <li>
                  <span className="prog-dot prog-dot--disky" aria-hidden="true"></span>Disky
                </li>
                <li>
                  <span className="prog-dot prog-dot--pena" aria-hidden="true"></span>Pěna
                </li>
                <li>
                  <span className="prog-dot prog-dot--hlavni" aria-hidden="true"></span>Hlavní mytí
                </li>
              </ul>
            </div>

            <div className="prog-photo reveal">
              <img
                src={`${IMG}/hero-action-1024.webp`}
                srcSet={`${IMG}/hero-action-640.webp 640w, ${IMG}/hero-action-1024.webp 1024w, ${IMG}/hero-action-1536.webp 1536w, ${IMG}/hero-action-1920.webp 1920w, ${IMG}/hero-action.webp 2560w`}
                sizes="(max-width: 1100px) 100vw, 1100px"
                alt="Bezkontaktní mytí vozu vysokotlakou pistolí v mycím boxu F.X. CarWash"
                width={2560}
                height={1440}
                loading="lazy"
                decoding="async"
              />
            </div>

            <ol className="prog-list">
              {PROGRAMS.map((p, i) => (
                <li className="prog-step reveal" key={p.title}>
                  <span className="prog-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="prog-body">
                    <div className="prog-head">
                      <h3 className="prog-title">{p.title}</h3>
                      <span className="prog-tag">
                        <span className={`prog-dot prog-dot--${p.dot}`} aria-hidden="true"></span>
                        {p.tag}
                      </span>
                    </div>
                    <p className="prog-text">{p.text}</p>
                    <p className="prog-hint">{p.hint}</p>
                  </div>
                </li>
              ))}
            </ol>

            <aside className="prog-tip reveal">
              <p className="prog-tip-kicker">Tip F.X. CarWash</p>
              <p className="prog-tip-text">
                Pro dosažení nejlepšího výsledku doporučujeme absolvovat všech 6 kroků v uvedeném pořadí a nevynechávat
                závěrečný oplach. Správná kombinace jednotlivých programů zajistí důkladné umytí, ochranu a výsledný lesk
                Vašeho vozu.
              </p>
            </aside>
          </div>
        </section>

        {/* ============ F.X. KARTY ============ */}
        <section className="section section-black" id="fx-karty">
          <div className="container">
            <SectionHead index="04" label="F.X. karty" title="Předplacené karty" />
            <div className="cards-grid">
              <div className="cards-copy reveal">
                <p className="lead">
                  Po registraci nabízíme možnost objednání zvýhodněných předplacených karet, které můžete využít na služby
                  našeho mycího centra.
                </p>
                <p>
                  Lze objednat novou kartu či opakovaně dobíjet stávající karty. V rámci věrnostního programu získáte od
                  nás bonus v podobě kreditu navíc.
                </p>
                {cardsCta}
              </div>

              <dl className="cards-specs reveal">
                <div>
                  <dt>Dobití kreditu</dt>
                  <dd>500 – 10 000 Kč na jedno dobití</dd>
                </div>
                <div>
                  <dt>Platnost kreditu</dt>
                  <dd>24 měsíců</dd>
                </div>
                <div>
                  <dt>Doručení</dt>
                  <dd>
                    Česká pošta zdarma nebo osobní převzetí v mycím centru
                    <br />
                    <Link to="/obchodni-podminky" className="link-underline">
                      Obchodní podmínky
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt>Věrnostní bonus</dt>
                  <dd>Kredit navíc k Vašemu dobití</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* ============ FIRMY ============ */}
        <section className="section section-white" id="firmy">
          <div className="container">
            <SectionHead index="05" label="Firmy" title="Program pro firmy" />
            <div className="firmy-grid">
              <div className="firmy-intro reveal">
                <p className="lead">
                  Jednoduché a přehledné řešení mytí Vašich firemních vozidel. Firemní program F.X. CarWash Vám umožní
                  pohodlně využívat naše mycí centrum bez nutnosti hotovostních plateb a zároveň mít náklady na mytí
                  vozidel plně pod kontrolou.
                </p>
                <p>
                  Ať provozujete několik služebních vozidel nebo větší firemní flotilu, rádi pro Vás připravíme řešení
                  odpovídající Vašim potřebám.
                </p>
                <a href="#kontakt" className="btn btn-black">
                  Domluvit podmínky <span aria-hidden="true">→</span>
                </a>
              </div>
              <ul className="firmy-list reveal">
                {BENEFITS.map(([t, d]) => (
                  <li key={t}>
                    <span className="firmy-check" aria-hidden="true"></span>
                    <span className="firmy-text">
                      <strong>{t}</strong>
                      <span className="firmy-sub">{d.charAt(0).toUpperCase() + d.slice(1)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="firmy-note reveal">
              Pro individuální nabídku a nastavení firemního programu nás neváhejte{" "}
              <a href="#kontakt" className="link-underline">
                kontaktovat
              </a>
              .
            </p>
          </div>
        </section>

        {/* ============ NOVINKY (timeline) ============ */}
        <NewsTimeline />

        {/* ============ KONTAKT ============ */}
        <section className="section section-black" id="kontakt">
          <div className="container">
            <SectionHead index="07" label="Kontakt" title="Navštivte nás">
              <p className="contact-lead">
                Naše cesta pokračuje setkáním s Vámi — <strong>stavte se umýt vůz</strong>, zavolejte, nebo nám nechte
                zprávu. Ozveme se co nejdříve.
              </p>
            </SectionHead>

            <div className="contact-grid">
              <div className="locations reveal">
                <div className="location-card">
                  <span className="location-tag">Mycí centrum</span>
                  <p className="location-name">Horní Bříza</p>
                  <p className="location-addr">
                    K Černému mostu, 330 12
                    <br />
                    Horní Bříza
                  </p>
                  <p className="contact-sub">Najdete nás u čerpací stanice MOL Horní Bříza</p>
                  <p className="contact-sub">Otevírací doba: nonstop 24/7</p>
                  <a className="location-rating link-underline" href={MAPS_SEARCH} target="_blank" rel="noopener noreferrer">
                    Hodnocení na Google Maps ↗
                  </a>
                  <a className="location-route link-underline" href={MAPS_ROUTE} target="_blank" rel="noopener noreferrer">
                    Trasa v Mapách ↗
                  </a>
                </div>
                <div className="location-card">
                  <span className="location-tag">Sídlo společnosti</span>
                  <p className="location-name">Horoměřice</p>
                  <p className="location-addr">
                    Žižkova 1125, 252 62
                    <br />
                    Horoměřice
                  </p>
                  <p className="contact-sub">F.X. CarWash s.r.o.</p>
                  <p className="contact-sub">IČO: 23579102 · DIČ: CZ23579102</p>
                </div>
              </div>

              <div className="contact-info reveal">
                <div className="contact-block">
                  <p className="contact-kicker">Spojte se s námi</p>
                  <div className="contact-actions">
                    <a href={PHONE_HREF} className="contact-btn magnetic">
                      <span className="contact-btn-body">
                        <span className="contact-btn-label">Zavolat</span>
                        <span className="contact-btn-value">{PHONE}</span>
                      </span>
                      <span className="contact-btn-icon" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                    <a href={EMAIL_HREF} className="contact-btn magnetic">
                      <span className="contact-btn-body">
                        <span className="contact-btn-label">Napsat</span>
                        <span className="contact-btn-value">{EMAIL}</span>
                      </span>
                      <span className="contact-btn-icon" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                  </div>
                </div>
                <ul className="socials">
                  {SOCIALS.map(({ href, label, Icon }) => (
                    <li key={label}>
                      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                        <Icon />
                      </a>
                    </li>
                  ))}
                </ul>

                <p className="support-note">
                  <strong>Zákaznická podpora.</strong> V případě technického problému, dotazu k platbě nebo připomínky k
                  našim službám nás kontaktujte na tel. <a href={PHONE_HREF}>{PHONE}</a> nebo na{" "}
                  <a href={EMAIL_HREF}>{EMAIL}</a>. Vaše podněty nám pomáhají naše služby neustále zlepšovat.
                </p>

                <div className="map-wrap reveal">
                  <iframe
                    className="map-embed"
                    src={MAPS_EMBED}
                    title="Mapa — F.X. CarWash, Horní Bříza"
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                  ></iframe>
                  <a className="map-link" href={MAPS_SEARCH} target="_blank" rel="noopener noreferrer">
                    <span className="map-link-label">Trasa v Mapách</span>
                    <span className="map-link-icon" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                </div>
              </div>

              <div className="contact-form-wrap reveal">
                <ContactForm />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter landing />
    </>
  );
}

export default LandingPage;
