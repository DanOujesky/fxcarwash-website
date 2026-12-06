import { Link, useSearchParams } from "react-router-dom";
import PageShell from "../components/layout/PageShell";
import { CloseIcon } from "../components/Icons";

function PaymentCanceledPage() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("id");

  return (
    <PageShell title="Platba zrušena" width="narrow">
      <div className="result-wrap">
        <div className="result panel-box reveal">
          <span className="result-icon result-icon--muted" aria-hidden="true">
            <CloseIcon />
          </span>
          <p className="result-label">Platba nedokončena</p>
          <h1 className="result-title">Platba byla zrušena</h1>
          <p className="result-text">
            Nic jsme Vám nestrhli. Pokud došlo k chybě, můžete objednávku zkusit zaplatit znovu — košík zůstal zachován.
          </p>
          {orderId && (
            <p className="result-code">
              <span>Číslo objednávky</span>
              <strong>{orderId}</strong>
            </p>
          )}
          <div className="actions actions--stack">
            <Link to="/kosik" className="btn btn-white">
              Zpět do košíku <span aria-hidden="true">→</span>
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

export default PaymentCanceledPage;
