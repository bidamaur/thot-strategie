import { describe, expect, it } from "vitest";
import {
  opponentScoreCsv,
  opponentScorePdf,
  opponentScorePdfLines,
  type OpponentScoreExportData,
} from "./opponent-score-export";

const data: OpponentScoreExportData = {
  username: "Daniel",
  historyDays: 30,
  cumulativeEnabled: true,
  opponents: [{
    opponentId: "eric123456789",
    username: "Éric",
    wins: 3,
    losses: 2,
    draws: 1,
    cumulativeScore: { wins: 5, losses: 3, draws: 1, lastResetAt: null },
  }],
  resets: [{
    createdAt: new Date("2026-11-30T10:00:00.000Z"),
    opponent: "Éric",
    wins: 5,
    losses: 3,
    draws: 1,
  }],
  games: [{
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    opponent: "Éric",
    gameType: "Dames internationales",
    mode: "CASUAL",
    result: "Victoire",
  }],
};

describe("exports des scores par adversaire", () => {
  it("exporte le bilan cumulatif et les résultats de parties en CSV compatible tableur", () => {
    const csv = opponentScoreCsv(data);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"SCORE_CUMULÉ","Éric"');
    expect(csv).toContain('"5","3","1"');
    expect(csv).toContain('"2026-12-01T10:00:00.000Z"');
  });

  it("protège les cellules CSV qui pourraient être interprétées comme une formule", () => {
    const csv = opponentScoreCsv({
      ...data,
      opponents: [{ ...data.opponents[0]!, username: "=1+1" }],
    });
    expect(csv).toContain("\"'=1+1\"");
  });

  it("produit un PDF paginé et lisible avec les accents translittérés", () => {
    const pdf = Buffer.from(opponentScorePdf(data)).toString("ascii");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("Eric: 5 victoires, 3 defaites, 1 nulle");
    expect(pdf).not.toContain("Remise a zero avec");
    expect(pdf).toContain("2026-12-01 - Eric");
    expect(pdf).toContain("xref");
    expect(pdf).toContain("%%EOF");
    expect(opponentScorePdfLines(data).length).toBeGreaterThan(5);
  });
});
