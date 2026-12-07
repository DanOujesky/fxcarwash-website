import { useState } from "react";
import { useToast } from "../context/ToastContext";
import { formatCurrency } from "../utils/formater";

type CustomCardProps = {
  number: string;
  credit: number;
  /** Selectable row (dobití kreditu) — renders as a button. */
  onSelect?: () => void;
  isSelected?: boolean;
  /** 1 = active (ASSIGNED), 2 = blocked. When set, a block/unblock toggle is shown. */
  status?: number;
};

function CardVisual({ number }: { number: string }) {
  return (
    <div className="fxcard-visual" aria-hidden="true">
      <img src="/assets/images/logo_homepage.png" alt="" width={886} height={614} />
      <span>{number}</span>
    </div>
  );
}

function CustomCard({ number, credit, onSelect, isSelected, status }: CustomCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(status);
  const { showToast } = useToast();

  const toggleCardStatus = async () => {
    try {
      setIsLoading(true);
      const response = await fetch(`${import.meta.env.VITE_API_URL}/nayax/toggleCardStatus/${number}`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error(response.statusText);
      const next = currentStatus === 1 ? 2 : 1;
      setCurrentStatus(next);
      showToast({
        type: "success",
        title: next === 2 ? "Karta zablokována" : "Karta odblokována",
        message: `Karta č. ${number}`,
      });
    } catch (error) {
      console.error("Error toggling card status:", error);
      showToast({ type: "error", title: "Změna se nepovedla", message: "Zkuste to prosím znovu za chvíli." });
    } finally {
      setIsLoading(false);
    }
  };

  const info = (
    <div className="fxcard-info">
      <span className="fxcard-label">Číslo karty</span>
      <span className="fxcard-num">{number}</span>
      <span className="fxcard-credit">Kredit: {formatCurrency(credit)}</span>
    </div>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        className={`fxcard${isSelected ? " is-selected" : ""}`}
        onClick={onSelect}
        aria-pressed={!!isSelected}
      >
        <CardVisual number={number} />
        {info}
        <span className="fxcard-check" aria-hidden="true"></span>
      </button>
    );
  }

  const blocked = currentStatus === 2;

  return (
    <div className="fxcard">
      <CardVisual number={number} />
      {info}
      {status !== undefined && (
        <div className="fxcard-side">
          <span className={`fxcard-status${blocked ? " is-blocked" : ""}`}>{blocked ? "Zablokovaná" : "Aktivní"}</span>
          <button
            type="button"
            onClick={toggleCardStatus}
            disabled={isLoading}
            className={`btn btn-sm ${blocked ? "btn-white" : "btn-ghost"}`}
          >
            {blocked ? (isLoading ? "Odblokování…" : "Odblokovat") : isLoading ? "Blokování…" : "Zablokovat"}
          </button>
        </div>
      )}
    </div>
  );
}

export default CustomCard;
