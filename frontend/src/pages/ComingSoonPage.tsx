import { Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { LANDING_PATH } from "../constants/site";

function SoloCredit() {
  return (
    <span className="solo-credit">
      <span>Designed by</span>
      <a href="https://sfdigital.freedev.app" target="_blank" rel="noopener">
        <img src="/assets/images/SFDigital.svg" alt="S&F Digital" width={1635} height={684} loading="lazy" />
      </a>
    </span>
  );
}

/** /pripravujeme — the "already soon" teaser behind the gateway's right panel. */
export function ComingSoonPage() {
  usePageTitle("Již brzy");
  return (
    <main className="solo solo--photo">
      <div className="solo-card">
        <img className="solo-logo" src="/assets/images/logo_homepage.png" alt="F.X. CarWash" width={886} height={614} />
        <p className="result-label">F.X. CarWash</p>
        <h1 className="result-title">Již brzy</h1>
        <p className="result-text">Připravujeme pro Vás něco nového. Sledujte nás — již brzy se dozvíte více.</p>
        <div className="actions">
          <Link className="btn btn-white" to="/">
            Zpět na úvod <span aria-hidden="true">→</span>
          </Link>
          <Link className="btn btn-ghost" to={LANDING_PATH}>
            Navštívit myčku <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <SoloCredit />
    </main>
  );
}

/** Catch-all 404. */
export function NotFoundPage() {
  usePageTitle("Stránka nenalezena");
  return (
    <main className="solo">
      <div className="solo-card">
        <img className="solo-logo" src="/assets/images/logo_homepage.png" alt="F.X. CarWash" width={886} height={614} />
        <p className="result-label">Chyba 404</p>
        <h1 className="result-title">Stránka nenalezena</h1>
        <p className="result-text">
          Omlouváme se — tato stránka neexistuje nebo byla přesunuta. Vraťte se zpět a objevte více.
        </p>
        <div className="actions">
          <Link className="btn btn-white" to="/">
            Zpět na úvod <span aria-hidden="true">→</span>
          </Link>
          <Link className="btn btn-ghost" to={LANDING_PATH}>
            Navštívit myčku <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <SoloCredit />
    </main>
  );
}
