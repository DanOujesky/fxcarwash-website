import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import ImageSelector from "../ImageSelector";

export interface NewsItem {
  id: string;
  title: string;
  text: string;
  image: string[];
}

const API_URL = import.meta.env.VITE_API_URL;
const VISIBLE = 2;

async function loadNews(): Promise<NewsItem[]> {
  const fallback = () =>
    fetch("/news.json")
      .then((r) => r.json())
      .catch(() => []);
  try {
    const res = await fetch(`${API_URL}/news`);
    if (!res.ok) return fallback();
    const data = (await res.json()) as NewsItem[];
    return Array.isArray(data) && data.length > 0 ? data : fallback();
  } catch {
    return fallback();
  }
}

/**
 * Novinky as the design's vertical timeline: the rail draws itself while
 * scrolling, cards alternate sides (photo gallery on the opposite side) and
 * the list is collapsed to the newest items until "Zobrazit celou historii".
 */
function NewsTimeline() {
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [collapsed, setCollapsed] = useState(true);
  const [phase, setPhase] = useState<"" | "is-expanding" | "is-collapsing">("");
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const sectionRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const collapsedRef = useRef(true);
  const reduce = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    let alive = true;
    loadNews().then((d) => alive && setNews(d));
    return () => {
      alive = false;
    };
  }, []);

  const count = news?.length ?? 0;
  const collapsible = count > VISIBLE;

  /* ---------- rail progress ---------- */
  const updateProgress = useCallback(() => {
    const sec = sectionRef.current;
    const bar = progressRef.current;
    if (!sec || !bar) return;
    const r = sec.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const total = r.height - vh * 0.4;
    const done = vh * 0.6 - r.top;
    let p = total > 0 ? done / total : 1;
    p = Math.max(0, Math.min(1, p));
    if (reduce.current) p = r.top < vh ? 1 : 0;
    bar.style.transform = `scaleY(${p.toFixed(3)})`;
  }, []);

  useEffect(() => {
    let ticking = false;
    const on = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          updateProgress();
        });
      }
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [updateProgress, news]);

  /* ---------- reveal of each item (own observer: the collapse logic toggles visibility) ---------- */
  useEffect(() => {
    const list = listRef.current;
    if (!list || !count) return;
    if (!("IntersectionObserver" in window)) {
      setShown(Object.fromEntries(Array.from({ length: count }, (_, i) => [i, true])));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const i = Number((e.target as HTMLElement).dataset.index);
          if (collapsedRef.current && i >= VISIBLE) return;
          setShown((s) => (s[i] ? s : { ...s, [i]: true }));
          io.unobserve(e.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    list.querySelectorAll(".timeline-item").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [count, collapsed]);

  /* ---------- collapse height ---------- */
  const measureCollapsed = useCallback(() => {
    const body = bodyRef.current;
    const list = listRef.current;
    if (!body || !list || !collapsedRef.current || !collapsible) return;
    const items = list.querySelectorAll<HTMLElement>(".timeline-item");
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    let h = 0;
    for (let i = 0; i < Math.min(VISIBLE, items.length); i++) {
      h += items[i].getBoundingClientRect().height;
      if (i > 0) h += gap;
    }
    body.style.maxHeight = `${Math.ceil(h + 130)}px`;
  }, [collapsible]);

  useLayoutEffect(() => {
    if (!news) return;
    if (!collapsible && bodyRef.current) {
      bodyRef.current.style.maxHeight = "none";
      return;
    }
    measureCollapsed();
    const t1 = window.setTimeout(measureCollapsed, 600);
    document.fonts?.ready.then(measureCollapsed);
    let rt: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (collapsedRef.current) measureCollapsed();
        updateProgress();
      }, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t1);
      clearTimeout(rt);
      window.removeEventListener("resize", onResize);
    };
  }, [news, collapsible, measureCollapsed, updateProgress]);

  const toggle = () => {
    const body = bodyRef.current;
    if (!body) return;
    if (collapsed) {
      // expand: grow to full height, cascade the hidden cards in, then release the cap
      collapsedRef.current = false;
      setCollapsed(false);
      setPhase(reduce.current ? "" : "is-expanding");
      body.style.maxHeight = `${body.scrollHeight}px`;
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setShown(Object.fromEntries(Array.from({ length: count }, (_, i) => [i, true]))),
        ),
      );
      window.setTimeout(
        () => {
          if (collapsedRef.current) return;
          body.style.maxHeight = "none";
          setPhase("");
        },
        reduce.current ? 0 : 1900,
      );
    } else {
      // collapse: fade the extra cards out first, then roll the body shut
      collapsedRef.current = true;
      setCollapsed(true);
      setPhase("is-collapsing");
      setShown((s) => {
        const next = { ...s };
        for (let i = VISIBLE; i < count; i++) next[i] = false;
        return next;
      });
      window.setTimeout(
        () => {
          if (!collapsedRef.current) return;
          body.style.maxHeight = `${body.scrollHeight}px`;
          void body.offsetHeight;
          measureCollapsed();
          window.setTimeout(() => collapsedRef.current && setPhase(""), 1900);
          // keep the toggle in view after the list shrinks
          sectionRef.current?.scrollIntoView({ block: "start", behavior: reduce.current ? "auto" : "smooth" });
        },
        reduce.current ? 0 : 550,
      );
    }
    requestAnimationFrame(updateProgress);
  };

  const wrapClass = ["timeline-wrap", collapsible && collapsed ? "is-collapsed" : "", phase].filter(Boolean).join(" ");

  return (
    <section className="section section-black" id="novinky" ref={sectionRef}>
      <div className="container">
        <div className="section-head reveal">
          <span className="section-index">06</span>
          <div>
            <p className="section-label">Novinky</p>
            <h2 className="section-title">Naše cesta</h2>
            <p className="contact-lead timeline-lead">
              Od první stopy na papíře až po otevření v Horní Bříze — a co chystáme dál. Děkujeme, že ji píšete společně s
              námi.
            </p>
          </div>
        </div>

        {news === null ? (
          <div className="page-loading page-loading--inline" role="status">
            <span className="spinner" aria-hidden="true"></span>
            <span>Načítání novinek…</span>
          </div>
        ) : news.length === 0 ? (
          <p className="timeline-empty">Novinky pro Vás právě připravujeme.</p>
        ) : (
          <div className={wrapClass}>
            <div className="timeline-body" ref={bodyRef}>
              <div className="timeline-line" aria-hidden="true">
                <div className="timeline-progress" ref={progressRef}></div>
              </div>
              <ol className="timeline-list" id="timeline-list" ref={listRef}>
                {news.map((item, i) => (
                  <li
                    key={item.id}
                    data-index={i}
                    data-reveal="manual"
                    className={`timeline-item reveal${shown[i] ? " is-visible" : ""}`}
                  >
                    <span className="timeline-dot" aria-hidden="true"></span>
                    <div className="timeline-card">
                      <h3 className="timeline-title">{item.title}</h3>
                      <p className="timeline-text">{item.text}</p>
                    </div>
                    {item.image && item.image.length > 0 && (
                      <div className="timeline-media">
                        <ImageSelector image={item.image} alt={item.title} />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            {collapsible && (
              <div className="timeline-more-wrap">
                <button
                  type="button"
                  className="btn btn-white timeline-toggle"
                  aria-expanded={!collapsed}
                  aria-controls="timeline-list"
                  onClick={toggle}
                >
                  <span className="timeline-toggle-label-more">Zobrazit celou historii</span>
                  <span className="timeline-toggle-label-less">Skrýt historii</span>
                  <span className="toggle-arrow" aria-hidden="true">
                    ↓
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default NewsTimeline;
