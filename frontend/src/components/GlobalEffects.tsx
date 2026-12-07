import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Site-wide behaviours from the static design, done once for the whole SPA:
 *  - `.reveal` elements fade/slide in when they enter the viewport (staggered),
 *    including ones mounted later (MutationObserver). Elements with
 *    `data-reveal="manual"` are left to their own component.
 *  - magnetic pull on `.btn` / `.contact-btn` for fine pointers.
 *  - the white diagonal wipe after leaving the gateway page.
 */
function GlobalEffects() {
  const { pathname } = useLocation();

  /* ---------- reveal on scroll ---------- */
  useEffect(() => {
    const reduce = reduceMotion();
    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const io = new IntersectionObserver(
      (entries, obs) => {
        let batch = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          if (batch > 0 && !reduce) {
            el.style.transitionDelay = `${Math.min(batch, 5) * 80}ms`;
            window.setTimeout(() => {
              el.style.transitionDelay = "";
            }, 1600);
          }
          batch++;
          el.classList.add("is-visible");
          obs.unobserve(el);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    const seen = new WeakSet<Element>();
    const scan = (root: ParentNode) => {
      root.querySelectorAll(".reveal:not(.is-visible)").forEach((el) => {
        if (seen.has(el) || (el as HTMLElement).dataset.reveal === "manual") return;
        seen.add(el);
        io.observe(el);
      });
    };
    scan(document);

    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          const el = n as Element;
          if (el.classList.contains("reveal") && !el.classList.contains("is-visible") && !seen.has(el)) {
            if ((el as HTMLElement).dataset.reveal !== "manual") {
              seen.add(el);
              io.observe(el);
            }
          }
          scan(el);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  /* ---------- magnetic buttons (event delegation) ---------- */
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || reduceMotion()) return;
    const SEL = ".btn, .contact-btn";
    let active: HTMLElement | null = null;

    const onMove = (e: PointerEvent) => {
      const btn = (e.target as Element | null)?.closest?.(SEL) as HTMLElement | null;
      if (active && active !== btn) {
        active.style.transform = "";
        active = null;
      }
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      active = btn;
      const r = btn.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      btn.style.transform = `skewX(var(--skew)) translate(${x * 0.14}px, ${y * 0.14}px)`;
    };
    const onLeaveDoc = () => {
      if (active) active.style.transform = "";
      active = null;
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeaveDoc);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeaveDoc);
    };
  }, []);

  /* ---------- entry wipe (set by the gateway before navigating) ---------- */
  useEffect(() => {
    let flag: string | null = null;
    try {
      flag = sessionStorage.getItem("fx-enter-wipe");
      if (flag) sessionStorage.removeItem("fx-enter-wipe");
    } catch {
      /* storage blocked */
    }
    if (flag !== "1") return;
    const wipe = document.createElement("div");
    wipe.className = "fx-enter-wipe is-cover";
    wipe.setAttribute("aria-hidden", "true");
    document.body.appendChild(wipe);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        wipe.classList.add("is-reveal");
        window.setTimeout(() => wipe.remove(), 800);
      }),
    );
    const safety = window.setTimeout(() => wipe.remove(), 2500);
    return () => window.clearTimeout(safety);
  }, [pathname]);

  return null;
}

export default GlobalEffects;
