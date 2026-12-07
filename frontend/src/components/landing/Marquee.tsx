import { useEffect, useRef, useState } from "react";

const TEXT =
  "Automyčka Horní Bříza  •  Bezkontaktní mytí  •  3 samoobslužné mycí boxy  •  2 výkonné vysavače  •  Nonstop provoz 24/7  •  Platební i předplacené karty  •  Kousek od Plzně  •  ";

/** Endless ticker — always enough (even) copies to cover the viewport, seamless at -50%. */
function Marquee() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(4);

  useEffect(() => {
    const build = () => {
      const first = trackRef.current?.firstElementChild as HTMLElement | null;
      if (!first) return;
      const W = first.getBoundingClientRect().width || 1;
      let n = Math.ceil(window.innerWidth / W) + 2;
      if (n % 2) n += 1;
      setCopies(Math.max(4, n));
    };
    build();
    document.fonts?.ready.then(build);
    let t: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(build, 200);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track" ref={trackRef} style={{ animationDuration: `${(copies / 2) * 18}s` }}>
        {Array.from({ length: copies }, (_, i) => (
          <span key={i}>{TEXT}</span>
        ))}
      </div>
    </div>
  );
}

export default Marquee;
