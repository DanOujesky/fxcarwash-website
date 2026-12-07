import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import CartPhaseDisplay from "../components/CartPhaseDisplay";
import OrderSummary from "../components/OrderSummary";
import { AlertIcon, CheckIcon } from "../components/Icons";
import type { Order } from "../types/Order";
import { PRODUCT_ID } from "../constants/products";
import { formatCurrency } from "../utils/formater";

function OverviewPage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isAgreed, setIsAgreed] = useState(false);
  const [stockError, setStockError] = useState<{ message: string; availableCards: number } | null>(null);
  const [waitlistStatus, setWaitlistStatus] = useState<"idle" | "loading" | "joined" | "already">("idle");

  const order: Order | undefined = location.state?.order;

  const [promoOpen, setPromoOpen] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promo, setPromo] = useState<{
    code: string;
    label: string;
    type: "DISCOUNT_PERCENT" | "BONUS_PERCENT";
    discount: number;
    total: number;
    items: { name: string; price: number; credit: number; quantity: number }[];
  } | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
    else if (!order) navigate("/kosik", { replace: true });
  }, [loading, user, navigate, order]);

  if (loading || !user || !order) return <PageLoader />;

  const total = promo ? promo.total : order.price;

  const applyPromo = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!promoInput.trim()) return;
    setPromoBusy(true);
    setPromoError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/payment/promo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: promoInput, items: order.items }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromo(null);
        setPromoError(data.error || "Kód se nepodařilo uplatnit.");
        return;
      }
      setPromo(data);
      setPromoInput(data.code);
    } catch {
      setPromoError("Nepodařilo se spojit se serverem.");
    } finally {
      setPromoBusy(false);
    }
  };

  const handlePayment = async () => {
    setIsLoading(true);
    setStockError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/payment/create-checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: { ...order, price: total, promoCode: promo?.code ?? "" } }),
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        window.location.href = data.url;
        return;
      }
      if (data.promoError) {
        setPromo(null);
        setPromoOpen(true);
        setPromoError(data.error);
        showToast({ type: "error", title: "Slevový kód nelze použít", message: data.error });
        return;
      }
      if (data.outOfStock) {
        const availableCards = data.availableCards ?? 0;
        setStockError({ message: data.error, availableCards });
        showToast({
          type: "error",
          title: availableCards === 0 ? "Karty nejsou momentálně na skladě" : "Nedostatek karet na skladě",
          message: data.error,
          duration: 8000,
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        showToast({
          type: "error",
          title: "Chyba platby",
          message: data.error || "Nastala chyba při vytváření platební session. Zkuste to prosím znovu.",
        });
      }
    } catch (error) {
      console.error(error);
      showToast({ type: "error", title: "Chyba připojení", message: "Nepodařilo se připojit k serveru. Zkuste to prosím znovu." });
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinWaitlist = async () => {
    setWaitlistStatus("loading");
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/waitlist/join`, { method: "POST", credentials: "include" });
      const data = await res.json();
      if (data.alreadyJoined) {
        setWaitlistStatus("already");
      } else {
        setWaitlistStatus("joined");
        showToast({
          type: "success",
          title: "Zapsáno do pořadníku",
          message: "Jakmile budou karty opět skladem, dáme Vám vědět e-mailem.",
        });
      }
    } catch {
      setWaitlistStatus("idle");
      showToast({ type: "error", title: "Chyba", message: "Nepodařilo se zapsat do pořadníku. Zkuste to prosím znovu." });
    }
  };

  const handleGoingBack = () => {
    localStorage.setItem("order", JSON.stringify(order));
    navigate(order.address ? "/doprava" : "/kosik");
  };

  return (
    <PageShell
      title="Souhrn objednávky"
      kicker="Objednávka"
      heading="Souhrn objednávky"
      headExtra={<CartPhaseDisplay phaseNumber={3} />}
    >
      <div className="checkout-grid">
        <div>
          {stockError && (
            <div className="notice notice--error reveal" role="alert" style={{ marginBottom: 24 }}>
              <p className="notice-title">
                <AlertIcon />{" "}
                {stockError.availableCards === 0 ? "Karty nejsou momentálně na skladě" : "Nedostatek karet na skladě"}
              </p>
              <p>{stockError.message}</p>
              <hr className="panel-sep" />
              <p>Chcete být informováni, jakmile budou karty opět k dispozici?</p>
              {waitlistStatus === "joined" || waitlistStatus === "already" ? (
                <p>
                  <strong>
                    <CheckIcon />{" "}
                    {waitlistStatus === "already"
                      ? "Již jste v pořadníku — dáme Vám vědět e-mailem."
                      : "Zapsáno! Dáme Vám vědět e-mailem."}
                  </strong>
                </p>
              ) : (
                <div className="actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleJoinWaitlist} disabled={waitlistStatus === "loading"}>
                    {waitlistStatus === "loading" ? "Zapisuji…" : "Chci být informován(a)"}
                  </button>
                </div>
              )}
            </div>
          )}

          <ul className="cart-list">
            {order.items.map((item, idx) => {
              const isNewCard = item.id === PRODUCT_ID.NEW_CARD || !!item.shipping;
              const qty = item.quantity || 1;
              const priced = promo?.items[idx];
              const credit = priced ? priced.credit : Math.round(item.credit * (1 + (user.discount || 0) / 100));
              const linePrice = priced ? priced.price * qty : item.price * qty;
              return (
                <li key={item.temp_id} className="cart-item reveal">
                  <div>
                    <span className="cart-item-tag">{isNewCard ? (item.gift ? "Dárková karta" : "Nová karta") : "Dobití kreditu"}</span>
                    <h3 className="cart-item-title">
                      {isNewCard ? `${item.gift ? "Dárková " : ""}F.X. karta v hodnotě ${formatCurrency(item.price)}` : `Dobití kreditu ${formatCurrency(item.price)}`}
                    </h3>
                    {item.gift && (
                      <p className="cart-item-meta">
                        Dárek pro <strong>{item.gift.to}</strong>
                      </p>
                    )}
                    {!isNewCard && item.cardNumber && (
                      <p className="cart-item-meta">
                        Karta č. <strong>{item.cardNumber}</strong>
                      </p>
                    )}
                    {credit !== item.credit && (
                      <p className="cart-item-bonus">
                        Připíšeme {credit.toLocaleString("cs-CZ")} kreditů
                        {isNewCard && qty > 1 ? " na každou kartu" : ""}
                      </p>
                    )}
                  </div>
                  <div className="cart-item-side">
                    {priced && priced.price !== item.price && <s className="cart-item-old">{formatCurrency(item.price * qty)}</s>}
                    <span className="cart-item-price">{formatCurrency(linePrice)}</span>
                    <span className="cart-item-meta">{qty} ks</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <OrderSummary
          totalPrice={total}
          title="Souhrn"
          extraRows={
            promo
              ? [
                  promo.type === "DISCOUNT_PERCENT"
                    ? { label: `Sleva (${promo.code})`, value: `−${formatCurrency(promo.discount)}` }
                    : { label: `Akce ${promo.code}`, value: promo.label },
                ]
              : []
          }
        >
          <div className="summary-block promo-box">
            {promo ? (
              <p className="promo-applied">
                <CheckIcon /> Kód <strong>{promo.code}</strong> uplatněn – {promo.label.toLowerCase()}.{" "}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setPromo(null);
                    setPromoInput("");
                  }}
                >
                  Odebrat
                </button>
              </p>
            ) : promoOpen ? (
              <form className="promo-form" onSubmit={applyPromo} noValidate>
                <label htmlFor="promo-code" className="sr-only">
                  Slevový kód
                </label>
                <input
                  id="promo-code"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Slevový kód"
                  autoComplete="off"
                  autoCapitalize="characters"
                  maxLength={30}
                />
                <button type="submit" className="btn btn-ghost btn-sm" disabled={promoBusy || !promoInput.trim()}>
                  {promoBusy ? "Ověřuji…" : "Uplatnit"}
                </button>
                {promoError && <p className="field-error promo-error">{promoError}</p>}
              </form>
            ) : (
              <button type="button" className="text-link" onClick={() => setPromoOpen(true)}>
                Mám slevový kód
              </button>
            )}
          </div>
          <div className="summary-block">
            <h4>Kontaktní údaje</h4>
            <p>
              {user.firstName} {user.lastName}
              <br />
              {user.email}
              <br />
              {order.phone || user.phone}
            </p>
          </div>
          {order.address && (
            <div className="summary-block">
              <h4>Doručovací adresa</h4>
              <p>
                {order.address}
                <br />
                {order.zipCode} {order.city}
                <br />
                {order.country}
              </p>
            </div>
          )}
          {order.companyName && (
            <div className="summary-block">
              <h4>Fakturační údaje</h4>
              <p>
                {order.companyName}
                <br />
                {order.companyICO && (
                  <>
                    IČO: {order.companyICO}
                    {order.companyDIC ? ` · DIČ: ${order.companyDIC}` : ""}
                    <br />
                  </>
                )}
                {order.companyAddress}
                <br />
                {order.companyZipCode} {order.companyCity}
              </p>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={isAgreed} onChange={() => setIsAgreed((v) => !v)} />
            <span>
              Souhlasím s{" "}
              <Link to="/obchodni-podminky" target="_blank">
                obchodními podmínkami
              </Link>
            </span>
          </label>
          <div className="actions actions--stack">
            <button type="button" className="btn btn-white" onClick={handlePayment} disabled={!isAgreed || isLoading}>
              {isLoading ? "Přesměrování…" : `Zaplatit ${formatCurrency(total)}`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleGoingBack}>
              Zpět
            </button>
          </div>
          <p className="field-hint">Platba proběhne bezpečně přes platební bránu Stripe.</p>
        </OrderSummary>
      </div>
    </PageShell>
  );
}

export default OverviewPage;
