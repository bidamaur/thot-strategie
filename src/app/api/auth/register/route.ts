import { Prisma } from "@/generated/prisma-client";
import {
  createUserSession,
  getSecureCookieOptions,
  hashPassword,
  SESSION_COOKIE_NAME,
  toPublicProfile,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { generateActivationCode, isDisposableEmail, sendEmail } from "@/lib/mail";
import { getSettings } from "@/lib/settings/service";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_SELECT = {
  id: true,
  username: true,
  name: true,
  email: true,
  emailVerified: true,
  age: true,
  country: true,
  city: true,
  isAdmin: true,
  isPremium: true,
  pointsFree: true,
  walletReal: true,
  elo: true,
  draughtsVariant: true,
  neighborhood: true,
} as const;

const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 h
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Données d'inscription invalides." }, { status: 400 });
  }

  const name =
    "name" in body && typeof body.name === "string" ? body.name.trim() : "";
  const username =
    "username" in body && typeof body.username === "string"
      ? body.username.trim().toLowerCase()
      : "";
  const email =
    "email" in body && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const country =
    "country" in body && typeof body.country === "string" ? body.country.trim() : "";
  const city =
    "city" in body && typeof body.city === "string" ? body.city.trim() : "";
  const ageRaw = "age" in body ? body.age : undefined;
  const age = ageRaw === undefined || ageRaw === "" ? null : Number(ageRaw);
  const password =
    "password" in body && typeof body.password === "string" ? body.password : "";

  if (!name || name.length < 2 || name.length > 120) {
    return NextResponse.json(
      { error: "Le nom complet doit contenir 2 à 120 caractères." },
      { status: 400 },
    );
  }
  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      { error: "Le pseudo doit contenir 3 à 24 lettres, chiffres ou _." },
      { status: 400 },
    );
  }
  if (!EMAIL_PATTERN.test(email)) {
    return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
  }
  if (isDisposableEmail(email)) {
    return NextResponse.json(
      { error: "Les adresses e-mail jetables ne sont pas acceptées." },
      { status: 400 },
    );
  }
  if (age !== null && (!Number.isInteger(age) || age < 13 || age > 120)) {
    return NextResponse.json({ error: "L'âge doit être compris entre 13 et 120 ans." }, { status: 400 });
  }
  if (!country || country.length > 80) {
    return NextResponse.json({ error: "Sélectionnez un pays valide." }, { status: 400 });
  }
  if (!city || city.length > 80) {
    return NextResponse.json({ error: "La ville doit contenir 1 à 80 caractères." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Le mot de passe doit contenir entre 8 et 128 caractères." },
      { status: 400 },
    );
  }

  try {
    const activationRequired = (await getSettings(["auth.emailActivationRequired"] as const))[
      "auth.emailActivationRequired"
    ];
    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { id: true, username: true, email: true },
    });
    if (existing) {
      if (existing.username === username) {
        return NextResponse.json({ error: "Ce pseudo est déjà utilisé." }, { status: 409 });
      }
      return NextResponse.json({ error: "Cet e-mail est déjà utilisé." }, { status: 409 });
    }

    const code = activationRequired ? generateActivationCode() : null;
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_MS);

    const user = await prisma.user.create({
      data: {
        name,
        username,
        email,
        country,
        city,
        age,
        isEmailRequired: activationRequired,
        passwordHash: await hashPassword(password),
        emailVerified: false,
        ...(code
          ? { emailActivations: { create: { code, expiresAt } } }
          : {}),
      },
      select: PROFILE_SELECT,
    });

    if (activationRequired && code) {
      const delivery = await sendEmail({
        to: email,
        subject: "Votre code d'activation - Thot Stratégie",
        html: `
          <h2>Bienvenue, ${escapeHtml(name)}</h2>
          <p>Votre code d'activation est : <strong>${code}</strong></p>
          <p>Ce code est valable pendant 24 heures.</p>
          <p>Saisissez-le dans l'application pour activer votre compte.</p>
        `,
        text: `Bienvenue ${name}. Votre code d'activation est ${code}. Valable 24h.`,
      });
      if (!delivery.ok) {
        await prisma.user.delete({ where: { id: user.id } });
        return NextResponse.json(
          { error: "L'e-mail d'activation n'a pas pu être envoyé. Le compte n'a pas été créé." },
          { status: 502 },
        );
      }
      return NextResponse.json(
        {
          requiresEmailActivation: true,
          email,
          message: "Un code d'activation a été envoyé par e-mail.",
        },
        { status: 201 },
      );
    }

    const token = await createUserSession(user.id);
    const response = NextResponse.json({ user: toPublicProfile(user), requiresEmailActivation: false }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSecureCookieOptions(request));
    return response;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = (error.meta as { target?: string[] })?.target;
      if (target?.includes("email")) {
        return NextResponse.json({ error: "Cet e-mail est déjà utilisé." }, { status: 409 });
      }
      return NextResponse.json({ error: "Ce pseudo est déjà utilisé." }, { status: 409 });
    }
    console.error("Erreur lors de l'inscription :", error);
    return NextResponse.json(
      { error: "Impossible de créer le compte." },
      { status: 500 },
    );
  }
}
