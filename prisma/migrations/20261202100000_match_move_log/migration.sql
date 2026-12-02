ALTER TABLE "Match" ADD COLUMN "plyCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "Match"
SET "plyCount" = CASE
  WHEN jsonb_typeof("movesHistory") = 'array' THEN jsonb_array_length("movesHistory")
  ELSE 0
END;

CREATE TABLE "MatchMove" (
  "matchId" TEXT NOT NULL,
  "ply" INTEGER NOT NULL,
  "move" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MatchMove_pkey" PRIMARY KEY ("matchId", "ply")
);

INSERT INTO "MatchMove" ("matchId", "ply", "move")
SELECT m."id", (history.ordinality - 1)::INTEGER, history.move
FROM "Match" AS m
CROSS JOIN LATERAL jsonb_array_elements(
  CASE
    WHEN jsonb_typeof(m."movesHistory") = 'array' THEN m."movesHistory"
    ELSE '[]'::jsonb
  END
) WITH ORDINALITY AS history(move, ordinality);

ALTER TABLE "MatchMove"
ADD CONSTRAINT "MatchMove_matchId_fkey"
FOREIGN KEY ("matchId") REFERENCES "Match"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
