import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../context/CartContext";
import { isEshopAvailable } from "../../utils/eshop";
import { CartIconSvg, PhoneIcon, SOCIALS, UserIcon } from "../Icons";
import { LANDING_PATH, PHONE, PHONE_HREF, EMAIL, EMAIL_HREF, SECTIONS } from "../../constants/site";

type SiteHeaderProps = {
  /** "landing" = floating header over the hero that turns solid on scroll (Horní Bříza one-pager). */
  variant?: "landing" | "solid";
  /** Scrollspy result from the landing page. */
  activeId?: string;
};

function SiteHeader({ variant = "solid", activeId }: SiteHeaderProps) {
  const landing = variant === "landing";
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { user } = useAuth();
  const { totalCount } = useCart();
  const location = useLocation();
  const eshop = isEshopAvailable(location.search);

  const accountHref = user ? (user.role === "ADMIN" ? "/admin" : "/moje-karty") : "/login";
  const accountLabel = user ? (user.role === "ADMIN" ? "Administrace" : "Můj účet") : "Přihlásit se";
  const showCart = eshop && !!user && user.role !== "ADMIN";

  /* ---------- scroll: solid bar ---------- */
  useEffect(() => {
    if (!landing) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      setScrolled(window.scrollY > 8);
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [landing]);

  /* ---------- mobile menu: lock scroll, Esc, close past the desktop breakpoint ---------- */
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1200px)");
    const onMq = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [menuOpen]);

  // any navigation closes the menu
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const sectionHref = (id: string) => (landing ? `#${id}` : `${LANDING_PATH}#${id}`);

  const renderNavLink = (id: string, label: string, className: string) => {
    const cls = `${className}${landing && activeId === id ? " is-active" : ""}`;
    if (landing) {
      return (
        <a href={`#${id}`} className={cls} onClick={() => setMenuOpen(false)}>
          {label}
        </a>
      );
    }
    return (
      <Link to={sectionHref(id)} className={cls} onClick={() => setMenuOpen(false)}>
        {label}
      </Link>
    );
  };

  const headerClass = ["site-header", landing ? (scrolled ? "is-scrolled" : "") : "is-solid"]
    .filter(Boolean)
    .join(" ");

  const brandInner = (
    <img src="/assets/images/logo_homepage.png" alt="F.X. CarWash" className="brand-logo" width={886} height={614} />
  );

  return (
    <>
      <header className={headerClass} id="site-header">
        <nav className="main-nav" aria-label="Hlavní navigace">
          <ul className="nav-list">
            {SECTIONS.map((s) => (
              <li key={s.id}>{renderNavLink(s.id, s.label, "nav-link")}</li>
            ))}
          </ul>
        </nav>

        {landing ? (
          <a href="#uvod" className="brand" aria-label="F.X. CarWash — úvod">
            {brandInner}
          </a>
        ) : (
          <Link to={LANDING_PATH} className="brand" aria-label="F.X. CarWash — mycí centrum Horní Bříza">
            {brandInner}
          </Link>
        )}

        <div className="header-actions">
          <a href={PHONE_HREF} className="header-phone">
            <PhoneIcon />
            <span>{PHONE}</span>
          </a>
          <ul className="header-socials" aria-label="Sociální sítě">
            {SOCIALS.map(({ href, label, Icon }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                  <Icon />
                </a>
              </li>
            ))}
          </ul>
          {eshop && (
            <ul className="header-socials header-user" aria-label="Účet">
              {showCart && (
                <li>
                  <Link to="/kosik" aria-label={`Košík (${totalCount})`}>
                    <CartIconSvg />
                    {totalCount > 0 && <span className="icon-badge">{totalCount}</span>}
                  </Link>
                </li>
              )}
              <li>
                <Link to={accountHref} aria-label={accountLabel} title={accountLabel}>
                  <UserIcon />
                </Link>
              </li>
            </ul>
          )}
        </div>

        {eshop && (
          <div className="header-quick">
            {showCart && (
              <Link to="/kosik" aria-label={`Košík (${totalCount})`}>
                <CartIconSvg />
                {totalCount > 0 && <span className="icon-badge">{totalCount}</span>}
              </Link>
            )}
            <Link to={accountHref} aria-label={accountLabel}>
              <UserIcon />
            </Link>
          </div>
        )}

        <button
          ref={toggleRef}
          className={`nav-toggle${menuOpen ? " is-open" : ""}`}
          type="button"
          aria-label={menuOpen ? "Zavřít menu" : "Otevřít menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </header>

      <div className={`mobile-menu${menuOpen ? " is-open" : ""}`} id="mobile-menu" aria-hidden={!menuOpen}>
        <nav aria-label="Mobilní navigace">
          <ul className="mobile-nav-list">
            {SECTIONS.map((s) => (
              <li key={s.id}>{renderNavLink(s.id, s.label, "mobile-link")}</li>
            ))}
          </ul>
          {eshop && (
            <Link to={accountHref} className="mobile-account">
              <span>{user ? accountLabel : "F.X. karty — přihlášení"}</span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </nav>
        <div className="mobile-menu-foot">
          <a href={PHONE_HREF}>{PHONE}</a>
          <a href={EMAIL_HREF}>{EMAIL.toUpperCase()}</a>
          <ul className="mobile-socials" aria-label="Sociální sítě">
            {SOCIALS.map(({ href, label, Icon }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                  <Icon />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export default SiteHeader;
