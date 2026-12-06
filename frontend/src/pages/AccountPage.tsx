import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import CustomCard from "../components/CustomCard";
import PageShell from "../components/layout/PageShell";
import AccountBar from "../components/layout/AccountBar";
import PageLoader from "../components/PageLoader";
import { formatCurrency } from "../utils/formater";

function AccountPage() {
  const { user, loading, refreshCards } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
    else if (!loading && user && user.role === "ADMIN") navigate("/admin", { replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!loading && user && user.role !== "ADMIN") refreshCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  if (loading || !user) return <PageLoader />;

  const cards = [...(user.cards ?? [])].sort((a, b) => Number(a.number) - Number(b.number));
  const totalCredit = cards.reduce((sum, c) => sum + (Number(c.credit) || 0), 0);

  const goTopUp = () => {
    if (cards.length < 1) {
      showToast({ type: "warning", title: "Nemáte F.X. kartu", message: "Nejdříve si musíte objednat F.X. kartu." });
      return;
    }
    navigate("/dobit-kartu");
  };

  return (
    <PageShell title="Moje karty" kicker="Můj účet" heading="Moje karty">
      <AccountBar />
      <div className="account-grid">
        <section aria-labelledby="cards-title">
          <h2 className="subhead" id="cards-title">
            {cards.length > 0
              ? `Karty (${cards.length}) · celkem ${formatCurrency(totalCredit)}`
              : "Karty"}
          </h2>
          {cards.length > 0 ? (
            <div className="fxcards">
              {cards.map((card) => (
                <div className="reveal" key={card.id}>
                  <CustomCard
                    credit={card.credit}
                    number={card.number}
                    status={card.status === "ASSIGNED" ? 1 : 2}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state reveal">
              <h3>Zatím nemáte žádnou F.X. kartu</h3>
              <p>Objednejte si první kartu — přijde poštou zdarma, nebo si ji vyzvednete přímo v mycím centru.</p>
              <div className="actions">
                <Link to="/objednat-kartu" className="btn btn-white">
                  Objednat kartu <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          )}
          {cards.length > 0 && (
            <p className="field-hint" style={{ marginTop: 16 }}>
              Ztratili jste kartu? Zablokujte ji tlačítkem u karty — kredit zůstane zachován. Kartu můžete kdykoli zase
              odblokovat.
            </p>
          )}
        </section>

        <aside className="side-actions" aria-label="Akce">
          <Link to="/objednat-kartu" className="side-action side-action--primary reveal">
            <span>
              <span className="side-action-title">Chci F.X. kartu</span>
              <span className="side-action-text">Nová předplacená karta s kreditem dle Vašeho výběru.</span>
            </span>
            <span className="side-action-arrow" aria-hidden="true">
              →
            </span>
          </Link>
          <button type="button" className="side-action reveal" onClick={goTopUp}>
            <span>
              <span className="side-action-title">Dobít kredit</span>
              <span className="side-action-text">Dobití 500 – 10 000 Kč na kteroukoli z Vašich karet.</span>
            </span>
            <span className="side-action-arrow" aria-hidden="true">
              →
            </span>
          </button>
          <Link to="/kosik" className="side-action reveal">
            <span>
              <span className="side-action-title">Košík</span>
              <span className="side-action-text">Dokončete rozpracovanou objednávku.</span>
            </span>
            <span className="side-action-arrow" aria-hidden="true">
              →
            </span>
          </Link>
          <Link to="/profil" className="side-action reveal">
            <span>
              <span className="side-action-title">Osobní údaje</span>
              <span className="side-action-text">Kontakt a adresa pro doručení karet.</span>
            </span>
            <span className="side-action-arrow" aria-hidden="true">
              →
            </span>
          </Link>
        </aside>
      </div>
    </PageShell>
  );
}

export default AccountPage;
