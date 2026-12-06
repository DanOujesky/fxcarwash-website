import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, LongArrowIcon } from "../Icons";

const IMG = "/assets/images";

const SLIDES = [
  {
    key: "exterior",
    src: `${IMG}/hero-exterior-1024.webp`,
    srcSet: `${IMG}/hero-exterior-640.webp 640w, ${IMG}/hero-exterior-1024.webp 1024w, ${IMG}/hero-exterior-1536.webp 1536w, ${IMG}/hero-exterior-1800.webp 1800w`,
    w: 1800,
    h: 1350,
    alt: "Exteriér mycího centra F.X. CarWash v Horní Bříze",
  },
  {
    key: "action",
    src: `${IMG}/hero-action-1024.webp`,
    srcSet: `${IMG}/hero-action-640.webp 640w, ${IMG}/hero-action-1024.webp 1024w, ${IMG}/hero-action-1536.webp 1536w, ${IMG}/hero-action-1920.webp 1920w, ${IMG}/hero-action.webp 2560w`,
    w: 2560,
    h: 1440,
    alt: "Bezkontaktní mytí vozu vysokotlakou pistolí v mycím boxu F.X. CarWash",
  },
  {
    key: "aerial",
    src: `${IMG}/hero-aerial-1024.webp`,
    srcSet: `${IMG}/hero-aerial-640.webp 640w, ${IMG}/hero-aerial-1024.webp 1024w, ${IMG}/hero-aerial-1536.webp 1536w, ${IMG}/hero-aerial-1920.webp 1920w, ${IMG}/hero-aerial.webp 2560w`,
    w: 2560,
    h: 1440,
    alt: "Letecký pohled na mycí centrum F.X. CarWash u čerpací stanice MOL v Horní Bříze",
  },
];

const AUTOPLAY_MS = 7500;

function HeroCarousel() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(!document.hidden);
  const heroRef = useRef<HTMLElement>(null);
  const slidesRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  // bump to restart the autoplay interval after a manual change
  const [tick, setTick] = useState(0);
  const reduceMotion = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const count = SLIDES.length;
  const goTo = useCallback(
    (i: number, manual = false) => {
      setCurrent(((i % count) + count) % count);
      if (manual) setTick((t) => t + 1);
    },
    [count],
  );

  /* autoplay — paused on hover/focus, hidden tab, or hero out of view */
  useEffect(() => {
    if (reduceMotion.current || paused || !inView || !tabVisible) return;
    const id = window.setInterval(() => setCurrent((c) => (c + 1) % count), AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [paused, inView, tabVisible, tick, count]);

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    const el = heroRef.current;
    let io: IntersectionObserver | undefined;
    if (el && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => setInView(entries[0].isIntersecting), { threshold: 0.1 });
      io.observe(el);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      io?.disconnect();
    };
  }, []);

  /* parallax — slides drift slower than the page (not on stacked portrait layout) */
  useEffect(() => {
    if (reduceMotion.current) return;
    const stacked = window.matchMedia("(orientation: portrait) and (max-width: 599px)");
    let ticking = false;
    const update = () => {
      ticking = false;
      const wrap = slidesRef.current;
      if (!wrap) return;
      const y = window.scrollY;
      wrap.style.transform = !stacked.matches && y < window.innerHeight * 1.2 ? `translateY(${y * 0.18}px)` : "";
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  /* keyboard arrows while the hero is on screen */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const el = heroRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!(r.top < window.innerHeight && r.bottom > 0)) return;
      if (e.key === "ArrowRight") goTo(current + 1, true);
      if (e.key === "ArrowLeft") goTo(current - 1, true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, goTo]);

  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(current + (dx < 0 ? 1 : -1), true);
    touch.current = null;
  };

  return (
    <section
      className="hero"
      id="uvod"
      ref={heroRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false);
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => (touch.current = null)}
    >
      <div className="hero-backdrop" aria-hidden="true">
        {SLIDES.map((s, i) => (
          <img
            key={s.key}
            className={i === current ? "is-active" : undefined}
            src={s.src}
            srcSet={s.srcSet}
            sizes="100vw"
            alt=""
            width={s.w}
            height={s.h}
            loading={i === 0 ? undefined : "lazy"}
            decoding="async"
          />
        ))}
      </div>
      <div className="hero-slides" ref={slidesRef}>
        {SLIDES.map((s, i) => (
          <div key={s.key} className={`hero-slide${i === current ? " is-active" : ""}`}>
            {/* key on current restarts the Ken Burns animation for the shown slide */}
            <img
              key={i === current ? `${s.key}-on-${tick}-${current}` : s.key}
              src={s.src}
              srcSet={s.srcSet}
              sizes="100vw"
              alt={s.alt}
              width={s.w}
              height={s.h}
              fetchPriority={i === 0 ? "high" : "low"}
              decoding="async"
            />
          </div>
        ))}
      </div>
      <div className="hero-overlay" aria-hidden="true"></div>
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker reveal">Profesionální péče o váš vůz</p>
          <h1 className="hero-sub reveal">Automyčka Horní Bříza — otevřeno 24/7</h1>
          <a href="#nabidka" className="hero-cta reveal">
            <span>Objevte nabídku</span>
            <LongArrowIcon />
          </a>
        </div>
        <ul className="hero-meta reveal">
          <li>
            <strong>3</strong>
            <span>
              samoobslužné
              <br />
              mycí boxy
            </span>
          </li>
          <li>
            <strong>2</strong>
            <span>
              výkonné
              <br />
              vysavače
            </span>
          </li>
          <li>
            <strong>24/7</strong>
            <span>
              nonstop
              <br />
              provoz
            </span>
          </li>
        </ul>
      </div>

      <div className="hero-controls">
        <button className="hero-arrow hero-arrow-prev" type="button" aria-label="Předchozí snímek" onClick={() => goTo(current - 1, true)}>
          <ArrowLeftIcon />
        </button>
        <button className="hero-arrow hero-arrow-next" type="button" aria-label="Další snímek" onClick={() => goTo(current + 1, true)}>
          <ArrowRightIcon />
        </button>
      </div>
      <div className="hero-dots" role="group" aria-label="Snímky">
        {SLIDES.map((s, i) => (
          <button
            key={s.key}
            className={`hero-dot${i === current ? " is-active" : ""}`}
            type="button"
            aria-label={`Snímek ${i + 1}`}
            aria-current={i === current ? "true" : undefined}
            onClick={() => goTo(i, true)}
          ></button>
        ))}
      </div>
    </section>
  );
}

export default HeroCarousel;
