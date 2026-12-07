import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageShell from "../components/layout/PageShell";
import { CheckIcon } from "../components/Icons";
import { useCart } from "../context/CartContext";

function PaymentSuccessPage() {
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState<number | string | null>(null);
  const sessionId = searchParams.get("session_id");
  const { clearCart } = useCart();

  useEffect(() => {
    localStorage.removeItem("order");
    clearCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const fetchOrder = async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/payment/order-by-session/${sessionId}`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (alive) setOrderNumber(data.orderIdentifier);
          return;
        }
      } catch {
        /* retry below */
      }
      attempts++;
      if (alive && attempts < 10) timer = setTimeout(fetchOrder, 2000);
    };
    fetchOrder();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [sessionId]);

  return (
    <PageShell title="Platba proběhla úspěšně" width="narrow">
      <div className="result-wrap">
        <div className="result panel-box reveal">
          <span className="result-icon" aria-hidden="true">
            <CheckIcon />
          </span>
          <p className="result-label">Objednávka přijata</p>
          <h1 className="result-title">Děkujeme za nákup</h1>
          <p className="result-text">
            Platba proběhla úspěšně. Potvrzení a daňový doklad jsme poslali na Váš e-mail.
          </p>
          {orderNumber && (
            <p className="result-code">
              <span>Číslo objednávky</span>
              <strong>{orderNumber}</strong>
            </p>
          )}
          <div className="actions actions--stack">
            <Link to="/moje-karty" className="btn btn-white">
              Moje karty <span aria-hidden="true">→</span>
            </Link>
            <Link to="/horni-briza" className="btn btn-ghost">
              Zpět na web
            </Link>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

export default PaymentSuccessPage;
