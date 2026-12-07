import PageShell from "../components/layout/PageShell";

const SECTIONS = [
  "I. Vymezení základních pojmů",
  "II. Úvodní ustanovení",
  "III. Uživatelský účet",
  "IV. Zákaznické karty a jejich užívání",
  "V. Uzavření smlouvy k Zákaznické kartě a platební podmínky",
  "VI. Kredit na Zákaznické kartě",
  "VII. Provoz Mycího centra a odpovědnost",
  "VIII. Reklamační řád",
  "IX. Zvláštní ustanovení týkající se spotřebitelů",
  "X. Ochrana osobních údajů",
  "XI. Závěrečná ustanovení",
];

const anchor = (i: number) => `cl-${i + 1}`;

/** /obchodni-podminky — VOP e-shopu a mycího centra. */
function TermsPage() {
  return (
    <PageShell
      title="Obchodní podmínky"
      kicker="F.X. CarWash s.r.o."
      heading="Všeobecné obchodní podmínky"
      lead="Pravidla pro využívání mycího centra v Horní Bříze, zákaznických karet a e-shopu. Účinné od 1. 4. 2026."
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
      <div className="vop">
            <section className="vop-sec" id={anchor(0)}>
              <h2>I. Vymezení základních pojmů</h2>
              <p className="cl"><span className="cl-n">1.1</span><strong>VOP</strong> se rozumí tyto všeobecné obchodní podmínky.</p>
              <p className="cl"><span className="cl-n">1.2</span><strong>Provozovatelem</strong> se rozumí společnost: F.X. CarWash s.r.o., se sídlem Žižkova 1125, 252 62 Horoměřice, IČO: 235 79 102, zapsaná v obchodním rejstříku vedeném u Městského soudu v Praze, oddíl C, vložka 429539, jako provozovatel mycího centra a poskytovatel Služeb.</p>
              <p className="cl"><span className="cl-n">1.3</span><strong>Zákazníkem</strong> se rozumí fyzická nebo právnická osoba, která uzavírá s Provozovatelem smluvní vztah v souvislosti s poskytnutím Služby či v souvislosti se Zákaznickou kartou, a to buď jako spotřebitel, nebo jako podnikatel.</p>
              <p className="cl"><span className="cl-n">1.4</span><strong>Mycím centrem</strong> se rozumí samoobslužné zařízení provozované Provozovatelem na adrese K Černému mostu, 330 12 Horní Bříza, určené k mytí motorových vozidel Zákazníky, včetně veškerého technologického, technického a provozního vybavení umístěného v jeho areálu.</p>
              <p className="cl"><span className="cl-n">1.5</span><strong>Službou</strong> se rozumí zejména samoobslužné mytí a čištění motorových vozidel poskytované v Mycím centru prostřednictvím jeho technických zařízení, včetně vysavačů, a to v rozsahu a režimu zvoleném Zákazníkem.</p>
              <p className="cl"><span className="cl-n">1.6</span><strong>Zákaznickou kartou</strong> se rozumí karta vydaná Provozovatelem, umožňující úhradu Služeb prostřednictvím předplaceného kreditu.</p>
              <p className="cl"><span className="cl-n">1.7</span><strong>Kreditem</strong> se rozumí peněžní hodnota evidovaná v elektronickém systému Provozovatele k příslušné Zákaznické kartě, určená výhradně k úhradě Služeb.</p>
              <p className="cl"><span className="cl-n">1.8</span><strong>E-shopem</strong> se rozumí webové rozhraní Provozovatele, jehož prostřednictvím je mimo jiné možné uzavírat smlouvy mezi Provozovatelem a Zákazníky, objednávat Zákaznické karty, dobíjet Kredit a spravovat Uživatelský účet Zákazníků.</p>
              <p className="cl"><span className="cl-n">1.9</span><strong>Uživatelským účtem</strong> se rozumí neveřejná část E-shopu Provozovatele, zřízená na základě registrace Zákazníka, která slouží zejména k identifikaci Zákazníka, ke správě jeho objednávek, k nákupu a dobíjení Zákaznických karet, ke sledování aktuálních zůstatků Kreditu na jednotlivých Zákaznických kartách a k využívání dalších funkcí zpřístupněných Provozovatelem.</p>
              <p className="cl"><span className="cl-n">1.10</span><strong>Občanským zákoníkem</strong> se rozumí zákon č. 89/2012 Sb., občanský zákoník, ve znění pozdějších předpisů.</p>
            </section>
            <section className="vop-sec" id={anchor(1)}>
              <h2>II. Úvodní ustanovení</h2>
              <p className="cl"><span className="cl-n">2.1</span>Tyto VOP upravují ve smyslu § 1751 Občanského zákoníku vzájemná práva a povinnosti smluvních stran vznikající v souvislosti s poskytováním Služeb Mycího centra, jakož i v souvislosti s vydáváním, prodejem a dobíjením Zákaznických karet prostřednictvím webového rozhraní E-shopu Provozovatele.</p>
              <p className="cl"><span className="cl-n">2.2</span>Ustanovení těchto VOP se použijí na veškeré smluvní vztahy vznikající mezi Provozovatelem a Zákazníky, nestanoví-li obecně závazné právní předpisy výslovně jinak. Ustanovení, která se svou povahou vztahují výlučně na spotřebitele, se pro účely smluvních vztahů vznikajících mezi Provozovatelem a Zákazníky, kteří jsou podnikateli, nepoužijí.</p>
            </section>
            <section className="vop-sec" id={anchor(2)}>
              <h2>III. Uživatelský účet</h2>
              <p className="cl"><span className="cl-n">3.1</span>Za účelem využívání vybraných funkcí E-shopu, zejména objednávání Zákaznických karet, dobíjení Kreditu a sledování aktuálních zůstatků, je Zákazník oprávněn zřídit si Uživatelský účet.</p>
              <p className="cl"><span className="cl-n">3.2</span>Uživatelský účet vzniká na základě registrace provedené Zákazníkem prostřednictvím E-shopu. Při registraci je Zákazník povinen uvést pravdivé, úplné a aktuální údaje, zejména své identifikační a kontaktní údaje.</p>
              <p className="cl"><span className="cl-n">3.3</span>Zákazník bere na vědomí, že údaje uvedené v Uživatelském účtu mohou být Provozovatelem považovány za správné a úplné, a že Provozovatel není povinen jejich pravdivost ověřovat.</p>
              <p className="cl"><span className="cl-n">3.4</span>Přístup k Uživatelskému účtu je zabezpečen přihlašovacími údaji, které je Zákazník povinen uchovávat v tajnosti a chránit před zneužitím. Zákazník odpovídá za veškeré jednání uskutečněné prostřednictvím jeho Uživatelského účtu, a to i v případě, že k tomuto jednání došlo bez jeho vědomí, pokud k němu došlo v důsledku porušení povinností Zákazníka.</p>
              <p className="cl"><span className="cl-n">3.5</span>Provozovatel nenese odpovědnost za zneužití Uživatelského účtu třetí osobou, ledaže by ke zneužití došlo výlučně v důsledku porušení povinností Provozovatele.</p>
              <p className="cl"><span className="cl-n">3.6</span>Provozovatel je oprávněn Uživatelský účet dočasně omezit, pozastavit nebo zrušit, a to zejména v případě, že:</p>
              <ol className="cl-list">
                <li>Zákazník poruší své povinnosti vyplývající z těchto VOP nebo z právních předpisů,</li>
                <li>Zákazník uvede nepravdivé nebo neúplné údaje,</li>
                <li>existuje důvodné podezření na zneužití Uživatelského účtu,</li>
                <li>dojde k ukončení smluvního vztahu mezi Zákazníkem a Provozovatelem.</li>
              </ol>
              <p className="cl"><span className="cl-n">3.7</span>Zákazník je oprávněn kdykoli požádat o zrušení Uživatelského účtu; tím nejsou dotčena práva a povinnosti vzniklá před jeho zrušením.</p>
              <p className="cl"><span className="cl-n">3.8</span>Zákazník bere na vědomí, že zrušením Uživatelského účtu nedochází k automatickému zrušení nebo znehodnocení Zákaznických karet ani k zániku Kreditu evidovaného na těchto kartách.</p>
              <p className="cl"><span className="cl-n">3.9</span>Provozovatel si vyhrazuje právo Uživatelský účet zrušit i bez předchozího upozornění v případech závažného porušení povinností Zákazníka, zejména v případech jednání směřujícího k obcházení systému E-shopu, zneužití platební brány nebo neoprávněného zásahu do technického provozu.</p>
            </section>
            <section className="vop-sec" id={anchor(3)}>
              <h2>IV. Zákaznické karty a jejich užívání</h2>
              <p className="cl"><span className="cl-n">4.1</span>Zákaznické karty slouží k úhradě ceny Služeb poskytovaných v Mycím centru, a to vyjma vysavačů umístěných v areálu Mycího centra, které jsou provozovány výhradně na mince.</p>
              <p className="cl"><span className="cl-n">4.2</span>Provozovatel vydává Zákaznické karty Zákazníkům zdarma.</p>
              <p className="cl"><span className="cl-n">4.3</span>Zákaznické karty jsou vydávány jako anonymní, nejsou vázány na konkrétní osobu a nejsou opatřeny žádnými identifikačními údaji Zákazníka ani jiného uživatele Zákaznické karty.</p>
              <p className="cl"><span className="cl-n">4.4</span>Oprávněným uživatelem Zákaznické karty je každá osoba, která Zákaznickou kartou fakticky disponuje a použije ji k čerpání Služeb. Provozovatel není povinen ani oprávněn ověřovat totožnost uživatele karty.</p>
              <p className="cl"><span className="cl-n">4.5</span>Zákazníci mají možnost pořizovat Zákaznické karty nejen pro sebe, ale i pro třetí osoby, zejména své zaměstnance nebo spolupracovníky, a tyto karty jim předávat k užívání. Provozovatel nenese odpovědnost za jakékoliv vztahy vznikající mezi Zákazníkem a takovými třetími osobami.</p>
            </section>
            <section className="vop-sec" id={anchor(4)}>
              <h2>V. Uzavření smlouvy k Zákaznické kartě a platební podmínky</h2>
              <p className="cl"><span className="cl-n">5.1</span>Zákaznické karty jsou Zákazníkům poskytovány na základě jejich objednávky, kterou Provozovatel potvrdí prostřednictvím webového rozhraní E-shopu.</p>
              <p className="cl"><span className="cl-n">5.2</span>Úhradu ceny Zákaznické karty je možné provést výhradně bezhotovostně prostřednictvím platební brány.</p>
              <p className="cl"><span className="cl-n">5.3</span>Daňový doklad je Zákazníkovi automaticky zasílán v elektronické podobě na e-mailovou adresu, kterou Zákazník uvede pro účely provozu Uživatelského účtu.</p>
              <p className="cl"><span className="cl-n">5.4</span>Zákaznická karta bude Zákazníkovi doručena na adresu uvedenou pro účely provozu Uživatelského účtu prostřednictvím poskytovatele poštovních služeb nebo po předchozí domluvě předána osobně na adrese Mycího centra.</p>
            </section>
            <section className="vop-sec" id={anchor(5)}>
              <h2>VI. Kredit na Zákaznické kartě</h2>
              <p className="cl"><span className="cl-n">6.1</span>Aktuální stav Kreditu na Zákaznické kartě je evidován výhradně v elektronickém systému Provozovatele a vázán na konkrétní Zákaznickou kartu.</p>
              <p className="cl"><span className="cl-n">6.2</span>Platnost Kreditu nabitého na Zákaznickou kartu je časově omezená na 24 měsíců.</p>
              <p className="cl"><span className="cl-n">6.3</span>Minimální výše Kreditu na jednorázové dobití Zákaznické karty je stanovena na 500 Kč, maximální výše na jedno dobití kreditu je 10 000 Kč.</p>
              <p className="cl"><span className="cl-n">6.4</span>Kredit lze dobíjet výhradně prostřednictvím E-shopu Provozovatele. Úhradu za dobití kreditu je možné provádět pouze bezhotovostně prostřednictvím platební brány.</p>
              <p className="cl"><span className="cl-n">6.5</span>Kredit je připsán na Zákaznickou kartu bez zbytečného odkladu po úspěšném provedení platby.</p>
              <p className="cl"><span className="cl-n">6.6</span>Daňový doklad je Zákazníkovi automaticky zasílán v elektronické podobě na e-mailovou adresu, kterou Zákazník uvede pro účely provozu Uživatelského účtu.</p>
              <p className="cl"><span className="cl-n">6.7</span>Kredit nabitý na Zákaznickou kartu je nevratný, nelze jej směnit za peněžní prostředky ani převést na jinou Zákaznickou kartu, a to ani v případě ukončení smluvního vztahu a zrušení Uživatelského účtu.</p>
              <p className="cl"><span className="cl-n">6.8</span>V případě ztráty, odcizení, zničení nebo poškození Zákaznické karty nevzniká nárok na náhradu nevyčerpaného Kreditu.</p>
            </section>
            <section className="vop-sec" id={anchor(6)}>
              <h2>VII. Provoz Mycího centra a odpovědnost</h2>
              <p className="cl"><span className="cl-n">7.1</span>Mycí centrum je provozováno nepřetržitě, tj. 24 hodin denně, 7 dní v týdnu, není-li jeho provoz dočasně omezen z technických, bezpečnostních, provozních nebo jiných důvodů.</p>
              <p className="cl"><span className="cl-n">7.2</span>Provozovatel si vyhrazuje právo Mycí centrum nebo jeho jednotlivé části kdykoli dočasně uzavřít, omezit nebo přerušit jeho provoz, a to zejména z důvodů technické údržby, oprav, revizí, modernizace zařízení, havárie, výpadku dodávek energií, nepříznivých povětrnostních podmínek, zásahu vyšší moci nebo z jiných provozních či bezpečnostních důvodů.</p>
              <p className="cl"><span className="cl-n">7.3</span>Zákazník bere na vědomí, že v důsledku dočasného omezení nebo přerušení provozu Mycího centra může dojít k nemožnosti čerpání Služeb, a to i bez předchozího upozornění, zejména v případech neplánovaných odstávek.</p>
              <p className="cl"><span className="cl-n">7.4</span>Provozovatel neodpovídá za jakoukoli škodu, újmu ani jinou ztrátu vzniklou Zákazníkovi nebo třetím osobám v souvislosti s dočasným uzavřením, omezením nebo přerušením provozu Mycího centra, a to včetně ušlého zisku, nákladů vynaložených v souvislosti s cestou do Mycího centra nebo nemožnosti využít Kredit.</p>
              <p className="cl"><span className="cl-n">7.5</span>Zákazníkovi v takových případech nevzniká právo na vrácení, náhradu, ani jinou kompenzaci, ani právo na slevu z ceny Služeb, ledaže obecně závazné právní předpisy stanoví jinak.</p>
              <p className="cl"><span className="cl-n">7.6</span>Zákazník i každý uživatel Zákaznické karty je povinen dodržovat veškeré provozní a bezpečnostní pokyny Provozovatele.</p>
              <p className="cl"><span className="cl-n">7.7</span>Provozovatel neodpovídá za škodu vzniklou v důsledku nesprávného použití zařízení Mycího centra, nedodržení pokynů nebo v důsledku technického stavu vozidla.</p>
            </section>
            <section className="vop-sec" id={anchor(7)}>
              <h2>VIII. Reklamační řád</h2>
              <p className="cl"><span className="cl-n">8.1</span>Zákazník je oprávněn uplatnit práva z vadného plnění v souladu s příslušnými ustanoveními občanského zákoníku a, v případě spotřebitele, též zákona č. 634/1992 Sb., o ochraně spotřebitele.</p>
              <p className="cl"><span className="cl-n">8.2</span>Práva z vadného plnění je Zákazník povinen uplatnit bez zbytečného odkladu poté, co se o vadě dozvěděl, a to s přihlédnutím k povaze poskytovaných Služeb, které jsou poskytovány bezprostředně a jednorázově.</p>
              <p className="cl"><span className="cl-n">8.3</span>Práva z vadného plnění Služeb mohou být uplatněna výhradně elektronickou formou, zejména prostřednictvím e-mailové adresy Provozovatele, přičemž uplatnění práv z vadného plnění musí obsahovat alespoň:</p>
              <ol className="cl-list">
                <li>identifikaci Zákazníka,</li>
                <li>popis reklamované vady,</li>
                <li>datum a přibližný čas čerpání Služby,</li>
                <li>identifikaci Zákaznické karty nebo jiné relevantní transakce.</li>
              </ol>
              <p className="cl"><span className="cl-n">8.4</span>Zákazník bere na vědomí, že poskytnutí práv z vadného plnění uplatněná s výrazným časovým odstupem od poskytnutí Služby může být ztíženo nebo znemožněno z hlediska jejich objektivního posouzení, zejména s ohledem na technickou povahu zařízení Mycího centra.</p>
              <p className="cl"><span className="cl-n">8.5</span>Provozovatel je povinen vyřídit uplatněná práva z vadného plnění ve lhůtách stanovených obecně závaznými právními předpisy.</p>
              <p className="cl"><span className="cl-n">8.6</span>V případě, že je uplatnění práv z vadného plnění shledáno za oprávněné, poskytne Provozovatel Zákazníkovi přiměřenou náhradu, zejména formou:</p>
              <ol className="cl-list">
                <li>opětovného umožnění čerpání Služby,</li>
                <li>připsání odpovídající části Kreditu na Zákaznickou kartu,</li>
              </ol>
              <p className="cl cl-tail">a to dle povahy vady a možností Provozovatele.</p>
              <p className="cl"><span className="cl-n">8.7</span>Zákazník bere na vědomí, že s ohledem na povahu Služeb nepřichází v úvahu odstranění vady opravou ani výměnou Služby; nárok na vrácení peněžních prostředků je vyloučen, nestanoví-li obecně závazné právní předpisy výslovně jinak.</p>
              <p className="cl"><span className="cl-n">8.8</span>O výsledku reklamačního řízení informuje Provozovatel Zákazníka elektronicky.</p>
            </section>
            <section className="vop-sec" id={anchor(8)}>
              <h2>IX. Zvláštní ustanovení týkající se spotřebitelů</h2>
              <p className="cl"><span className="cl-n">9.1</span>Tato ustanovení se vztahují výlučně na Zákazníky, kteří jsou spotřebiteli.</p>
              <p className="cl"><span className="cl-n">9.2</span>Spotřebitel bere na vědomí, že u služeb poskytovaných bezprostředně nelze uplatnit právo na odstoupení od smlouvy dle § 1837 občanského zákoníku.</p>
              <p className="cl"><span className="cl-n">9.3</span>K mimosoudnímu řešení spotřebitelských sporů je příslušná Česká obchodní inspekce.</p>
            </section>
            <section className="vop-sec" id={anchor(9)}>
              <h2>X. Ochrana osobních údajů</h2>
              <p className="cl"><span className="cl-n">10.1</span>Provozovatel vystupuje ve vztahu k osobním údajům Zákazníků jako správce osobních údajů ve smyslu Nařízení Evropského parlamentu a Rady (EU) 2016/679 (GDPR).</p>
              <p className="cl"><span className="cl-n">10.2</span>Provozovatel zpracovává osobní údaje Zákazníků zejména v rozsahu identifikačních a kontaktních údajů, údajů souvisejících s Uživatelským účtem, objednávkami, platbami a technickým provozem E-shopu.</p>
              <p className="cl"><span className="cl-n">10.3</span>Osobní údaje Zákazníků jsou zpracovávány zejména za účelem:</p>
              <ol className="cl-list">
                <li>uzavření a plnění smlouvy,</li>
                <li>vedení Uživatelského účtu,</li>
                <li>plnění právních povinností Provozovatele,</li>
                <li>zasílání obchodních sdělení na základě souhlasu Zákazníka.</li>
              </ol>
              <p className="cl"><span className="cl-n">10.4</span>Právním základem zpracování osobních údajů Zákazníků je zejména plnění smlouvy, splnění právní povinnosti a souhlas subjektu údajů.</p>
              <p className="cl"><span className="cl-n">10.5</span>Osobní údaje Zákazníků jsou zpracovávány po dobu trvání smluvního vztahu a dále po dobu nezbytnou k ochraně práv Provozovatele a plnění jeho zákonných povinností.</p>
              <p className="cl"><span className="cl-n">10.6</span>Osobní údaje Zákazníků mohou být zpřístupněny zejména poskytovatelům IT služeb, platebních služeb a orgánům veřejné moci v případech stanovených právními předpisy.</p>
              <p className="cl"><span className="cl-n">10.7</span>Zákazník má právo na přístup ke svým osobním údajům, jejich opravu nebo výmaz, omezení zpracování, vznést námitku proti zpracování a podat stížnost u Úřadu pro ochranu osobních údajů.</p>
              <p className="cl"><span className="cl-n">10.8</span>Souhlas se zasíláním obchodních sdělení může Zákazník kdykoli odvolat.</p>
            </section>
            <section className="vop-sec" id={anchor(10)}>
              <h2>XI. Závěrečná ustanovení</h2>
              <p className="cl"><span className="cl-n">11.1</span>Tyto VOP se řídí právním řádem České republiky.</p>
              <p className="cl"><span className="cl-n">11.2</span>Provozovatel si vyhrazuje právo tyto VOP jednostranně měnit.</p>
              <p className="cl"><span className="cl-n">11.3</span>Tyto VOP nabývají účinnosti dne 1. 4. 2026.</p>
            </section>
      </div>
    </PageShell>
  );
}

export default TermsPage;
