import { Link } from "react-router-dom";
import PageShell from "../components/layout/PageShell";
import { EMAIL, EMAIL_HREF, PHONE, PHONE_HREF } from "../constants/site";

const SECTIONS = [
  "1. Správce osobních údajů",
  "2. Jaké údaje zpracováváme a proč",
  "3. Jak dlouho údaje uchováváme",
  "4. Komu údaje předáváme",
  "5. Cookies a místní úložiště",
  "6. Vaše práva",
  "7. Závěrečná ustanovení",
];
const anchor = (i: number) => `zasady-${i + 1}`;

/** /ochrana-osobnich-udaju — informace o zpracování osobních údajů (čl. 13 GDPR). */
function PrivacyPage() {
  return (
    <PageShell
      title="Ochrana osobních údajů"
      kicker="F.X. CarWash s.r.o."
      heading="Zásady ochrany osobních údajů"
      lead="Jak zacházíme s vašimi údaji při používání webu, zákaznického účtu a karet mycího centra. Účinné od 7. 12. 2026."
      back={{ to: "/horni-briza", label: "Zpět na web" }}
      width="mid"
    >
      <nav className="vop-toc reveal" aria-label="Obsah">
        {SECTIONS.map((s, i) => (
          <a key={s} href={`#${anchor(i)}`}>
            {s}
          </a>
        ))}
      </nav>
      <div className="vop vop--plain">
        <section className="vop-sec" id={anchor(0)}>
          <h2>{SECTIONS[0]}</h2>
          <p>
            Správcem osobních údajů je společnost <strong>F.X. CarWash s.r.o.</strong>, se sídlem Žižkova 1125, 252 62
            Horoměřice, IČO 23579102, zapsaná u Městského soudu v Praze, oddíl C, vložka 429539 (dále „my“).
          </p>
          <p>
            Ve věcech osobních údajů nás kontaktujte na <a href={EMAIL_HREF}>{EMAIL}</a> nebo na tel.{" "}
            <a href={PHONE_HREF}>{PHONE}</a>. Pověřence pro ochranu osobních údajů jsme nejmenovali, protože nám to
            zákon neukládá.
          </p>
        </section>

        <section className="vop-sec" id={anchor(1)}>
          <h2>{SECTIONS[1]}</h2>
          <div className="table-scroll">
            <table className="data-table privacy-table">
              <thead>
                <tr>
                  <th>Účel</th>
                  <th>Údaje</th>
                  <th>Právní základ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Zákaznický účet, správa karet a kreditu</td>
                  <td>jméno, příjmení, e-mail, heslo (šifrovaně), telefon, adresa, čísla karet, zůstatek kreditu</td>
                  <td>plnění smlouvy</td>
                </tr>
                <tr>
                  <td>Objednávky, platby, doručení karet</td>
                  <td>identifikační a kontaktní údaje, doručovací adresa, firemní údaje (IČO, DIČ), údaje o platbě</td>
                  <td>plnění smlouvy</td>
                </tr>
                <tr>
                  <td>Daňové doklady a účetnictví</td>
                  <td>údaje na fakturách a dobropisech</td>
                  <td>plnění právní povinnosti</td>
                </tr>
                <tr>
                  <td>Odpověď na dotaz z kontaktního formuláře</td>
                  <td>e-mail, telefon, obsah zprávy</td>
                  <td>oprávněný zájem (vyřízení dotazu)</td>
                </tr>
                <tr>
                  <td>Upozornění, že jsou karty znovu skladem</td>
                  <td>jméno, e-mail</td>
                  <td>vaše žádost (plnění před uzavřením smlouvy)</td>
                </tr>
                <tr>
                  <td>Novinky a akce e-mailem</td>
                  <td>jméno, e-mail</td>
                  <td>souhlas – jen pokud jste ho udělili</td>
                </tr>
                <tr>
                  <td>Bezpečnost webu a účtu</td>
                  <td>IP adresa, záznamy o přihlášení a změnách</td>
                  <td>oprávněný zájem (ochrana před zneužitím)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Údaje o platební kartě nezpracováváme – platbu zajišťuje přímo platební brána Stripe. Neprovádíme
            automatizované rozhodování ani profilování.
          </p>
        </section>

        <section className="vop-sec" id={anchor(2)}>
          <h2>{SECTIONS[2]}</h2>
          <ul className="cl-list">
            <li>Údaje účtu po dobu jeho existence. Po zrušení účtu je anonymizujeme.</li>
            <li>Faktury, dobropisy a údaje o objednávkách 10 let od konce roku vystavení (zákon o DPH a o účetnictví).</li>
            <li>Zprávy z kontaktního formuláře nejvýše 3 roky.</li>
            <li>Záznam v pořadníku na karty do odeslání upozornění nebo do vašeho odhlášení.</li>
            <li>Souhlas s novinkami do jeho odvolání.</li>
          </ul>
        </section>

        <section className="vop-sec" id={anchor(3)}>
          <h2>{SECTIONS[3]}</h2>
          <p>Údaje předáváme jen zpracovatelům, kteří nám pomáhají provozovat služby, a jen v nezbytném rozsahu:</p>
          <ul className="cl-list">
            <li><strong>Stripe</strong> – zpracování plateb kartou,</li>
            <li><strong>Nayax</strong> – systém zákaznických karet a kreditu v mycím centru,</li>
            <li><strong>Resend</strong> – odesílání e-mailů (potvrzení objednávek, obnova hesla),</li>
            <li><strong>Railway</strong> – hosting aplikace a databáze,</li>
            <li><strong>Česká pošta</strong> – doručení karet,</li>
            <li>naše účetní a daňový poradce,</li>
            <li>orgány veřejné moci, pokud to ukládá zákon.</li>
          </ul>
          <p>
            Někteří zpracovatelé mohou údaje zpracovávat i mimo EU (např. v USA). Předání je zajištěno rozhodnutím
            Evropské komise o odpovídající ochraně (EU–US Data Privacy Framework) nebo standardními smluvními doložkami.
          </p>
        </section>

        <section className="vop-sec" id={anchor(4)}>
          <h2>{SECTIONS[4]}</h2>
          <p>
            Nepoužíváme analytické ani reklamní cookies. Pro přihlášení používáme jednu technicky nezbytnou cookie
            (přihlašovací token). V prohlížeči si dále ukládáme obsah košíku a vaše volby (např. zavřené oznámení
            nebo zobrazení mapy).
          </p>
          <p>
            Mapa Google se na stránce načte až po kliknutí na „Zobrazit mapu“. Teprve tehdy se váš prohlížeč spojí se
            společností Google, která může ukládat vlastní cookies podle svých zásad.
          </p>
        </section>

        <section className="vop-sec" id={anchor(5)}>
          <h2>{SECTIONS[5]}</h2>
          <p>Máte právo:</p>
          <ul className="cl-list">
            <li>na přístup ke svým údajům a jejich kopii,</li>
            <li>na opravu nepřesných údajů,</li>
            <li>na výmaz („být zapomenut“), pokud údaje nemusíme uchovávat ze zákona,</li>
            <li>na omezení zpracování a na přenositelnost údajů,</li>
            <li>vznést námitku proti zpracování na základě oprávněného zájmu,</li>
            <li>kdykoli odvolat souhlas s novinkami,</li>
            <li>podat stížnost u Úřadu pro ochranu osobních údajů (www.uoou.cz).</li>
          </ul>
          <p>
            Většinu práv uplatníte sami v{" "}
            <Link to="/profil" className="text-link">
              nastavení účtu
            </Link>{" "}
            – údaje tam upravíte, stáhnete nebo účet zrušíte. Jinak nám napište na <a href={EMAIL_HREF}>{EMAIL}</a>;
            odpovíme nejpozději do 30 dnů.
          </p>
        </section>

        <section className="vop-sec" id={anchor(6)}>
          <h2>{SECTIONS[6]}</h2>
          <p>
            Zásady můžeme aktualizovat, například při změně zpracovatelů. Aktuální znění je vždy na této stránce. Na
            obchodní podmínky odkazujeme{" "}
            <Link to="/obchodni-podminky" className="text-link">
              zde
            </Link>
            .
          </p>
        </section>
      </div>
    </PageShell>
  );
}

export default PrivacyPage;
