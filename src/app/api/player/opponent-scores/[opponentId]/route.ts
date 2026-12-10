import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/session";
import { getOpponentScoreHistory, OpponentScoreError } from "@/lib/opponent-scores";

const noStore = { "Cache-Control": "no-store" };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ opponentId: string }> },
) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: noStore });
  const { opponentId } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(opponentId)) {
    return NextResponse.json({ error: "Joueur invalide." }, { status: 400, headers: noStore });
  }
  const cursor = new URL(request.url).searchParams.get("cursor");
  if (cursor && !/^[a-z0-9]{10,40}$/i.test(cursor)) {
    return NextResponse.json({ error: "Curseur invalide." }, { status: 400, headers: noStore });
  }
  const gameType = new URL(request.url).searchParams.get("gameType");
  try {
    return NextResponse.json(
      await getOpponentScoreHistory(user.id, opponentId, cursor, gameType as "CHESS" | "CHECKERS" | undefined),
      { headers: noStore },
    );
  } catch (error) {
    if (error instanceof OpponentScoreError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: noStore });
    }
    console.error("Historique des parties contre l’adversaire indisponible :", error);
    return NextResponse.json({ error: "Impossible de charger cet historique." }, { status: 500, headers: noStore });
  }
}
