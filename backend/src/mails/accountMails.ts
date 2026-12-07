import { APP_URL, COMPANY } from "../config/company.js";
import { renderEmail } from "./layout.js";
import { sendMail } from "./send.js";

type Person = { firstName?: string | null; email: string };

const hello = (p: { firstName?: string | null }) => (p.firstName ? `Dobrý den, ${p.firstName},` : "Dobrý den,");

/** Po registraci */
export async function sendWelcomeEmail(user: Person) {
  const mail = renderEmail({
    preheader: "Váš účet je připravený. Objednejte si F.X. kartu a myjte výhodněji.",
    kicker: "Vítejte",
    heading: "Váš účet je připravený",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "děkujeme za registraci v mycím centru F.X. CarWash. Ve svém účtu si můžete objednat předplacenou F.X. kartu, dobíjet na ni kredit a mít přehled o jejím zůstatku.",
      },
      {
        type: "steps",
        title: "Jak začít",
        steps: [
          "Objednejte si F.X. kartu a zvolte výši kreditu.",
          "Kartu Vám pošleme poštou, nebo si ji vyzvednete přímo v mycím centru.",
          "U mycího boxu kartu přiložte ke čtečce a myjte – platba se strhne z kreditu.",
          "Kredit kdykoliv dobijete online, bez cesty na myčku.",
        ],
      },
    ],
    cta: { label: "Objednat F.X. kartu", url: `${APP_URL}/objednat-kartu` },
  });
  await sendMail({ to: user.email, subject: "Vítejte v F.X. CarWash", ...mail });
}

/** Kód pro obnovu hesla */
export async function sendPasswordResetCode(user: Person, code: string) {
  const mail = renderEmail({
    preheader: `Váš ověřovací kód: ${code}. Platí 10 minut.`,
    kicker: "Obnova hesla",
    heading: "Ověřovací kód",
    greeting: hello(user),
    blocks: [
      { type: "paragraph", text: "obdrželi jsme žádost o obnovení hesla k Vašemu účtu. Pro pokračování zadejte tento kód:" },
      { type: "code", code, caption: "Kód platí 10 minut." },
      {
        type: "notice",
        tone: "warning",
        text: "Pokud jste o změnu hesla nežádali, tento e-mail ignorujte – Vaše heslo zůstává beze změny. Kód nikomu nesdělujte, naši pracovníci se na něj nikdy neptají.",
      },
    ],
  });
  await sendMail({ to: user.email, subject: `${code} je Váš ověřovací kód`, ...mail });
}

/** Potvrzení změny hesla */
export async function sendPasswordChangedEmail(user: Person) {
  const mail = renderEmail({
    preheader: "Heslo k Vašemu účtu bylo právě změněno.",
    kicker: "Zabezpečení účtu",
    heading: "Heslo bylo změněno",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "potvrzujeme, že heslo k Vašemu účtu F.X. CarWash bylo právě změněno. Ze všech ostatních zařízení jsme Vás z bezpečnostních důvodů odhlásili.",
      },
      {
        type: "notice",
        tone: "danger",
        text: `Pokud jste heslo neměnili, ihned nám napište na ${COMPANY.email} nebo zavolejte na ${COMPANY.phone}.`,
      },
    ],
    cta: { label: "Přihlásit se", url: `${APP_URL}/login` },
  });
  await sendMail({ to: user.email, subject: "Heslo k Vašemu účtu bylo změněno", ...mail });
}

/** Potvrzení zrušení účtu */
export async function sendAccountDeletedEmail(user: Person) {
  const mail = renderEmail({
    preheader: "Váš účet byl zrušen a osobní údaje odstraněny.",
    kicker: "Zrušení účtu",
    heading: "Váš účet byl zrušen",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "na Vaši žádost jsme zrušili účet v F.X. CarWash a odstranili osobní údaje, které už nepotřebujeme. Údaje na vydaných fakturách musíme ze zákona uchovávat po dobu 10 let.",
      },
      {
        type: "paragraph",
        text: "Vaše F.X. karty fungují dál – zbývající kredit můžete normálně vyčerpat v mycím centru. Online dobíjení už ale nebude možné.",
      },
      { type: "paragraph", text: "Děkujeme, že jste u nás myli. Kdykoliv se k nám můžete vrátit." },
    ],
  });
  await sendMail({ to: user.email, subject: "Váš účet byl zrušen", ...mail });
}
