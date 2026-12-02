import {
  createUserSession,
  getSecureCookieOptions,
  SESSION_COOKIE_NAME,
  toPublicProfile,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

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
  const code =
    "code" in body && typeof body.code === "string" ? body.code.trim() : "";

  if (!email || !code) {
    return NextResponse.json({ error: "E-mail et code requis." }, { status: 400 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        emailActivations: {
          where: { used: false },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (!user) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }
    if (user.emailVerified) {
      return NextResponse.json({ error: "Compte déjà activé." }, { status: 409 });
    }

    const activation = user.emailActivations[0];
    if (!activation) {
      return NextResponse.json({ error: "Aucun code d'activation en attente." }, { status: 400 });
    }
    if (activation.code !== code) {
      return NextResponse.json({ error: "Code d'activation incorrect." }, { status: 400 });
    }
    if (new Date() > activation.expiresAt) {
      return NextResponse.json({ error: "Code d'activation expiré." }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.emailActivation.update({
        where: { id: activation.id },
        data: { used: true },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      }),
    ]);

    const token = await createUserSession(user.id);
    const response = NextResponse.json({
      user: toPublicProfile(user),
      message: "Compte activé avec succès.",
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSecureCookieOptions(request));
    return response;
  } catch (error) {
    console.error("Erreur lors de l'activation :", error);
    return NextResponse.json(
      { error: "Impossible d'activer le compte." },
      { status: 500 },
    );
  }
}
