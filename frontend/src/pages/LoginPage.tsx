import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginSchema, type LoginInput } from "@shared/index";
import AuthLayout from "../components/layout/AuthLayout";
import { Field, PasswordField } from "../components/forms/Field";
import ErrorMessage from "../components/ErrorMessage";

function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    if (location.state?.email) {
      setValue("email", location.state.email);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location, navigate, setValue]);

  const onSubmit = async (data: LoginInput) => {
    setServerError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) {
        setServerError(result.error || "Přihlášení se nezdařilo");
        return;
      }
      // fresh session: drop the previous user's cart / order (the e-shop preview grant lives in sessionStorage)
      localStorage.clear();
      const previewParam = new URLSearchParams(window.location.search).get("preview");
      window.location.href = previewParam ? `/moje-karty?preview=${encodeURIComponent(previewParam)}` : "/moje-karty";
    } catch (err) {
      console.error(err);
      setServerError("Chyba spojení se serverem");
    }
  };

  return (
    <AuthLayout title="Přihlášení" heading="Přihlášení">
      <h2 className="panel-title">Vítejte zpět</h2>
      <p className="panel-sub">Přihlaste se ke svému účtu F.X. karet.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...register("email")} />
        <PasswordField label="Heslo" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
        <div className="text-links" style={{ marginBottom: 20 }}>
          <button
            type="button"
            className="text-link"
            onClick={() => navigate("/forgotPassword", { state: { email: getValues("email") } })}
          >
            Zapomenuté heslo?
          </button>
        </div>
        <ErrorMessage block message={serverError ?? undefined} />
        <button type="submit" className="btn btn-white btn-block" disabled={isSubmitting}>
          {isSubmitting ? "Přihlašování…" : "Přihlásit se"} <span aria-hidden="true">→</span>
        </button>
      </form>
      <hr className="panel-sep" />
      <p className="panel-sub mt-0">
        Nemáte účet?{" "}
        <Link to={`/register${location.search}`} className="text-link">
          Zaregistrujte se
        </Link>
      </p>
    </AuthLayout>
  );
}

export default LoginPage;
