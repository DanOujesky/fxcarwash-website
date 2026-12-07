import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

type Announcement = {
  id: string;
  text: string;
  linkUrl: string | null;
  linkLabel: string | null;
  variant: "info" | "warning" | "promo";
  updatedAt: string;
};

const API_URL = import.meta.env.VITE_API_URL;
const STORAGE_KEY = "fx-announce-dismissed";

/**
 * Oznamovací lišta nad hlavičkou (odstávka, zimní provoz, akce) – spravuje se
 * v administraci → Web. Zavřené oznámení si pamatujeme podle id + verze, takže
 * po úpravě textu se zobrazí znovu. Výšku lišty publikuje jako --announce-h,
 * podle které se posune pevná hlavička i obsah stránky.
 */
function AnnouncementBar() {
  const [item, setItem] = useState<Announcement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const hidden = pathname === "/" || pathname.startsWith("/admin");

  useEffect(() => {
    let alive = true;
    fetch(`${API_URL}/announcements/active`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const a: Announcement | null = d?.announcement ?? null;
        if (!alive || !a) return;
        if (localStorage.getItem(STORAGE_KEY) === `${a.id}:${a.updatedAt}`) return;
        setItem(a);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const visible = !!item && !hidden;

  useEffect(() => {
    const root = document.documentElement;
    if (!visible || !ref.current) {
      root.style.removeProperty("--announce-h");
      return;
    }
    const el = ref.current;
    const sync = () => root.style.setProperty("--announce-h", `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--announce-h");
    };
  }, [visible]);

  if (!visible || !item) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(STORAGE_KEY, `${item.id}:${item.updatedAt}`);
    } catch {
      /* soukromý režim */
    }
    setItem(null);
  };

  const label = `${item.linkLabel || "Více informací"} →`;
  const link = item.linkUrl ? (
    /^https?:\/\//.test(item.linkUrl) ? (
      <a className="announce-link" href={item.linkUrl} target="_blank" rel="noopener">
        {label}
      </a>
    ) : (
      <Link className="announce-link" to={item.linkUrl}>
        {label}
      </Link>
    )
  ) : null;

  return (
    <div ref={ref} className={`announce-bar announce-bar--${item.variant} announce-bar--fixed`} role="region" aria-label="Oznámení">
      <span>{item.text}</span>
      {link}
      <button type="button" className="announce-close" onClick={dismiss} aria-label="Zavřít oznámení">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

export default AnnouncementBar;
