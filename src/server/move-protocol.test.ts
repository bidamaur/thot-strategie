import { describe, expect, it } from "vitest";
import {
  classifyIncomingPly,
  evaluateMoveAdmission,
  ProcessedMoveIds,
} from "./move-protocol";

describe("admission d'un coup (déduplication + version)", () => {
  it("accepte le coup attendu sur la version courante", () => {
    expect(
      evaluateMoveAdmission({ moveId: "m1", expectedPly: 4, currentPly: 3, duplicate: false }),
    ).toEqual({ accept: true });
  });

  it("rejette un coup déjà traité, même si la version a avancé", () => {
    expect(
      evaluateMoveAdmission({ moveId: "m1", expectedPly: 5, currentPly: 4, duplicate: true }),
    ).toEqual({ accept: false, code: "DUPLICATE_MOVE" });
  });

  it("rejette un coup joué sur une version périmée (client en retard)", () => {
    expect(
      evaluateMoveAdmission({ moveId: "m2", expectedPly: 3, currentPly: 4, duplicate: false }),
    ).toEqual({ accept: false, code: "VERSION_MISMATCH" });
  });

  it("rejette un coup en avance sur l'état serveur (client désynchronisé)", () => {
    expect(
      evaluateMoveAdmission({ moveId: "m3", expectedPly: 7, currentPly: 4, duplicate: false }),
    ).toEqual({ accept: false, code: "VERSION_MISMATCH" });
  });

  it("accepte les anciens clients sans expectedPly ni moveId", () => {
    expect(evaluateMoveAdmission({ currentPly: 4, duplicate: false })).toEqual({ accept: true });
    expect(
      evaluateMoveAdmission({ moveId: "m4", currentPly: 4, duplicate: false }),
    ).toEqual({ accept: true });
  });
});

describe("ProcessedMoveIds (borné)", () => {
  it("mémorise les ids et évince les plus anciens au-delà de la capacité", () => {
    const seen = new ProcessedMoveIds(3);
    seen.add("a");
    seen.add("b");
    seen.add("c");
    expect(seen.has("a")).toBe(true);
    seen.add("d");
    expect(seen.has("a")).toBe(false);
    expect(seen.has("d")).toBe(true);
    expect(seen.size).toBe(3);
  });

  it("ignore les ids absents", () => {
    const seen = new ProcessedMoveIds();
    seen.add(undefined);
    expect(seen.has(undefined)).toBe(false);
    expect(seen.size).toBe(0);
  });
});

describe("classification des ply entrants (client)", () => {
  it("applique le coup suivant", () => {
    expect(classifyIncomingPly(3, 4)).toBe("apply");
    expect(classifyIncomingPly(0, 1)).toBe("apply");
  });

  it("ignore un coup déjà appliqué (réémission)", () => {
    expect(classifyIncomingPly(4, 4)).toBe("duplicate");
    expect(classifyIncomingPly(4, 2)).toBe("duplicate");
  });

  it("détecte un trou de synchronisation (coup perdu)", () => {
    expect(classifyIncomingPly(3, 5)).toBe("gap");
  });
});
