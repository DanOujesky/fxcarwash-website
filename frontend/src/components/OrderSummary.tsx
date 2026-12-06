import type { ReactNode } from "react";
import { formatCurrency } from "../utils/formater";

type Props = {
  totalPrice: number;
  title?: string;
  /** Extra blocks (addresses, consent, buttons) rendered under the totals. */
  children?: ReactNode;
};

function OrderSummary({ totalPrice, title = "Souhrn objednávky", children }: Props) {
  return (
    <aside className="summary" aria-label={title}>
      <h2 className="summary-title">{title}</h2>
      <dl className="summary-rows">
        <div>
          <dt>Cena bez DPH</dt>
          <dd>{formatCurrency(totalPrice * 0.79)}</dd>
        </div>
        <div>
          <dt>DPH 21 %</dt>
          <dd>{formatCurrency(totalPrice * 0.21)}</dd>
        </div>
        <div>
          <dt>Doprava</dt>
          <dd>Zdarma</dd>
        </div>
      </dl>
      <div className="summary-total">
        <span>Celkem</span>
        <strong>{formatCurrency(totalPrice)}</strong>
      </div>
      {children}
    </aside>
  );
}

export default OrderSummary;
