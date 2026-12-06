import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { OTPInput } from "input-otp";
import { resetPasswordSchema, type ResetPasswordInput } from "@shared/index";
import PageShell from "../components/layout/PageShell";
import ErrorMessage from "../components/ErrorMessage";

function ResetPasswordSentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const email: string = location.state?.email || "";

  useEffect(() => {
    if (!email) navigate(`/login${location.search}`, { replace: true });
  }, [email, navigate, location.search]);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email, code: "" },
  });

  const onSubmit = async (data: ResetPasswordInput) => {
    setServerError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/verify-reset-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok || result.valid === false) {
        setServerError(result.error || "Neplatný ověřovací kód");
        return;
      }
      navigate(`/newPassword${location.search}`, { state: { email: data.email, code: data.code } });
    } catch (error) {
      console.error("Chyba při ověřování kódu:", error);
      setServerError("Chyba spojení se serverem");
    }
  };

  const hasError = !!(errors.code || serverError);

  return (
    <PageShell
      title="Ověření kódu"
      kicker="Obnova hesla · krok 2 ze 3"
      heading="Ověření kódu"
      lead={
        <>
          Na e-mail <strong>{email}</strong> jsme poslali šestimístný kód. Zkontrolujte prosím i složku se spamem.
        </>
      }
      back={{ to: `/forgotPassword${location.search}`, label: "Zadat jiný e-mail" }}
      width="narrow"
    >
      <div className="panel-box reveal">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="field">
            <label htmlFor="otp-code">Ověřovací kód</label>
            <Controller
              control={control}
              name="code"
              render={({ field }) => (
                <OTPInput
                  id="otp-code"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={field.value}
                  onChange={field.onChange}
                  containerClassName={`otp${hasError ? " has-error" : ""}`}
                  render={({ slots }) => (
                    <>
                      {slots.map((slot, idx) => (
                        <div key={idx} className={`otp-slot${slot.isActive ? " is-active" : ""}`}>
                          {slot.char ?? ""}
                          {slot.hasFakeCaret && <span className="otp-caret" />}
                        </div>
                      ))}
                    </>
                  )}
                />
              )}
            />
            {errors.code?.message && <p className="field-error">{errors.code.message}</p>}
          </div>
          <ErrorMessage block message={serverError ?? undefined} />
          <div className="actions actions--stack">
            <button type="submit" className="btn btn-white" disabled={isSubmitting}>
              {isSubmitting ? "Ověřování…" : "Ověřit kód"} <span aria-hidden="true">→</span>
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

export default ResetPasswordSentPage;
