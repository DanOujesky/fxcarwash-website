import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { EyeIcon } from "../Icons";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: ReactNode;
};

/** Labelled text input in the design's `.field` style (works with react-hook-form's register()). */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, hint, id, className, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;
  return (
    <div className={`field${error ? " has-error" : ""}${className ? ` ${className}` : ""}`}>
      <label htmlFor={inputId}>{label}</label>
      <input id={inputId} ref={ref} aria-invalid={!!error} {...rest} />
      {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
});

/** Password input with a show/hide toggle. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, "type">>(function PasswordField(
  { label, error, hint, id, className, ...rest },
  ref,
) {
  const [show, setShow] = useState(false);
  const inputId = id ?? rest.name;
  return (
    <div className={`field${error ? " has-error" : ""}${className ? ` ${className}` : ""}`}>
      <label htmlFor={inputId}>{label}</label>
      <div className="input-wrap">
        <input id={inputId} ref={ref} type={show ? "text" : "password"} aria-invalid={!!error} {...rest} />
        <button
          type="button"
          className="input-eye"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? "Skrýt heslo" : "Zobrazit heslo"}
          aria-pressed={show}
        >
          <EyeIcon open={!show} />
        </button>
      </div>
      {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
});
