import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import AccountBar from "../components/layout/AccountBar";
import PageLoader from "../components/PageLoader";
import { Field, PasswordField } from "../components/forms/Field";

const API_URL = import.meta.env.VITE_API_URL;

const EMPTY = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  zipCode: "",
  country: "",
  companyName: "",
  companyICO: "",
  companyDIC: "",
  companyAddress: "",
  companyZipCode: "",
  companyCity: "",
};
type Form = typeof EMPTY;

function ProfilePage() {
  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [marketing, setMarketing] = useState(false);
  const [isCompany, setIsCompany] = useState(false);

  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwBusy, setPwBusy] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    const next = { ...EMPTY };
    for (const k of Object.keys(EMPTY) as (keyof Form)[]) next[k] = ((user as any)[k] as string | null) ?? "";
    setForm(next);
    setMarketing(!!user.marketingConsent);
    setIsCompany(!!(user.companyName || user.companyICO));
  }, [user]);

  if (loading || !user) return <PageLoader />;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = { ...form, marketingConsent: marketing };
      if (!isCompany) {
        for (const k of ["companyName", "companyICO", "companyDIC", "companyAddress", "companyZipCode", "companyCity"]) payload[k] = null;
      }
      const res = await fetch(`${API_URL}/auth/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Chyba", message: data.error || "Nepodařilo se uložit změny" });
        return;
      }
      setUser({ ...user, ...data.user });
      showToast({ type: "success", title: "Uloženo", message: "Údaje byly úspěšně aktualizovány" });
    } catch {
      showToast({ type: "error", title: "Chyba spojení", message: "Nepodařilo se spojit se serverem" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!pw.currentPassword) errs.currentPassword = "Zadejte současné heslo";
    if (pw.newPassword.length < 8) errs.newPassword = "Heslo musí mít alespoň 8 znaků";
    else if (!/[0-9]/.test(pw.newPassword)) errs.newPassword = "Heslo musí obsahovat alespoň jedno číslo";
    else if (pw.newPassword === pw.currentPassword) errs.newPassword = "Nové heslo musí být jiné než současné";
    if (pw.confirm !== pw.newPassword) errs.confirm = "Hesla se neshodují";
    setPwErrors(errs);
    if (Object.keys(errs).length) return;

    setPwBusy(true);
    try {
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.field) setPwErrors({ [data.field]: data.error });
        else if (data.errors) setPwErrors(Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, (v as string[])[0]])));
        else showToast({ type: "error", title: "Chyba", message: data.error || "Heslo se nepodařilo změnit" });
        return;
      }
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      showToast({ type: "success", title: "Heslo změněno", message: data.message });
    } catch {
      showToast({ type: "error", title: "Chyba spojení", message: "Nepodařilo se spojit se serverem" });
    } finally {
      setPwBusy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(`${API_URL}/auth/export`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "fxcarwash-moje-udaje.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      showToast({ type: "error", title: "Chyba", message: "Export se nepodařilo stáhnout" });
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (!deletePassword) {
      setDeleteError("Zadejte své heslo");
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/auth/delete-account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.error || "Účet se nepodařilo zrušit");
        return;
      }
      setUser(null);
      showToast({ type: "success", title: "Účet zrušen", message: "Vaše osobní údaje byly odstraněny." });
      navigate("/horni-briza", { replace: true });
    } catch {
      setDeleteError("Nepodařilo se spojit se serverem");
    } finally {
      setDeleting(false);
    }
  };

  const isAdmin = user.role === "ADMIN";
  const backTo = isAdmin ? { to: "/admin", label: "Administrace" } : { to: "/moje-karty", label: "Moje karty" };
  const hasCredit = user.cards?.some((c) => c.credit > 0);

  return (
    <PageShell title="Osobní údaje" kicker="Můj účet" heading="Osobní údaje" back={backTo} width="mid">
      <AccountBar showProfileLink={false} />
      <form onSubmit={handleSave} className="panel-box reveal" noValidate>
        <h2 className="panel-title">Kontaktní údaje</h2>
        <p className="panel-sub">Používáme je pro doručení karet a daňové doklady.</p>
        <div className="field-row">
          <Field label="Jméno" name="firstName" autoComplete="given-name" value={form.firstName} onChange={handleChange} />
          <Field label="Příjmení" name="lastName" autoComplete="family-name" value={form.lastName} onChange={handleChange} />
        </div>
        <div className="field-row">
          <Field label="E-mail" name="email" type="email" autoComplete="email" value={form.email} onChange={handleChange} />
          <Field label="Telefon" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={handleChange} />
        </div>

        <hr className="panel-sep" />
        <h2 className="panel-title">Adresa</h2>
        <Field label="Ulice a číslo popisné" name="address" autoComplete="street-address" value={form.address} onChange={handleChange} />
        <div className="field-row">
          <Field label="Město" name="city" autoComplete="address-level2" value={form.city} onChange={handleChange} />
          <Field label="PSČ" name="zipCode" autoComplete="postal-code" inputMode="numeric" value={form.zipCode} onChange={handleChange} />
        </div>
        <Field label="Země" name="country" autoComplete="country-name" value={form.country} onChange={handleChange} />

        <hr className="panel-sep" />
        <h2 className="panel-title">Fakturační údaje firmy</h2>
        <label className="check">
          <input type="checkbox" checked={isCompany} onChange={(e) => setIsCompany(e.target.checked)} />
          <span>Nakupuji na firmu – na faktuře uvést IČO a DIČ</span>
        </label>
        {isCompany && (
          <div className="mt-field">
            <Field label="Název firmy" name="companyName" autoComplete="organization" value={form.companyName} onChange={handleChange} />
            <div className="field-row">
              <Field label="IČO" name="companyICO" inputMode="numeric" value={form.companyICO} onChange={handleChange} />
              <Field label="DIČ" name="companyDIC" value={form.companyDIC} onChange={handleChange} />
            </div>
            <Field label="Sídlo – ulice a číslo" name="companyAddress" value={form.companyAddress} onChange={handleChange} />
            <div className="field-row">
              <Field label="Město" name="companyCity" value={form.companyCity} onChange={handleChange} />
              <Field label="PSČ" name="companyZipCode" inputMode="numeric" value={form.companyZipCode} onChange={handleChange} />
            </div>
          </div>
        )}

        <hr className="panel-sep" />
        <h2 className="panel-title">Novinky e-mailem</h2>
        <label className="check">
          <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
          <span>Chci občas dostat e-mail o novinkách a akcích mycího centra. Odhlásit se můžete kdykoli zde.</span>
        </label>

        <div className="actions actions--end">
          <button type="submit" className="btn btn-white" disabled={isSaving}>
            {isSaving ? "Ukládám…" : "Uložit změny"}
          </button>
        </div>
      </form>

      <form onSubmit={handleChangePassword} className="panel-box reveal" noValidate>
        <h2 className="panel-title">Změna hesla</h2>
        <p className="panel-sub">Po změně Vás odhlásíme na všech ostatních zařízeních.</p>
        <PasswordField
          label="Současné heslo"
          autoComplete="current-password"
          value={pw.currentPassword}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setPw({ ...pw, currentPassword: e.target.value })}
          error={pwErrors.currentPassword}
        />
        <div className="field-row">
          <PasswordField
            label="Nové heslo"
            autoComplete="new-password"
            value={pw.newPassword}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPw({ ...pw, newPassword: e.target.value })}
            error={pwErrors.newPassword}
          />
          <PasswordField
            label="Nové heslo znovu"
            autoComplete="new-password"
            value={pw.confirm}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPw({ ...pw, confirm: e.target.value })}
            error={pwErrors.confirm}
          />
        </div>
        <p className="field-hint">Alespoň 8 znaků a jedno číslo.</p>
        <div className="actions actions--end">
          <button type="submit" className="btn btn-white" disabled={pwBusy}>
            {pwBusy ? "Měním…" : "Změnit heslo"}
          </button>
        </div>
      </form>

      <section className="panel-box reveal">
        <h2 className="panel-title">Vaše data</h2>
        <p className="panel-sub">
          Jak s osobními údaji zacházíme, popisují{" "}
          <Link to="/ochrana-osobnich-udaju" className="text-link">
            Zásady ochrany osobních údajů
          </Link>
          .
        </p>
        <div className="data-actions">
          <div>
            <p className="data-actions-title">Stáhnout moje údaje</p>
            <p className="field-hint">Profil, karty a objednávky v souboru JSON.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleExport} disabled={exporting}>
            {exporting ? "Připravuji…" : "Stáhnout"}
          </button>
        </div>
        {!isAdmin && (
          <div className="data-actions">
            <div>
              <p className="data-actions-title">Zrušit účet</p>
              <p className="field-hint">Osobní údaje smažeme. Vystavené faktury musíme ze zákona archivovat.</p>
            </div>
            {!deleteOpen && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteOpen(true)}>
                Zrušit účet
              </button>
            )}
          </div>
        )}
        {deleteOpen && (
          <form onSubmit={handleDelete} className="danger-zone" noValidate>
            <p className="notice notice--error">
              <strong className="notice-title">Zrušení je nevratné.</strong>{" "}
              {hasCredit
                ? "Na vašich kartách zůstává kredit. Karty budou fungovat dál, ale už je neuvidíte v účtu ani nedobijete online."
                : "Karty přestanou být propojené s účtem."}
            </p>
            <PasswordField
              label="Pro potvrzení zadejte heslo"
              autoComplete="current-password"
              value={deletePassword}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setDeletePassword(e.target.value)}
              error={deleteError ?? undefined}
            />
            <div className="actions">
              <button type="submit" className="btn btn-danger btn-sm" disabled={deleting}>
                {deleting ? "Ruším účet…" : "Ano, trvale zrušit účet"}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDeleteOpen(false);
                  setDeletePassword("");
                  setDeleteError(null);
                }}
              >
                Ponechat účet
              </button>
            </div>
          </form>
        )}
      </section>
    </PageShell>
  );
}

export default ProfilePage;
