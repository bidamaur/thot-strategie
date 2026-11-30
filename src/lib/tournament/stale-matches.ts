import { writeAuditLog } from "@/lib/audit";
import { recordValidatedTournamentResult } from "@/lib/economy/tournaments";
import { prisma } from "@/lib/prisma";
import { abortMatch } from "@/lib/scoring/settle-match";
import { getSetting } from "@/lib/settings/service";

/**
 * Un tournoi ne doit jamais rester bloqué par un match que personne ne joue.
 * Passé le délai `tournaments.matchDeadlineHours` après la création du match :
 *  1. une partie ouverte mais jamais commencée (aucun coup, plus active sur le
 *     serveur de jeu) est annulée sans conséquence ;
 *  2. un match toujours en attente est arbitré : la meilleure tête de série
 *     (classement d'inscription) passe. Le forfait « un seul joueur présent »
 *     reste géré en direct par le serveur de jeu (quelques minutes).
 * Survival et Arena ont leur propre échéance : ils ne sont pas concernés.
 */
export async function resolveStaleTournamentMatches(isLive: (matchId: string) => boolean, now = new Date()): Promise<number> {
  const hours = await getSetting("tournaments.matchDeadlineHours");
  if (!hours) return 0;
  const cutoff = new Date(now.getTime() - hours * 3600_000);
  const excluded = ["SURVIVAL_BANK", "ARENA"] as const;

  // 1. Parties ouvertes, jamais commencées.
  const opened = await prisma.match.findMany({
    where: {
      tournamentMatchId: { not: null },
      status: "IN_PROGRESS",
      createdAt: { lt: cutoff },
      tournamentMatch: { tournament: { status: "IN_PROGRESS", type: { notIn: [...excluded] } } },
    },
    select: { id: true, movesHistory: true },
  });
  for (const g of opened) {
    if (isLive(g.id)) continue;
    if (Array.isArray(g.movesHistory) && g.movesHistory.length > 0) continue;
    await abortMatch(g.id);
  }

  // 2. Matchs jamais joués : arbitrage par tête de série.
  const waiting = await prisma.tournamentMatch.findMany({
    where: {
      status: "WAITING",
      playerWhiteId: { not: null },
      playerBlackId: { not: null },
      createdAt: { lt: cutoff },
      tournament: { status: "IN_PROGRESS", type: { notIn: [...excluded] } },
    },
    select: { id: true, tournamentId: true, playerWhiteId: true, playerBlackId: true },
  });
  let adjudicated = 0;
  for (const tm of waiting) {
    const seeds = await prisma.tournamentParticipant.findMany({
      where: { tournamentId: tm.tournamentId, userId: { in: [tm.playerWhiteId!, tm.playerBlackId!] } },
      select: { userId: true, seed: true },
    });
    const winner = [...seeds].sort((a, b) => a.seed - b.seed)[0]?.userId ?? tm.playerWhiteId!;
    try {
      await recordValidatedTournamentResult(tm.id, winner);
      await writeAuditLog(prisma, {
        actorId: null,
        action: "TOURNAMENT_MATCH_ADJUDICATED",
        entity: "TournamentMatch",
        entityId: tm.id,
        after: { reason: "DEADLINE", hours, winnerId: winner },
      });
      adjudicated += 1;
    } catch (error) {
      console.error("Arbitrage d’un match de tournoi en retard impossible :", error);
    }
  }
  return adjudicated;
}
