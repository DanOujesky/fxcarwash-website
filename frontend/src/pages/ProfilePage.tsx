import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import AccountBar from "../components/layout/AccountBar";
import PageLoader from "../components/PageLoader";
import { Field } from "../components/forms/Field";

const EMPTY = { firstName: "", lastName: "", email: "", phone: "", address: "", city: "", zipCode: "", country: "" };

function ProfilePage() {
  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (user) {
      setForm({
        firstName: user.firstName ?? "",
        lastName: user.lastName ?? "",
        email: user.email ?? "",
        phone: user.phone ?? "",
        address: user.address ?? "",
        city: user.city ?? "",
        zipCode: user.zipCode ?? "",
        country: user.country ?? "",
      });
    }
  }, [user]);

  if (loading || !user) return <PageLoader />;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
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

  const backTo = user.role === "ADMIN" ? { to: "/admin", label: "Administrace" } : { to: "/moje-karty", label: "Moje karty" };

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
        <div className="actions actions--end">
          <button type="submit" className="btn btn-white" disabled={isSaving}>
            {isSaving ? "Ukládám…" : "Uložit změny"}
          </button>
        </div>
      </form>
    </PageShell>
  );
}

export default ProfilePage;
