import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import PageLoader from "../components/PageLoader";

/** Guest-only routes (login, registrace…): a signed-in user goes to their account. */
export const AuthRedirectHandler = () => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;

  if (user) {
    const params = new URLSearchParams(location.search);
    const preview = params.get("preview");
    const base = user.role === "ADMIN" ? "/admin" : "/moje-karty";
    const to = preview ? `${base}?preview=${encodeURIComponent(preview)}` : base;
    return <Navigate to={to} replace />;
  }

  return <Outlet />;
};
