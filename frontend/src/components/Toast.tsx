import { useEffect, useState } from "react";
import { useToast, type Toast as ToastItem } from "../context/ToastContext";
import { AlertIcon, CheckIcon, CloseIcon, WarningIcon } from "./Icons";

const ICON = {
  success: CheckIcon,
  error: AlertIcon,
  warning: WarningIcon,
  info: AlertIcon,
} as const;

function ToastCard({ toast }: { toast: ToastItem }) {
  const { dismissToast } = useToast();
  const [visible, setVisible] = useState(false);
  const duration = toast.duration ?? 5000;
  const Icon = ICON[toast.type];

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const mod = toast.type === "error" ? " toast--error" : toast.type === "warning" ? " toast--warning" : "";

  return (
    <div
      className={`toast${mod}${visible ? " is-visible" : ""}`}
      role={toast.type === "error" ? "alert" : "status"}
    >
      <span className="toast-icon">
        <Icon />
      </span>
      <div className="toast-body">
        <p className="toast-title">{toast.title}</p>
        {toast.message && <p className="toast-msg">{toast.message}</p>}
      </div>
      <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Zavřít">
        <CloseIcon />
      </button>
      {duration > 0 && <span className="toast-bar" style={{ animationDuration: `${duration}ms` }} />}
    </div>
  );
}

export function ToastContainer() {
  const { toasts } = useToast();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  );
}
