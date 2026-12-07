import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import OverviewTab from "./admin/OverviewTab";
import OrdersTab from "./admin/OrdersTab";
import CustomersTab, { CustomerDetail } from "./admin/CustomersTab";
import CardsTab from "./admin/CardsTab";
import NewsTab from "./admin/NewsTab";
import WebTab from "./admin/WebTab";
import PromoTab from "./admin/PromoTab";
import ExportsTab from "./admin/ExportsTab";
import AuditTab from "./admin/AuditTab";
import { api } from "./admin/adminApi";

const TABS = [
  { id: "prehled", label: "Přehled" },
  { id: "objednavky", label: "Objednávky" },
  { id: "zakaznici", label: "Zákazníci" },
  { id: "karty", label: "Karty" },
  { id: "novinky", label: "Novinky" },
  { id: "slevy", label: "Slevy" },
  { id: "web", label: "Web" },
  { id: "exporty", label: "Exporty" },
  { id: "historie", label: "Historie" },
] as const;

function AdminPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [params, setSearchParams] = useSearchParams();
  const [loggingOut, setLoggingOut] = useState(false);
  const [badges, setBadges] = useState<{ problems: number; toShip: number }>({ problems: 0, toShip: 0 });

  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "prehled") as (typeof TABS)[number]["id"];

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
    else if (!loading && user && user.role !== "ADMIN") navigate("/moje-karty", { replace: true });
  }, [loading, user, navigate]);

  // Počty pro odznaky v záložkách (problémy, k odeslání)
  useEffect(() => {
    if (user?.role !== "ADMIN") return;
    api<{ counts: { problems: number; toShip: number } }>("/admin/orders?page=1")
      .then((d) => setBadges(d.counts))
      .catch(() => undefined);
  }, [user, params]);

  /** Sloučí změny do URL (null = odebrat). Stav záložek tak přežije obnovení stránky. */
  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === "") next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const go = (t: string, extra: Record<string, string> = {}) => {
    const next = new URLSearchParams({ tab: t, ...extra });
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading || !user || user.role !== "ADMIN") return <PageLoader />;

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  const openCustomer = (id: string) => setParams({ customer: id });
  const globalCustomer = tab !== "zakaznici" ? params.get("customer") : null;

  return (
    <PageShell title="Administrace" kicker="F.X. CarWash" heading="Administrace">
      <div className="admin-head account-bar">
        <div className="account-who">
          <span className="account-avatar" aria-hidden="true">
            <span>
              {user.firstName?.[0]}
              {user.lastName?.[0]}
            </span>
          </span>
          <div>
            <p className="account-name">
              {user.firstName} {user.lastName}
            </p>
            <p className="account-mail">{user.email}</p>
          </div>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout} disabled={loggingOut}>
            {loggingOut ? "Odhlašuji…" : "Odhlásit se"}
          </button>
        </div>
      </div>

      <nav className="admin-tabs" aria-label="Sekce administrace">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`admin-tab${tab === t.id ? " is-active" : ""}`} aria-current={tab === t.id ? "page" : undefined} onClick={() => go(t.id)}>
            {t.label}
            {t.id === "objednavky" && badges.problems + badges.toShip > 0 && (
              <span className={`tab-count${badges.problems ? " is-danger" : ""}`}>{badges.problems + badges.toShip}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="admin-body">
        {tab === "prehled" && <OverviewTab go={go} />}
        {tab === "objednavky" && <OrdersTab params={params} setParams={setParams} openCustomer={openCustomer} />}
        {tab === "zakaznici" && <CustomersTab params={params} setParams={setParams} />}
        {tab === "karty" && <CardsTab params={params} setParams={setParams} openCustomer={openCustomer} />}
        {tab === "novinky" && <NewsTab />}
        {tab === "slevy" && <PromoTab />}
        {tab === "web" && <WebTab />}
        {tab === "exporty" && <ExportsTab />}
        {tab === "historie" && <AuditTab />}
      </div>

      {globalCustomer && (
        <CustomerDetail
          id={globalCustomer}
          onClose={() => setParams({ customer: null })}
          onChanged={() => undefined}
          openOrder={(id) => setParams({ tab: "objednavky", order: id, customer: null })}
        />
      )}
    </PageShell>
  );
}

export default AdminPage;
