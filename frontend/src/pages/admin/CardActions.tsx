import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api } from "./adminApi";

/** Úprava kreditu a změna stavu jedné karty (sdílené v detailu zákazníka a ve skladu karet). */
export default function CardActions({ card, onDone }: { card: { number: string; status: string; credit: number }; onDone: () => void }) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<null | "credit">(null);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (fn: () => Promise<{ message?: string }>) => {
    setBusy(true);
    try {
      const r = await fn();
      showToast({ type: "success", title: "Hotovo", message: r.message ?? "Uloženo" });
      setMode(null);
      setDelta("");
      setReason("");
      onDone();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status: string, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    call(() => api(`/admin/cards/${card.number}/status`, { method: "POST", body: { status } }));
  };

  if (card.status === "IN_STOCK") return null;

  return (
    <div className="card-actions">
      {mode === "credit" ? (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(delta);
            if (!window.confirm(`${n > 0 ? "Přičíst" : "Odečíst"} ${Math.abs(n)} Kč na kartě ${card.number}?`)) return;
            call(() => api(`/admin/cards/${card.number}/credit`, { method: "POST", body: { delta: n, reason } }));
          }}
        >
          <div className="field">
            <label htmlFor={`delta-${card.number}`}>Částka (+ přičíst, − odečíst)</label>
            <input id={`delta-${card.number}`} type="number" step={1} value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="např. 200 nebo -150" required />
          </div>
          <div className="field">
            <label htmlFor={`reason-${card.number}`}>Důvod</label>
            <input id={`reason-${card.number}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="např. Kompenzace za nefunkční box" required />
          </div>
          <button type="submit" className="btn btn-white btn-sm" disabled={busy}>
            {busy ? "Ukládám…" : "Uložit"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode(null)}>
            Zrušit
          </button>
        </form>
      ) : (
        <div className="news-admin-tools">
          <button type="button" onClick={() => setMode("credit")} disabled={busy}>
            Upravit kredit
          </button>
          {card.status === "ASSIGNED" && (
            <>
              <button type="button" onClick={() => setStatus("BLOCKED", `Zablokovat kartu ${card.number}? Na mycím boxu přestane fungovat.`)} disabled={busy}>
                Blokovat
              </button>
              <button type="button" className="is-danger" onClick={() => setStatus("LOST", `Označit kartu ${card.number} jako ztracenou? Karta se zablokuje.`)} disabled={busy}>
                Ztracená
              </button>
            </>
          )}
          {(card.status === "BLOCKED" || card.status === "LOST") && (
            <button type="button" onClick={() => setStatus("ASSIGNED", `Znovu aktivovat kartu ${card.number}?`)} disabled={busy}>
              Aktivovat
            </button>
          )}
        </div>
      )}
    </div>
  );
}
