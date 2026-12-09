import { getRequestUser } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

async function requireAdmin(request: Request) {
  const user = await getRequestUser(request);
  return user?.isAdmin ? user : null;
}

export async function POST(request: Request) {
  if (!(await requireAdmin(request))) {
    return NextResponse.json({ error: "Accès administrateur requis." }, { status: 403 });
  }

  let body: { host?: string; port?: number; secure?: boolean; user?: string; password?: string; from?: string; to?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const { host, port, secure, user, password, from, to } = body;
  if (!host || !port || !user || !password) {
    return NextResponse.json({ error: "Hôte, port, identifiant et mot de passe requis." }, { status: 400 });
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(port),
      secure: secure === true,
      auth: { user, pass: password },
    });

    await transporter.verify();

    // Envoi d'un e-mail de test si un destinataire est fourni.
    if (to) {
      await transporter.sendMail({
        from: from || `Thot Stratégie <${user}>`,
        to,
        subject: "Test SMTP — Thot Stratégie",
        text: "Ceci est un e-mail de test envoyé depuis l'administration de Thot Stratégie. Si vous recevez ce message, votre configuration SMTP fonctionne correctement.",
        html: "<p>Ceci est un e-mail de test envoyé depuis l'administration de <b>Thot Stratégie</b>. Si vous recevez ce message, votre configuration SMTP fonctionne correctement.</p>",
      });
    }

    return NextResponse.json({ ok: true, message: "Configuration SMTP validée." });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erreur SMTP inconnue.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
