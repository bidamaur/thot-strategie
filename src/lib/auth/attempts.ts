import { prisma } from "@/lib/prisma";

/** Enregistre une tentative de connexion (succès ou échec) pour l'audit sécurité. */
export async function recordLoginAttempt(
  ip: string,
  userId: string | undefined,
  success: boolean,
): Promise<void> {
  await prisma.loginAttempt.create({
    data: { ip, userId, success },
  });
  // Nettoyage léger : garder uniquement les 1000 dernières tentatives par IP.
  const attempts = await prisma.loginAttempt.findMany({
    where: { ip },
    orderBy: { createdAt: "desc" },
    take: 1001,
  });
  if (attempts.length > 1000) {
    await prisma.loginAttempt.deleteMany({
      where: { ip, createdAt: { lt: attempts[1000]!.createdAt } },
    });
  }
}
