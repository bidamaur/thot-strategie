import "dotenv/config";
import { createServer } from "node:http";
import { execSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import next from "next";
import { attachSocketServer } from "./src/server/socket-server";
import { prisma } from "./src/lib/prisma";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = Number(process.env.PORT ?? 3000);

async function ensureDatabase(): Promise<void> {
  // Crée automatiquement la table des retraits de points argent si absente.
  // Cela permet un déploiement par simple git pull sans migration SQL manuelle.
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Withdrawal" (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      "userId" TEXT NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      commission DECIMAL(12, 2) NOT NULL DEFAULT 0,
      "netAmount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
      "paymentMethod" VARCHAR(50) NOT NULL,
      "phoneNumber" VARCHAR(20) NOT NULL,
      note VARCHAR(280),
      "processedById" TEXT,
      "processedAt" TIMESTAMP,
      "createdAt" TIMESTAMP DEFAULT NOW(),
      "updatedAt" TIMESTAMP DEFAULT NOW(),
      CONSTRAINT "Withdrawal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE,
      CONSTRAINT "Withdrawal_processedById_fkey" FOREIGN KEY ("processedById") REFERENCES "User"(id) ON DELETE SET NULL
    )
  `);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Withdrawal_userId_idx" ON "Withdrawal"("userId")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Withdrawal_status_idx" ON "Withdrawal"("status")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Withdrawal_createdAt_idx" ON "Withdrawal"("createdAt")`);
  // Sépare les points classiques par type de jeu (échecs vs dames).
  await prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pointsFreeChess" FLOAT DEFAULT 0`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pointsFreeCheckers" FLOAT DEFAULT 0`);

  // OpponentScore : score cumulé séparé par type de jeu (échecs vs dames).
  // Migration idempotente et non destructive : on ne recrée la colonne que si
  // elle est absente ou d'un mauvais type (varchar hérité), jamais à chaque boot.
  const gameTypeColumn = await prisma.$queryRawUnsafe<{ udt_name: string | null }[]>(
    `SELECT udt_name FROM information_schema.columns WHERE table_name = 'OpponentScore' AND column_name = 'gameType'`,
  );
  if (gameTypeColumn.length === 0) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" ADD COLUMN "gameType" "GameType" NOT NULL DEFAULT 'CHECKERS'`);
  } else if (gameTypeColumn[0]?.udt_name !== "GameType") {
    await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" DROP CONSTRAINT IF EXISTS "OpponentScore_playerAId_playerBId_gameType_key"`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" DROP COLUMN "gameType"`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" ADD COLUMN "gameType" "GameType" NOT NULL DEFAULT 'CHECKERS'`);
  }
  // Ancienne unicité (playerAId, playerBId) sans gameType : elle peut exister
  // comme contrainte OU comme index unique orphelin — les deux sont supprimés
  // (un DROP CONSTRAINT seul ne supprime pas un index autonome).
  await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" DROP CONSTRAINT IF EXISTS "OpponentScore_playerAId_playerBId_key"`);
  await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS "OpponentScore_playerAId_playerBId_key"`);
  const constraintExists = await prisma.$queryRawUnsafe<{ count: number }[]>(
    `SELECT COUNT(*)::int AS count FROM pg_constraint WHERE conname = 'OpponentScore_playerAId_playerBId_gameType_key'`,
  );
  if ((constraintExists[0]?.count ?? 0) === 0) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "OpponentScore" ADD CONSTRAINT "OpponentScore_playerAId_playerBId_gameType_key" UNIQUE ("playerAId", "playerBId", "gameType")`);
    } catch (error) {
      // La contrainte a pu être créée entre-temps (ex: par db push concurrent)
      // Prisma wrappe l'erreur PostgreSQL 42P07 (duplicate_object) en P2010
      const pgError = error as { code?: string; meta?: { code?: string } } | undefined;
      const isDuplicate = pgError?.code === "P2010" && pgError?.meta?.code === "42P07";
      if (!isDuplicate) throw error;
    }
  }
}

async function main(): Promise<void> {
  // En développement, le build (npm run build) a déjà généré le client Prisma.
  // On évite "npx prisma generate" au démarrage car il échoue sur Windows
  // (verrouillage fichier query_engine-windows.dll.node par l'antivirus/FS).
  // En production, la génération a eu lieu au build.
  if (!dev) {
    // Production : appliquer les migrations Prisma en attente avant de servir.
    // Sans cela, la base de production peut rester en retard sur le schéma
    // livré (colonnes/types manquants → créations de parties en échec).
    // Désactivable explicitement via THOT_SKIP_MIGRATE_DEPLOY=1.
    if (process.env.THOT_SKIP_MIGRATE_DEPLOY !== "1") {
      try {
        execSync("npx prisma migrate deploy", { stdio: "inherit", cwd: process.cwd() });
      } catch (error) {
        console.warn("Migrations Prisma non appliquées au démarrage :", error);
      }
    }
  } else {
    // Développement : synchroniser le schéma (db push) au lieu de migrate deploy,
    // car la base de dev peut être recréée à tout moment.
    try {
      execSync("npx prisma db push --accept-data-loss", { stdio: "inherit", cwd: process.cwd() });
    } catch (error) {
      console.warn("Synchronisation schéma Prisma (db push) échouée :", error);
    }
  }

  const app = next({ dev, hostname, port });
  await app.prepare();
  await ensureDatabase();

  const httpServer = createServer((request, response) => {
    void app.getRequestHandler()(request, response);
  });

  attachSocketServer(httpServer);

  httpServer.listen(port, hostname, () => {
    console.log(`Application disponible sur http://localhost:${port}`);
    const addresses = Object.values(networkInterfaces())
      .flatMap((entries) => entries ?? [])
      .filter((entry) => entry.family === "IPv4" && !entry.internal)
      .map((entry) => entry.address);
    for (const address of addresses) {
      console.log(`Accès réseau local : http://${address}:${port}`);
    }
  });

  httpServer.on("error", (error) => {
    console.error("Erreur du serveur HTTP :", error);
    process.exitCode = 1;
  });
}

main().catch((error: unknown) => {
  console.error("Impossible de démarrer le serveur :", error);
  process.exitCode = 1;
});
