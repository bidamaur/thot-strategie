import {
  createUserSession,
  getSecureCookieOptions,
  SESSION_COOKIE_NAME,
  toPublicProfile,
  verifyPassword,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { recordLoginAttempt } from "@/lib/auth/attempts";

const USER_SELECT = {
  id: true,
  username: true,
  passwordHash: true,
  email: true,
  emailVerified: true,
  isEmailRequired: true,
  loginAttempts: true,
  lockedUntil: true,
  isAdmin: true,
  isPremium: true,
  pointsFree: true,
  walletReal: true,
  elo: true,
  draughtsVariant: true,
  country: true,
  city: true,
  neighborhood: true,
} as const;

const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_MINUTES = 1;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Identifiants invalides." }, { status: 400 });
  }

  const identifier =
    "identifier" in body && typeof body.identifier === "string"
      ? body.identifier.trim().toLowerCase()
      : "email" in body && typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "username" in body && typeof body.username === "string"
          ? body.username.trim().toLowerCase()
          : "";
  const password =
    "password" in body && typeof body.password === "string" ? body.password : "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]!.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "0.0.0.0";

  if (!identifier || identifier.length > 254 || !password || password.length > 128) {
    await recordLoginAttempt(ip, undefined, false);
    return NextResponse.json(
      { error: "Saisissez votre adresse e-mail et votre mot de passe." },
      { status: 400 },
    );
  }

  try {
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
      select: USER_SELECT,
    });

    // Verrouillage temporaire après 3 échecs.
    if (user?.lockedUntil && new Date() < user.lockedUntil) {
      const remaining = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60000,
      );
      await recordLoginAttempt(ip, user.id, false);
      return NextResponse.json(
        {
          error: `Compte temporairement verrouillé. Réessayez dans ${remaining} minute(s).`,
          locked: true,
        },
        { status: 423 },
      );
    }

    const passwordOk =
      user && user.passwordHash && (await verifyPassword(password, user.passwordHash));

    if (!passwordOk) {
      await recordLoginAttempt(ip, user?.id, false);
      if (user) {
        const attempts = (user.loginAttempts ?? 0) + 1;
        const data: { loginAttempts: number; lockedUntil?: Date } = { loginAttempts: attempts };
        if (attempts >= MAX_FAILED_ATTEMPTS) {
          data.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
        }
        await prisma.user.update({
          where: { id: user.id },
          data,
        });
      }
      return NextResponse.json(
        { error: "Adresse e-mail ou mot de passe incorrect." },
        { status: 401 },
      );
    }

    // Succès : réinitialiser le compteur de tentatives.
    await prisma.user.update({
      where: { id: user.id },
      data: { loginAttempts: 0, lockedUntil: null },
    });
    await recordLoginAttempt(ip, user.id, true);

    if (user.isEmailRequired && !user.emailVerified) {
      return NextResponse.json(
        {
          error: "Votre e-mail doit être confirmé avant de vous connecter.",
          requiresEmailActivation: true,
          email: user.email,
        },
        { status: 403 },
      );
    }

    const token = await createUserSession(user.id);
    const response = NextResponse.json({ user: toPublicProfile(user) });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSecureCookieOptions(request));
    return response;
  } catch (error) {
    console.error("Erreur lors de la connexion :", error);
    return NextResponse.json(
      { error: "Impossible de vous connecter pour le moment." },
      { status: 500 },
    );
  }
}
