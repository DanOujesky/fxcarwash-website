import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { download } from "./adminApi";
import { Section } from "./ui";

const iso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export default function ExportsTab() {
  const { showToast } = useToast();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const [to, setTo] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 0)));
  const [busy, setBusy] = useState<string | null>(null);

  const presets: [string, () => [Date, Date]][] = [
    ["Minulý měsíc", () => [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)]],
    ["Tento měsíc", () => [new Date(now.getFullYear(), now.getMonth(), 1), now]],
    ["Letos", () => [new Date(now.getFullYear(), 0, 1), now]],
    ["Loni", () => [new Date(now.getFullYear() - 1, 0, 1), new Date(now.getFullYear() - 1, 11, 31)]],
  ];

  const get = async (key: string, path: string, name: string) => {
    setBusy(key);
    try {
      await download(path, name);
    } catch (e: any) {
      showToast({ type: "error", title: "Export se nezdařil", message: e.message });
    } finally {
      setBusy(null);
    }
  };

  const range = `from=${from}&to=${to}`;

  return (
    <>
      <Section title="Exporty" sub="Soubory CSV se otevřou v Excelu (oddělovač středník, čeština v pořádku).">
        <div className="quick-filters">
          {presets.map(([label, fn]) => (
            <button
              key={label}
              type="button"
              className="chip-btn"
              onClick={() => {
                const [a, b] = fn();
                setFrom(iso(a));
                setTo(iso(b));
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="exp-from">Od</label>
            <input id="exp-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="exp-to">Do</label>
            <input id="exp-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        <ul className="export-list">
          <li>
            <div>
              <strong>Doklady pro účetnictví</strong>
              <p className="muted">Faktury a dobropisy za období: číslo, datum, DUZP, odběratel, IČ/DIČ, základ, DPH, celkem.</p>
            </div>
            <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => get("inv", `/admin/export/invoices.csv?${range}`, "doklady.csv")}>
              {busy === "inv" ? "Připravuji…" : "Stáhnout CSV"}
            </button>
          </li>
          <li>
            <div>
              <strong>Objednávky</strong>
              <p className="muted">Všechny objednávky za období včetně položek, karet, stavu a vrácených částek.</p>
            </div>
            <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => get("ord", `/admin/export/orders.csv?${range}`, "objednavky.csv")}>
              {busy === "ord" ? "Připravuji…" : "Stáhnout CSV"}
            </button>
          </li>
          <li>
            <div>
              <strong>Zákazníci</strong>
              <p className="muted">Všichni registrovaní zákazníci (bez ohledu na období), včetně souhlasu s novinkami a čísel karet.</p>
            </div>
            <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => get("cus", "/admin/export/customers.csv", "zakaznici.csv")}>
              {busy === "cus" ? "Připravuji…" : "Stáhnout CSV"}
            </button>
          </li>
        </ul>
        <p className="field-hint">Export zákazníků obsahuje osobní údaje – nesdílejte ho a po použití smažte. Každý export se zapisuje do historie.</p>
      </Section>
    </>
  );
}
