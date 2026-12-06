import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { EMAIL, EMAIL_HREF, LANDING_PATH, MAPS_ROUTE, PHONE, PHONE_HREF } from "../constants/site";

const IMG = "/assets/images";
type Side = "left" | "right";

/** "/" — the diagonal chooser between the Horní Bříza car wash and the upcoming one. */
function GatewayPage() {
  usePageTitle("F.X. CarWash — bezkontaktní automyčka Horní Bříza, nonstop 24/7", true);
  const navigate = useNavigate();
  const location = useLocation();
  const reduce = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<Side | null>(null);
  const [leaving, setLeaving] = useState<Side | null>(null);
  const [wipe, setWipe] = useState<"cover" | "reveal" | "leave" | "off">(reduce.current ? "off" : "cover");
  const [open, setOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const animating = useRef(false);

  /* entry: white wipe slides away, panel copy fades in */
  useEffect(() => {
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setReady(true);
        if (!reduce.current) setWipe("reveal");
      }),
    );
    const t = window.setTimeout(() => setWipe((w) => (w === "reveal" ? "off" : w)), 900);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, []);

  const go = (side: Side, to: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let new-tab clicks through
    e.preventDefault();
    if (leaving) return;
    setLeaving(side);
    try {
      sessionStorage.setItem("fx-enter-wipe", "1");
    } catch {
      /* ignore */
    }
    if (!reduce.current) setWipe("leave");
    window.setTimeout(() => navigate(to), reduce.current ? 60 : 620);
  };

  /* "Více o nás" collapsible */
  const openMore = (scroll: boolean) => {
    const more = moreRef.current;
    if (!more) return;
    setOpen(true);
    more.style.maxHeight = `${more.scrollHeight}px`;
    animating.current = true;
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      animating.current = false;
      more.removeEventListener("transitionend", onEnd);
      more.style.maxHeight = "none";
      if (!scroll) return;
      const y = more.getBoundingClientRect().top + window.pageYOffset;
      window.scrollTo({ top: y, behavior: reduce.current ? "auto" : "smooth" });
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === more && e.propertyName === "max-height") settle();
    };
    if (reduce.current) return settle();
    more.addEventListener("transitionend", onEnd);
    window.setTimeout(settle, 700);
  };
  const closeMore = () => {
    const more = moreRef.current;
    if (!more) return;
    more.style.maxHeight = `${more.scrollHeight}px`;
    void more.offsetHeight;
    setOpen(false);
    more.style.maxHeight = "0px";
  };
  const toggleMore = () => {
    if (animating.current) return;
    if (open) closeMore();
    else openMore(true);
  };

  // deep link (/#kde-nas-najdete) lands on open content
  useEffect(() => {
    if (location.hash && moreRef.current?.querySelector(location.hash)) openMore(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rootClass = ["gw", ready ? "is-ready" : "", leaving ? `is-leaving-${leaving}` : ""].filter(Boolean).join(" ");
  const wipeClass = wipe === "off" ? null : `gw-wipe is-${wipe}`;

  const panelHandlers = (side: Side) => ({
    onPointerEnter: () => setActive(side),
    onPointerLeave: () => setActive(null),
    onFocus: () => setActive(side),
    onBlur: () => setActive(null),
  });

  return (
    <div className={rootClass}>
      <main className="gw-split" data-active={active ?? undefined}>
        <a
          className="gw-panel gw-panel-left"
          href={LANDING_PATH}
          onClick={go("left", LANDING_PATH)}
          aria-label="Přejít na mycí centrum Horní Bříza"
          {...panelHandlers("left")}
        >
          <span className="gw-panel-bg">
            <img
              src={`${IMG}/hero-exterior-1024.webp`}
              srcSet={`${IMG}/hero-exterior-640.webp 640w, ${IMG}/hero-exterior-1024.webp 1024w, ${IMG}/hero-exterior-1536.webp 1536w, ${IMG}/hero-exterior-1800.webp 1800w`}
              sizes="100vw"
              alt="Exteriér mycího centra F.X. CarWash v Horní Bříze"
              width={1800}
              height={1350}
              fetchPriority="high"
              decoding="async"
            />
            <span className="gw-panel-shade" aria-hidden="true"></span>
          </span>
          <div className="gw-panel-content">
            <span className="gw-panel-label">
              <span>01 / Mycí centrum / 24-7</span>
            </span>
            <p className="gw-panel-title">Horní Bříza</p>
            <p className="gw-panel-sub">
              3 samoobslužné boxy, 2 výkonné vysavače, bezkontaktní technologie. Otevřeno nonstop.
            </p>
            <span className="gw-btn gw-panel-cta">
              Navštívit myčku <span aria-hidden="true">→</span>
            </span>
          </div>
        </a>
        <a
          className="gw-panel gw-panel-right"
          href="/pripravujeme"
          onClick={go("right", "/pripravujeme")}
          aria-label="Připravujeme něco nového"
          {...panelHandlers("right")}
        >
          <span className="gw-panel-bg">
            <img
              src={`${IMG}/soon2-1024.webp`}
              srcSet={`${IMG}/soon2-640.webp 640w, ${IMG}/soon2-1024.webp 1024w, ${IMG}/soon2-1536.webp 1536w, ${IMG}/soon2-1920.webp 1920w`}
              sizes="100vw"
              alt="Připravujeme nové mycí centrum F.X. CarWash"
              width={5000}
              height={4000}
              fetchPriority="low"
              decoding="async"
            />
            <span className="gw-panel-shade" aria-hidden="true"></span>
          </span>
          <div className="gw-panel-content">
            <span className="gw-panel-label">
              <span>02 / Připravujeme</span>
            </span>
            <p className="gw-panel-title">Již brzy</p>
            <p className="gw-panel-sub">Připravujeme pro Vás něco nového. Sledujte nás — již brzy se dozvíte více.</p>
            <span className="gw-btn gw-panel-cta">
              Zjistit více <span aria-hidden="true">→</span>
            </span>
          </div>
        </a>
        <div className="gw-split-badge">
          <img src={`${IMG}/logo_homepage.png`} alt="Logo F.X. CarWash" width={886} height={614} />
        </div>
        <button className="ix-toggle" type="button" aria-expanded={open} aria-controls="ix-more" onClick={toggleMore}>
          <span className="lbl-more">Více o nás</span>
          <span className="lbl-less">Skrýt</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="gw-credit">
          <span>Designed by</span>
          <img src={`${IMG}/SFDigital.svg`} alt="S&F Digital" className="gw-credit-logo" width={1635} height={684} loading="lazy" />
        </span>
      </main>

      <div className={`ix ix-collapse${open ? " is-open" : ""}`} id="ix-more" ref={moreRef}>
        <section className="ix-sec" id="o-fx-carwash" style={{ borderTop: 0 }}>
          <div className="ix-wrap">
            <p className="ix-kicker">F.X. CarWash s.r.o.</p>
            <h1>Bezkontaktní automyčka v Horní Bříze</h1>
            <p className="ix-lead">
              F.X. CarWash je samoobslužná bezkontaktní automyčka v Horní Bříze na Plzeňsku, kousek od Plzně. Umyjete u
              nás auto kdykoli — ve dne, v noci i o víkendu — bez kartáčů, bez objednání a bez čekání ve frontě.
            </p>
            <p className="ix-body">
              Mycí centrum najdete přímo u čerpací stanice MOL na adrese K Černému mostu. Čeká na vás tři samoobslužné
              mycí boxy s programy na disky, aktivní pěnu, hlavní mytí, horký vosk a závěrečné leštění, dva výkonné
              vysavače a měnička peněz. Platit můžete hotově, platební kartou i předplacenou kartou F.X.
            </p>
            <div className="ix-actions">
              <Link className="ix-btn" to={LANDING_PATH}>
                <span>Mycí centrum Horní Bříza</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link className="ix-btn ix-btn--ghost" to={`${LANDING_PATH}#programy`}>
                <span>Programy na mytí</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="ix-sec" id="sluzby">
          <div className="ix-wrap">
            <p className="ix-kicker">Co u nás najdete</p>
            <h2>Samoobslužné mytí 24 hodin denně</h2>
            <div className="ix-grid">
              <article className="ix-card">
                <span className="ix-card-n">3</span>
                <h3>Samoobslužné mycí boxy</h3>
                <p>Šest programů od mytí disků přes aktivní pěnu a hlavní mytí až po vosk a leštění.</p>
              </article>
              <article className="ix-card">
                <span className="ix-card-n">2</span>
                <h3>Výkonné vysavače</h3>
                <p>Vysání interiéru kdykoli během dne i noci, bez rezervace a bez čekání.</p>
              </article>
              <article className="ix-card">
                <span className="ix-card-n">24/7</span>
                <h3>Nonstop provoz</h3>
                <p>Otevřeno nepřetržitě, 24 hodin denně, 7 dní v týdnu, včetně svátků.</p>
              </article>
              <article className="ix-card">
                <span className="ix-card-n">F.X.</span>
                <h3>Předplacené karty</h3>
                <p>Zvýhodněné karty s kreditem navíc — i jako firemní benefit nebo dárek.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="ix-sec" id="kde-nas-najdete">
          <div className="ix-wrap">
            <p className="ix-kicker">Kde nás najdete</p>
            <h2>Horní Bříza, u čerpací stanice MOL</h2>
            <div className="ix-split">
              <div>
                <p className="ix-body">
                  Mycí centrum leží přímo při silnici č. 27 mezi Plzní a Kaznějovem, což z něj dělá pohodlnou zastávku i
                  pro řidiče z Třemošné, Kaznějova a severního Plzeňska. Zajet můžete kdykoli — není třeba se objednávat.
                </p>
                <div className="ix-hours">
                  <dl>
                    <dt>Otevírací doba</dt>
                    <dd>NONSTOP 24/7</dd>
                  </dl>
                </div>
                <div className="ix-actions">
                  <a className="ix-btn ix-btn--ghost" href={MAPS_ROUTE} target="_blank" rel="noopener noreferrer">
                    <span>Trasa v Mapách</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
              <div className="ix-nap">
                <div>
                  <h3>Mycí centrum</h3>
                  <p>K Černému mostu</p>
                  <p>330 12 Horní Bříza</p>
                  <p>U čerpací stanice MOL</p>
                </div>
                <div>
                  <h3>Kontakt</h3>
                  <p>
                    <a href={PHONE_HREF}>{PHONE}</a>
                  </p>
                  <p>
                    <a href={EMAIL_HREF}>{EMAIL}</a>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="ix-foot">
          <div className="ix-wrap">
            <div className="ix-foot-grid">
              <div>
                <h3>Mycí centrum</h3>
                <p>K Černému mostu, 330 12 Horní Bříza</p>
                <p>U čerpací stanice MOL</p>
                <p>Otevřeno nonstop 24/7</p>
              </div>
              <div>
                <h3>Sídlo</h3>
                <p>F.X. CarWash s.r.o.</p>
                <p>Žižkova 1125, 252 62 Horoměřice</p>
                <p>IČO: 23579102 · DIČ: CZ23579102</p>
              </div>
              <div>
                <h3>Kontakt</h3>
                <p>
                  <a href={PHONE_HREF}>{PHONE}</a>
                </p>
                <p>
                  <a href={EMAIL_HREF}>{EMAIL}</a>
                </p>
              </div>
              <div>
                <h3>Odkazy</h3>
                <ul>
                  <li>
                    <Link to={LANDING_PATH}>Automyčka Horní Bříza</Link>
                  </li>
                  <li>
                    <Link to={`${LANDING_PATH}#programy`}>Programy na mytí</Link>
                  </li>
                  <li>
                    <Link to={`${LANDING_PATH}#fx-karty`}>F.X. karty</Link>
                  </li>
                  <li>
                    <Link to={`${LANDING_PATH}#firmy`}>Program pro firmy</Link>
                  </li>
                  <li>
                    <Link to="/obchodni-podminky">Obchodní podmínky</Link>
                  </li>
                </ul>
              </div>
            </div>
            <div className="ix-foot-bottom">
              <span>© {new Date().getFullYear()} F.X. CarWash s.r.o.</span>
              <span className="ix-foot-credit">
                <span>Designed by</span>
                <a href="https://sfdigital.freedev.app" target="_blank" rel="noopener">
                  <img src={`${IMG}/SFDigital.svg`} alt="S&F Digital" width={1635} height={684} loading="lazy" />
                </a>
              </span>
            </div>
          </div>
        </footer>
      </div>
      {wipeClass && <div className={wipeClass} aria-hidden="true"></div>}
    </div>
  );
}

export default GatewayPage;
