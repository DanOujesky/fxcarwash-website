import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { api, date, dateTime } from "./adminApi";
import { Badge, Empty, Loading, Section } from "./ui";

type Announcement = {
  id: string;
  text: string;
  linkUrl: string | null;
  linkLabel: string | null;
  variant: "info" | "warning" | "promo";
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string;
};

type Form = { text: string; linkUrl: string; linkLabel: string; variant: string; isActive: boolean; startsAt: string; endsAt: string };
const EMPTY: Form = { text: "", linkUrl: "", linkLabel: "", variant: "info", isActive: true, startsAt: "", endsAt: "" };

const VARIANTS: Record<string, string> = { info: "Informace", warning: "Upozornění (provoz)", promo: "Akce / nabídka" };

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function state(a: Announcement): { label: string; tone: "ok" | "muted" | "info" } {
  const now = new Date();
  if (!a.isActive) return { label: "Vypnuto", tone: "muted" };
  if (a.startsAt && new Date(a.startsAt) > now) return { label: `Od ${dateTime(a.startsAt)}`, tone: "info" };
  if (a.endsAt && new Date(a.endsAt) < now) return { label: "Skončilo", tone: "muted" };
  return { label: "Zobrazuje se", tone: "ok" };
}

export default function WebTab() {
  const { showToast } = useToast();
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);

  const [waitlist, setWaitlist] = useState<{ id: string; email: string; firstName: string; lastName: string; createdAt: string }[] | null>(null);
  const [sending, setSending] = useState(false);

  const load = () => {
    api<{ announcements: Announcement[] }>("/admin/announcements")
      .then((d) => setItems(d.announcements))
      .catch((e) => showToast({ type: "error", title: "Chyba", message: e.message }));
    api<{ entries: any[] }>("/admin/waitlist")
      .then((d) => setWaitlist(d.entries))
      .catch(() => setWaitlist([]));
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        ...form,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      };
      if (editing === "new") await api("/admin/announcements", { method: "POST", body });
      else await api(`/admin/announcements/${editing}`, { method: "PUT", body });
      showToast({ type: "success", title: "Uloženo", message: "Oznámení uloženo" });
      setEditing(null);
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (a: Announcement) => {
    try {
      await api(`/admin/announcements/${a.id}`, {
        method: "PUT",
        body: { text: a.text, linkUrl: a.linkUrl, linkLabel: a.linkLabel, variant: a.variant, isActive: !a.isActive, startsAt: a.startsAt, endsAt: a.endsAt },
      });
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    }
  };

  const remove = async (a: Announcement) => {
    if (!window.confirm("Smazat oznámení?")) return;
    await api(`/admin/announcements/${a.id}`, { method: "DELETE" }).catch(() => undefined);
    load();
  };

  const notify = async () => {
    if (!waitlist?.length) return;
    if (!window.confirm(`Poslat e-mail „Karty jsou opět skladem“ ${waitlist.length} lidem z pořadníku?`)) return;
    setSending(true);
    try {
      const r = await api<{ message: string }>("/admin/waitlist/notify", { method: "POST" });
      showToast({ type: "success", title: "Rozesláno", message: r.message });
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setSending(false);
    }
  };

  const editor = (
    <div className="news-editor">
      <div className="field">
        <label htmlFor="ann-text">Text oznámení</label>
        <input id="ann-text" value={form.text} maxLength={240} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Např. Box 2 je dnes mimo provoz. Omlouváme se." />
        <p className="field-hint">{form.text.length}/240 · zobrazí se jako lišta nahoře na celém webu</p>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="ann-variant">Typ</label>
          <select id="ann-variant" value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })}>
            {Object.entries(VARIANTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="field-legend">Stav</span>
          <label className="check">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>Zapnuto</span>
          </label>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="ann-url">Odkaz (volitelné)</label>
          <input id="ann-url" value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="/horni-briza#novinky nebo https://…" />
        </div>
        <div className="field">
          <label htmlFor="ann-label">Text odkazu</label>
          <input id="ann-label" value={form.linkLabel} maxLength={40} onChange={(e) => setForm({ ...form, linkLabel: e.target.value })} placeholder="Více informací" />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="ann-from">Zobrazit od</label>
          <input id="ann-from" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="ann-to">Zobrazit do</label>
          <input id="ann-to" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
        </div>
      </div>
      <div className={`announce-bar announce-bar--${form.variant} announce-bar--preview`}>
        <span>{form.text || "Náhled oznámení"}</span>
        {form.linkUrl && <span className="announce-link">{form.linkLabel || "Více"} →</span>}
      </div>
      <div className="actions">
        <button type="button" className="btn btn-white btn-sm" onClick={save} disabled={busy || !form.text.trim()}>
          {busy ? "Ukládám…" : "Uložit"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
          Zrušit
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Section
        title="Oznámení na webu"
        sub="Krátká lišta nahoře na všech stránkách – odstávka, zimní provoz, akce. Zobrazuje se vždy jen to nejnověji upravené aktivní oznámení."
        actions={
          editing !== "new" && (
            <button
              type="button"
              className="btn btn-white btn-sm"
              onClick={() => {
                setForm(EMPTY);
                setEditing("new");
              }}
            >
              Nové oznámení
            </button>
          )
        }
      >
        {editing === "new" && editor}
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          editing !== "new" && <Empty>Žádná oznámení.</Empty>
        ) : (
          <ul className="news-admin-list">
            {items.map((a) => {
              const st = state(a);
              return (
                <li key={a.id} className="news-admin-item">
                  {editing === a.id ? (
                    editor
                  ) : (
                    <div className="news-admin-row">
                      <div style={{ minWidth: 0 }}>
                        <p className="news-admin-title">{a.text}</p>
                        <p className="news-admin-meta">
                          <Badge tone={st.tone}>{st.label}</Badge> {VARIANTS[a.variant]}
                          {a.endsAt ? ` · do ${dateTime(a.endsAt)}` : ""}
                        </p>
                      </div>
                      <div className="news-admin-tools">
                        <button type="button" onClick={() => toggle(a)}>
                          {a.isActive ? "Vypnout" : "Zapnout"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setForm({
                              text: a.text,
                              linkUrl: a.linkUrl ?? "",
                              linkLabel: a.linkLabel ?? "",
                              variant: a.variant,
                              isActive: a.isActive,
                              startsAt: toLocal(a.startsAt),
                              endsAt: toLocal(a.endsAt),
                            });
                            setEditing(a.id);
                          }}
                        >
                          Upravit
                        </button>
                        <button type="button" className="is-danger" onClick={() => remove(a)}>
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
      </Section>

      <Section
        title="Pořadník na karty"
        sub="Zákazníci, kteří chtěli kartu, když nebyla skladem. Po doplnění skladu jim pošlete e-mail – po odeslání se z pořadníku odeberou."
        actions={
          <button type="button" className="btn btn-white btn-sm" onClick={notify} disabled={sending || !waitlist?.length}>
            {sending ? "Odesílám…" : "Rozeslat „Karty jsou skladem“"}
          </button>
        }
      >
        {!waitlist ? (
          <Loading />
        ) : waitlist.length === 0 ? (
          <Empty>Pořadník je prázdný.</Empty>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Jméno</th>
                <th>E-mail</th>
                <th className="num">Zapsán</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {waitlist.map((w) => (
                <tr key={w.id}>
                  <td>
                    {w.firstName} {w.lastName}
                  </td>
                  <td className="muted">{w.email}</td>
                  <td className="num muted">{date(w.createdAt)}</td>
                  <td className="num">
                    <button
                      type="button"
                      className="text-link"
                      onClick={async () => {
                        await api(`/admin/waitlist/${w.id}`, { method: "DELETE" }).catch(() => undefined);
                        load();
                      }}
                    >
                      Odebrat
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </>
  );
}
