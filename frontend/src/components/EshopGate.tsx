import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { isEshopAvailable } from "../utils/eshop";
import { usePageTitle } from "../hooks/usePageTitle";
import { ClockIcon } from "./Icons";
import { EMAIL, EMAIL_HREF, LANDING_PATH } from "../constants/site";

function EshopComingSoon() {
  usePageTitle("F.X. karty — připravujeme");
  return (
    <main className="solo solo--photo">
      <div className="solo-card">
        <Link to={LANDING_PATH} aria-label="F.X. CarWash">
          <img src="/assets/images/logo_homepage.png" alt="F.X. CarWash" className="solo-logo" width={886} height={614} />
        </Link>
        <span className="result-icon result-icon--muted" aria-hidden="true">
          <ClockIcon />
        </span>
        <p className="result-label">F.X. karty online</p>
        <h1 className="result-title">Připravujeme pro vás</h1>
        <p className="result-text">
          Online objednávky a dobíjení F.X. karet spustíme už brzy. Do té doby vám kartu rádi vyřídíme e-mailem na{" "}
          <a href={EMAIL_HREF} className="link-underline">
            {EMAIL}
          </a>
          .
        </p>
        <div className="actions">
          <Link to={LANDING_PATH} className="btn btn-white">
            Zpět na web <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function EshopGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  if (isEshopAvailable(location.search)) return <>{children}</>;
  return <EshopComingSoon />;
}
