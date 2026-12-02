import {
  createUserSession,
  getSecureCookieOptions,
  SESSION_COOKIE_NAME,
  hashPassword,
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

  const token =
    "token" in body && typeof body.token === "string" ? body.token : "";
  const password =
    "password" in body && typeof body.password === "string" ? body.password : "";

  if (!token || !password) {
    return NextResponse.json({ error: "Token et mot de passe requis." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Le mot de passe doit contenir entre 8 et 128 caractères." },
      { status: 400 },
    );
  }

  try {
    const reset = await prisma.passwordReset.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!reset || reset.used) {
      return NextResponse.json({ error: "Token invalide ou déjà utilisé." }, { status: 400 });
    }
    if (new Date() > reset.expiresAt) {
      return NextResponse.json({ error: "Token expiré." }, { status: 400 });
    }
    if (!reset.user) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.passwordReset.update({
        where: { id: reset.id },
        data: { used: true },
      }),
      prisma.user.update({
        where: { id: reset.user.id },
        data: { passwordHash: await hashPassword(password) },
      }),
    ]);

    const tokenSession = await createUserSession(reset.user.id);
    const response = NextResponse.json({
      user: toPublicProfile(reset.user),
      message: "Mot de passe réinitialisé avec succès.",
    });
    response.cookies.set(SESSION_COOKIE_NAME, tokenSession, getSecureCookieOptions(request));
    return response;
  } catch (error) {
    console.error("Erreur lors de la réinitialisation :", error);
    return NextResponse.json(
      { error: "Impossible de réinitialiser le mot de passe." },
      { status: 500 },
    );
  }
}
