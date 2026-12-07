import { Fragment, useCallback, useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api, CARD_STATUS, czk, date } from "./adminApi";
import { Badge, Empty, Loading, Pager, Section } from "./ui";
import CardActions from "./CardActions";

type CardRow = {
  id: string;
  number: string;
  identifier: string;
  credit: number;
  status: string;
  assignedAt: string | null;
  createdAt: string;
  userId: string | null;
  user: { id: string; firstName: string; lastName: string; email: string } | null;
};

type Resp = { page: number; pageSize: number; total: number; counts: Record<string, number>; cards: CardRow[] };

export default function CardsTab({ params, setParams, openCustomer }: { params: URLSearchParams; setParams: (p: Record<string, string | null>) => void; openCustomer: (id: string) => void }) {
  const { showToast } = useToast();
  const qParam = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const page = Number(params.get("page") ?? 1);
  const [q, setQ] = useState(qParam);
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const [csv, setCsv] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; existing: number; invalid: string[] } | null>(null);
  const [reclaim, setReclaim] = useState("");
  const [reclaiming, setReclaiming] = useState(false);

  const load = useCallback(() => {
    const s = new URLSearchParams();
    if (qParam) s.set("q", qParam);
    if (status) s.set("status", status);
    if (page > 1) s.set("page", String(page));
    api<Resp>(`/admin/cards?${s}`).then(setData).catch((e) => setError(e.message));
  }, [qParam, status, page]);
  useEffect(load, [load]);

  const doImport = async () => {
    if (!csv.trim()) return showToast({ type: "warning", title: "Prázdné CSV", message: "Vložte řádky ve tvaru číslo,identifikátor" });
    setImporting(true);
    setImportResult(null);
    try {
      const r = await api<{ imported: number; existing: number; invalid: string[] }>("/admin/cards/import", { method: "POST", body: { csv } });
      setImportResult(r);
      showToast({ type: "success", title: "Import dokončen", message: `Nových karet: ${r.imported}` });
      if (r.imported > 0) setCsv("");
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba importu", message: e.message });
    } finally {
      setImporting(false);
    }
  };

  const doReclaim = async () => {
    if (!reclaim.trim()) return;
    if (!window.confirm(`Vrátit kartu ${reclaim.trim()} do skladu? Zmizí zákazníkovi z účtu a její kredit se v systému vynuluje.`)) return;
    setReclaiming(true);
    try {
      const r = await api<{ message: string }>("/admin/cards/reclaim", { method: "POST", body: { cardNumber: reclaim.trim() } });
      showToast({ type: "success", title: "Hotovo", message: r.message });
      setReclaim("");
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setReclaiming(false);
    }
  };

  const counts = data?.counts ?? {};
  const filters: [string, string, number | undefined][] = [
    ["", "Všechny", data ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined],
    ["FREE", "Volné ve skladu", undefined],
    ["ASSIGNED", "Aktivní", counts.ASSIGNED],
    ["BLOCKED", "Blokované", counts.BLOCKED],
    ["LOST", "Ztracené", counts.LOST],
  ];

  return (
    <>
      <Section title="Karty">
        <div className="quick-filters">
          {filters.map(([val, label, n]) => (
            <button key={val} type="button" className={`chip-btn${status === val ? " is-on" : ""}`} onClick={() => setParams({ status: val || null, page: null })}>
              {label}
              {n !== undefined ? ` (${n})` : ""}
            </button>
          ))}
        </div>
        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({ q: q.trim() || null, page: null });
          }}
        >
          <div className="field filter-search">
            <label htmlFor="card-q">Hledat</label>
            <input id="card-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Číslo karty, identifikátor, e-mail nebo příjmení" />
          </div>
          <button type="submit" className="btn btn-white btn-sm">
            Hledat
          </button>
        </form>

        {error && <p className="form-error is-danger">{error}</p>}
        {!data ? (
          <Loading />
        ) : data.cards.length === 0 ? (
          <Empty>Žádné karty.</Empty>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Číslo</th>
                  <th>Stav</th>
                  <th>Zákazník</th>
                  <th className="num">Kredit</th>
                  <th className="num hide-sm">Přiřazena</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.cards.map((c) => (
                  <Fragment key={c.id}>
                    <tr>
                      <td className="mono">{c.number}</td>
                      <td>
                        <Badge tone={c.status === "IN_STOCK" && c.userId ? "warn" : CARD_STATUS[c.status]?.tone}>
                          {c.status === "IN_STOCK" && c.userId ? "Rezervovaná" : CARD_STATUS[c.status]?.label}
                        </Badge>
                      </td>
                      <td>
                        {c.user ? (
                          <button type="button" className="text-link" onClick={() => openCustomer(c.user!.id)}>
                            {c.user.firstName} {c.user.lastName}
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num">{c.userId ? czk(c.credit) : "—"}</td>
                      <td className="num muted hide-sm">{c.assignedAt ? date(c.assignedAt) : "—"}</td>
                      <td className="num">
                        {c.userId && c.status !== "IN_STOCK" && (
                          <button type="button" className="text-link" onClick={() => setExpanded(expanded === c.id ? null : c.id)}>
                            {expanded === c.id ? "Zavřít" : "Akce"}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded === c.id && (
                      <tr className="row-expanded">
                        <td colSpan={6}>
                          <CardActions card={c} onDone={load} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setParams({ page: String(p) })} />}
      </Section>

      <Section title="Import karet" sub="Jeden řádek = jedna karta: číslo karty a identifikátor čipu oddělené čárkou nebo středníkem. Hlavičku můžete nechat.">
        <div className="field">
          <label htmlFor="csv">Data karet</label>
          <textarea id="csv" className="mono-area" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"number,identifier\n071,4251023030\n072,4251023031"} rows={6} />
        </div>
        <div className="actions" style={{ marginTop: 0, alignItems: "center" }}>
          <button type="button" className="btn btn-white btn-sm" onClick={doImport} disabled={importing}>
            {importing ? "Importuji…" : "Importovat"}
          </button>
          {importResult && (
            <span className="result-inline">
              Nových: <strong>{importResult.imported}</strong> · už existovalo: <strong>{importResult.existing}</strong>
              {importResult.invalid.length > 0 && (
                <>
                  {" "}
                  · chybné řádky: <strong>{importResult.invalid.join(", ")}</strong>
                </>
              )}
            </span>
          )}
        </div>
      </Section>

      <Section title="Vrátit kartu do skladu" sub="Karta zmizí zákazníkovi z účtu a bude znovu k prodeji. Použijte např. když zákazník kartu vrátí.">
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            doReclaim();
          }}
        >
          <div className="field">
            <label htmlFor="reclaim">Číslo karty</label>
            <input id="reclaim" value={reclaim} onChange={(e) => setReclaim(e.target.value)} placeholder="např. 065" />
          </div>
          <button type="submit" className="btn btn-white btn-sm" disabled={reclaiming}>
            {reclaiming ? "Vracím…" : "Vrátit do skladu"}
          </button>
        </form>
      </Section>
    </>
  );
}
