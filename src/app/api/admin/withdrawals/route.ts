import { getRequestUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { WithdrawalStatus } from "@/generated/prisma-client";

export async function GET(request: Request) {
  const currentUser = await getRequestUser(request);
  if (!currentUser || !currentUser.isAdmin) {
    return NextResponse.json({ error: "Accès administrateur requis." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status");
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 100);
  const offset = parseInt(searchParams.get("offset") ?? "0", 10);

  const where = statusParam ? { status: statusParam as WithdrawalStatus } : {};

  const [withdrawals, total] = await Promise.all([
    prisma.withdrawal.findMany({
      where,
      include: {
        user: { select: { id: true, username: true, email: true } },
        processedBy: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.withdrawal.count({ where }),
  ]);

  return NextResponse.json({
    withdrawals: withdrawals.map((w) => ({
      id: w.id,
      userId: w.userId,
      username: w.user.username,
      email: w.user.email,
      amount: w.amount.toString(),
      commission: w.commission.toString(),
      netAmount: w.netAmount.toString(),
      status: w.status,
      paymentMethod: w.paymentMethod,
      phoneNumber: w.phoneNumber,
      note: w.note,
      processedBy: w.processedBy?.username ?? null,
      processedAt: w.processedAt?.toISOString() ?? null,
      createdAt: w.createdAt.toISOString(),
    })),
    total,
  });
}
