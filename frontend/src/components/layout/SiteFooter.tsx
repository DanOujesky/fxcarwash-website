import { Link } from "react-router-dom";
import { EMAIL, EMAIL_HREF, LANDING_PATH, PHONE, PHONE_HREF } from "../../constants/site";

type SiteFooterProps = {
  /** On the one-pager the logo jumps to the top instead of reloading the route. */
  landing?: boolean;
};

function SiteFooter({ landing = false }: SiteFooterProps) {
  const logo = (
    <img
      src="/assets/images/logo_homepage.png"
      alt="F.X. CarWash"
      className="footer-logo"
      width={886}
      height={614}
      loading="lazy"
    />
  );

  return (
    <footer className="site-footer">
      <div className="container">
        {landing ? (
          <a href="#uvod" className="footer-brand" aria-label="F.X. CarWash — nahoru">
            {logo}
          </a>
        ) : (
          <Link to={LANDING_PATH} className="footer-brand" aria-label="F.X. CarWash — mycí centrum Horní Bříza">
            {logo}
          </Link>
        )}
        <div className="footer-grid">
          <div className="footer-col">
            <h3 className="footer-title">Sídlo</h3>
            <p>F.X. CarWash s.r.o.</p>
            <p>Žižkova 1125, 252 62 Horoměřice</p>
            <p>IČO: 23579102</p>
            <p>DIČ: CZ23579102</p>
            <p className="footer-small">Zapsána u Městského soudu v Praze, oddíl C, vložka 429539</p>
          </div>
          <div className="footer-col">
            <h3 className="footer-title">Kontakt</h3>
            <p>
              <a href={PHONE_HREF}>{PHONE}</a>
            </p>
            <p>
              <a href={EMAIL_HREF}>{EMAIL}</a>
            </p>
          </div>
          <div className="footer-col">
            <h3 className="footer-title">Mycí centrum</h3>
            <p>K Černému mostu, 330 12 Horní Bříza</p>
            <p>U čerpací stanice MOL</p>
            <p className="footer-strong">Otevírací doba: nonstop</p>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} F.X. CarWash s.r.o.</p>
          <Link to="/" className="link-underline">
            Úvodní strana
          </Link>
          <Link to="/obchodni-podminky" className="link-underline">
            Obchodní podmínky e-shopu
          </Link>
          <Link to="/ochrana-osobnich-udaju" className="link-underline">
            Ochrana osobních údajů
          </Link>
          <span className="sf-credit">
            <span className="sf-credit-dot" aria-hidden="true"></span>
            <span>Designed by</span>
            <a href="https://sfdigital.freedev.app" className="sf-credit-link" target="_blank" rel="noopener">
              <img
                src="/assets/images/SFDigital.svg"
                alt="S&F Digital"
                className="sf-credit-logo"
                width={1635}
                height={684}
                loading="lazy"
              />
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
