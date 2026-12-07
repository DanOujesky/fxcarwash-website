import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api, czk, date } from "./adminApi";
import { Badge, Empty, Loading, Section } from "./ui";

type Promo = {
  id: string;
  code: string;
  type: "DISCOUNT_PERCENT" | "BONUS_PERCENT";
  value: number;
  appliesTo: "ALL" | "NEW_CARD" | "TOPUP";
  minTotal: number | null;
  maxUses: number | null;
  onePerUser: boolean;
  validFrom: string | null;
  validTo: string | null;
  isActive: boolean;
  note: string | null;
  uses: number;
  discount: number;
  revenue: number;
};

type Form = {
  code: string;
  type: Promo["type"];
  value: string;
  appliesTo: Promo["appliesTo"];
  minTotal: string;
  maxUses: string;
  onePerUser: boolean;
  validFrom: string;
  validTo: string;
  isActive: boolean;
  note: string;
};

const EMPTY: Form = {
  code: "",
  type: "BONUS_PERCENT",
  value: "10",
  appliesTo: "ALL",
  minTotal: "",
  maxUses: "",
  onePerUser: true,
  validFrom: "",
  validTo: "",
  isActive: true,
  note: "",
};

const TYPE_LABEL: Record<Promo["type"], string> = {
  BONUS_PERCENT: "Bonus kreditu navíc",
  DISCOUNT_PERCENT: "Sleva z ceny",
};
const SCOPE_LABEL: Record<Promo["appliesTo"], string> = {
  ALL: "Vše",
  NEW_CARD: "Jen nové karty",
  TOPUP: "Jen dobití kreditu",
};

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function state(p: Promo): { label: string; tone: "ok" | "muted" | "info" | "warn" } {
  const now = new Date();
  if (!p.isActive) return { label: "Vypnuto", tone: "muted" };
  if (p.validFrom && new Date(p.validFrom) > now) return { label: `Od ${date(p.validFrom)}`, tone: "info" };
  if (p.validTo && new Date(p.validTo) < now) return { label: "Skončilo", tone: "muted" };
  if (p.maxUses && p.uses >= p.maxUses) return { label: "Vyčerpáno", tone: "warn" };
  return { label: "Platí", tone: "ok" };
}

const describe = (p: Pick<Promo, "type" | "value">) => (p.type === "DISCOUNT_PERCENT" ? `−${p.value} % z ceny` : `+${p.value} % kreditu`);

/** Doporučený náhodný kód, např. AKCE-7KQ2. */
const randomCode = () => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `AKCE-${Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join("")}`;
};

export default function PromoTab() {
  const { showToast } = useToast();
  const [items, setItems] = useState<Promo[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ codes: Promo[] }>("/admin/promo-codes")
      .then((d) => setItems(d.codes))
      .catch((e) => showToast({ type: "error", title: "Chyba", message: e.message }));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const body = (f: Form) => ({
    code: f.code.trim().toUpperCase(),
    type: f.type,
    value: Number(f.value),
    appliesTo: f.appliesTo,
    minTotal: f.minTotal ? Number(f.minTotal) : null,
    maxUses: f.maxUses ? Number(f.maxUses) : null,
    onePerUser: f.onePerUser,
    validFrom: f.validFrom ? new Date(f.validFrom).toISOString() : null,
    validTo: f.validTo ? new Date(f.validTo).toISOString() : null,
    isActive: f.isActive,
    note: f.note.trim() || null,
  });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (editing === "new") await api("/admin/promo-codes", { method: "POST", body: body(form) });
      else await api(`/admin/promo-codes/${editing}`, { method: "PUT", body: body(form) });
      showToast({ type: "success", title: "Uloženo", message: `Kód ${form.code.toUpperCase()} je uložený` });
      setEditing(null);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (p: Promo) => {
    try {
      await api(`/admin/promo-codes/${p.id}`, {
        method: "PUT",
        body: body({ ...fromPromo(p), isActive: !p.isActive }),
      });
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    }
  };

  const remove = async (p: Promo) => {
    if (!window.confirm(p.uses ? `Kód ${p.code} už byl použit – jen ho vypneme. Pokračovat?` : `Smazat kód ${p.code}?`)) return;
    try {
      const r = await api<{ message?: string }>(`/admin/promo-codes/${p.id}`, { method: "DELETE" });
      if (r.message) showToast({ type: "info", title: "Kód vypnut", message: r.message });
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    }
  };

  const fromPromo = (p: Promo): Form => ({
    code: p.code,
    type: p.type,
    value: String(p.value),
    appliesTo: p.appliesTo,
    minTotal: p.minTotal ? String(p.minTotal) : "",
    maxUses: p.maxUses ? String(p.maxUses) : "",
    onePerUser: p.onePerUser,
    validFrom: toLocal(p.validFrom),
    validTo: toLocal(p.validTo),
    isActive: p.isActive,
    note: p.note ?? "",
  });

  const valueNum = Number(form.value) || 0;
  const example =
    form.type === "DISCOUNT_PERCENT"
      ? `Kredit 1 000 Kč zaplatí zákazník ${czk(Math.round(1000 * (1 - valueNum / 100)))}.`
      : `Za 1 000 Kč dostane zákazník ${czk(Math.round(1000 * (1 + valueNum / 100)))} kreditu (k tomu případně svůj věrnostní bonus).`;

  const editor = (
    <div className="news-editor">
      <div className="field-row">
        <div className="field">
          <label htmlFor="pc-code">Kód</label>
          <div className="promo-code-input">
            <input id="pc-code" value={form.code} maxLength={30} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s/g, ""))} placeholder="LETO2027" />
            <button type="button" className="text-link" onClick={() => set("code", randomCode())}>
              Vymyslet
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="pc-type">Typ akce</label>
          <select id="pc-type" value={form.type} onChange={(e) => set("type", e.target.value as Form["type"])}>
            <option value="BONUS_PERCENT">Bonus kreditu navíc (doporučeno)</option>
            <option value="DISCOUNT_PERCENT">Sleva z ceny</option>
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="pc-value">Hodnota v %</label>
          <input id="pc-value" type="number" min={1} max={form.type === "DISCOUNT_PERCENT" ? 50 : 100} value={form.value} onChange={(e) => set("value", e.target.value)} />
          <p className="field-hint">{example}</p>
        </div>
        <div className="field">
          <label htmlFor="pc-scope">Platí pro</label>
          <select id="pc-scope" value={form.appliesTo} onChange={(e) => set("appliesTo", e.target.value as Form["appliesTo"])}>
            {Object.entries(SCOPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="pc-from">Platí od (nepovinné)</label>
          <input id="pc-from" type="datetime-local" value={form.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pc-to">Platí do (nepovinné)</label>
          <input id="pc-to" type="datetime-local" value={form.validTo} onChange={(e) => set("validTo", e.target.value)} />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="pc-max">Max. počet použití celkem</label>
          <input id="pc-max" type="number" min={1} value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} placeholder="bez omezení" />
        </div>
        <div className="field">
          <label htmlFor="pc-min">Min. hodnota objednávky (Kč)</label>
          <input id="pc-min" type="number" min={0} step={100} value={form.minTotal} onChange={(e) => set("minTotal", e.target.value)} placeholder="bez omezení" />
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={form.onePerUser} onChange={(e) => set("onePerUser", e.target.checked)} />
        <span>Každý zákazník může kód použít jen jednou</span>
      </label>
      <label className="check" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
        <span>Zapnuto</span>
      </label>
      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor="pc-note">Interní poznámka</label>
        <input id="pc-note" value={form.note} maxLength={200} onChange={(e) => set("note", e.target.value)} placeholder="Např. leták na čerpací stanici, Black Friday 2027" />
      </div>
      {error && <p className="form-error is-danger">{error}</p>}
      <div className="actions">
        <button type="button" className="btn btn-white btn-sm" onClick={save} disabled={busy || form.code.length < 3 || !valueNum}>
          {busy ? "Ukládám…" : "Uložit kód"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
          Zrušit
        </button>
      </div>
    </div>
  );

  return (
    <Section
      title="Slevové kódy a akce"
      sub="Zákazník zadá kód v posledním kroku objednávky. Bonus kreditu je pro Vás výhodnější než sleva – zákazník zaplatí plnou cenu a kredit navíc čerpá u Vás."
      actions={
        editing !== "new" && (
          <button
            type="button"
            className="btn btn-white btn-sm"
            onClick={() => {
              setForm({ ...EMPTY, code: randomCode() });
              setError(null);
              setEditing("new");
            }}
          >
            Nový kód
          </button>
        )
      }
    >
      {editing === "new" && editor}
      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        editing !== "new" && <Empty>Zatím žádné slevové kódy.</Empty>
      ) : (
        <ul className="news-admin-list">
          {items.map((p) => {
            const st = state(p);
            return (
              <li key={p.id} className="news-admin-item">
                {editing === p.id ? (
                  editor
                ) : (
                  <div className="news-admin-row">
                    <div style={{ minWidth: 0 }}>
                      <p className="news-admin-title">
                        <code className="promo-code">{p.code}</code> {describe(p)}
                      </p>
                      <p className="news-admin-meta">
                        <Badge tone={st.tone}>{st.label}</Badge> {SCOPE_LABEL[p.appliesTo]}
                        {p.validTo ? ` · do ${date(p.validTo)}` : ""}
                        {p.minTotal ? ` · od ${czk(p.minTotal)}` : ""}
                        {p.onePerUser ? " · 1× na zákazníka" : ""}
                      </p>
                      <p className="news-admin-meta">
                        Použito {p.uses}
                        {p.maxUses ? ` z ${p.maxUses}` : ""}× · tržby {czk(p.revenue)}
                        {p.discount ? ` · poskytnutá sleva ${czk(p.discount)}` : ""}
                        {p.note ? ` · ${p.note}` : ""}
                      </p>
                    </div>
                    <div className="news-admin-tools">
                      <button type="button" onClick={() => toggle(p)}>
                        {p.isActive ? "Vypnout" : "Zapnout"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForm(fromPromo(p));
                          setError(null);
                          setEditing(p.id);
                        }}
                      >
                        Upravit
                      </button>
                      <button type="button" className="is-danger" onClick={() => remove(p)}>
                        Smazat
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="field-hint" style={{ marginTop: 16 }}>
        {TYPE_LABEL.BONUS_PERCENT}: zákazník zaplatí plnou cenu, na kartu připíšeme víc. {TYPE_LABEL.DISCOUNT_PERCENT}: zákazník zaplatí méně
        (max. 50 %), faktura je na nižší částku.
      </p>
    </Section>
  );
}
