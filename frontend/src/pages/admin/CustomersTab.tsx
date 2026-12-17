import { useCallback, useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api, CARD_STATUS, czk, date, dateTime, ORDER_STATUS, SHIPPING_STATUS } from "./adminApi";
import { Badge, Drawer, Empty, KV, Loading, Pager, Section } from "./ui";
import CardActions from "./CardActions";

type CustomerRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: string;
  discount: number;
  companyName: string | null;
  createdAt: string;
  cardCount: number;
  orderCount: number;
  totalSpent: number;
};

export default function CustomersTab({ params, setParams }: { params: URLSearchParams; setParams: (p: Record<string, string | null>) => void }) {
  const qParam = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1);
  const openId = params.get("customer");
  const [q, setQ] = useState(qParam);
  const [data, setData] = useState<{ page: number; pageSize: number; total: number; customers: CustomerRow[] } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    const s = new URLSearchParams();
    if (qParam) s.set("q", qParam);
    if (page > 1) s.set("page", String(page));
    api(`/admin/customers?${s}`).then(setData).catch((e) => setError(e.message));
  }, [qParam, page]);
  useEffect(load, [load]);

  return (
    <>
      <Section title="Zákazníci" sub={data ? `${data.total} účtů` : undefined}>
        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({ q: q.trim() || null, page: null });
          }}
        >
          <div className="field filter-search">
            <label htmlFor="cust-q">Hledat</label>
            <input id="cust-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jméno, e-mail, telefon, firma, IČ, číslo karty…" />
          </div>
          <button type="submit" className="btn btn-white btn-sm">
            Hledat
          </button>
        </form>
        {error && <p className="form-error is-danger">{error}</p>}
        {!data ? (
          <Loading />
        ) : data.customers.length === 0 ? (
          <Empty>Nikdo neodpovídá hledání.</Empty>
        ) : (
          <div className="table-scroll">
            <table className="data-table data-table--click">
              <thead>
                <tr>
                  <th>Zákazník</th>
                  <th className="hide-sm">Telefon</th>
                  <th className="num">Karty</th>
                  <th className="num">Bonus</th>
                  <th className="num hide-sm">Útrata</th>
                  <th className="num hide-sm">Registrace</th>
                </tr>
              </thead>
              <tbody>
                {data.customers.map((c) => (
                  <tr key={c.id} onClick={() => setParams({ customer: c.id })} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setParams({ customer: c.id })}>
                    <td>
                      <div>
                        {c.firstName} {c.lastName} {c.role === "ADMIN" && <Badge tone="info">Admin</Badge>}
                      </div>
                      <div className="muted">{c.companyName ? `${c.companyName} · ${c.email}` : c.email}</div>
                    </td>
                    <td className="hide-sm muted">{c.phone ?? "—"}</td>
                    <td className="num">{c.cardCount}</td>
                    <td className="num">{c.discount} %</td>
                    <td className="num hide-sm">{czk(c.totalSpent)}</td>
                    <td className="num muted hide-sm">{date(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setParams({ page: String(p) })} />}
      </Section>

      {openId && <CustomerDetail id={openId} onClose={() => setParams({ customer: null })} onChanged={load} openOrder={(oid) => setParams({ tab: "objednavky", order: oid, customer: null, q: null, page: null })} />}
    </>
  );
}

type CustomerDetailData = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: string;
  discount: number;
  marketingConsent: boolean;
  address: string | null;
  city: string | null;
  zipCode: string | null;
  companyName: string | null;
  companyICO: string | null;
  companyDIC: string | null;
  createdAt: string;
  deletedAt: string | null;
  cards: { id: string; number: string; credit: number; status: string; assignedAt: string | null }[];
  orders: { id: string; orderIdentifier: number; createdAt: string; totalPrice: number; refundedAmount: number; status: string; shippingStatus: string }[];
};

type CreditLog = { id: string; amount: number; balanceAfter: number; type: string; reason: string | null; createdAt: string; card: { number: string } };

export function CustomerDetail({ id, onClose, onChanged, openOrder }: { id: string; onClose: () => void; onChanged: () => void; openOrder: (id: string) => void }) {
  const { showToast } = useToast();
  const [c, setC] = useState<CustomerDetailData | null>(null);
  const [logs, setLogs] = useState<CreditLog[]>([]);
  const [error, setError] = useState("");
  const [discount, setDiscount] = useState("");
  const [assign, setAssign] = useState({ open: false, cardNumber: "", credit: "0", reason: "" });
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ customer: CustomerDetailData; creditLogs: CreditLog[] }>(`/admin/customers/${id}`)
      .then((d) => {
        setC(d.customer);
        setLogs(d.creditLogs);
        setDiscount(String(d.customer.discount));
      })
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  const run = async (key: string, fn: () => Promise<{ message?: string }>) => {
    setBusy(key);
    try {
      const r = await fn();
      showToast({ type: "success", title: "Hotovo", message: r.message ?? "Uloženo" });
      load();
      onChanged();
      return true;
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <Drawer title={c ? `${c.firstName} ${c.lastName}` : "Zákazník"} kicker={c ? `Zákazník od ${date(c.createdAt)}` : undefined} onClose={onClose}>
      {error && <p className="form-error is-danger">{error}</p>}
      {!c ? (
        !error && <Loading />
      ) : (
        <div className="detail-stack">
          <KV
            rows={[
              ["E-mail", <a href={`mailto:${c.email}`}>{c.email}</a>],
              ["Telefon", c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : "—"],
              ["Adresa", c.address ? `${c.address}, ${c.zipCode ?? ""} ${c.city ?? ""}` : "—"],
              ["Firma", c.companyName ? `${c.companyName}${c.companyICO ? `, IČ ${c.companyICO}` : ""}${c.companyDIC ? `, DIČ ${c.companyDIC}` : ""}` : "—"],
              ["Novinky e-mailem", c.marketingConsent ? "Souhlasí" : "Nesouhlasí"],
            ]}
          />

          <div>
            <h3 className="subhead">Věrnostní bonus</h3>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                run("discount", () => api(`/admin/customers/${id}`, { method: "PATCH", body: { discount: Number(discount) } }));
              }}
            >
              <div className="field">
                <label htmlFor="disc">Bonus kreditu při nákupu (%)</label>
                <input id="disc" type="number" min={0} max={50} step={1} value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-white btn-sm" disabled={!!busy || discount === String(c.discount)}>
                Uložit bonus
              </button>
            </form>
            <p className="field-hint">Např. 10 % = při dobití 1 000 Kč připíšeme 1 100 Kč. Platí pro další nákupy.</p>
          </div>

          <div>
            <h3 className="subhead">Karty ({c.cards.length})</h3>
            {c.cards.length === 0 ? (
              <Empty>Zákazník zatím nemá žádnou kartu.</Empty>
            ) : (
              <ul className="detail-items">
                {c.cards.map((card) => (
                  <li key={card.id} className="detail-items--card">
                    <div className="detail-card-head">
                      <div>
                        <strong className="mono">{card.number}</strong> <Badge tone={CARD_STATUS[card.status]?.tone}>{CARD_STATUS[card.status]?.label}</Badge>
                        <p className="muted">{card.assignedAt ? `Přiřazena ${date(card.assignedAt)}` : ""}</p>
                      </div>
                      <div className="num">{czk(card.credit)}</div>
                    </div>
                    <CardActions card={card} onDone={load} />
                  </li>
                ))}
              </ul>
            )}
            {!c.deletedAt &&
              (assign.open ? (
                <form
                  className="assign-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await run("assign", () =>
                      api(`/admin/customers/${id}/assign-card`, { method: "POST", body: { cardNumber: assign.cardNumber, credit: Number(assign.credit), reason: assign.reason } }),
                    );
                    if (ok) setAssign({ open: false, cardNumber: "", credit: "0", reason: "" });
                  }}
                >
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="assign-num">Číslo karty (prázdné = další volná)</label>
                      <input id="assign-num" value={assign.cardNumber} onChange={(e) => setAssign({ ...assign, cardNumber: e.target.value })} placeholder="např. 071" />
                    </div>
                    <div className="field">
                      <label htmlFor="assign-credit">Počáteční kredit (Kč)</label>
                      <input id="assign-credit" type="number" min={0} value={assign.credit} onChange={(e) => setAssign({ ...assign, credit: e.target.value })} />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="assign-reason">Důvod</label>
                    <input id="assign-reason" value={assign.reason} onChange={(e) => setAssign({ ...assign, reason: e.target.value })} placeholder="např. Prodej na místě, náhrada ztracené karty" />
                  </div>
                  <div className="actions">
                    <button type="submit" className="btn btn-white btn-sm" disabled={!!busy}>
                      {busy === "assign" ? "Přiřazuji…" : "Přiřadit kartu"}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssign({ ...assign, open: false })}>
                      Zrušit
                    </button>
                  </div>
                </form>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => setAssign({ ...assign, open: true })}>
                  Přiřadit kartu ze skladu…
                </button>
              ))}
          </div>

          <div>
            <h3 className="subhead">Objednávky ({c.orders.length})</h3>
            {c.orders.length === 0 ? (
              <Empty>Žádné objednávky.</Empty>
            ) : (
              <table className="data-table data-table--click">
                <tbody>
                  {c.orders.map((o) => (
                    <tr key={o.id} onClick={() => openOrder(o.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openOrder(o.id)}>
                      <td className="mono">{o.orderIdentifier}</td>
                      <td>
                        <div className="badges">
                          <Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label}</Badge>
                          {o.shippingStatus !== "NOT_REQUIRED" && o.status !== "REFUNDED" && <Badge tone={SHIPPING_STATUS[o.shippingStatus]?.tone}>{SHIPPING_STATUS[o.shippingStatus]?.label}</Badge>}
                        </div>
                      </td>
                      <td className="num">{czk(o.totalPrice)}</td>
                      <td className="num muted">{date(o.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {logs.length > 0 && (
            <div>
              <h3 className="subhead">Pohyby kreditu</h3>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Datum</th>
                    <th>Karta</th>
                    <th>Typ</th>
                    <th className="num">Částka</th>
                    <th className="num">Zůstatek</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="muted">{dateTime(l.createdAt)}</td>
                      <td className="mono">{l.card.number}</td>
                      <td>
                        {l.type === "ORDER" ? "Nákup" : l.type === "MANUAL" ? "Ruční úprava" : "Převod"}
                        {l.reason && <div className="muted">{l.reason}</div>}
                      </td>
                      <td className="num">
                        {l.amount > 0 ? "+" : ""}
                        {czk(l.amount)}
                      </td>
                      <td className="num muted">{czk(l.balanceAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="field-hint">Zobrazují se dobití a ruční úpravy. Útraty na mycích boxech jsou vidět v Nayaxu.</p>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
