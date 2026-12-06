import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { contactSchema, type ContactInput } from "@shared/index";
import { EMAIL, EMAIL_HREF } from "../../constants/site";

type Status = { kind: "idle" } | { kind: "sent" } | { kind: "mailto" } | { kind: "error"; message: string };

function openMailto({ email, telephone, message }: ContactInput) {
  const subject = encodeURIComponent("Zpráva z webu F.X. CarWash");
  const body = encodeURIComponent(`E-mail: ${email}\nTelefon: ${telephone}\n\n${message}`);
  window.location.href = `${EMAIL_HREF}?subject=${subject}&body=${body}`;
}

/** Contact form — POST /contact; if the API can't be reached it falls back to the visitor's mail app. */
function ContactForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({ resolver: zodResolver(contactSchema) });

  const onSubmit = async (data: ContactInput) => {
    setStatus({ kind: "idle" });
    let res: Response;
    try {
      res = await fetch(`${import.meta.env.VITE_API_URL}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    } catch {
      // network down / API unreachable — don't lose the message
      setStatus({ kind: "mailto" });
      window.setTimeout(() => openMailto(data), 400);
      return;
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatus({ kind: "error", message: err.error || "Zprávu se nepodařilo odeslat. Zkuste to prosím znovu." });
      return;
    }
    reset();
    setStatus({ kind: "sent" });
  };

  const firstError = errors.email?.message || errors.telephone?.message || errors.message?.message;
  const errorText = firstError || (status.kind === "error" ? status.message : "");
  const clear = () => status.kind !== "idle" && setStatus({ kind: "idle" });

  return (
    <form className="contact-form" onSubmit={handleSubmit(onSubmit)} noValidate onInput={clear}>
      <h3 className="form-title">Kontaktujte nás</h3>
      <div className="field">
        <label htmlFor="cf-email">E-mail</label>
        <input
          id="cf-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="vas@email.cz"
          maxLength={120}
          aria-invalid={!!errors.email}
          aria-describedby="form-error"
          {...register("email")}
        />
      </div>
      <div className="field">
        <label htmlFor="cf-phone">Telefon</label>
        <input
          id="cf-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="+420 000 000 000"
          maxLength={20}
          aria-invalid={!!errors.telephone}
          aria-describedby="form-error"
          {...register("telephone")}
        />
      </div>
      <div className="field">
        <label htmlFor="cf-message">Zpráva</label>
        <textarea
          id="cf-message"
          rows={5}
          placeholder="Jak Vám můžeme pomoci?"
          maxLength={1500}
          aria-invalid={!!errors.message}
          aria-describedby="form-error"
          {...register("message")}
        />
      </div>
      <p className="form-error" id="form-error" role="alert" hidden={!errorText}>
        {errorText}
      </p>
      <button type="submit" className={`btn btn-white btn-block${isSubmitting ? " is-loading" : ""}`} disabled={isSubmitting}>
        <span className="btn-label">{isSubmitting ? "Odesílám…" : "Odeslat zprávu"}</span>
        <span className="btn-spinner" aria-hidden="true"></span>
      </button>
      {status.kind === "sent" && (
        <p className="form-success" role="status">
          Děkujeme, zpráva byla odeslána. Ozveme se Vám co nejdříve.
        </p>
      )}
      {status.kind === "mailto" && (
        <p className="form-success" role="status">
          Otevřeli jsme Váš e-mailový program s připravenou zprávou — stačí ji odeslat. Pokud se nic neotevřelo, napište nám
          prosím na{" "}
          <a href={EMAIL_HREF} className="link-underline">
            {EMAIL}
          </a>
          .
        </p>
      )}
    </form>
  );
}

export default ContactForm;
