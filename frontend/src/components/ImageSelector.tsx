import { useRef, useState, type TouchEvent } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "./Icons";

type ImageSelectorProps = {
  image: string[];
  alt?: string;
};

const API_URL = import.meta.env.VITE_API_URL;

export function resolveImageUrl(name: string): string {
  if (name.startsWith("/") || name.startsWith("http://") || name.startsWith("https://")) return name;
  return `${API_URL}/uploads/${name}`;
}

/** Cross-fading photo gallery used inside the news timeline frames. */
function ImageSelector({ image, alt = "" }: ImageSelectorProps) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const images = image ?? [];
  if (images.length === 0) {
    return (
      <div className="gallery">
        <div className="gallery-empty">Bez fotografie</div>
      </div>
    );
  }

  const count = images.length;
  const safe = Math.min(index, count - 1);
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  const onTouchStart = (e: TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (!touchStart.current) return;
    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    touchStart.current = null;
  };

  return (
    <div className="gallery" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {images.map((src, i) =>
        failed[i] ? null : (
          <img
            key={`${src}-${i}`}
            src={resolveImageUrl(src)}
            alt={i === safe ? alt : ""}
            className={i === safe ? "is-active" : undefined}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setFailed((p) => ({ ...p, [i]: true }))}
          />
        ),
      )}
      {failed[safe] && <div className="gallery-empty">Fotografii nelze načíst</div>}
      {count > 1 && (
        <>
          <span className="gallery-count">
            {String(safe + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
          <div className="gallery-nav">
            <button type="button" className="gallery-btn" onClick={() => go(-1)} aria-label="Předchozí fotografie">
              <ArrowLeftIcon />
            </button>
            <button type="button" className="gallery-btn" onClick={() => go(1)} aria-label="Další fotografie">
              <ArrowRightIcon />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default ImageSelector;
