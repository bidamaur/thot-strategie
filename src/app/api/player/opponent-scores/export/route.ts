import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/session";
import { getOpponentScoreExport, OpponentScoreError } from "@/lib/opponent-scores";
import { opponentScoreCsv, opponentScorePdf } from "@/lib/opponent-score-export";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: noStore });
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "csv" && format !== "pdf") {
    return NextResponse.json({ error: "Format d’export invalide." }, { status: 400, headers: noStore });
  }
  try {
    const data = await getOpponentScoreExport(user.id);
    const date = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      return new Response(opponentScoreCsv(data), {
        headers: {
          ...noStore,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="scores-adversaires-${date}.csv"`,
        },
      });
    }
    const pdf = opponentScorePdf(data);
    const pdfBody = new ArrayBuffer(pdf.byteLength);
    new Uint8Array(pdfBody).set(pdf);
    return new Response(pdfBody, {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="scores-adversaires-${date}.pdf"`,
      },
    });
  } catch (error) {
    if (error instanceof OpponentScoreError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: noStore });
    }
    console.error("Export des scores par adversaire impossible :", error);
    return NextResponse.json({ error: "Impossible d’exporter les scores par adversaire." }, { status: 500, headers: noStore });
  }
}
