-- Notifications de déroulement des tournois (anti-doublon) : migration additive.
CREATE TABLE "TournamentNotice" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" VARCHAR(60) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TournamentNotice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TournamentNotice_tournamentId_userId_kind_key" ON "TournamentNotice"("tournamentId", "userId", "kind");
CREATE INDEX "TournamentNotice_tournamentId_idx" ON "TournamentNotice"("tournamentId");
