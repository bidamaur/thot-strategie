import { MatchStatus, Prisma } from "@/generated/prisma-client";
import { getPrivilegesForUserId } from "@/lib/premium/privileges";
import { historyWindow } from "@/lib/player-stats";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings/service";
import { withSerializableRetry } from "@/lib/db/retry";
import { notify } from "@/lib/community/notifications";

const COUNTED = [MatchStatus.FINISHED, MatchStatus.ABANDONED];
const PAGE_SIZE = 50;

export class OpponentScoreError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "OpponentScoreError";
  }
}

export function opponentPairIds(userId: string, opponentId: string): [string, string] {
  return [userId, opponentId].sort() as [string, string];
}

async function assertHistoryAccess(userId: string) {
  const [window, privileges] = await Promise.all([
    historyWindow(userId),
    getPrivilegesForUserId(userId),
  ]);
  if (!window.advanced || !privileges?.privileges.advancedStats) {
    throw new OpponentScoreError("L’historique détaillé des adversaires est réservé aux niveaux Premium qui incluent les statistiques avancées.", 403);
  }
  return window;
}

function matchWhere(userId: string, since: Date | null): Prisma.MatchWhereInput {
  return {
    OR: [{ playerWhiteId: userId }, { playerBlackId: userId }],
    status: { in: COUNTED },
    playerBlackId: { not: null },
    ...(since ? { createdAt: { gte: since } } : {}),
  };
}

export async function listOpponentScores(userId: string, gameType?: "CHESS" | "CHECKERS") {
  const [window, cumulativeEnabled, pairScores] = await Promise.all([
    historyWindow(userId),
    getSetting("match.cumulativeOpponentScore"),
    prisma.opponentScore.findMany({
      where: {
        OR: [{ playerAId: userId }, { playerBId: userId }],
        ...(gameType ? { gameType } : {}),
      },
      select: {
        playerAId: true, playerBId: true, gameType: true, playerAWins: true, playerBWins: true, draws: true,
        lastPlayedAt: true, lastResetAt: true, resetRequestedById: true, resetRequestedAt: true,
      },
    }),
  ]);
  const groups = await prisma.match.groupBy({
    by: ["playerWhiteId", "playerBlackId", "winnerId"],
    where: matchWhere(userId, window.since),
    _count: { _all: true },
    _max: { createdAt: true },
  });

  const grouped = new Map<string, { wins: number; losses: number; draws: number; played: number; lastPlayedAt: Date }>();
  for (const group of groups) {
    const opponentId = group.playerWhiteId === userId ? group.playerBlackId : group.playerWhiteId;
    if (!opponentId || !group._max.createdAt) continue;
    const score = grouped.get(opponentId) ?? { wins: 0, losses: 0, draws: 0, played: 0, lastPlayedAt: group._max.createdAt };
    const count = group._count._all;
    if (!group.winnerId) score.draws += count;
    else if (group.winnerId === userId) score.wins += count;
    else score.losses += count;
    score.played += count;
    if (group._max.createdAt > score.lastPlayedAt) score.lastPlayedAt = group._max.createdAt;
    grouped.set(opponentId, score);
  }

  const pairByOpponent = new Map(pairScores.map((score) => [
    score.playerAId === userId ? score.playerBId : score.playerAId,
    score,
  ]));
  const opponentIds = [...new Set([...grouped.keys(), ...pairByOpponent.keys()])];
  if (opponentIds.length === 0) {
    return { cumulativeEnabled, historyDays: window.days, historyLocked: !window.advanced, items: [] };
  }
  const users = await prisma.user.findMany({
    where: { id: { in: opponentIds } },
    select: { id: true, username: true },
  });
  const usersById = new Map(users.map((u) => [u.id, u]));

  const items = opponentIds.flatMap((opponentId) => {
    const opponent = usersById.get(opponentId);
    if (!opponent) return [];
    const history = grouped.get(opponentId);
    const pair = pairByOpponent.get(opponentId);
    const playerIsA = pair?.playerAId === userId;
    const lastPlayedAt = history?.lastPlayedAt ?? pair?.lastPlayedAt;
    if (!lastPlayedAt) return [];
    return [{
      opponentId,
      username: opponent.username,
      gameType: pair?.gameType ?? null,
      played: history?.played ?? 0,
      wins: history?.wins ?? 0,
      losses: history?.losses ?? 0,
      draws: history?.draws ?? 0,
      lastPlayedAt: lastPlayedAt.toISOString(),
      cumulativeScore: cumulativeEnabled && pair ? {
        wins: playerIsA ? pair.playerAWins : pair.playerBWins,
        losses: playerIsA ? pair.playerBWins : pair.playerAWins,
        draws: pair.draws,
        lastResetAt: pair.lastResetAt?.toISOString() ?? null,
      } : null,
      resetRequest: pair?.resetRequestedById ? {
        incoming: pair.resetRequestedById !== userId,
        requestedAt: pair.resetRequestedAt?.toISOString() ?? null,
      } : null,
    }];
  }).sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt));

  return { cumulativeEnabled, historyDays: window.days, historyLocked: !window.advanced, items };
}

export async function getOpponentScoreHistory(
  userId: string,
  opponentId: string,
  cursor?: string | null,
  gameType?: "CHESS" | "CHECKERS",
) {
  if (userId === opponentId) throw new OpponentScoreError("Choisissez un autre joueur.", 400);
  const window = await assertHistoryAccess(userId);
  const rows = await prisma.match.findMany({
    where: {
      ...matchWhere(userId, window.since),
      ...(gameType ? { gameType } : {}),
      OR: [
        { playerWhiteId: userId, playerBlackId: opponentId },
        { playerWhiteId: opponentId, playerBlackId: userId },
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      createdAt: true,
      gameType: true,
      draughtsVariant: true,
      mode: true,
      winnerId: true,
      playerWhiteId: true,
      playerWhite: { select: { username: true } },
      playerBlack: { select: { username: true } },
    },
  });
  const [playerAId, playerBId] = opponentPairIds(userId, opponentId);
  const pair = await prisma.opponentScore.findUnique({
    where: { playerAId_playerBId_gameType: { playerAId, playerBId, gameType: gameType ?? "CHECKERS" } },
    select: { id: true },
  });
  const resets = pair
    ? await prisma.opponentScoreReset.findMany({
        where: {
          opponentScoreId: pair.id,
          ...(window.since ? { createdAt: { gte: window.since } } : {}),
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, playerAWinsBefore: true, playerBWinsBefore: true, drawsBefore: true },
      })
    : [];
  const playerIsA = playerAId === userId;
  const hasMore = rows.length > PAGE_SIZE;
  const items = rows.slice(0, PAGE_SIZE).map((match) => {
    const opponent = match.playerWhiteId === userId ? match.playerBlack?.username : match.playerWhite.username;
    if (!opponent) throw new Error(`L’adversaire de la partie ${match.id} est introuvable.`);
    return {
      id: match.id,
      createdAt: match.createdAt.toISOString(),
      gameType: match.gameType,
      draughtsVariant: match.draughtsVariant,
      mode: match.mode,
      result: !match.winnerId ? "DRAW" : match.winnerId === userId ? "WIN" : "LOSS",
      opponent,
    };
  });
  return {
    items,
    resets: resets.map((reset) => ({
      createdAt: reset.createdAt.toISOString(),
      wins: playerIsA ? reset.playerAWinsBefore : reset.playerBWinsBefore,
      losses: playerIsA ? reset.playerBWinsBefore : reset.playerAWinsBefore,
      draws: reset.drawsBefore,
    })),
    nextCursor: hasMore ? items[items.length - 1]!.id : null,
    historyDays: window.days,
  };
}

export async function respondToOpponentScoreReset(
  userId: string,
  opponentId: string,
  action: "propose" | "accept" | "decline",
  gameType?: "CHESS" | "CHECKERS",
) {
  if (userId === opponentId) throw new OpponentScoreError("Choisissez un autre joueur.", 400);
  if (!(await getSetting("match.cumulativeOpponentScore"))) {
    throw new OpponentScoreError("Le cumul des scores est désactivé sur la plateforme.", 409);
  }
  const [playerAId, playerBId] = opponentPairIds(userId, opponentId);
  let requesterId: string | null = null;

  const result = await withSerializableRetry(() => prisma.$transaction(async (tx) => {
    const pair = await tx.opponentScore.findUnique({
      where: { playerAId_playerBId_gameType: { playerAId, playerBId, gameType: gameType ?? "CHECKERS" } },
    });
    if (!pair) throw new OpponentScoreError("Aucun score à réinitialiser avec ce joueur.", 404);

    if (action === "propose") {
      if (pair.resetRequestedById) {
        throw new OpponentScoreError("Une demande de réinitialisation est déjà en attente.", 409);
      }
      if (pair.playerAWins + pair.playerBWins + pair.draws === 0) {
        throw new OpponentScoreError("Le score est déjà à zéro.", 409);
      }
      await tx.opponentScore.update({
        where: { id: pair.id },
        data: { resetRequestedById: userId, resetRequestedAt: new Date() },
      });
      return { status: "PENDING" as const };
    }

    if (!pair.resetRequestedById) {
      throw new OpponentScoreError("Aucune demande de réinitialisation n’est en attente.", 409);
    }
    if (pair.resetRequestedById === userId) {
      throw new OpponentScoreError("Seul l’autre joueur peut répondre à cette demande.", 403);
    }

    if (action === "decline") {
      requesterId = pair.resetRequestedById;
      await tx.opponentScore.update({
        where: { id: pair.id },
        data: { resetRequestedById: null, resetRequestedAt: null },
      });
      return { status: "DECLINED" as const };
    }

    requesterId = pair.resetRequestedById;
    const now = new Date();
    await tx.opponentScoreReset.create({
      data: {
        opponentScoreId: pair.id,
        actorId: userId,
        playerAWinsBefore: pair.playerAWins,
        playerBWinsBefore: pair.playerBWins,
        drawsBefore: pair.draws,
        createdAt: now,
      },
    });
    await tx.opponentScore.update({
      where: { id: pair.id },
      data: {
        playerAWins: 0,
        playerBWins: 0,
        draws: 0,
        lastResetAt: now,
        resetRequestedById: null,
        resetRequestedAt: null,
      },
    });
    return { status: "RESET" as const };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
  if (action === "propose") {
    await notify({
      userId: opponentId,
      actorId: userId,
      type: "SCORE_RESET_REQUEST",
      title: "Demande de remise à zéro du score",
      body: "Un adversaire vous propose de remettre votre score à zéro. Vous pouvez accepter ou refuser dans Mes parties > Adversaires.",
      link: "/mes-parties",
    });
  } else if (requesterId) {
    await notify({
      userId: requesterId,
      actorId: userId,
      type: "SCORE_RESET_ANSWER",
      title: action === "accept" ? "Remise à zéro acceptée" : "Remise à zéro refusée",
      body: action === "accept"
        ? "Votre adversaire a accepté : le score courant est à zéro. Les parties passées restent dans l’historique."
        : "Votre adversaire a refusé la remise à zéro du score.",
      link: "/mes-parties",
    });
  }
  return result;
}

export async function getOpponentScoreExport(userId: string) {
  const window = await assertHistoryAccess(userId);
  const [user, matches, scores] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { username: true } }),
    prisma.match.findMany({
      where: matchWhere(userId, window.since),
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        createdAt: true, gameType: true, draughtsVariant: true, mode: true, winnerId: true, playerWhiteId: true,
        playerWhite: { select: { username: true } },
        playerBlack: { select: { username: true } },
      },
    }),
    listOpponentScores(userId),
  ]);
  return {
    username: user?.username ?? "Joueur",
    historyDays: window.days,
    cumulativeEnabled: scores.cumulativeEnabled,
    opponents: scores.items,
    resets: await prisma.opponentScoreReset.findMany({
      where: {
        opponentScore: { is: { OR: [{ playerAId: userId }, { playerBId: userId }] } },
        ...(window.since ? { createdAt: { gte: window.since } } : {}),
      },
      orderBy: { createdAt: "asc" },
      select: {
        createdAt: true,
        playerAWinsBefore: true,
        playerBWinsBefore: true,
        drawsBefore: true,
        opponentScore: {
          select: {
            playerAId: true,
            playerBId: true,
            playerA: { select: { username: true } },
            playerB: { select: { username: true } },
          },
        },
      },
    }).then((resets) => resets.map((reset) => {
      const playerIsA = reset.opponentScore.playerAId === userId;
      return {
        createdAt: reset.createdAt,
        opponent: playerIsA ? reset.opponentScore.playerB.username : reset.opponentScore.playerA.username,
        wins: playerIsA ? reset.playerAWinsBefore : reset.playerBWinsBefore,
        losses: playerIsA ? reset.playerBWinsBefore : reset.playerAWinsBefore,
        draws: reset.drawsBefore,
      };
    })),
    games: matches.map((match) => {
      const opponent = match.playerWhiteId === userId ? match.playerBlack?.username : match.playerWhite.username;
      if (!opponent) throw new Error(`L’adversaire de la partie ${match.id} est introuvable.`);
      return {
        createdAt: match.createdAt,
        opponent,
        gameType: match.gameType === "CHESS" ? "Échecs" : match.draughtsVariant === "ENGLISH" ? "Dames anglaises" : "Dames internationales",
        mode: match.mode,
        result: !match.winnerId ? "Nulle" : match.winnerId === userId ? "Victoire" : "Défaite",
      };
    }),
  };
}
