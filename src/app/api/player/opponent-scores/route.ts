import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/session";
import {
  listOpponentScores,
  OpponentScoreError,
  respondToOpponentScoreReset,
} from "@/lib/opponent-scores";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: noStore });
  try {
    const url = new URL(request.url);
    const gameType = url.searchParams.get("gameType");
    return NextResponse.json(await listOpponentScores(user.id, gameType as "CHESS" | "CHECKERS" | undefined), { headers: noStore });
  } catch (error) {
    if (error instanceof OpponentScoreError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: noStore });
    }
    console.error("Scores par adversaire indisponibles :", error);
    return NextResponse.json({ error: "Impossible de charger les scores par adversaire." }, { status: 500, headers: noStore });
  }
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: noStore });
  let body: { opponentId?: unknown; action?: unknown; gameType?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400, headers: noStore });
  }
  if (
    typeof body.opponentId !== "string" ||
    !/^[a-z0-9]{10,40}$/i.test(body.opponentId) ||
    (body.action !== "propose" && body.action !== "accept" && body.action !== "decline")
  ) {
    return NextResponse.json({ error: "Demande de réinitialisation invalide." }, { status: 400, headers: noStore });
  }
  const gameType = body.gameType;
  if (gameType !== undefined && gameType !== "CHESS" && gameType !== "CHECKERS") {
    return NextResponse.json({ error: "Type de jeu invalide." }, { status: 400, headers: noStore });
  }
  try {
    const result = await respondToOpponentScoreReset(user.id, body.opponentId, body.action, gameType);
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof OpponentScoreError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: noStore });
    }
    console.error("Réinitialisation du score adversaire impossible :", error);
    return NextResponse.json({ error: "Impossible de traiter la demande de réinitialisation." }, { status: 500, headers: noStore });
  }
}
