import { COMPANY, SITE_URL } from "../config/company.js";
import { renderEmail } from "./layout.js";
import { companyInbox, sendMail } from "./send.js";

type ContactMessage = { email: string; telephone: string; message: string };

/** Zpráva z kontaktního formuláře – pro provozovatele (odpovědět lze přímo). */
export async function sendContactToCompany(msg: ContactMessage) {
  const mail = renderEmail({
    preheader: msg.message.slice(0, 120),
    kicker: "Kontaktní formulář",
    heading: "Nová zpráva z webu",
    blocks: [
      { type: "details", rows: [["E-mail", msg.email], ["Telefon", msg.telephone]] },
      { type: "quote", title: "Zpráva", text: msg.message },
      { type: "paragraph", text: "Na tento e-mail stačí odpovědět – odpověď půjde přímo zákazníkovi." },
    ],
    internal: true,
  });
  await sendMail({ to: companyInbox(), kind: "system", replyTo: msg.email, subject: `Zpráva z webu – ${msg.email}`, ...mail });
}

/** Automatické potvrzení přijetí zprávy zákazníkovi. */
export async function sendContactAutoReply(msg: ContactMessage) {
  const mail = renderEmail({
    preheader: "Vaši zprávu jsme přijali, ozveme se nejpozději do jednoho pracovního dne.",
    kicker: "Kontaktní formulář",
    heading: "Zprávu jsme přijali",
    greeting: "Dobrý den,",
    blocks: [
      {
        type: "paragraph",
        text: "děkujeme za Vaši zprávu. Ozveme se Vám co nejdříve, nejpozději do jednoho pracovního dne.",
      },
      // Text zprávy záměrně necitujeme – formulář by šel zneužít k rozesílání spamu na cizí adresy.
      { type: "paragraph", text: `Pokud spěcháte, zavolejte nám na ${COMPANY.phone}.` },
    ],
    cta: { label: "Navštívit web", url: `${SITE_URL}/horni-briza` },
  });
  await sendMail({ to: msg.email, subject: "Vaši zprávu jsme přijali – F.X. CarWash", ...mail });
}
