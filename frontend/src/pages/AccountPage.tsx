import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import CustomCard from "../components/CustomCard";
import PageShell from "../components/layout/PageShell";
import AccountBar from "../components/layout/AccountBar";
import PageLoader from "../components/PageLoader";
import { formatCurrency } from "../utils/formater";

function AccountPage() {
  const { user, loading, refreshCards, checkAuth } = useAuth();
  const [claimOpen, setClaimOpen] = useState(false);
  const [claim, setClaim] = useState({ number: "", code: "" });
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [voucherBusy, setVoucherBusy] = useState<string | null>(null);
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

  const submitClaim = async (e: FormEvent) => {
    e.preventDefault();
    setClaimBusy(true);
    setClaimError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/cards/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(claim),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fieldMsg = data.errors ? Object.values(data.errors).flat()[0] : null;
        setClaimError((fieldMsg as string) || data.error || "Kartu se nepodařilo přidat.");
        return;
      }
      showToast({ type: "success", title: "Karta přidána", message: data.message });
      setClaim({ number: "", code: "" });
      setClaimOpen(false);
      await checkAuth();
    } catch {
      setClaimError("Nepodařilo se spojit se serverem.");
    } finally {
      setClaimBusy(false);
    }
  };

  const downloadVoucher = async (number: string) => {
    setVoucherBusy(number);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/cards/${encodeURIComponent(number)}/voucher`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `darkovy-poukaz-${number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      showToast({ type: "error", title: "Chyba", message: "Poukaz se nepodařilo stáhnout." });
    } finally {
      setVoucherBusy(null);
    }
  };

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
                  {card.giftTo && card.claimCode && (
                    <div className="gift-note">
                      <p>
                        <strong>Dárek pro {card.giftTo}</strong> · zatím nepředáno
                      </p>
                      <p className="field-hint">
                        Kód pro převzetí: <code>{card.claimCode.slice(0, 4)}-{card.claimCode.slice(4)}</code>. Jakmile si ho
                        obdarovaný přidá do účtu, karta se přesune k němu.
                      </p>
                      <button type="button" className="text-link" onClick={() => downloadVoucher(card.number)} disabled={voucherBusy === card.number}>
                        {voucherBusy === card.number ? "Připravuji…" : "Stáhnout dárkový poukaz (PDF)"}
                      </button>
                    </div>
                  )}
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
          <div className="reveal">
          <div className={`side-action side-action--form${claimOpen ? " is-open" : ""}`}>
            {claimOpen ? (
              <form onSubmit={submitClaim} noValidate className="claim-form">
                <span className="side-action-title">Přidat dárkovou kartu</span>
                <div className="field">
                  <label htmlFor="claim-number">Číslo karty</label>
                  <input
                    id="claim-number"
                    inputMode="numeric"
                    autoComplete="off"
                    value={claim.number}
                    onChange={(e) => setClaim({ ...claim, number: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="claim-code">Kód pro převzetí</label>
                  <input
                    id="claim-code"
                    autoComplete="off"
                    placeholder="XXXX-XXXX"
                    value={claim.code}
                    onChange={(e) => setClaim({ ...claim, code: e.target.value.toUpperCase() })}
                  />
                </div>
                {claimError && <p className="field-error">{claimError}</p>}
                <div className="actions">
                  <button type="submit" className="btn btn-white btn-sm" disabled={claimBusy || !claim.number || !claim.code}>
                    {claimBusy ? "Přidávám…" : "Přidat kartu"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClaimOpen(false)}>
                    Zrušit
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="side-action-inner" onClick={() => setClaimOpen(true)}>
                <span>
                  <span className="side-action-title">Dostali jste kartu darem?</span>
                  <span className="side-action-text">Přidejte si ji do účtu kódem z dárkového poukazu.</span>
                </span>
                <span className="side-action-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            )}
          </div>
          </div>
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
