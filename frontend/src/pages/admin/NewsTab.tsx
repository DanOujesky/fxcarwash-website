import { useEffect, useMemo, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { ImageIcon } from "../../components/Icons";
import { api, date, dateTime } from "./adminApi";
import { Badge, Empty, Loading, Section } from "./ui";

const API_URL = import.meta.env.VITE_API_URL;

function resolveImageUrl(name: string): string {
  if (name.startsWith("/") || name.startsWith("http://") || name.startsWith("https://")) return name;
  return `${API_URL}/uploads/${name}`;
}

type NewsItem = { id: string; title: string; text: string; image: string[]; createdAt: string; isDraft: boolean; publishAt: string | null };

type Draft = { title: string; text: string; images: string[]; files: File[]; isDraft: boolean; publishAt: string };

const EMPTY: Draft = { title: "", text: "", images: [], files: [], isDraft: false, publishAt: "" };

const imgCount = (n: number) => `${n} ${n === 1 ? "obrázek" : n < 5 ? "obrázky" : "obrázků"}`;

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function newsState(n: NewsItem): { label: string; tone: "ok" | "warn" | "muted" | "info" } {
  if (n.isDraft) return { label: "Koncept", tone: "muted" };
  if (n.publishAt && new Date(n.publishAt) > new Date()) return { label: `Naplánováno ${dateTime(n.publishAt)}`, tone: "info" };
  return { label: "Zveřejněno", tone: "ok" };
}

export default function NewsTab() {
  const { showToast } = useToast();
  const [list, setList] = useState<NewsItem[] | null>(null);
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const load = () =>
    api<NewsItem[]>("/admin/news")
      .then(setList)
      .catch((e) => showToast({ type: "error", title: "Chyba", message: e.message }));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startNew = () => {
    setDraft(EMPTY);
    setEditingId("new");
    setPreview(false);
  };
  const startEdit = (n: NewsItem) => {
    setDraft({ title: n.title, text: n.text, images: [...n.image], files: [], isDraft: n.isDraft, publishAt: toLocalInput(n.publishAt) });
    setEditingId(n.id);
    setPreview(false);
  };

  const save = async () => {
    if (!draft.title.trim() || !draft.text.trim()) {
      showToast({ type: "warning", title: "Chybí údaje", message: "Vyplňte název a text novinky" });
      return;
    }
    setSaving(true);
    try {
      let images = [...draft.images];
      if (draft.files.length) {
        const fd = new FormData();
        draft.files.forEach((f) => fd.append("images", f));
        const up = await fetch(`${API_URL}/admin/news/upload`, { method: "POST", credentials: "include", body: fd });
        const upData = await up.json();
        if (!up.ok) throw new Error(upData.error || "Obrázky se nepodařilo nahrát");
        images = [...images, ...upData.urls];
      }
      const body = {
        title: draft.title,
        text: draft.text,
        images,
        isDraft: draft.isDraft,
        publishAt: draft.publishAt ? new Date(draft.publishAt).toISOString() : null,
      };
      if (editingId === "new") await api("/admin/news", { method: "POST", body });
      else await api(`/admin/news/${editingId}`, { method: "PUT", body });
      showToast({ type: "success", title: draft.isDraft ? "Koncept uložen" : "Uloženo", message: draft.title });
      setEditingId(null);
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setConfirmDelete(null);
    try {
      await api(`/admin/news/${id}`, { method: "DELETE" });
      showToast({ type: "success", title: "Smazáno", message: "Novinka byla smazána" });
      if (editingId === id) setEditingId(null);
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    }
  };

  const seed = async () => {
    setSeeding(true);
    try {
      const r = await api<{ skipped?: boolean; imported?: number }>("/admin/news/seed", { method: "POST" });
      showToast({ type: r.skipped ? "warning" : "success", title: r.skipped ? "Přeskočeno" : "Importováno", message: r.skipped ? "Novinky už v databázi jsou" : `Načteno ${r.imported} novinek` });
      load();
    } catch (e: any) {
      showToast({ type: "error", title: "Chyba", message: e.message });
    } finally {
      setSeeding(false);
    }
  };

  const editor = (
    <div className="news-editor">
      <div className="field">
        <label htmlFor="news-title">Název</label>
        <input id="news-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Např. Nový program Voskování" maxLength={160} />
      </div>
      <div className="field">
        <label htmlFor="news-text">Text</label>
        <textarea id="news-text" rows={7} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="Text novinky" />
        <p className="field-hint">{draft.text.length} znaků · nový odstavec = prázdný řádek</p>
      </div>

      {draft.images.length > 0 && (
        <div className="field">
          <p className="field-legend">Fotografie ({draft.images.length}) – přetažením změníte pořadí, první je hlavní</p>
          <SavedImagesGrid images={draft.images} setImages={(images) => setDraft((d) => ({ ...d, images }))} />
        </div>
      )}
      <div className="field">
        <label className="file-pick">
          <ImageIcon />
          <span>{draft.files.length ? `${imgCount(draft.files.length)} k nahrání – klikněte pro přidání dalších` : "Přidat fotografie (převedou se na WebP)"}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              setDraft((d) => ({ ...d, files: [...d.files, ...picked] }));
              e.target.value = "";
            }}
          />
        </label>
        {draft.files.length > 0 && <NewFilesPreview files={draft.files} setFiles={(files) => setDraft((d) => ({ ...d, files }))} />}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="news-publish">Zveřejnit od (volitelné)</label>
          <input id="news-publish" type="datetime-local" value={draft.publishAt} onChange={(e) => setDraft({ ...draft, publishAt: e.target.value })} />
          <p className="field-hint">Prázdné = hned. Datum se zobrazí i jako datum novinky.</p>
        </div>
        <div className="field">
          <span className="field-legend">Viditelnost</span>
          <label className="check">
            <input type="checkbox" checked={draft.isDraft} onChange={(e) => setDraft({ ...draft, isDraft: e.target.checked })} />
            <span>Uložit jako koncept (na webu se nezobrazí)</span>
          </label>
        </div>
      </div>

      {preview && (
        <div className="news-preview">
          <p className="field-legend">Náhled na webu</p>
          <article className="news-preview-card">
            {(draft.images[0] || draft.files[0]) && (
              <img src={draft.images[0] ? resolveImageUrl(draft.images[0]) : URL.createObjectURL(draft.files[0])} alt="" />
            )}
            <div>
              <p className="news-preview-date">{date(draft.publishAt || new Date())}</p>
              <h3>{draft.title || "Název novinky"}</h3>
              {(draft.text || "Text novinky").split(/\n{2,}/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </article>
        </div>
      )}

      <div className="actions">
        <button type="button" className="btn btn-white btn-sm" onClick={save} disabled={saving}>
          {saving ? "Ukládám…" : draft.isDraft ? "Uložit koncept" : editingId === "new" ? "Zveřejnit" : "Uložit změny"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview((p) => !p)}>
          {preview ? "Skrýt náhled" : "Náhled"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)} disabled={saving}>
          Zrušit
        </button>
      </div>
    </div>
  );

  return (
    <Section
      title="Novinky"
      sub="Zobrazují se na webu v sekci Novinky, nejnovější nahoře."
      actions={
        editingId !== "new" && (
          <button type="button" className="btn btn-white btn-sm" onClick={startNew}>
            Nová novinka
          </button>
        )
      }
    >
      {editingId === "new" && editor}
      {!list ? (
        <Loading />
      ) : list.length === 0 ? (
        <div>
          <Empty>Zatím žádné novinky.</Empty>
          <button type="button" className="btn btn-ghost btn-sm" onClick={seed} disabled={seeding}>
            {seeding ? "Importuji…" : "Importovat výchozí novinky"}
          </button>
        </div>
      ) : (
        <ul className="news-admin-list">
          {list.map((n) => {
            const st = newsState(n);
            return (
              <li key={n.id} className="news-admin-item">
                {editingId === n.id ? (
                  editor
                ) : (
                  <div className="news-admin-row">
                    {n.image[0] && <img className="news-admin-thumb" src={resolveImageUrl(n.image[0])} alt="" loading="lazy" />}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p className="news-admin-title">{n.title}</p>
                      <p className="news-admin-meta">
                        <Badge tone={st.tone}>{st.label}</Badge> {date(n.createdAt)}
                        {n.image.length > 0 && ` · ${imgCount(n.image.length)}`}
                      </p>
                    </div>
                    <div className="news-admin-tools">
                      {confirmDelete === n.id ? (
                        <>
                          <span className="muted">Opravdu smazat?</span>
                          <button type="button" className="is-danger" onClick={() => remove(n.id)}>
                            Ano
                          </button>
                          <button type="button" onClick={() => setConfirmDelete(null)}>
                            Ne
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => startEdit(n)}>
                            Upravit
                          </button>
                          <button type="button" className="is-danger" onClick={() => setConfirmDelete(n.id)}>
                            Smazat
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/* --------------------------- řazení obrázků --------------------------- */

function useReorder<T>(items: T[], setItems: (next: T[]) => void) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    setItems(next);
  };
  const handlersFor = (index: number) => ({
    draggable: true as const,
    onDragStart: (e: React.DragEvent) => {
      setDragIndex(index);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(index));
    },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDragEnter: () => dragIndex !== null && dragIndex !== index && setOverIndex(index),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragIndex !== null) move(dragIndex, index);
      setDragIndex(null);
      setOverIndex(null);
    },
    onDragEnd: () => {
      setDragIndex(null);
      setOverIndex(null);
    },
    "data-dragging": dragIndex === index,
    "data-over": overIndex === index,
  });
  return { handlersFor, move };
}

function SavedImagesGrid({ images, setImages }: { images: string[]; setImages: (next: string[]) => void }) {
  const { handlersFor, move } = useReorder(images, setImages);
  return (
    <div className="thumbs">
      {images.map((img, i) => (
        <div key={`${img}-${i}`} className="thumb" {...handlersFor(i)}>
          <img src={resolveImageUrl(img)} alt="" loading="lazy" decoding="async" draggable={false} />
          <button type="button" className="thumb-x" onClick={() => setImages(images.filter((_, j) => j !== i))} aria-label="Odebrat obrázek">
            ×
          </button>
          <span className="thumb-n">
            <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Posunout doleva">
              ‹
            </button>
            #{i + 1}
            <button type="button" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} aria-label="Posunout doprava">
              ›
            </button>
          </span>
        </div>
      ))}
    </div>
  );
}

function NewFilesPreview({ files, setFiles }: { files: File[]; setFiles: (next: File[]) => void }) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const { handlersFor } = useReorder(files, setFiles);
  return (
    <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
      <div className="thumbs">
        {files.map((file, i) => (
          <div key={`${file.name}-${i}`} className="thumb" {...handlersFor(i)}>
            <img src={urls[i]} alt="" loading="lazy" decoding="async" draggable={false} />
            <button type="button" className="thumb-x" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Odebrat soubor">
              ×
            </button>
            <span className="thumb-n">
              #{i + 1} {file.name}
            </span>
          </div>
        ))}
      </div>
      <button type="button" className="text-link" onClick={() => setFiles([])} style={{ justifySelf: "start" }}>
        Zrušit výběr
      </button>
    </div>
  );
}
