import { BalanceTransactionType, BalanceType, Prisma } from "@/generated/prisma-client";
import { getRequestUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const currentUser = await getRequestUser(request);
  if (!currentUser || !currentUser.isAdmin) {
    return NextResponse.json({ error: "Accès administrateur requis." }, { status: 403 });
  }

  const { id } = await params;
  let body: { action: "APPROVE" | "REJECT" | "PAY"; note?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const { action, note } = body;
  if (!["APPROVE", "REJECT", "PAY"].includes(action)) {
    return NextResponse.json({ error: "Action invalide." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Lecture avec verrouillage optimiste : seulement si status = PENDING
      const withdrawal = await tx.withdrawal.findUnique({
        where: { id },
        select: { id: true, userId: true, amount: true, commission: true, netAmount: true, status: true, note: true },
      });
      if (!withdrawal) {
        throw new Error("Demande introuvable.");
      }

      const noteValue = note ?? withdrawal.note;
      const amount = Number(withdrawal.amount);
      const netAmount = Number(withdrawal.netAmount);
      const commission = Number(withdrawal.commission);

      if (action === "APPROVE") {
        if (withdrawal.status !== "PENDING") {
          throw new Error("Seule une demande en attente peut être approuvée.");
        }
        await tx.withdrawal.update({
          where: { id },
          data: {
            status: "APPROVED",
            processedById: currentUser.id,
            processedAt: new Date(),
            note: noteValue,
          },
        });
        return { message: "Demande approuvée." };
      }

      if (action === "REJECT") {
        if (withdrawal.status !== "PENDING") {
          throw new Error("Seule une demande en attente peut être rejetée.");
        }
        // Remboursement : walletLocked -> walletReal (montant total bloqué = amount)
        await tx.user.update({
          where: { id: withdrawal.userId },
          data: {
            walletReal: { increment: new Prisma.Decimal(amount) },
            walletLocked: { decrement: new Prisma.Decimal(amount) },
          },
        });
        // Grand livre : remboursement
        await tx.balanceTransaction.create({
          data: {
            id: crypto.randomUUID(),
            userId: withdrawal.userId,
            balanceType: BalanceType.REAL_WALLET,
            transactionType: BalanceTransactionType.MONEY_STAKE_REFUNDED,
            amount: new Prisma.Decimal(amount),
            referenceId: withdrawal.id,
            description: `Retrait rejeté — montant restitué (${amount} FCFA)`,
          },
        });
        await tx.withdrawal.update({
          where: { id },
          data: {
            status: "REJECTED",
            processedById: currentUser.id,
            processedAt: new Date(),
            note: noteValue,
          },
        });
        return { message: "Demande rejetée, montant restitué." };
      }

      if (action === "PAY") {
        // Vérifier que le statut est APPROVED
        if (withdrawal.status !== "APPROVED") {
          throw new Error("Seule une demande approuvée peut être payée.");
        }
        // PAY : débloquer seulement le netAmount du walletLocked
        // La commission reste dans walletLocked comme revenu plateforme
        await tx.user.update({
          where: { id: withdrawal.userId },
          data: {
            walletLocked: { decrement: new Prisma.Decimal(netAmount) },
          },
        });
        // Grand livre : versement net au joueur (sortie de walletLocked)
        await tx.balanceTransaction.create({
          data: {
            id: crypto.randomUUID(),
            userId: withdrawal.userId,
            balanceType: BalanceType.REAL_WALLET,
            transactionType: BalanceTransactionType.MONEY_STAKE_WON,
            amount: new Prisma.Decimal(netAmount),
            referenceId: withdrawal.id,
            description: `Retrait payé — versement net (${netAmount} FCFA)`,
          },
        });
        // Traçabilité commission plateforme : mouvement séparé dans walletLocked
        await tx.balanceTransaction.create({
          data: {
            id: crypto.randomUUID(),
            userId: withdrawal.userId,
            balanceType: BalanceType.REAL_WALLET,
            transactionType: BalanceTransactionType.MONEY_COMMISSION,
            amount: new Prisma.Decimal(-commission),
            referenceId: `commission-${withdrawal.id}`,
            description: `Commission plateforme sur retrait (${commission} FCFA)`,
          },
        });
        // Audit log pour la commission
        await tx.auditLog.create({
          data: {
            actorId: currentUser.id,
            action: "WITHDRAWAL_COMMISSION",
            entity: "Withdrawal",
            entityId: withdrawal.id,
            before: { commission: commission.toString(), status: "APPROVED" },
            after: { commission: commission.toString(), status: "PAID" },
          },
        });
        await tx.withdrawal.update({
          where: { id },
          data: {
            status: "PAID",
            processedById: currentUser.id,
            processedAt: new Date(),
            note: noteValue,
          },
        });
        return { message: "Retrait payé, versement net effectué." };
      }

      throw new Error("Action inconnue.");
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erreur interne.";
    // Ne pas exposer les détails internes
    if (message.includes("P2002") || message.includes("foreign key")) {
      return NextResponse.json({ error: "Conflit de données." }, { status: 409 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
