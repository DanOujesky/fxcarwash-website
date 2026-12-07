import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { registerSchema, type RegisterInput } from "@shared/index";
import AuthLayout from "../components/layout/AuthLayout";
import { Field, PasswordField } from "../components/forms/Field";
import ErrorMessage from "../components/ErrorMessage";

function RegisterPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isAgreed, setIsAgreed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), mode: "onBlur" });

  const onSubmit = async (data: RegisterInput) => {
    setServerError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) {
        setServerError(result.error || "Registrace se nezdařila");
        return;
      }
      navigate(`/login${location.search}`, { state: { email: data.email } });
    } catch (err) {
      console.error("Chyba při registraci:", err);
      setServerError("Nepodařilo se navázat spojení se serverem");
    }
  };

  return (
    <AuthLayout title="Registrace" heading="Registrace">
      <h2 className="panel-title">Nový účet</h2>
      <p className="panel-sub">Registrace zabere minutu. Kartu pak objednáte jedním klikem.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field-row">
          <Field label="Jméno" autoComplete="given-name" error={errors.firstName?.message} {...register("firstName")} />
          <Field label="Příjmení" autoComplete="family-name" error={errors.lastName?.message} {...register("lastName")} />
        </div>
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...register("email")} />
        <PasswordField label="Heslo" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
        <label className="check">
          <input type="checkbox" checked={isAgreed} onChange={() => setIsAgreed((v) => !v)} />
          <span>
            Souhlasím s{" "}
            <Link to="/obchodni-podminky" target="_blank">
              obchodními podmínkami
            </Link>
            .
          </span>
        </label>
        <label className="check" style={{ marginTop: 12 }}>
          <input type="checkbox" {...register("marketingConsent")} />
          <span>Chci občas dostat e-mail o novinkách a akcích (nepovinné, lze kdykoli zrušit).</span>
        </label>
        <p className="field-hint" style={{ margin: "12px 0 24px" }}>
          Osobní údaje zpracováváme za účelem vedení účtu a plnění objednávek podle{" "}
          <Link to="/ochrana-osobnich-udaju" target="_blank" className="text-link">
            Zásad ochrany osobních údajů
          </Link>
          .
        </p>
        <ErrorMessage block message={serverError ?? undefined} />
        <button type="submit" className="btn btn-white btn-block" disabled={isSubmitting || !isAgreed}>
          {isSubmitting ? "Registrování…" : "Vytvořit účet"} <span aria-hidden="true">→</span>
        </button>
      </form>
      <hr className="panel-sep" />
      <p className="panel-sub mt-0">
        Už máte účet?{" "}
        <Link to={`/login${location.search}`} className="text-link">
          Přihlaste se
        </Link>
      </p>
    </AuthLayout>
  );
}

export default RegisterPage;
