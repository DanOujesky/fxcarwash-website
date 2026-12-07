import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";

import { AuthRedirectHandler } from "./utils/AuthRedirectHandler";
import { ToastContainer } from "./components/Toast";
import ScrollToTop from "./components/ScrollToTop";
import GlobalEffects from "./components/GlobalEffects";
import AnnouncementBar from "./components/AnnouncementBar";
import EshopGate from "./components/EshopGate";
import PageLoader from "./components/PageLoader";
import { LANDING_PATH } from "./constants/site";

import GatewayPage from "./pages/GatewayPage";
import LandingPage from "./pages/LandingPage";
import TermsPage from "./pages/TermsPage";
import PrivacyPage from "./pages/PrivacyPage";
import { ComingSoonPage, NotFoundPage } from "./pages/ComingSoonPage";
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgetPasswordPage = lazy(() => import("./pages/ForgetPasswordPage"));
const ResetPasswordSentPage = lazy(() => import("./pages/ResetPasswordSentPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const NewPasswordPage = lazy(() => import("./pages/NewPasswordPage"));
const PaymentSuccessPage = lazy(() => import("./pages/PaymentSuccessPage"));
const PaymentCanceledPage = lazy(() => import("./pages/PaymentCanceledPage"));
const GetCreditPage = lazy(() => import("./pages/GetCreditPage"));
const GetCardPage = lazy(() => import("./pages/GetCardPage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const DeliveryPage = lazy(() => import("./pages/DeliveryPage"));
const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));

/** Old multi-page URLs now live as sections of the one-pager. */
const LEGACY_SECTIONS: Record<string, string> = {
  "o-nas": "o-nas",
  nabidka: "nabidka",
  "programy-na-myti": "programy",
  firmy: "firmy",
  novinky: "novinky",
  kontakt: "kontakt",
};

/** Keeps ?query (e.g. ?preview=…) when redirecting. */
function KeepSearchRedirect({ to }: { to: string }) {
  const { search } = useLocation();
  const [path, hash] = to.split("#");
  return <Navigate to={`${path}${search}${hash ? `#${hash}` : ""}`} replace />;
}

function App() {
  return (
    <>
      <ToastContainer />
      <ScrollToTop />
      <GlobalEffects />
      <AnnouncementBar />
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route index element={<GatewayPage />} />
        <Route path="horni-briza" element={<LandingPage />} />
        <Route path="pripravujeme" element={<ComingSoonPage />} />
        <Route path="obchodni-podminky" element={<TermsPage />} />
        <Route path="ochrana-osobnich-udaju" element={<PrivacyPage />} />

        {Object.entries(LEGACY_SECTIONS).map(([from, id]) => (
          <Route key={from} path={from} element={<KeepSearchRedirect to={`${LANDING_PATH}#${id}`} />} />
        ))}
        <Route path="index.html" element={<KeepSearchRedirect to="/" />} />
        <Route path="horni-briza.html" element={<KeepSearchRedirect to={LANDING_PATH} />} />
        <Route path="pripravujeme.html" element={<KeepSearchRedirect to="/pripravujeme" />} />
        <Route path="obchodni-podminky.html" element={<KeepSearchRedirect to="/obchodni-podminky" />} />
        {/* link used in e-mails from the backend */}
        <Route path="nova-karta" element={<KeepSearchRedirect to="/objednat-kartu" />} />

        <Route path="payment/success" element={<PaymentSuccessPage />} />
        <Route path="payment/cancel" element={<PaymentCanceledPage />} />

        <Route element={<AuthRedirectHandler />}>
          <Route path="login" element={<EshopGate><LoginPage /></EshopGate>} />
          <Route path="register" element={<EshopGate><RegisterPage /></EshopGate>} />
          <Route path="forgotPassword" element={<EshopGate><ForgetPasswordPage /></EshopGate>} />
          <Route path="resetPassword" element={<EshopGate><ResetPasswordSentPage /></EshopGate>} />
          <Route path="newPassword" element={<EshopGate><NewPasswordPage /></EshopGate>} />
        </Route>

        <Route path="souhrn" element={<EshopGate><OverviewPage /></EshopGate>} />
        <Route path="doprava" element={<EshopGate><DeliveryPage /></EshopGate>} />
        <Route path="kosik" element={<EshopGate><CartPage /></EshopGate>} />
        <Route path="dobit-kartu" element={<EshopGate><GetCreditPage /></EshopGate>} />
        <Route path="objednat-kartu" element={<EshopGate><GetCardPage /></EshopGate>} />
        <Route path="moje-karty" element={<EshopGate><AccountPage /></EshopGate>} />
        <Route path="profil" element={<EshopGate><ProfilePage /></EshopGate>} />
        <Route path="admin" element={<AdminPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
    </>
  );
}

export default App;
