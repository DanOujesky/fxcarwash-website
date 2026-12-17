import { useCallback, useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api, czk, date, dateTime, download, ORDER_STATUS, SHIPPING_STATUS, AUDIT_LABELS } from "./adminApi";
import { Badge, Drawer, Empty, KV, Loading, Pager, Section } from "./ui";

type OrderRow = {
  id: string;
  orderIdentifier: number;
  orderFullNumber: string;
  createdAt: string;
  totalPrice: number;
  refundedAmount: number;
  status: string;
  shippingStatus: string;
  customerName: string;
  customerEmail: string;
  companyName: string | null;
  summary: string;
  pickup: boolean;
  hasProblem: boolean;
};

type ListResp = { page: number; pageSize: number; total: number; counts: { problems: number; toShip: number }; orders: OrderRow[] };

type Filters = { q: string; status: string; shipping: string; problems: string; from: string; to: string };

export default function OrdersTab({
  params,
  setParams,
  openCustomer,
}: {
  params: URLSearchParams;
  setParams: (p: Record<string, string | null>) => void;
  openCustomer: (id: string) => void;
}) {
  const filters: Filters = {
    q: params.get("q") ?? "",
    status: params.get("status") ?? "",
    shipping: params.get("shipping") ?? "",
    problems: params.get("problems") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
  };
  const page = Number(params.get("page") ?? 1);
  const openId = params.get("order");

  const [data, setData] = useState<ListResp | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState(filters.q);

  const query = new URLSearchParams(Object.entries({ ...filters, page: String(page) }).filter(([, v]) => v)).toString();

  const load = useCallback(() => {
    setError("");
    api<ListResp>(`/admin/orders?${query}`).then(setData).catch((e) => setError(e.message));
  }, [query]);

  useEffect(load, [load]);

  const setFilter = (k: keyof Filters, v: string) => setParams({ [k]: v || null, page: null });

  return (
    <>
      <Section title="Objednávky" sub={data ? `${data.total} objednávek odpovídá filtru` : undefined}>
        <div className="filter-bar">
          <form
            className="filter-search"
            onSubmit={(e) => {
              e.preventDefault();
              setFilter("q", q.trim());
            }}
          >
            <div className="field">
              <label htmlFor="order-q">Hledat</label>
              <input id="order-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Číslo, jméno, e-mail, firma, číslo karty…" />
            </div>
          </form>
          <div className="field">
            <label htmlFor="order-status">Platba</label>
            <select id="order-status" value={filters.status} onChange={(e) => setFilter("status", e.target.value)}>
              <option value="">Vše</option>
              <option value="PAID">Zaplaceno</option>
              <option value="SHIPPED">Odesláno</option>
              <option value="REFUNDED">Vráceno</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="order-ship">Doručení</label>
            <select id="order-ship" value={filters.shipping} onChange={(e) => setFilter("shipping", e.target.value)}>
              <option value="">Vše</option>
              <option value="PENDING">K vyřízení</option>
              <option value="SHIPPED">Odesláno</option>
              <option value="DELIVERED">Předáno</option>
              <option value="NOT_REQUIRED">Jen dobití</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="order-from">Od</label>
            <input id="order-from" type="date" value={filters.from} onChange={(e) => setFilter("from", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="order-to">Do</label>
            <input id="order-to" type="date" value={filters.to} onChange={(e) => setFilter("to", e.target.value)} />
          </div>
        </div>

        <div className="quick-filters">
          <button type="button" className={`chip-btn${filters.problems ? " is-on" : ""}`} onClick={() => setFilter("problems", filters.problems ? "" : "1")}>
            Problémy{data ? ` (${data.counts.problems})` : ""}
          </button>
          <button type="button" className={`chip-btn${filters.shipping === "PENDING" ? " is-on" : ""}`} onClick={() => setFilter("shipping", filters.shipping === "PENDING" ? "" : "PENDING")}>
            K odeslání{data ? ` (${data.counts.toShip})` : ""}
          </button>
          {(filters.q || filters.status || filters.shipping || filters.problems || filters.from || filters.to) && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setQ("");
                setParams({ q: null, status: null, shipping: null, problems: null, from: null, to: null, page: null });
              }}
            >
              Zrušit filtry
            </button>
          )}
        </div>

        {error && <p className="form-error is-danger">{error}</p>}
        {!data ? (
          <Loading />
        ) : data.orders.length === 0 ? (
          <Empty>Žádné objednávky neodpovídají filtru.</Empty>
        ) : (
          <div className="table-scroll">
            <table className="data-table data-table--click">
              <thead>
                <tr>
                  <th>Číslo</th>
                  <th>Zákazník</th>
                  <th className="hide-sm">Obsah</th>
                  <th>Stav</th>
                  <th className="num">Částka</th>
                  <th className="num hide-sm">Datum</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.id} onClick={() => setParams({ order: o.id })} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setParams({ order: o.id })}>
                    <td className="mono">
                      {o.orderIdentifier}
                      {o.hasProblem && <span className="dot dot--danger" title="Vyžaduje zásah" />}
                    </td>
                    <td>
                      <div>{o.customerName}</div>
                      <div className="muted">{o.companyName ?? o.customerEmail}</div>
                    </td>
                    <td className="hide-sm muted cell-clip">{o.summary}</td>
                    <td>
                      <div className="badges">
                        {o.hasProblem && <Badge tone="danger">Vyřídit</Badge>}
                        <Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge>
                        {o.shippingStatus !== "NOT_REQUIRED" && o.status !== "REFUNDED" && (
                          <Badge tone={SHIPPING_STATUS[o.shippingStatus]?.tone}>{SHIPPING_STATUS[o.shippingStatus]?.label}</Badge>
                        )}
                      </div>
                    </td>
                    <td className="num">
                      {czk(o.totalPrice)}
                      {o.refundedAmount > 0 && <div className="muted">−{czk(o.refundedAmount)}</div>}
                    </td>
                    <td className="num muted hide-sm">{dateTime(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setParams({ page: String(p) })} />}
      </Section>

      {openId && <OrderDetail id={openId} onClose={() => setParams({ order: null })} onChanged={load} openCustomer={openCustomer} />}
    </>
  );
}

/* ================================ detail ================================ */

type Item = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  credit: number | null;
  cardNumber: string | null;
  delivery: boolean;
  shipping: string | null;
  fulfillment: "PENDING" | "DONE" | "FAILED";
  fulfilledQuantity: number;
  fulfillmentError: string | null;
  fulfillmentAttempts: number;
  assignedCards: string[];
  giftTo: string | null;
  giftFrom: string | null;
  giftMessage: string | null;
};

type CardAction = "stock" | "block" | "keep";

type OrderDetailData = {
  id: string;
  orderIdentifier: number;
  orderFullNumber: string;
  createdAt: string;
  totalPrice: number;
  refundedAmount: number;
  status: string;
  shippingStatus: string;
  trackingNumber: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  adminNote: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  zipCode: string | null;
  country: string | null;
  companyName: string | null;
  companyICO: string | null;
  companyDIC: string | null;
  companyAddress: string | null;
  companyCity: string | null;
  companyZipCode: string | null;
  customerName: string;
  customerEmail: string;
  hasInvoice: boolean;
  invoiceIssuedAt: string | null;
  promoCodeText: string | null;
  promoDiscount: number;
  user: { id: string; discount: number; deletedAt: string | null };
  items: Item[];
  /** Karty z objednávky, které má zákazník pořád na účtu. */
  heldCards: { number: string; status: string }[];
  creditNotes: { id: string; number: string; amount: number; reason: string; createdAt: string }[];
};

function OrderDetail({ id, onClose, onChanged, openCustomer }: { id: string; onClose: () => void; onChanged: () => void; openCustomer: (id: string) => void }) {
  const { showToast } = useToast();
  const [order, setOrder] = useState<OrderDetailData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");
  const [refund, setRefund] = useState({ open: false, amount: "", reason: "", notify: true, cardAction: "stock" as CardAction, deductTopup: true });
  const [history, setHistory] = useState<{ id: string; action: string; actorEmail: string | null; createdAt: string; details: any }[]>([]);

  const load = useCallback(() => {
    api<{ order: OrderDetailData }>(`/admin/orders/${id}`)
      .then(({ order }) => {
        setOrder(order);
        setTracking(order.trackingNumber ?? "");
        setNote(order.adminNote ?? "");
      })
      .catch((e) => setError(e.message));
    api<{ entries: any[] }>(`/admin/audit?entityId=${id}`)
      .then((d) => setHistory(d.entries))
      .catch(() => undefined);
  }, [id]);

  useEffect(load, [load]);

  const refunded = order?.status === "REFUNDED";
  const remaining = order ? order.totalPrice - order.refundedAmount : 0;
  const fullRefund = Number(refund.amount) === remaining;
  const heldCards = order?.heldCards ?? [];
  const heldList = heldCards.map((c) => c.number).join(", ");
  const hasTopup = !!order?.items.some((i) => !i.delivery && i.fulfilledQuantity > 0);

  const settleCards = (action: CardAction) => {
    const question =
      action === "stock"
        ? `Uvolnit do skladu kartu ${heldList}? Zmizí zákazníkovi z účtu, kredit se vynuluje a karta půjde znovu prodat. Potvrďte jen tehdy, když ji máte fyzicky u sebe.`
        : `Zablokovat kartu ${heldList}? Zákazník s ní už nezaplatí.`;
    if (!window.confirm(question)) return;
    run(`cards-${action}`, () => api(`/admin/orders/${id}/cards`, { method: "POST", body: { action } }));
  };

  const byPost = !!order?.items.some((i) => i.delivery && i.shipping !== "op");

  const run = async (key: string, fn: () => Promise<{ message?: string } | void>, okTitle = "Hotovo") => {
    setBusy(key);
    try {
      const r = await fn();
      showToast({ type: "success", title: okTitle, message: (r && r.message) || "Uloženo" });
      load();
      onChanged();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
      load();
    } finally {
      setBusy(null);
    }
  };

  const setShipping = (status: string, notify = true) =>
    run(`ship-${status}`, () => api(`/admin/orders/${id}/shipping`, { method: "POST", body: { status, trackingNumber: tracking, notify } }));

  return (
    <Drawer title={order ? `Objednávka ${order.orderIdentifier}` : "Objednávka"} kicker={order ? `Faktura ${order.orderFullNumber} · ${dateTime(order.createdAt)}` : undefined} onClose={onClose}>
      {error && <p className="form-error is-danger">{error}</p>}
      {!order ? (
        !error && <Loading />
      ) : (
        <div className="detail-stack">
          <div className="badges">
            <Badge tone={ORDER_STATUS[order.status]?.tone}>{ORDER_STATUS[order.status]?.label}</Badge>
            {order.shippingStatus !== "NOT_REQUIRED" && !refunded && <Badge tone={SHIPPING_STATUS[order.shippingStatus]?.tone}>{SHIPPING_STATUS[order.shippingStatus]?.label}</Badge>}
            {order.refundedAmount > 0 && !refunded && <Badge tone="muted">Vráceno {czk(order.refundedAmount)}</Badge>}
          </div>

          {/* ---- problémy s vyřízením ---- */}
          {!refunded && order.items.some((i) => i.fulfillment !== "DONE") && (
            <div className="notice notice--error">
              <div>
                <p className="notice-title">Objednávka není celá vyřízená</p>
                {order.items
                  .filter((i) => i.fulfillment !== "DONE")
                  .map((i) => (
                    <p key={i.id}>
                      {i.name}: {i.fulfillmentError ?? "čeká na zpracování"} (pokusů: {i.fulfillmentAttempts})
                    </p>
                  ))}
                <p className="muted small">
                  Nejdřív odstraňte příčinu (např. naimportujte karty). U dobití kreditu zkontrolujte v Nayaxu, že kredit nebyl připsán – opakování by ho připsalo znovu.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-white btn-sm"
                disabled={!!busy}
                onClick={() => run("fulfill", () => api(`/admin/orders/${id}/fulfill`, { method: "POST" }), "Vyřízeno")}
              >
                {busy === "fulfill" ? "Zpracovávám…" : "Zkusit znovu"}
              </button>
            </div>
          )}

          {/* ---- položky ---- */}
          <div>
            <h3 className="subhead">Položky</h3>
            <ul className="detail-items">
              {order.items.map((i) => (
                <li key={i.id}>
                  <div>
                    <strong>
                      {i.quantity > 1 ? `${i.quantity}× ` : ""}
                      {i.name}
                    </strong>
                    <p className="muted">
                      {i.delivery
                        ? `Kredit ${czk(i.credit ?? 0)} na kartu · ${i.shipping === "op" ? "osobní převzetí" : "Česká pošta"}`
                        : `Karta ${i.cardNumber} · připsat ${czk((i.credit ?? 0) * i.quantity)}`}
                    </p>
                    {i.assignedCards.length > 0 && <p className="muted">{refunded ? "Původně přiřazené karty" : "Přiřazené karty"}: {i.assignedCards.join(", ")}</p>}
                    {i.giftTo && (
                      <p className="muted">
                        Dárek pro {i.giftTo}
                        {i.giftFrom ? ` · od ${i.giftFrom}` : ""}
                        {i.giftMessage ? ` · „${i.giftMessage}“` : ""}
                      </p>
                    )}
                  </div>
                  <div className="num">
                    {czk(i.price * i.quantity)}
                    <div>
                      {!refunded && <Badge tone={i.fulfillment === "DONE" ? "ok" : "danger"}>{i.fulfillment === "DONE" ? "Vyřízeno" : `${i.fulfilledQuantity}/${i.quantity}`}</Badge>}
                    </div>
                  </div>
                </li>
              ))}
              {order.promoCodeText && (
                <li>
                  <span>
                    Slevový kód <strong>{order.promoCodeText}</strong>
                  </span>
                  <span className="num">{order.promoDiscount ? `−${czk(order.promoDiscount)}` : "bonus kreditu"}</span>
                </li>
              )}
              <li className="detail-total">
                <span>Celkem</span>
                <strong>{czk(order.totalPrice)}</strong>
              </li>
            </ul>
          </div>

          {/* ---- zákazník ---- */}
          <div>
            <h3 className="subhead">Zákazník</h3>
            <KV
              rows={[
                [
                  "Jméno",
                  order.user.deletedAt ? (
                    `${order.customerName} (účet zrušen)`
                  ) : (
                    <button type="button" className="text-link" onClick={() => openCustomer(order.user.id)}>
                      {order.customerName}
                    </button>
                  ),
                ],
                ["E-mail", <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>],
                ["Telefon", order.phone ? <a href={`tel:${order.phone.replace(/\s/g, "")}`}>{order.phone}</a> : "—"],
                ["Doručovací adresa", order.address ? `${order.address}, ${order.zipCode ?? ""} ${order.city ?? ""}` : "—"],
                ...(order.companyName
                  ? ([
                      ["Firma", `${order.companyName}, IČ ${order.companyICO ?? "—"}${order.companyDIC ? `, DIČ ${order.companyDIC}` : ""}`],
                      ["Sídlo", `${order.companyAddress ?? ""}, ${order.companyZipCode ?? ""} ${order.companyCity ?? ""}`],
                    ] as [string, string][])
                  : []),
                ["Bonus", `${order.user.discount} %`],
              ]}
            />
          </div>

          {/* ---- doručení ---- */}
          {order.shippingStatus !== "NOT_REQUIRED" && !refunded && (
            <div>
              <h3 className="subhead">Doručení karty</h3>
              <KV
                rows={[
                  ["Způsob", order.items.some((i) => i.delivery && i.shipping === "op") ? "Osobní převzetí v mycím centru – domluvit předání" : "Česká pošta"],
                  ...(byPost ? ([["Odesláno", order.shippedAt ? dateTime(order.shippedAt) : "—"]] as [string, string][]) : []),
                  ["Předáno", order.deliveredAt ? dateTime(order.deliveredAt) : "—"],
                ]}
              />
              {byPost && (
                <div className="inline-form" style={{ marginTop: 14 }}>
                  <div className="field">
                    <label htmlFor="tracking">Číslo zásilky (volitelné)</label>
                    <input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="např. DR1234567890C" />
                  </div>
                </div>
              )}
              <div className="actions">
                {byPost && (
                  <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => setShipping("SHIPPED")}>
                    {busy === "ship-SHIPPED" ? "Ukládám…" : order.shippingStatus === "SHIPPED" ? "Znovu poslat e-mail o odeslání" : "Odesláno + e-mail zákazníkovi"}
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => setShipping("DELIVERED", false)}>
                  Předáno zákazníkovi
                </button>
                {order.shippingStatus !== "PENDING" && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => setShipping("PENDING", false)}>
                    Vrátit na „K vyřízení“
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ---- doklady ---- */}
          <div>
            <h3 className="subhead">Doklady</h3>
            <div className="actions" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => download(`/admin/orders/${id}/invoice`, `faktura-${order.orderFullNumber}.pdf`, true).catch((e) => showToast({ type: "error", title: "Chyba", message: e.message }))}
              >
                Zobrazit fakturu
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("resend", () => api(`/admin/orders/${id}/resend-invoice`, { method: "POST" }), "Odesláno")}>
                {busy === "resend" ? "Odesílám…" : "Poslat fakturu zákazníkovi"}
              </button>
              {!refunded && order.items.some((i) => i.giftTo && i.assignedCards.length > 0) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    download(`/admin/orders/${id}/gift-vouchers`, `darkovy-poukaz-${order.orderIdentifier}.pdf`, true).catch((e) =>
                      showToast({ type: "error", title: "Chyba", message: e.message }),
                    )
                  }
                >
                  Dárkový poukaz
                </button>
              )}
            </div>
            {order.creditNotes.length > 0 && (
              <ul className="plain-list">
                {order.creditNotes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => download(`/admin/credit-notes/${n.id}/pdf`, `dobropis-${n.number}.pdf`, true).catch((e) => showToast({ type: "error", title: "Chyba", message: e.message }))}
                    >
                      Dobropis {n.number}
                    </button>{" "}
                    · −{czk(n.amount)} · {date(n.createdAt)} · <span className="muted">{n.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ---- karty z vrácené objednávky ---- */}
          {refunded && heldCards.length > 0 && (
            <div>
              <h3 className="subhead">Karty z vrácené objednávky</h3>
              <p className="muted">
                Zákazník má na účtu pořád {heldCards.map((c) => `kartu ${c.number}${c.status === "ASSIGNED" ? "" : c.status === "LOST" ? " (ztracená)" : " (zablokovaná)"}`).join(", ")}.
              </p>
              <div className="actions">
                <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => settleCards("stock")}>
                  {busy === "cards-stock" ? "Uvolňuji…" : "Uvolnit do skladu"}
                </button>
                {heldCards.some((c) => c.status === "ASSIGNED") && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => settleCards("block")}>
                    {busy === "cards-block" ? "Blokuji…" : "Zablokovat"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ---- vrácení peněz ---- */}
          {order.totalPrice - order.refundedAmount > 0 && (
            <div>
              <h3 className="subhead">Vrácení peněz</h3>
              {!refund.open ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRefund({
                      open: true,
                      amount: String(remaining),
                      reason: "",
                      notify: true,
                      // Předanou nebo odeslanou kartu má zákazník – do skladu ji nejde dát, dokud ji nevrátí
                      cardAction: ["SHIPPED", "DELIVERED"].includes(order.shippingStatus) ? "block" : "stock",
                      deductTopup: true,
                    })}>
                  Vrátit peníze…
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!window.confirm(`Opravdu vrátit ${refund.amount} Kč zákazníkovi? Peníze odejdou okamžitě přes Stripe.`)) return;
                    run("refund", () => api(`/admin/orders/${id}/refund`, { method: "POST", body: { amount: Number(refund.amount), reason: refund.reason, notify: refund.notify, cardAction: refund.cardAction, deductTopup: refund.deductTopup } }), "Vráceno").then(() =>
                      setRefund((r) => ({ ...r, open: false })),
                    );
                  }}
                >
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="refund-amount">Částka (max. {czk(order.totalPrice - order.refundedAmount)})</label>
                      <input id="refund-amount" type="number" min={1} max={order.totalPrice - order.refundedAmount} value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} required />
                    </div>
                    <div className="field">
                      <label htmlFor="refund-reason">Důvod (bude na dobropisu)</label>
                      <input id="refund-reason" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} placeholder="např. Odstoupení od objednávky" required />
                    </div>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={refund.notify} onChange={(e) => setRefund({ ...refund, notify: e.target.checked })} />
                    <span>Poslat zákazníkovi e-mail s dobropisem</span>
                  </label>
                  {fullRefund && heldCards.length > 0 && (
                    <div className="field" style={{ marginTop: 16 }}>
                      <label htmlFor="refund-cards">Co s kartou {heldList}</label>
                      <select id="refund-cards" value={refund.cardAction} onChange={(e) => setRefund({ ...refund, cardAction: e.target.value as CardAction })}>
                        <option value="stock">Uvolnit do skladu – máme ji u sebe</option>
                        <option value="block">Zablokovat – má ji zákazník</option>
                        <option value="keep">Nechat zákazníkovi i s kreditem</option>
                      </select>
                    </div>
                  )}
                  {fullRefund && hasTopup && (
                    <label className="check">
                      <input type="checkbox" checked={refund.deductTopup} onChange={(e) => setRefund({ ...refund, deductTopup: e.target.checked })} />
                      <span>Odečíst dobitý kredit z karty (nejvýš zbývající zůstatek)</span>
                    </label>
                  )}
                  {!fullRefund && <p className="field-hint">Při částečném vrácení zůstanou karty i kredit zákazníkovi beze změny.</p>}
                  <div className="actions">
                    <button type="submit" className="btn btn-white btn-sm" disabled={!!busy}>
                      {busy === "refund" ? "Vracím…" : "Vrátit peníze"}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRefund({ ...refund, open: false })}>
                      Zrušit
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ---- poznámka ---- */}
          <div>
            <h3 className="subhead">Interní poznámka</h3>
            <div className="field">
              <label htmlFor="order-note" className="sr-only">
                Interní poznámka
              </label>
              <textarea id="order-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vidí jen administrátoři" />
            </div>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || note === (order.adminNote ?? "")} onClick={() => run("note", () => api(`/admin/orders/${id}/note`, { method: "PATCH", body: { adminNote: note } }))}>
              Uložit poznámku
            </button>
          </div>

          {history.length > 0 && (
            <div>
              <h3 className="subhead">Historie změn</h3>
              <ul className="plain-list small">
                {history.map((h) => (
                  <li key={h.id}>
                    <span className="muted">{dateTime(h.createdAt)}</span> · {AUDIT_LABELS[h.action] ?? h.action}
                    {h.actorEmail ? <span className="muted"> · {h.actorEmail}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
