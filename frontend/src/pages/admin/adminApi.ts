const API_URL = import.meta.env.VITE_API_URL;

/** JSON požadavek na admin API – při chybě vyhodí Error s českou hláškou ze serveru. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? "GET",
    credentials: "include",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* prázdná odpověď */
  }
  if (!res.ok) throw new Error(data?.error || data?.message || `Chyba serveru (${res.status})`);
  return data as T;
}

/** Stáhne soubor (CSV/PDF) přes cookie-autorizovaný požadavek. */
export async function download(path: string, fallbackName: string, open = false) {
  const res = await fetch(`${API_URL}${path}`, { credentials: "include" });
  if (!res.ok) {
    let msg = `Chyba (${res.status})`;
    try {
      msg = (await res.json()).error ?? msg;
    } catch {
      /* */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (open) {
    window.open(url, "_blank", "noopener");
  } else {
    const cd = res.headers.get("Content-Disposition") ?? "";
    const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? fallbackName;
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const czk = (n: number) => `${Math.round(n).toLocaleString("cs-CZ")} Kč`;
export const date = (d: string | Date) => new Date(d).toLocaleDateString("cs-CZ");
export const dateTime = (d: string | Date) =>
  new Date(d).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  PAID: { label: "Zaplaceno", tone: "ok" },
  SHIPPED: { label: "Odesláno", tone: "ok" },
  REFUNDED: { label: "Vráceno", tone: "muted" },
  CANCELLED: { label: "Zrušeno", tone: "danger" },
  PENDING: { label: "Nezaplaceno", tone: "muted" },
};

export const SHIPPING_STATUS: Record<string, { label: string; tone: Tone }> = {
  NOT_REQUIRED: { label: "Bez doručení", tone: "muted" },
  PENDING: { label: "K vyřízení", tone: "warn" },
  SHIPPED: { label: "Odesláno", tone: "ok" },
  READY_FOR_PICKUP: { label: "K vyzvednutí", tone: "info" },
  DELIVERED: { label: "Předáno", tone: "ok" },
};

export const CARD_STATUS: Record<string, { label: string; tone: Tone }> = {
  IN_STOCK: { label: "Skladem", tone: "info" },
  ASSIGNED: { label: "Aktivní", tone: "ok" },
  BLOCKED: { label: "Blokovaná", tone: "warn" },
  LOST: { label: "Ztracená", tone: "danger" },
};

export const AUDIT_LABELS: Record<string, string> = {
  "order.invoice_resent": "Znovu odeslána faktura",
  "order.fulfill_retry": "Opakované vyřízení objednávky",
  "order.shipping": "Změna stavu doručení",
  "order.note": "Úprava interní poznámky",
  "order.refund": "Vrácení peněz",
  "order.cards_settled": "Karty z vrácené objednávky",
  "customer.discount": "Změna bonusu zákazníka",
  "card.assign": "Ruční přiřazení karty",
  "card.credit_adjust": "Úprava kreditu",
  "card.status": "Změna stavu karty",
  "card.import": "Import karet",
  "card.reclaim": "Vrácení karty do skladu",
  "waitlist.notify": "Rozeslání pořadníku",
  "waitlist.remove": "Odebrání z pořadníku",
  "export.orders": "Export objednávek",
  "export.invoices": "Export dokladů",
  "export.customers": "Export zákazníků",
  "announcement.create": "Nové oznámení",
  "announcement.update": "Úprava oznámení",
  "announcement.delete": "Smazání oznámení",
  "news.create": "Nová novinka",
  "news.update": "Úprava novinky",
  "news.delete": "Smazání novinky",
  "promo.create": "Nový slevový kód",
  "promo.update": "Úprava slevového kódu",
  "promo.delete": "Smazání slevového kódu",
  "card.gift_claim": "Převzetí dárkové karty",
};

export type Tone = "ok" | "warn" | "danger" | "info" | "muted";

export const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
