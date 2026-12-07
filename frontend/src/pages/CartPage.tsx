import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../context/CartContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import CartPhaseDisplay from "../components/CartPhaseDisplay";
import QuantityInput from "../components/QuantityInput";
import OrderSummary from "../components/OrderSummary";
import { TrashIcon } from "../components/Icons";
import { formatCurrency } from "../utils/formater";

function CartPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { cart, totalPrice, updateCartQuantity, removeFromCart } = useCart();

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
  }, [loading, user, navigate]);

  if (loading || !user) return <PageLoader />;

  if (!cart || cart.length === 0) {
    return (
      <PageShell title="Košík" kicker="Objednávka" heading="Košík" width="mid">
        <div className="empty-state reveal">
          <h2>Košík je prázdný</h2>
          <p>Objednejte si novou F.X. kartu nebo dobijte kredit na některou ze svých karet.</p>
          <div className="actions">
            <Link to="/objednat-kartu" className="btn btn-white">
              Objednat kartu <span aria-hidden="true">→</span>
            </Link>
            <Link to="/moje-karty" className="btn btn-ghost">
              Moje karty
            </Link>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Košík"
      kicker="Objednávka"
      heading="Košík"
      back={{ to: "/moje-karty", label: "Zpět k nákupu" }}
      headExtra={<CartPhaseDisplay phaseNumber={1} />}
    >
      <div className="checkout-grid">
        <ul className="cart-list">
          {cart.map((item) => {
            const qty = item.quantity || 1;
            const bonusCredit = user.discount ? Math.round(item.credit * (1 + user.discount / 100)) : null;
            const isNewCard = !!item.shipping;
            return (
              <li key={item.temp_id} className="cart-item reveal">
                <div>
                  <span className="cart-item-tag">{isNewCard ? (item.gift ? "Dárková karta" : "Nová karta") : "Dobití kreditu"}</span>
                  <h3 className="cart-item-title">{item.name}</h3>
                  {item.gift && (
                    <p className="cart-item-meta">
                      Dárek pro <strong>{item.gift.to}</strong>
                      {item.gift.from ? <> · od {item.gift.from}</> : null}
                    </p>
                  )}
                  {!isNewCard && item.cardNumber && (
                    <p className="cart-item-meta">
                      Karta č. <strong>{item.cardNumber}</strong>
                    </p>
                  )}
                  <p className="cart-item-meta">
                    Kredit: <strong>{item.credit.toLocaleString("cs-CZ")}</strong>
                    {isNewCard && qty > 1 && <> na kartu · {qty} ks</>}
                  </p>
                  {isNewCard && (
                    <p className="cart-item-meta">
                      Doručení: <strong>{item.shipping === "op" ? "osobní převzetí" : "Česká pošta"}</strong>
                    </p>
                  )}
                  {bonusCredit !== null && (
                    <p className="cart-item-bonus">
                      Bonus {user.discount} % → {bonusCredit.toLocaleString("cs-CZ")} kreditů
                      {isNewCard && qty > 1 ? " na kartu" : ""}
                    </p>
                  )}
                </div>
                <div className="cart-item-side">
                  <span className="cart-item-price">{formatCurrency(item.price * qty)}</span>
                  {isNewCard && (
                    <QuantityInput
                      small
                      value={qty}
                      onChange={(n) => updateCartQuantity(item.temp_id, n)}
                      label="Počet karet"
                      max={20}
                    />
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => removeFromCart(item.temp_id)}
                    aria-label={`Odebrat: ${item.name}`}
                    title="Odebrat z košíku"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <OrderSummary totalPrice={totalPrice}>
          <div className="actions actions--stack">
            <button type="button" className="btn btn-white" onClick={() => navigate("/doprava")}>
              Pokračovat <span aria-hidden="true">→</span>
            </button>
            <Link to="/moje-karty" className="btn btn-ghost">
              Zpět k nákupu
            </Link>
          </div>
        </OrderSummary>
      </div>
    </PageShell>
  );
}

export default CartPage;
