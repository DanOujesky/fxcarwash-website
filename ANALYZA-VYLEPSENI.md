# F.X. CarWash – analýza webu a návrhy vylepšení

Stav k 6. 12. 2026 (větev `redesign-novy-vzhled`). Prošel jsem frontend, backend (API, platby, Nayax, faktury, e-maily, admin) i obsah webu.

Každý bod má **ID**, abyste mi zítra mohl jen napsat např. „A1–A6, C1, D2, E1–E4“.
Náročnost: **S** = malá (do hodiny), **M** = střední (pár hodin), **L** = velká (den a víc).

---

## A. Chyby, které je potřeba opravit (doporučuji vše)

| ID | Problém | Dopad | Nár. |
|----|---------|-------|------|
| **A1** | **Objednávka více karet najednou přiřadí jen 1 kartu.** Webhook zpracuje položku „2 ks“ jen jednou → zákazník zaplatí 2 karty, dostane 1 s kreditem. | Kritické – peníze bez plnění | S |
| **A2** | **Registrace nepřevádí e-mail na malá písmena, přihlášení ano.** Kdo se zaregistruje jako `Jan.Novak@…`, už se nepřihlásí a nefunguje mu ani obnova hesla. | Kritické – zablokovaní zákazníci | S |
| **A3** | **Změna e-mailu v profilu rozbije synchronizaci karet.** Kredit z Nayaxu se načítá podle e-mailu, ne podle čísla karty → po změně e-mailu se zůstatky přestanou aktualizovat. Nayax navíc o změně jména/e-mailu neví. | Vysoký | S |
| **A4** | **Název položky na faktuře a ve Stripe posílá prohlížeč.** Kdokoliv si může do faktury podstrčit vlastní text. Název musí skládat server (např. „F.X. karta s kreditem 2 000 Kč“). | Vysoký (právní doklad) | S |
| **A5** | **Kontaktní formulář vkládá text zprávy do e-mailu bez ošetření** (HTML injection – lze podvrhnout odkazy/obsah v e-mailu, který chodí vám). | Střední (bezpečnost) | S |
| **A6** | **Když selže Nayax nebo dojdou karty, objednávka je „Zaplaceno“ a dál se nic neděje** – jen záznam v logu. Chybí stav „čeká na vyřízení / chyba“ a tlačítko „zkusit znovu“ v adminu. | Vysoký | M |
| **A7** | Faktura se generuje **dvakrát** (zákazník + firma) a **neukládá se** – při každém dalším vygenerování by měla dnešní datum. Faktura má být vystavena jednou a uložena (DB/úložiště). | Střední (účetnictví) | M |
| **A8** | Stripe e-mail zákazníka se bere z formuláře, ne z účtu; Stripe stránka je anglicky (chybí `locale: "cs"`). | Nízký | S |
| **A9** | Nezaplacené checkouty (`PendingCheckout`) se nikdy nemažou (chybí obsluha `checkout.session.expired`). | Nízký | S |
| **A10** | Chybová hláška přihlášení je anglicky („Invalid email or password“), další drobné anglické hlášky v API („User not found“, „Unauthorized“). | Profesionalita | S |
| **A11** | Úprava jmen při registraci kazí složená jména: „Nováková-Svobodová“ → „Nováková-svobodová“, „de Vries“ → „De vries“. | Nízký | S |
| **A12** | Po změně hesla zůstávají staré přihlášení platné 30 dní (nelze „odhlásit všude“). | Bezpečnost | S |
| **A13** | Limit pokusů: hláška „zkuste to za hodinu“, ale limit je 15 min; přihlašovací limit počítá i úspěšná přihlášení (5 za 15 min); globální limit 100 požadavků/15 min na IP může zablokovat firmu/školu za jednou IP. | Nízký | S |
| **A14** | Ověření kódu pro reset hesla: chybí limit pokusů na účet (jen na IP). | Bezpečnost | S |
| **A15** | `/waitlist/notify` (rozeslání e-mailů z pořadníku) je chráněné jen kontrolou uvnitř – sjednotit pod admin middleware; v adminu chybí tlačítko a přehled pořadníku. | Nízký | S |

---

## B. Právní věci a důvěryhodnost

| ID | Návrh | Nár. |
|----|-------|------|
| **B1** | **Samostatná stránka „Zásady zpracování osobních údajů“** (GDPR). Teď je jen odstavec ve VOP. | S |
| **B2** | **Opravit souhlas při registraci.** Zaškrtávátko „Souhlasím se zpracováním osobních údajů“ je právně špatně – zpracování pro plnění smlouvy souhlas nepotřebuje a souhlas nesmí být svázaný s VOP. Správně: „Souhlasím s VOP“ + informace „Osobní údaje zpracováváme dle Zásad…“ + **samostatný nepovinný** souhlas s novinkami. | S |
| **B3** | **Google mapa se načítá hned** → Google nastavuje cookies bez souhlasu. Řešení: náhled mapy (obrázek) + „Načíst mapu“ po kliknutí. Pak web nepotřebuje cookie lištu. | S |
| **B4** | Smazání účtu zákazníkem (právo na výmaz) + export údajů. | M |
| **B5** | Doplnit do patičky IČ, sídlo, zápis v OR (u e-shopu povinné údaje), odkaz na reklamační řád a VOP. | S |
| **B6** | Projít s účetní: DPH u předplaceného kreditu (jednoúčelový poukaz → DPH při prodeji, což web dělá správně) a věrnostní bonus. | – |

---

## C. Obsah webu a marketing

| ID | Návrh | Nár. |
|----|-------|------|
| **C1** | **Ceník** – největší chybějící informace. Kolik stojí minuta / program, jak funguje odpočet, kolik ušetřím kartou. Ideálně i jednoduchá kalkulačka „Kolik kreditu potřebuji?“. | M |
| **C2** | **FAQ** (jak funguje karta, co když ji ztratím, jak mýt v zimě, platba kartou u boxu, vysavače, faktura pro firmu…) + FAQ strukturovaná data pro Google. | S |
| **C3** | **Recenze z Google** (hvězdičky + 3–5 recenzí) – silný prvek důvěry. | S/M |
| **C4** | **Novinky jako samostatné články** s vlastní URL (sdílení na FB, SEO). Teď jsou jen v časové ose. | M |
| **C5** | **Oznamovací lišta ovládaná z adminu** („Box 2 mimo provoz“, „Mráz – mytí omezeno“, „Vánoční akce“). | S |
| **C6** | **Analytika bez cookies** (Plausible/Umami) – uvidíte návštěvnost, odkud lidé chodí, kolik jich dokončí objednávku. Bez cookie lišty. | S |
| **C7** | SEO: Google Business Profile, Firmy.cz (Seznam), jednotné NAP údaje, alt texty, lokální klíčová slova („myčka Plzeň-sever“, „bezkontaktní myčka Horní Bříza“). | S |
| **C8** | Výkon: hlavní fotka `hero-exterior.jpg` je velká – převést na AVIF/WebP v několika velikostech, celkový audit Lighthouse (cíl 95+). | S |
| **C9** | Rozcestník `/` – dokud je jen jedna pobočka, zvážit: vracející se návštěvník rovnou na `/horni-briza` (pamatovat si volbu). | S |
| **C10** | Sjednotit název značky všude: „F.X. CarWash“ (teď se míchá „FX Carwash“, „FX CARWASH“, „FX karty“). | S |

---

## D. Zákaznický účet a nákup

| ID | Návrh | Nár. |
|----|-------|------|
| **D1** | **Historie objednávek a stažení faktur** v účtu (data už v DB jsou). | M |
| **D2** | **Historie dobití a čerpání kreditu** na kartě (dobití z DB, čerpání z Nayaxu, pokud API dovolí). | M |
| **D3** | **Ztracená karta** – nahlásit ztrátu → zablokovat → převést zbylý kredit na novou kartu (stav `LOST` už v databázi je, nevyužívá se). | M |
| **D4** | **Pojmenování karet** („Octavia“, „Auto manželky“) – pole `name` v DB už je. | S |
| **D5** | **Apple Pay / Google Pay** ve Stripe (jen zapnout + doménové ověření) – výrazně rychlejší placení na mobilu. | S |
| **D6** | **IČO → automatické doplnění firmy z ARES** v dopravě i profilu. | S |
| **D7** | Firemní údaje v profilu (teď se dají vyplnit jen při objednávce). | S |
| **D8** | Upozornění e-mailem při **nízkém kreditu** (např. pod 100 Kč) s tlačítkem „Dobít“. | M |
| **D9** | **Dárková karta / poukaz** – koupit kartu pro někoho jiného s věnováním (Vánoce, narozeniny). | M/L |
| **D10** | **Slevové a akční kódy** (Black Friday, „bonus +20 % jen tento víkend“). | M |
| **D11** | **Doporuč kamaráda** – oba dostanou kredit navíc. | M |
| **D12** | **Věrnostní úrovně** – bonus roste s útratou (5 % → 10 % → 15 %), viditelné v účtu („do další úrovně zbývá…“). | M |
| **D13** | Ověření e-mailu po registraci + uvítací e-mail. | S |
| **D14** | Změna hesla v profilu (teď jen přes „zapomněl jsem“). | S |
| **D15** | **Karta v mobilu** – Apple/Google Wallet s číslem karty a zůstatkem, nebo PWA „přidat na plochu“. | L |
| **D16** | Doprava: upřesnit osobní převzetí (kde, kdy, e-mail „připraveno k vyzvednutí“), případně Zásilkovna. | S/M |

---

## E. Administrace

| ID | Návrh | Nár. |
|----|-------|------|
| **E1** | **Seznam objednávek** s hledáním, filtry (stav, datum), detailem, znovu-odesláním faktury. | M |
| **E2** | **Vyřízení objednávky:** „Odesláno“ (+ číslo zásilky → e-mail zákazníkovi), „Připraveno k vyzvednutí“. Stav `SHIPPED` v DB už je. | M |
| **E3** | **Fronta problémů** – zaplacené objednávky, kde se nepřiřadila karta nebo nedobil kredit, s tlačítkem „Zkusit znovu“ (navazuje na A6). | M |
| **E4** | **Zákazníci** – seznam, hledání, detail (karty, objednávky), **nastavení bonusu %** (teď se dá měnit jen v databázi), ruční přiřazení karty. | M |
| **E5** | **Ruční úprava kreditu** (kompenzace, reklamace) s důvodem a záznamem, kdo to udělal. | M |
| **E6** | **Sklad karet** – seznam všech karet, filtr podle stavu, hledání čísla. | S/M |
| **E7** | **Vrácení peněz (refund) přes Stripe** přímo z adminu + dobropis. | M |
| **E8** | Grafy: tržby po měsících, počet dobití, nové karty, průměrná objednávka. | M |
| **E9** | Export CSV / Excel (objednávky, zákazníci, faktury za období). | S |
| **E10** | Pořadník na karty – přehled a tlačítko „Rozeslat“ (navazuje na A15). | S |
| **E11** | Novinky: koncepty, plánované zveřejnění, řazení fotek přetažením, náhled. | M |
| **E12** | **Bezpečnost adminu:** dvoufázové ověření (2FA), záznam akcí adminů (audit log), případně role „obsluha“ s omezenými právy. | M |
| **E13** | Správa oznamovací lišty (C5) a slevových kódů (D10). | S |

---

## F. E-maily – kompletní předělání

**Současný stav:** každý e-mail vypadá jinak, používá zelenou barvu, která do značky nepatří, emoji v předmětech, „FX CARWASH“ jako text místo loga, „VSTOUPIT DO MÉHO ÚČTU“ velkými písmeny, chybí textová verze (zhoršuje doručitelnost, spam), pevné „© 2026“. Texty působí strojově.

| ID | Návrh | Nár. |
|----|-------|------|
| **F1** | **Jedna společná šablona** v designu webu (černá/bílá, logo, Exo/Saira font s fallbackem), funkční v Gmailu, Outlooku i na mobilu, světlý i tmavý režim. Technicky React Email nebo MJML. | M |
| **F2** | **Přepsat všechny texty** – lidsky, stručně, profesionálně, jednotné vykání, podpis „Tým F.X. CarWash“, kontakt + telefon v patičce. | M |
| **F3** | **Textová verze** ke každému e-mailu + správné odesílatele: `F.X. CarWash <objednavky@fxcarwash.cz>`, odpověď na `sales@`. Zkontrolovat SPF, DKIM, DMARC v DNS (Resend). | S |
| **F4** | Kompletní sada e-mailů: | M |
| | – Vítejte (po registraci) / ověření e-mailu | |
| | – Kód pro obnovu hesla · potvrzení změny hesla | |
| | – Potvrzení objednávky + faktura (s čísly přiřazených karet a připsaným kreditem) | |
| | – Kredit připsán (dobití) | |
| | – Karta odeslána (s číslem zásilky) / připravena k vyzvednutí | |
| | – Nízký kredit · karty opět skladem | |
| | – Automatická odpověď na kontaktní formulář („Zprávu jsme přijali, ozveme se do 24 h“) | |
| | – Interní: nová objednávka, problém s objednávkou, nízká zásoba karet | |
| **F5** | **Faktura (PDF)** – doplnit logo, „Zaplaceno kartou – neplaťte“, bankovní spojení, popis plnění („Kredit 2 000 Kč na F.X. kartu č. 065“), patička se zápisem v OR. | S |

---

## G. Pohoda a Shoptet – moje doporučení

**Ano, je to dobrý nápad.** Když bude Shoptet e-shop napojený na Pohodu, dává smysl, aby do stejné Pohody tekly i faktury z prodeje karet a kreditu. Účetní pak má všechno na jednom místě a nemusí nic přepisovat.

Jak na to (od nejjednoduššího):

| ID | Varianta | Hodnocení | Nár. |
|----|----------|-----------|------|
| **G1** | **Export faktur do Pohoda XML** z adminu (za měsíc/období) – účetní ho naimportuje jedním klikem (Soubor → Datová komunikace → XML import). Stejný princip používá i Shoptet. | **Doporučuji jako první krok.** Spolehlivé, levné, nic se nerozbije. | M |
| **G2** | **Automatické odesílání do Pohody přes mServer** (Pohoda XML API). Faktura se v Pohodě objeví hned po zaplacení. | Pohoda musí běžet na serveru dostupném z internetu (nebo přes VPN) a mServer musí být v licenci – ověřit s účetní / Stormware. | L |
| **G3** | **Oddělené číselné řady** – web např. `26FVE0001`, Shoptet vlastní řada. Jinak se v Pohodě čísla dokladů srazí. Domluvit s účetní předkontace a členění (tržby za kredit vs. zboží). | Nutné u G1 i G2. | S |
| **G4** | **Export plateb ze Stripe** (výplaty a poplatky) pro spárování v Pohodě – Stripe posílá peníze po odečtení poplatků, účetní potřebuje vědět, které faktury jsou v které výplatě. | Doporučuji spolu s G1. | S/M |
| **G5** | Propojení se Shoptetem: karty a kredit nechat prodávat **tady** (napojení na Nayax), Shoptet pro zboží (autokosmetika, merch). Vzájemné odkazy a jednotný vzhled. Případně později prodávat dárkové poukazy na kredit i přes Shoptet (kód se uplatní tady). | Strategie | – |

Poznámka: sledovat, zda se v ČR vrátí evidence tržeb (EET) – týkalo by se spíš plateb na místě než online plateb kartou.

---

## H. Technika a provoz (není vidět, ale chrání byznys)

| ID | Návrh | Nár. |
|----|-------|------|
| **H1** | **Testovací databáze** (Neon branch) pro vývoj – teď lokální vývoj běží proti ostré DB. | S |
| **H2** | **Monitoring chyb** (Sentry) + hlídání dostupnosti webu a API (UptimeRobot) s upozorněním na e-mail/SMS. | S |
| **H3** | Automatické testy na nejdůležitější věci: výpočet ceny, webhook, přiřazení karet. | M |
| **H4** | Fronta úloh pro Nayax a e-maily s automatickým opakováním (knihovna BullMQ je nainstalovaná, `nayaxQueue.ts` je prázdný). Alternativa bez Redisu: opakování přes databázi + cron. | M |
| **H5** | Ověřit, že nahrané obrázky novinek jsou na trvalém úložišti (Railway volume / S3 / Cloudflare R2), jinak se při novém deployi můžou ztratit. | S |
| **H6** | Zálohy: ověřit obnovu bodu v čase (PITR) v Neonu, pravidelný export. | S |
| **H7** | Generování PDF přes Puppeteer je náročné na paměť – jeden sdílený prohlížeč místo spouštění při každé faktuře. | S |
| **H8** | Úklid kódu: nepoužívané závislosti (nodemailer vedle Resendu, axios), `any` typy ve webhooku, sjednotit hlášky do češtiny. | S |

---

## Moje doporučené pořadí

1. **Hned:** A1–A15, B1–B3, F1–F5 (bez chyb + profesionální e-maily)
2. **Pak:** E1–E4, E3 + A6, D1, D5, D6, C1, C2, H1, H2
3. **Účetnictví:** G1, G3, G4 (po domluvě s účetní)
4. **Růst:** D3, D8, D9, D10, D12, C3, C4, C5, C6
5. **Bonus:** D15 (karta v mobilu), E12 (2FA), D11 (doporučení)
