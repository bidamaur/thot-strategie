import { randomBytes, randomInt } from "node:crypto";
import nodemailer from "nodemailer";

/** Liste des domaines de courrier jetaux connus (non exhaustive). */
const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.uk",
  "20minutemail.com",
  "2prong.com",
  "3d-painting.com",
  "4150.de",
  "4warding.com",
  "5000freemail.de",
  "5mail.cf",
  "5mail.ga",
  "5mail.gq",
  "5mail.ml",
  "7tags.com",
  "a-bc.net",
  "amail.com",
  "amail4.me",
  "anonymous-speech.com",
  "antichef.net",
  "antireg.ru",
  "antispam.de",
  "brefmail.com",
  "bugmenot.com",
  "casualdx.com",
  "centrum.cf",
  "centrum.ga",
  "centrum.gq",
  "centrum.ml",
  "checkcon.io",
  "delete-mail.com",
  "despam.it",
  "dispostable.com",
  "dm.w3internet.co.uk",
  "dudmail.com",
  "email60.com",
  "emailias.com",
  "emailmiser.com",
  "emailsensei.com",
  "emailtech.info",
  "ephemail.net",
  "fuxxory.com",
  "getairmail.com",
  "getmails.info",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.io",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "h8s.org",
  "hacccc.com",
  "hopemail.biz",
  "ieatspam.eu",
  "ieh-mail.de",
  "inoutmail.de",
  "irish2me.com",
  "jetable.com",
  "kaku47.com",
  "kiosk.as",
  "killmail.com",
  "kmpics.com",
  "lakersfanatic.com",
  "lookugly.com",
  "m21.cc",
  "mail2tor.com",
  "mailcatch.com",
  "mailde.de",
  "mailde.info",
  "mailinator.com",
  "mailmetrash.com",
  "mailnull.com",
  "mailzilla.com",
  "mbx.cc",
  "meltmail.com",
  "messagebeamer.de",
  "mismail.com",
  "moncourrier.fr.nf",
  "msa.minsmail.com",
  "mycleanmail.net",
  "myemailboxy.com",
  "mymail-in.net",
  "neomailbox.com",
  "netmails.com",
  "netmails.net",
  "nincsmail.com",
  "nincsmail.eu",
  "nincsmail.hu",
  "nospam.ze.tc",
  "nospam4.us",
  "nospamfor.us",
  "nurfuerspam.de",
  "prontomail.com",
  "proxymail.eu",
  "quackquack.com",
  "quickmail.nl",
  "rcpt.at",
  "rejectmail.com",
  "revolvingdoorhoax.org",
  "spam.la",
  "spam4.me",
  "spambob.com",
  "spambog.com",
  "spambog.de",
  "spambog.ru",
  "spamcannon.com",
  "spamcannon.net",
  "spamcero.com",
  "spamex.com",
  "spamfighter.cf",
  "spamfighter.ga",
  "spamfighter.gq",
  "spamfighter.ml",
  "spamfree24.com",
  "spamfree24.de",
  "spamfree24.eu",
  "spamfree24.info",
  "spamfree24.net",
  "spamfree24.org",
  "spamgoes.in",
  "spamgourmet.com",
  "spamgourmet.net",
  "spamgourmet.org",
  "spamhere.com",
  "spamhereplease.com",
  "spamhole.com",
  "spaml.com",
  "spaml.de",
  "spamoff.de",
  "spamsalad.com",
  "spamspot.com",
  "spamstack.net",
  "spamtrail.co",
  "spamtrap.biz",
  "spamtrap.net",
  "spybox.de",
  "startkeys.com",
  "teewars.org",
  "thisisnotmyrealemail.com",
  "tmail.ws",
  "trash-mail.com",
  "trash-mail.at",
  "trash-mail.cf",
  "trash-mail.ga",
  "trash-mail.gq",
  "trash-mail.ml",
  "trashmail.com",
  "trashmail.de",
  "trashmail.net",
  "trashmail.org",
  "trashmail.ws",
  "trashymail.com",
  "turual.com",
  "uidu.net",
  "umail.net",
  "unsendmail.com",
  "usermail.co",
  "upliftnow.com",
  "uploaden.be",
  "uptobox.fr",
  "vemomail.com",
  "ventuoso.com",
  "veryrealemail.com",
  "viditmall.com",
  "vps777.net",
  "wuzupmail.net",
  "wwwnew.eu",
  "xagloo.com",
  "xemaps.com",
  "xmaily.com",
  "xoxy.net",
  "yep.it",
  "yomail.info",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.gq",
  "yopmail.net",
  "yopmail.org",
  "yopmail.uk",
  "yopmail.vip",
  "yourdomain.com",
  "z1p.biz",
  "z1p.com",
  "z1p.org",
  "zippymail.info",
  "zoemail.com",
  "zoemail.net",
  "zoemail.org",
]);

export function isDisposableEmail(email: string): boolean {
  const domain = email.split("@").at(-1)?.toLowerCase();
  return Boolean(domain && DISPOSABLE_DOMAINS.has(domain));
}

/**
 * Envoie un e-mail. En développement, le contenu est écrit dans la console
 * (pas de prestataire SMTP requis). En production, tente nodemailer s'il est
 * installé ; sinon échoue explicitement.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}): Promise<{ ok: boolean; info?: string }> {
  const devFallback = `=== EMAIL SIMULÉ (dev) ===\nTo: ${to}\nSubject: ${subject}\n\n${text ?? html ?? ""}\n==========================`;
  console.log(devFallback);

  if (process.env.NODE_ENV === "development") {
    return { ok: true, info: "simulé en console" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM ?? "Thot Stratégie <noreply@thot-strategie.cm>",
      to,
      subject,
      html,
      text,
    });
    return { ok: true, info: info.messageId };
  } catch (error) {
    console.error("Envoi e-mail échoué :", error);
    return {
      ok: false,
      info: error instanceof Error ? error.message : "Erreur d'envoi inconnu",
    };
  }
}

/** Génère un code alphanumérique de 6 chiffres. */
export function generateActivationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** Génère un token réinitialisation (URL-safe). */
export function generateResetToken(): string {
  const buf = randomBytes(32);
  return buf.toString("hex");
}
