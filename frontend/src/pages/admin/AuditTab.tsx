import { useEffect, useState } from "react";
import { api, AUDIT_LABELS, dateTime } from "./adminApi";
import { Empty, Loading, Pager, Section } from "./ui";

type Entry = { id: string; actorEmail: string | null; action: string; entityType: string | null; entityId: string | null; details: Record<string, unknown> | null; createdAt: string };

const describe = (e: Entry): string => {
  const d = e.details ?? {};
  switch (e.action) {
    case "customer.discount":
      return `${d.from} % → ${d.to} %`;
    case "card.credit_adjust":
      return `Karta ${e.entityId}: ${Number(d.delta) > 0 ? "+" : ""}${d.delta} Kč (${d.reason})`;
    case "card.status":
      return `Karta ${e.entityId}: ${d.from} → ${d.to}`;
    case "card.assign":
      return `Karta ${e.entityId}, kredit ${d.credit} Kč`;
    case "card.reclaim":
      return `Karta ${e.entityId}`;
    case "card.import":
      return `Nových ${d.imported}, existujících ${d.existing}`;
    case "order.refund":
      return `${d.amount} Kč, ${d.creditNote} – ${d.reason}`;
    case "order.cards_settled":
      return `${d.action === "stock" ? "Do skladu" : "Zablokováno"}: ${Array.isArray(d.cards) ? d.cards.join(", ") : ""}`;
    case "order.shipping":
      return `${d.status}${d.trackingNumber ? `, zásilka ${d.trackingNumber}` : ""}`;
    case "promo.create":
      return `${e.entityId}: ${d.type === "DISCOUNT_PERCENT" ? "sleva" : "bonus"} ${d.value} %`;
    case "promo.update":
    case "promo.delete":
      return String(e.entityId ?? "");
    case "card.gift_claim":
      return `Karta ${e.entityId}`;
    case "waitlist.notify":
      return `Odesláno ${d.sent}`;
    default:
      return typeof d.title === "string" ? d.title : typeof d.text === "string" ? d.text : "";
  }
};

export default function AuditTab() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; entries: Entry[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/admin/audit?page=${page}`).then(setData).catch((e) => setError(e.message));
  }, [page]);

  return (
    <Section title="Historie změn" sub="Kdo a kdy v administraci provedl změnu – úpravy kreditu, vrácení peněz, exporty, stav karet…">
      {error && <p className="form-error is-danger">{error}</p>}
      {!data ? (
        <Loading />
      ) : data.entries.length === 0 ? (
        <Empty>Zatím žádné záznamy.</Empty>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kdy</th>
                <th>Kdo</th>
                <th>Akce</th>
                <th className="hide-sm">Podrobnosti</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id}>
                  <td className="muted">{dateTime(e.createdAt)}</td>
                  <td className="muted">{e.actorEmail ?? "systém"}</td>
                  <td>{AUDIT_LABELS[e.action] ?? e.action}</td>
                  <td className="hide-sm muted cell-clip">{describe(e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </Section>
  );
}
