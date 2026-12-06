import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import { ImageIcon } from "../components/Icons";

const API_URL = import.meta.env.VITE_API_URL;

function resolveImageUrl(name: string): string {
  if (name.startsWith("/") || name.startsWith("http://") || name.startsWith("https://")) {
    return name;
  }
  return `${API_URL}/uploads/${name}`;
}

interface CardStats {
  inStock: number;
  assigned: number;
  blocked: number;
  lost: number;
  total: number;
}

interface OrderStats {
  total: number;
  paid: number;
  cancelled: number;
  refunded: number;
  shipped: number;
  totalRevenue: number;
}

interface TopProduct {
  name: string;
  count: number;
  revenue: number;
}

interface RecentOrder {
  orderFullNumber: string;
  totalPrice: number;
  status: string;
  createdAt: string;
  userEmail: string;
}

interface NewsItem {
  id: string;
  title: string;
  text: string;
  image: string[];
  createdAt: string;
}

interface AdminStats {
  cards: CardStats;
  orders: OrderStats;
  users: {
    total: number;
    newLast30Days: number;
  };
  topProducts: TopProduct[];
  recentOrders: RecentOrder[];
  creditStats: {
    totalCreditIssued: number;
    avgCreditPerOrder: number;
  };
}

const STATUS_LABELS: Record<string, string> = {
  CANCELLED: "Zrušeno",
  REFUNDED: "Vráceno",
  SHIPPED: "Odesláno",
};

const statusBadge = (status: string) => {
  const label = STATUS_LABELS[status];
  if (!label) return null;
  return <span className={`timeline-date${status === "CANCELLED" ? " is-danger" : ""}`} style={{ margin: "0 0 0 8px" }}>{label}</span>;
};

function AdminPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [csvText, setCsvText] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);

  const [reclaimNumber, setReclaimNumber] = useState("");
  const [reclaimLoading, setReclaimLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsTitle, setNewsTitle] = useState("");
  const [newsText, setNewsText] = useState("");
  const [newsFiles, setNewsFiles] = useState<File[]>([]);
  const [newsSaving, setNewsSaving] = useState(false);
  const [seedingNews, setSeedingNews] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editace novinky
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");
  const [editImages, setEditImages] = useState<string[]>([]);
  const [editNewFiles, setEditNewFiles] = useState<File[]>([]);
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
      return;
    }
    if (!loading && user && user.role !== "ADMIN") {
      navigate("/moje-karty", { replace: true });
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!loading && user && user.role === "ADMIN") {
      fetchStats();
      fetchNews();
    }
  }, [loading, user]);

  const fetchStats = async () => {
    setStatsLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/stats`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Chyba načítání statistik");
      const data = await res.json();
      setStats(data);
    } catch {
      showToast({ type: "error", title: "Chyba", message: "Nepodařilo se načíst statistiky" });
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchNews = async () => {
    setNewsLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/news`, { credentials: "include" });
      if (!res.ok) throw new Error();
      setNewsList(await res.json());
    } catch {
      showToast({ type: "error", title: "Chyba", message: "Nepodařilo se načíst novinky" });
    } finally {
      setNewsLoading(false);
    }
  };

  const handleSeedNews = async () => {
    setSeedingNews(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/news/seed`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chyba");
      if (data.skipped) {
        showToast({ type: "warning", title: "Přeskočeno", message: "Novinky již existují v databázi" });
      } else {
        showToast({ type: "success", title: "Importováno", message: `Načteno ${data.imported} novinky` });
        fetchNews();
      }
    } catch (err: any) {
      showToast({ type: "error", title: "Chyba", message: err.message });
    } finally {
      setSeedingNews(false);
    }
  };

  const handleCreateNews = async () => {
    if (!newsTitle.trim() || !newsText.trim()) {
      showToast({ type: "warning", title: "Chybí údaje", message: "Vyplňte název a text novinky" });
      return;
    }
    setNewsSaving(true);
    try {
      let images: string[] = [];
      if (newsFiles.length > 0) {
        const formData = new FormData();
        newsFiles.forEach((f) => formData.append("images", f));
        const uploadRes = await fetch(`${import.meta.env.VITE_API_URL}/admin/news/upload`, {
          method: "POST",
          credentials: "include",
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) throw new Error(uploadData.error || "Chyba uploadu");
        images = uploadData.urls;
      }
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/news`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newsTitle, text: newsText, images }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chyba");
      showToast({ type: "success", title: "Novinka přidána", message: newsTitle });
      setNewsTitle("");
      setNewsText("");
      setNewsFiles([]);
      fetchNews();
    } catch (err: any) {
      showToast({ type: "error", title: "Chyba", message: err.message });
    } finally {
      setNewsSaving(false);
    }
  };

  const handleStartEdit = (n: NewsItem) => {
    setEditingId(n.id);
    setEditTitle(n.title);
    setEditText(n.text);
    setEditImages([...n.image]);
    setEditNewFiles([]);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;
    if (!editTitle.trim() || !editText.trim()) {
      showToast({ type: "warning", title: "Chybí údaje", message: "Vyplňte název a text novinky" });
      return;
    }
    setEditSaving(true);
    try {
      let images = [...editImages];
      if (editNewFiles.length > 0) {
        const formData = new FormData();
        editNewFiles.forEach((f) => formData.append("images", f));
        const uploadRes = await fetch(`${import.meta.env.VITE_API_URL}/admin/news/upload`, {
          method: "POST",
          credentials: "include",
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) throw new Error(uploadData.error || "Chyba uploadu");
        images = [...images, ...uploadData.urls];
      }
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/news/${editingId}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle, text: editText, images }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chyba");
      showToast({ type: "success", title: "Uloženo", message: editTitle });
      setEditingId(null);
      fetchNews();
    } catch (err: any) {
      showToast({ type: "error", title: "Chyba", message: err.message });
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteNews = async (id: string) => {
    setConfirmDeleteId(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/news/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error();
      showToast({ type: "success", title: "Smazáno", message: "Novinka byla smazána" });
      if (editingId === id) setEditingId(null);
      fetchNews();
    } catch {
      showToast({ type: "error", title: "Chyba", message: "Nepodařilo se smazat novinku" });
    }
  };

  const handleImport = async () => {
    if (!csvText.trim()) {
      showToast({ type: "warning", title: "Prázdné CSV", message: "Vložte CSV data pro import" });
      return;
    }
    setImportLoading(true);
    setImportResult(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/cards/import`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chyba importu");
      setImportResult(data);
      showToast({ type: "success", title: "Import dokončen", message: `Importováno: ${data.imported}, přeskočeno: ${data.skipped}` });
      fetchStats();
    } catch (err: any) {
      showToast({ type: "error", title: "Chyba importu", message: err.message });
    } finally {
      setImportLoading(false);
    }
  };

  const handleReclaim = async () => {
    if (!reclaimNumber.trim()) {
      showToast({ type: "warning", title: "Chybí číslo karty", message: "Zadejte číslo karty" });
      return;
    }
    setReclaimLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/cards/reclaim`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardNumber: reclaimNumber.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chyba odebrání karty");
      showToast({ type: "success", title: "Karta odebrána", message: `Karta ${reclaimNumber} byla odebrána z účtu` });
      setReclaimNumber("");
      fetchStats();
    } catch (err: any) {
      showToast({ type: "error", title: "Chyba", message: err.message });
    } finally {
      setReclaimLoading(false);
    }
  };

  if (loading || !user || user.role !== "ADMIN") return <PageLoader />;

  const handleLogout = async () => {
    setLogoutLoading(true);
    await logout();
    navigate("/login", { replace: true });
  };

  const imgCount = (n: number) => `${n} ${n === 1 ? "obrázek" : n < 5 ? "obrázky" : "obrázků"}`;

  return (
    <PageShell title="Administrace" kicker="F.X. CarWash" heading="Administrace">
      <div className="admin-head account-bar">
        <div className="account-who">
          <span className="account-avatar" aria-hidden="true">
            <span>AD</span>
          </span>
          <div>
            <p className="account-name">
              {user.firstName} {user.lastName}
            </p>
            <p className="account-mail">{user.email}</p>
          </div>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { fetchStats(); fetchNews(); }}>
            Obnovit data
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout} disabled={logoutLoading}>
            {logoutLoading ? "Odhlašuji…" : "Odhlásit se"}
          </button>
        </div>
      </div>

      {/* ---------- Karty ---------- */}
      <section className="panel-box">
        <h2 className="panel-title">Karty</h2>
        {statsLoading ? (
          <p className="muted">Načítám…</p>
        ) : (
          <div className="stat-boxes">
            <div className="stat-box stat-box--accent">
              <span className="stat-box-label">Dostupné</span>
              <span className="stat-box-value">{stats?.cards.inStock ?? 0}</span>
              <span className="stat-box-code">IN_STOCK</span>
            </div>
            <div className="stat-box">
              <span className="stat-box-label">Přiřazené</span>
              <span className="stat-box-value">{stats?.cards.assigned ?? 0}</span>
              <span className="stat-box-code">ASSIGNED</span>
            </div>
            <div className="stat-box stat-box--warn">
              <span className="stat-box-label">Blokované</span>
              <span className="stat-box-value">{stats?.cards.blocked ?? 0}</span>
              <span className="stat-box-code">BLOCKED</span>
            </div>
            <div className="stat-box">
              <span className="stat-box-label">Celkem karet</span>
              <span className="stat-box-value">{stats?.cards.total ?? 0}</span>
              <span className="stat-box-code">TOTAL</span>
            </div>
          </div>
        )}
      </section>

      {/* ---------- Import ---------- */}
      <section className="panel-box">
        <h2 className="panel-title">Import karet</h2>
        <p className="panel-sub">CSV se sloupci číslo karty a identifikátor — první řádek je hlavička.</p>
        <div className="field">
          <label htmlFor="csv">CSV data</label>
          <textarea
            id="csv"
            className="mono-area"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={"number,identifier\n065,4251023030\n066,4251023031"}
            rows={6}
          />
        </div>
        <div className="actions" style={{ marginTop: 0, alignItems: "center" }}>
          <button type="button" className="btn btn-white btn-sm" onClick={handleImport} disabled={importLoading}>
            {importLoading ? "Importuji…" : "Importovat"}
          </button>
          {importResult && (
            <span className="result-inline">
              Importováno: <strong>{importResult.imported}</strong> · přeskočeno: <strong>{importResult.skipped}</strong>
            </span>
          )}
        </div>
      </section>

      {/* ---------- Reclaim ---------- */}
      <section className="panel-box">
        <h2 className="panel-title">Odebrat kartu z účtu</h2>
        <p className="panel-sub">Karta se vrátí mezi dostupné a zmizí zákazníkovi z účtu.</p>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            handleReclaim();
          }}
        >
          <div className="field">
            <label htmlFor="reclaim">Číslo karty</label>
            <input
              id="reclaim"
              type="text"
              value={reclaimNumber}
              onChange={(e) => setReclaimNumber(e.target.value)}
              placeholder="např. 065"
            />
          </div>
          <button type="submit" className="btn btn-white btn-sm" disabled={reclaimLoading}>
            {reclaimLoading ? "Odebírám…" : "Odebrat kartu"}
          </button>
        </form>
      </section>

      {/* ---------- Stats ---------- */}
      <section className="panel-box">
        <h2 className="panel-title">Statistiky e-shopu</h2>
        {statsLoading ? (
          <p className="muted">Načítám…</p>
        ) : (
          <>
            <div className="stat-boxes">
              <div className="stat-box">
                <span className="stat-box-label">Objednávky</span>
                <span className="stat-box-value">{stats?.orders.total ?? 0}</span>
                <span className="stat-box-code">zaplaceno {stats?.orders.paid ?? 0}</span>
              </div>
              <div className="stat-box">
                <span className="stat-box-label">Uživatelé</span>
                <span className="stat-box-value">{stats?.users.total ?? 0}</span>
                <span className="stat-box-code">+{stats?.users.newLast30Days ?? 0} za 30 dní</span>
              </div>
              <div className="stat-box stat-box--wide stat-box--accent">
                <span className="stat-box-label">Celkový obrat</span>
                <span className="stat-box-value">{(stats?.orders.totalRevenue ?? 0).toLocaleString("cs-CZ")} Kč</span>
                <span className="stat-box-code">
                  Ø kredit / objednávka {Math.round(stats?.creditStats?.avgCreditPerOrder ?? 0).toLocaleString("cs-CZ")}
                </span>
              </div>
            </div>

            {stats && stats.topProducts.length > 0 && (
              <>
                <h3 className="subhead">Top produkty</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Název</th>
                        <th className="num">Počet</th>
                        <th className="num">Obrat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.topProducts.map((p, i) => (
                        <tr key={i}>
                          <td>{p.name}</td>
                          <td className="num">{p.count}</td>
                          <td className="num">{p.revenue.toLocaleString("cs-CZ")} Kč</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {stats && stats.recentOrders.length > 0 && (
              <>
                <h3 className="subhead">Poslední objednávky</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Číslo</th>
                        <th className="hide-sm">Uživatel</th>
                        <th className="num">Cena</th>
                        <th className="num">Datum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentOrders.map((o, i) => (
                        <tr key={i}>
                          <td className="mono">
                            {o.orderFullNumber} {statusBadge(o.status)}
                          </td>
                          <td className="hide-sm muted">{o.userEmail}</td>
                          <td className="num">{o.totalPrice.toLocaleString("cs-CZ")} Kč</td>
                          <td className="num muted">{new Date(o.createdAt).toLocaleDateString("cs-CZ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </section>

      {/* ---------- News ---------- */}
      <section className="panel-box">
        <h2 className="panel-title">Novinky</h2>
        <p className="panel-sub">Zobrazují se na webu v sekci Novinky (časová osa), nejnovější nahoře.</p>

        <div className="field">
          <label htmlFor="news-title">Název</label>
          <input id="news-title" type="text" value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} placeholder="Název novinky" />
        </div>
        <div className="field">
          <label htmlFor="news-text">Text</label>
          <textarea id="news-text" value={newsText} onChange={(e) => setNewsText(e.target.value)} placeholder="Text novinky" rows={5} />
        </div>
        <div className="field">
          <label className="file-pick">
            <ImageIcon />
            <span>
              {newsFiles.length > 0
                ? `${imgCount(newsFiles.length)} vybráno — klikněte pro přidání dalších (převedou se na WebP)`
                : "Vyberte fotografie (volitelné)"}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                setNewsFiles((prev) => [...prev, ...picked]);
                e.target.value = "";
              }}
            />
          </label>
          {newsFiles.length > 0 && (
            <>
              <p className="field-hint">Přetažením změníte pořadí.</p>
              <EditNewFilesPreview files={newsFiles} setFiles={setNewsFiles} onClear={() => setNewsFiles([])} />
            </>
          )}
        </div>
        <button type="button" className="btn btn-white btn-sm" onClick={handleCreateNews} disabled={newsSaving}>
          {newsSaving ? "Ukládám…" : "Přidat novinku"}
        </button>

        <h3 className="subhead">Existující novinky</h3>
        {newsLoading ? (
          <p className="muted">Načítám…</p>
        ) : newsList.length === 0 ? (
          <div>
            <p className="muted">Žádné novinky v databázi.</p>
            <div className="actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleSeedNews} disabled={seedingNews}>
                {seedingNews ? "Importuji…" : "Importovat výchozí novinky"}
              </button>
            </div>
          </div>
        ) : (
          <ul className="news-admin-list">
            {newsList.map((n) => (
              <li key={n.id} className="news-admin-item">
                {editingId === n.id ? (
                  <div>
                    <div className="field">
                      <label htmlFor={`edit-title-${n.id}`}>Název</label>
                      <input id={`edit-title-${n.id}`} type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor={`edit-text-${n.id}`}>Text</label>
                      <textarea id={`edit-text-${n.id}`} value={editText} onChange={(e) => setEditText(e.target.value)} rows={8} />
                    </div>
                    {editImages.length > 0 && (
                      <div className="field">
                        <p className="field-legend">Aktuální fotografie ({editImages.length}) — přetažením změníte pořadí</p>
                        <SavedImagesGrid images={editImages} setImages={setEditImages} />
                      </div>
                    )}
                    <div className="field">
                      <label className="file-pick">
                        <ImageIcon />
                        <span>
                          {editNewFiles.length > 0
                            ? `${imgCount(editNewFiles.length)} k nahrání — klikněte pro přidání dalších`
                            : "Přidat nové fotografie (volitelné)"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          hidden
                          onChange={(e) => {
                            const picked = Array.from(e.target.files ?? []);
                            setEditNewFiles((prev) => [...prev, ...picked]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {editNewFiles.length > 0 && (
                        <EditNewFilesPreview files={editNewFiles} setFiles={setEditNewFiles} onClear={() => setEditNewFiles([])} />
                      )}
                    </div>
                    <div className="actions" style={{ marginTop: 0 }}>
                      <button type="button" className="btn btn-white btn-sm" onClick={handleSaveEdit} disabled={editSaving}>
                        {editSaving ? "Ukládám…" : "Uložit změny"}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)} disabled={editSaving}>
                        Zrušit
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="news-admin-row">
                    <div style={{ minWidth: 0 }}>
                      <p className="news-admin-title">{n.title}</p>
                      <p className="news-admin-meta">
                        {new Date(n.createdAt).toLocaleDateString("cs-CZ")}
                        {n.image.length > 0 && ` · ${imgCount(n.image.length)}`}
                      </p>
                    </div>
                    <div className="news-admin-tools">
                      {confirmDeleteId === n.id ? (
                        <>
                          <span className="muted">Opravdu smazat?</span>
                          <button type="button" className="is-danger" onClick={() => handleDeleteNews(n.id)}>
                            Ano
                          </button>
                          <button type="button" onClick={() => setConfirmDeleteId(null)}>
                            Ne
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => handleStartEdit(n)}>
                            Upravit
                          </button>
                          <button type="button" className="is-danger" onClick={() => setConfirmDeleteId(n.id)}>
                            Smazat
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}

type ReorderHandlers = {
  draggable: true;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragEnter: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: (e: React.DragEvent) => void;
  "data-dragging": boolean;
  "data-over": boolean;
};

function useReorder<T>(items: T[], setItems: (next: T[]) => void) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function handlersFor(index: number): ReorderHandlers {
    return {
      draggable: true,
      onDragStart: (e) => {
        setDragIndex(index);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(index));
      },
      onDragOver: (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      },
      onDragEnter: () => {
        if (dragIndex !== null && dragIndex !== index) setOverIndex(index);
      },
      onDrop: (e) => {
        e.preventDefault();
        const from = dragIndex;
        setDragIndex(null);
        setOverIndex(null);
        if (from === null || from === index) return;
        const next = [...items];
        const [moved] = next.splice(from, 1);
        next.splice(index, 0, moved);
        setItems(next);
      },
      onDragEnd: () => {
        setDragIndex(null);
        setOverIndex(null);
      },
      "data-dragging": dragIndex === index,
      "data-over": overIndex === index,
    };
  }

  return { handlersFor };
}

type SavedImagesGridProps = {
  images: string[];
  setImages: (next: string[]) => void;
};

function SavedImagesGrid({ images, setImages }: SavedImagesGridProps) {
  const { handlersFor } = useReorder(images, setImages);
  return (
    <div className="thumbs">
      {images.map((img, i) => (
        <div key={`${img}-${i}`} className="thumb" {...handlersFor(i)}>
          <img src={resolveImageUrl(img)} alt="" loading="lazy" decoding="async" draggable={false} />
          <button
            type="button"
            className="thumb-x"
            onClick={() => setImages(images.filter((_, j) => j !== i))}
            title="Odebrat obrázek"
            aria-label="Odebrat obrázek"
          >
            ×
          </button>
          <span className="thumb-n">#{i + 1}</span>
        </div>
      ))}
    </div>
  );
}

type EditNewFilesPreviewProps = {
  files: File[];
  setFiles: (next: File[]) => void;
  onClear: () => void;
};

function EditNewFilesPreview({ files, setFiles, onClear }: EditNewFilesPreviewProps) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => {
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [urls]);
  const { handlersFor } = useReorder(files, setFiles);

  return (
    <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
      <div className="thumbs">
        {files.map((file, i) => (
          <div key={`${file.name}-${i}`} className="thumb" {...handlersFor(i)}>
            <img src={urls[i]} alt="" loading="lazy" decoding="async" draggable={false} />
            <button
              type="button"
              className="thumb-x"
              onClick={() => setFiles(files.filter((_, j) => j !== i))}
              title={`Odebrat ${file.name}`}
              aria-label="Odebrat soubor"
            >
              ×
            </button>
            <span className="thumb-n">
              #{i + 1} {file.name}
            </span>
          </div>
        ))}
      </div>
      <button type="button" className="text-link" onClick={onClear} style={{ justifySelf: "start" }}>
        Zrušit výběr
      </button>
    </div>
  );
}

export default AdminPage;
