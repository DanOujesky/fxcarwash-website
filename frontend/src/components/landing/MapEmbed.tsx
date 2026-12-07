import { useState } from "react";
import { Link } from "react-router-dom";
import { MAPS_EMBED } from "../../constants/site";

const KEY = "fx-map-consent";

/**
 * Mapa Google se načte až po kliknutí – do té doby k Googlu neodchází žádný
 * požadavek (cookies, IP adresa). Volbu si pamatujeme v prohlížeči.
 */
function MapEmbed() {
  const [allowed, setAllowed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });

  if (allowed) {
    return (
      <iframe
        className="map-embed"
        src={MAPS_EMBED}
        title="Mapa — F.X. CarWash, Horní Bříza"
        loading="lazy"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
      ></iframe>
    );
  }

  return (
    <div className="map-placeholder">
      <p className="map-placeholder-title">K Černému mostu, 330 12 Horní Bříza</p>
      <p className="map-placeholder-text">
        Mapa se načítá ze služby Google Maps, která může ukládat cookies.{" "}
        <Link to="/ochrana-osobnich-udaju" className="text-link">
          Více
        </Link>
      </p>
      <button
        type="button"
        className="btn btn-white btn-sm"
        onClick={() => {
          try {
            localStorage.setItem(KEY, "1");
          } catch {
            /* soukromý režim */
          }
          setAllowed(true);
        }}
      >
        Zobrazit mapu
      </button>
    </div>
  );
}

export default MapEmbed;
