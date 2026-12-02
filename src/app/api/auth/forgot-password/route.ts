import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { generateResetToken, sendEmail } from "@/lib/mail";

const RESET_TTL_MS = 60 * 60 * 1000; // 1 h

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  const email =
    "email" in body && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) {
    return NextResponse.json({ error: "E-mail requis." }, { status: 400 });
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    // Toujours répondre succès pour ne pas révéler l'existence d'un compte.
    if (!user) {
      return NextResponse.json({ message: "Si ce compte existe, un lien de réinitialisation a été envoyé." });
    }
    if (!user.passwordHash) {
      return NextResponse.json({ message: "Ce compte ne utilise pas de mot de passe." });
    }

    // Invalider les tokens précédents non utilisés.
    await prisma.passwordReset.updateMany({
      where: { userId: user.id, used: false },
      data: { used: true },
    });

    const token = generateResetToken();
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);

    await prisma.passwordReset.create({
      data: { userId: user.id, token, expiresAt },
    });

    const resetUrl = `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/auth/reset-password?token=${token}`;
    await sendEmail({
      to: email,
      subject: "Réinitialisation de votre mot de passe - Thot Stratégie",
      html: `
        <h2>Réinitialisation du mot de passe</h2>
        <p>Cliquez sur le lien ci-dessous pour choisir un nouveau mot de passe :</p>
        <p><a href="${resetUrl}">${resetUrl}</a></p>
        <p>Ce lien est valable pendant 1 heure.</p>
        <p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>
      `,
      text: `Réinitialisez votre mot de passe : ${resetUrl}. Valable 1h.`,
    });

    return NextResponse.json({ message: "Si ce compte existe, un lien de réinitialisation a été envoyé." });
  } catch (error) {
    console.error("Erreur lors de la demande de réinitialisation :", error);
    return NextResponse.json(
      { error: "Impossible de traiter la demande." },
      { status: 500 },
    );
  }
}
