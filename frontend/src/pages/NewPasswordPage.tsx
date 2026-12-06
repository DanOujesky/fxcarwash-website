import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { newPasswordSchema } from "@shared/index";
import PageShell from "../components/layout/PageShell";
import { PasswordField } from "../components/forms/Field";
import ErrorMessage from "../components/ErrorMessage";
import { useToast } from "../context/ToastContext";

const newPasswordFormSchema = newPasswordSchema
  .extend({ confirmPassword: z.string().min(1, "Zadejte potvrzení hesla") })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Hesla se neshodují",
    path: ["confirmPassword"],
  });

type NewPasswordFormInput = z.infer<typeof newPasswordFormSchema>;

function NewPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const email: string = location.state?.email || "";
  const code: string = location.state?.code || "";

  useEffect(() => {
    if (!email || !code) navigate(`/login${location.search}`, { replace: true });
  }, [email, code, navigate, location.search]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordFormInput>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { email, code, newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async (data: NewPasswordFormInput) => {
    setServerError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/newPassword`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, code: data.code, newPassword: data.newPassword }),
      });
      const result = await res.json();
      if (!res.ok) {
        setServerError(result.error || "Nepodařilo se změnit heslo");
        return;
      }
      showToast({ type: "success", title: "Heslo bylo změněno", message: "Nyní se můžete přihlásit novým heslem." });
      navigate(`/login${location.search}`, { state: { email: data.email } });
    } catch {
      setServerError("Chyba spojení se serverem");
    }
  };

  return (
    <PageShell
      title="Nové heslo"
      kicker="Obnova hesla · krok 3 ze 3"
      heading="Nové heslo"
      lead="Zvolte si nové heslo k účtu F.X. karet."
      width="narrow"
    >
      <div className="panel-box reveal">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <PasswordField label="Nové heslo" autoComplete="new-password" error={errors.newPassword?.message} {...register("newPassword")} />
          <PasswordField
            label="Potvrzení hesla"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />
          <ErrorMessage block message={serverError ?? undefined} />
          <button type="submit" className="btn btn-white btn-block" disabled={isSubmitting}>
            {isSubmitting ? "Ukládám…" : "Uložit nové heslo"} <span aria-hidden="true">→</span>
          </button>
        </form>
      </div>
    </PageShell>
  );
}

export default NewPasswordPage;
