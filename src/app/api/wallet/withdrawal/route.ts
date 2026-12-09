import { BalanceTransactionType, BalanceType, Prisma } from "@/generated/prisma-client";
import { getRequestUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings/service";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

export async function POST(request: Request) {
  const currentUser = await getRequestUser(request);
  if (!currentUser) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }

  let body: { amount?: number; paymentMethod?: string; phoneNumber?: string; note?: string; idempotencyKey?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const { amount, paymentMethod, phoneNumber, note, idempotencyKey } = body;
  if (!amount || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Montant invalide." }, { status: 400 });
  }
  if (!Number.isInteger(amount)) {
    return NextResponse.json({ error: "Le montant doit être un entier (FCFA)." }, { status: 400 });
  }
  if (!paymentMethod || !phoneNumber) {
    return NextResponse.json({ error: "Méthode de paiement et numéro de téléphone requis." }, { status: 400 });
  }
  if (phoneNumber.length < 8 || phoneNumber.length > 15 || !/^[0-9+\s-]+$/.test(phoneNumber)) {
    return NextResponse.json({ error: "Numéro de téléphone invalide." }, { status: 400 });
  }

  const [enabled, commissionPercent, minAmount, maxAmount, paymentMethodsRaw, moneyEnabled, moneyVerified] = await Promise.all([
    getSetting("withdrawal.enabled"),
    getSetting("withdrawal.commissionPercent"),
    getSetting("withdrawal.minAmount"),
    getSetting("withdrawal.maxAmount"),
    getSetting("withdrawal.paymentMethods"),
    getSetting("money.enabled"),
    getSetting("money.requireVerification"),
  ]);
  const paymentMethods = paymentMethodsRaw as string[];

  if (!enabled) {
    return NextResponse.json({ error: "Retrait désactivé." }, { status: 403 });
  }
  if (!moneyEnabled) {
    return NextResponse.json({ error: "Le mode argent n'est pas actif." }, { status: 403 });
  }
  if (!paymentMethods.includes(paymentMethod)) {
    return NextResponse.json({ error: "Méthode de paiement non autorisée." }, { status: 403 });
  }
  if (amount < minAmount) {
    return NextResponse.json({ error: `Montant minimum: ${minAmount} FCFA.` }, { status: 400 });
  }
  if (amount > maxAmount) {
    return NextResponse.json({ error: `Montant maximum: ${maxAmount} FCFA.` }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: { walletReal: true, moneyVerified: true },
  });
  if (!user) {
    return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
  }
  if (moneyVerified && !user.moneyVerified) {
    return NextResponse.json({ error: "Compte non vérifié pour le mode rémunéré." }, { status: 403 });
  }
  const available = Number(user.walletReal);
  if (available < amount) {
    return NextResponse.json({ error: "Solde insuffisant." }, { status: 400 });
  }

  const commission = amount * (Number(commissionPercent) / 100);
  const netAmount = amount - commission;

  // Idempotence : si clé fournie, vérifier qu'un retrait avec cette clé n'existe pas déjà
  if (idempotencyKey) {
    const existing = await prisma.withdrawal.findFirst({
      where: { userId: currentUser.id, note: `idem:${idempotencyKey}` },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({
        withdrawal: { id: existing.id, amount: amount.toString(), commission: commission.toString(), netAmount: netAmount.toString(), status: "PENDING" },
        message: "Demande déjà enregistrée (idempotent).",
      });
    }
  }

  try {
    const withdrawalId = randomUUID();
    const idemNote = idempotencyKey ? `idem:${idempotencyKey}` : null;

    await prisma.$transaction(async (tx) => {
      // 1. Débit conditionnel walletReal → walletLocked (atomic, via updateMany + where)
      const updated = await tx.user.updateMany({
        where: { id: currentUser.id, walletReal: { gte: new Prisma.Decimal(amount) } },
        data: {
          walletReal: { decrement: new Prisma.Decimal(amount) },
          walletLocked: { increment: new Prisma.Decimal(amount) },
        },
      });
      if (updated.count === 0) {
        throw new Error("Solde insuffisant ou modification concurrente.");
      }

      // 2. Écriture grand livre : hold (MONEY_STAKE_LOCKED), referenceId = withdrawalId (unique)
      await tx.balanceTransaction.create({
        data: {
          id: randomUUID(),
          userId: currentUser.id,
          balanceType: BalanceType.REAL_WALLET,
          transactionType: BalanceTransactionType.MONEY_STAKE_LOCKED,
          amount: new Prisma.Decimal(-amount),
          referenceId: withdrawalId,
          description: `Demande de retrait (${amount} FCFA)`,
        },
      });

      // 3. Enregistrement demande retrait
      await tx.withdrawal.create({
        data: {
          id: withdrawalId,
          userId: currentUser.id,
          amount: new Prisma.Decimal(amount),
          commission: new Prisma.Decimal(commission),
          netAmount: new Prisma.Decimal(netAmount),
          status: "PENDING",
          paymentMethod,
          phoneNumber,
          note: note ?? idemNote,
        },
      });
    });

    return NextResponse.json({
      withdrawal: { id: withdrawalId, amount: amount.toString(), commission: commission.toString(), netAmount: netAmount.toString(), status: "PENDING" },
      message: "Demande de retrait enregistrée.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Une demande avec cette clé existe déjà." }, { status: 409 });
    }
    console.error("Erreur retrait:", error);
    return NextResponse.json({ error: "Impossible d'enregistrer la demande." }, { status: 500 });
  }
}
