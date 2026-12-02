import { MatchStatus } from "@/generated/prisma-client";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const matches = await prisma.match.findMany({
      where: {
        status: MatchStatus.IN_PROGRESS,
        playerBlackId: { not: null },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        gameType: true,
        draughtsVariant: true,
        createdAt: true,
        plyCount: true,
        playerWhite: { select: { username: true } },
        playerBlack: { select: { username: true } },
      },
    });
    return NextResponse.json(
      {
        matches: matches.map((match) => ({
          matchId: match.id,
          gameType: match.gameType,
          draughtsVariant: match.draughtsVariant,
          createdAt: match.createdAt.toISOString(),
          moveCount: match.plyCount,
          whiteUsername: match.playerWhite.username,
          blackUsername: match.playerBlack?.username ?? "Joueur",
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Erreur lors du chargement des parties publiques :", error);
    return NextResponse.json(
      { error: "Impossible de charger les parties en cours." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
