import { useEffect, useState } from "react";
import { api, czk, dateTime, ORDER_STATUS, plural, SHIPPING_STATUS } from "./adminApi";
import { Badge, Loading, Section } from "./ui";

type Stats = {
  cards: { inStock: number; assigned: number; blocked: number; lost: number; total: number; free: number; lowStock: boolean };
  orders: { total: number; paid: number; refunded: number; revenue: number; avgOrder: number; toShip: number; problems: number };
  users: { total: number; newLast30Days: number };
  waitlist: number;
  credit: { issued: number; topups: number; topupRevenue: number; cardsSold: number };
  monthly: { month: string; revenue: number; orders: number }[];
  recentOrders: { id: string; orderIdentifier: number; totalPrice: number; status: string; shippingStatus: string; createdAt: string; customer: string }[];
};

const MONTHS = ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"];

function RevenueChart({ data }: { data: Stats["monthly"] }) {
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const total = data.reduce((s, d) => s + d.revenue, 0);
  return (
    <figure className="bar-chart" aria-label={`Tržby za posledních 12 měsíců, celkem ${czk(total)}`}>
      <div className="bar-chart-bars">
        {data.map((d) => {
          const [y, m] = d.month.split("-").map(Number);
          const h = Math.round((d.revenue / max) * 100);
          return (
            <div key={d.month} className="bar-col" title={`${MONTHS[m - 1]} ${y}: ${czk(d.revenue)} · ${plural(d.orders, "objednávka", "objednávky", "objednávek")}`}>
              <span className="bar-val">{d.revenue > 0 ? `${Math.round(d.revenue / 1000)}k` : ""}</span>
              <span className="bar" style={{ height: `${Math.max(h, d.revenue > 0 ? 3 : 0)}%` }} />
              <span className="bar-label">{MONTHS[m - 1]}</span>
            </div>
          );
        })}
      </div>
      <figcaption>Tržby po měsících (bez vrácených plateb) · celkem {czk(total)}</figcaption>
    </figure>
  );
}

export default function OverviewTab({ go }: { go: (tab: string, params?: Record<string, string>) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Stats>("/admin/stats").then(setStats).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="form-error is-danger">{error}</p>;
  if (!stats) return <Loading />;

  const alerts: { tone: "danger" | "warn"; text: string; action: () => void; label: string }[] = [];
  if (stats.orders.problems > 0)
    alerts.push({
      tone: "danger",
      text: `${plural(stats.orders.problems, "zaplacená objednávka čeká", "zaplacené objednávky čekají", "zaplacených objednávek čeká")} na ruční vyřízení (nepřiřazená karta nebo nedobitý kredit).`,
      action: () => go("objednavky", { problems: "1" }),
      label: "Vyřešit",
    });
  if (stats.orders.toShip > 0)
    alerts.push({
      tone: "warn",
      text: `${plural(stats.orders.toShip, "objednávka čeká", "objednávky čekají", "objednávek čeká")} na odeslání nebo předání karty.`,
      action: () => go("objednavky", { shipping: "PENDING" }),
      label: "Zobrazit",
    });
  if (stats.cards.lowStock)
    alerts.push({
      tone: stats.cards.free === 0 ? "danger" : "warn",
      text: stats.cards.free === 0 ? "Ve skladu nezbývá žádná volná karta – zákazníci si nemohou objednat novou." : `Ve skladu zbývá jen ${plural(stats.cards.free, "volná karta", "volné karty", "volných karet")}.`,
      action: () => go("karty"),
      label: "Doplnit",
    });
  if (stats.waitlist > 0 && stats.cards.free > 0)
    alerts.push({
      tone: "warn",
      text: `V pořadníku ${stats.waitlist === 1 ? "čeká 1 zákazník" : `čeká ${stats.waitlist} zákazníků`} a karty jsou skladem.`,
      action: () => go("web"),
      label: "Rozeslat",
    });

  return (
    <>
      {alerts.length > 0 && (
        <div className="alert-list">
          {alerts.map((a, i) => (
            <div key={i} className={`notice ${a.tone === "danger" ? "notice--error" : "notice--warn"}`}>
              <span>{a.text}</span>
              <button type="button" className="btn btn-white btn-sm" onClick={a.action}>
                {a.label}
              </button>
            </div>
          ))}
        </div>
      )}

      <Section title="Prodej">
        <div className="stat-boxes">
          <div className="stat-box stat-box--wide stat-box--accent">
            <span className="stat-box-label">Celkové tržby</span>
            <span className="stat-box-value">{czk(stats.orders.revenue)}</span>
            <span className="stat-box-code">Ø objednávka {czk(stats.orders.avgOrder)}</span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Objednávky</span>
            <span className="stat-box-value">{stats.orders.total}</span>
            <span className="stat-box-code">vráceno {stats.orders.refunded}</span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Prodané karty</span>
            <span className="stat-box-value">{stats.credit.cardsSold}</span>
            <span className="stat-box-code">dobití {stats.credit.topups}×</span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Zákazníci</span>
            <span className="stat-box-value">{stats.users.total}</span>
            <span className="stat-box-code">+{stats.users.newLast30Days} za 30 dní</span>
          </div>
        </div>
        <RevenueChart data={stats.monthly} />
      </Section>

      <Section title="Karty" actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => go("karty")}>Sklad karet</button>}>
        <div className="stat-boxes">
          <div className={`stat-box${stats.cards.lowStock ? " stat-box--warn" : ""}`}>
            <span className="stat-box-label">Volné ve skladu</span>
            <span className="stat-box-value">{stats.cards.free}</span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Aktivní</span>
            <span className="stat-box-value">{stats.cards.assigned}</span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Blokované / ztracené</span>
            <span className="stat-box-value">
              {stats.cards.blocked} / {stats.cards.lost}
            </span>
          </div>
          <div className="stat-box">
            <span className="stat-box-label">Vydaný kredit</span>
            <span className="stat-box-value">{czk(stats.credit.issued)}</span>
          </div>
        </div>
      </Section>

      <Section title="Poslední objednávky" actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => go("objednavky")}>Všechny objednávky</button>}>
        <div className="table-scroll">
          <table className="data-table data-table--click">
            <thead>
              <tr>
                <th>Číslo</th>
                <th>Zákazník</th>
                <th className="hide-sm">Stav</th>
                <th className="num">Částka</th>
                <th className="num hide-sm">Datum</th>
              </tr>
            </thead>
            <tbody>
              {stats.recentOrders.map((o) => (
                <tr key={o.id} onClick={() => go("objednavky", { order: o.id })} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go("objednavky", { order: o.id })}>
                  <td className="mono">{o.orderIdentifier}</td>
                  <td>{o.customer}</td>
                  <td className="hide-sm">
                    <Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge>{" "}
                    {o.shippingStatus !== "NOT_REQUIRED" && o.status !== "REFUNDED" && <Badge tone={SHIPPING_STATUS[o.shippingStatus]?.tone}>{SHIPPING_STATUS[o.shippingStatus]?.label}</Badge>}
                  </td>
                  <td className="num">{czk(o.totalPrice)}</td>
                  <td className="num muted hide-sm">{dateTime(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
