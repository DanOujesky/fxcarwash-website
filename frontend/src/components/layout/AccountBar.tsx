import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

/** Signed-in strip: initials, name, e-mail + profile / logout. */
function AccountBar({ showProfileLink = true }: { showProfileLink?: boolean }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || "FX";

  const onLogout = async () => {
    setBusy(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="account-bar reveal">
      <div className="account-who">
        <span className="account-avatar" aria-hidden="true">
          <span>{initials}</span>
        </span>
        <div style={{ minWidth: 0 }}>
          <p className="account-name">
            {user.firstName} {user.lastName}
          </p>
          <p className="account-mail">{user.email}</p>
        </div>
      </div>
      <div className="actions" style={{ marginTop: 0 }}>
        {showProfileLink && (
          <Link to="/profil" className="btn btn-ghost btn-sm">
            Osobní údaje
          </Link>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout} disabled={busy}>
          {busy ? "Odhlašuji…" : "Odhlásit se"}
        </button>
      </div>
    </div>
  );
}

export default AccountBar;
