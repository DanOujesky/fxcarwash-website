import { useEffect, useRef, useState } from "react";

/** Thin scroll-progress bar on top of the page + the round "back to top" button. */
function ScrollChrome() {
  const barRef = useRef<HTMLDivElement>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (barRef.current) barRef.current.style.width = `${max > 0 ? (y / max) * 100 : 0}%`;
      setShowTop(y > 600);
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

  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <>
      <div className="scroll-progress" ref={barRef} aria-hidden="true"></div>
      <button className={`to-top${showTop ? " is-visible" : ""}`} type="button" aria-label="Zpět nahoru" onClick={toTop}>
        <span aria-hidden="true">↑</span>
      </button>
    </>
  );
}

export default ScrollChrome;
