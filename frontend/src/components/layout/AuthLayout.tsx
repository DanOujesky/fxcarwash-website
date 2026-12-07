import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import PageShell from "./PageShell";

const PERKS = [
  ["Zvýhodněný kredit", "V rámci věrnostního programu získáte bonus v podobě kreditu navíc."],
  ["Dobití online", "Kredit 500 – 10 000 Kč dobijete kdykoli, platba kartou přes zabezpečenou bránu."],
  ["Přehled karet", "Zůstatky, blokace ztracené karty a historie na jednom místě."],
];

type AuthLayoutProps = {
  title: string;
  heading: string;
  lead?: ReactNode;
  children: ReactNode;
};

/** Sign-in / sign-up screens: F.X. karty pitch on the left, the form panel on the right. */
function AuthLayout({ title, heading, lead, children }: AuthLayoutProps) {
  return (
    <PageShell title={title} kicker="F.X. karty" heading={heading} lead={lead}>
      <div className="auth-grid">
        <div className="auth-copy reveal">
          <p className="lead">
            Po registraci nabízíme možnost objednání zvýhodněných předplacených karet, které můžete využít na služby
            našeho mycího centra.
          </p>
          <p>Lze objednat novou kartu či opakovaně dobíjet stávající karty.</p>
          <ul className="auth-perks">
            {PERKS.map(([t, d]) => (
              <li key={t}>
                <span className="firmy-check" aria-hidden="true"></span>
                <span>
                  <strong>{t}</strong>
                  <br />
                  {d}
                </span>
              </li>
            ))}
          </ul>
          <p style={{ marginTop: 28 }}>
            Seznámit se s podmínkami e-shopu můžete v{" "}
            <Link to="/obchodni-podminky" className="link-underline">
              obchodních podmínkách
            </Link>
            .
          </p>
        </div>
        <div className="panel-box reveal">{children}</div>
      </div>
    </PageShell>
  );
}

export default AuthLayout;
