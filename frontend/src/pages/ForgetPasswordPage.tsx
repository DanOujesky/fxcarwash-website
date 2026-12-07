import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { forgetPasswordSchema, type ForgetPasswordInput } from "@shared/index";
import PageShell from "../components/layout/PageShell";
import { Field } from "../components/forms/Field";
import ErrorMessage from "../components/ErrorMessage";

function ForgetPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ForgetPasswordInput>({
    resolver: zodResolver(forgetPasswordSchema),
    defaultValues: { email: "" },
  });

  useEffect(() => {
    if (location.state?.email) {
      setValue("email", location.state.email);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location, navigate, setValue]);

  const onSubmit = async (data: ForgetPasswordInput) => {
    setServerError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/email-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) {
        setServerError(result.error || "Něco se nepovedlo");
        return;
      }
      navigate(`/resetPassword${location.search}`, { state: { email: data.email } });
    } catch (err) {
      console.error(err);
      setServerError("Chyba serveru. Zkuste to prosím později.");
    }
  };

  return (
    <PageShell
      title="Zapomenuté heslo"
      kicker="Obnova hesla · krok 1 ze 3"
      heading="Zapomenuté heslo"
      lead="Zadejte e-mail, se kterým jste se registrovali. Pošleme Vám šestimístný kód pro nastavení nového hesla."
      back={{ to: `/login${location.search}`, label: "Zpět na přihlášení" }}
      width="narrow"
    >
      <div className="panel-box reveal">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label="E-mail" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...register("email")} />
          <ErrorMessage block message={serverError ?? undefined} />
          <div className="actions actions--stack">
            <button type="submit" className="btn btn-white" disabled={isSubmitting}>
              {isSubmitting ? "Odesílám…" : "Poslat kód"} <span aria-hidden="true">→</span>
            </button>
            <Link to={`/login${location.search}`} className="btn btn-ghost">
              Zpět na přihlášení
            </Link>
          </div>
        </form>
      </div>
    </PageShell>
  );
}

export default ForgetPasswordPage;
