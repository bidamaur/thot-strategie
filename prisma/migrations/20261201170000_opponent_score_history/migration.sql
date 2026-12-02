CREATE TABLE "OpponentScore" (
    "id" TEXT NOT NULL,
    "playerAId" TEXT NOT NULL,
    "playerBId" TEXT NOT NULL,
    "playerAWins" INTEGER NOT NULL DEFAULT 0,
    "playerBWins" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "lastPlayedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastResetAt" TIMESTAMP(3),
    "resetRequestedById" TEXT,
    "resetRequestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OpponentScore_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OpponentScore_playerAId_playerBId_key" ON "OpponentScore"("playerAId", "playerBId");
CREATE INDEX "OpponentScore_playerAId_idx" ON "OpponentScore"("playerAId");
CREATE INDEX "OpponentScore_playerBId_idx" ON "OpponentScore"("playerBId");

CREATE TABLE "OpponentScoreReset" (
    "id" TEXT NOT NULL,
    "opponentScoreId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "playerAWinsBefore" INTEGER NOT NULL,
    "playerBWinsBefore" INTEGER NOT NULL,
    "drawsBefore" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OpponentScoreReset_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OpponentScoreReset_opponentScoreId_createdAt_idx" ON "OpponentScoreReset"("opponentScoreId", "createdAt");

ALTER TABLE "OpponentScore"
  ADD CONSTRAINT "OpponentScore_playerAId_fkey" FOREIGN KEY ("playerAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "OpponentScore_playerBId_fkey" FOREIGN KEY ("playerBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "OpponentScore_resetRequestedById_fkey" FOREIGN KEY ("resetRequestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "OpponentScoreReset"
  ADD CONSTRAINT "OpponentScoreReset_opponentScoreId_fkey" FOREIGN KEY ("opponentScoreId") REFERENCES "OpponentScore"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "OpponentScoreReset_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "OpponentScore" (
  "id", "playerAId", "playerBId", "playerAWins", "playerBWins", "draws", "lastPlayedAt", "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || LEAST("playerWhiteId", "playerBlackId") || GREATEST("playerWhiteId", "playerBlackId")),
  LEAST("playerWhiteId", "playerBlackId"),
  GREATEST("playerWhiteId", "playerBlackId"),
  COUNT(*) FILTER (WHERE "winnerId" = LEAST("playerWhiteId", "playerBlackId"))::INTEGER,
  COUNT(*) FILTER (WHERE "winnerId" = GREATEST("playerWhiteId", "playerBlackId"))::INTEGER,
  COUNT(*) FILTER (WHERE "winnerId" IS NULL)::INTEGER,
  MAX("createdAt"),
  CURRENT_TIMESTAMP
FROM "Match"
WHERE "status" IN ('FINISHED', 'ABANDONED')
  AND "playerBlackId" IS NOT NULL
  AND "playerWhiteId" <> "playerBlackId"
GROUP BY LEAST("playerWhiteId", "playerBlackId"), GREATEST("playerWhiteId", "playerBlackId");
