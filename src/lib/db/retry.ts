import { Prisma } from "@/generated/prisma-client";

/**
 * Rejoue une transaction SERIALIZABLE en cas de conflit d'écriture (P2034)
 * ou d'erreur transitoire d'infrastructure (timeout de transaction P2028,
 * pool épuisé P2024, base momentanément injoignable P1001/P1002/P1008 —
 * fréquents en production : base distante, compute en réveil, pic de charge ;
 * invisibles en local). L'opération doit être transactionnelle : le rejeu
 * repart d'un état propre et constate l'état final (partie déjà réglée,
 * mise déjà bloquée…) au lieu d'échouer au hasard.
 */
const RETRIABLE_CODES = new Set(["P2034", "P2028", "P2024", "P1001", "P1002", "P1008"]);

export async function withSerializableRetry<T>(
  operation: () => Promise<T>,
  attempts = 6,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const retriable =
        error instanceof Prisma.PrismaClientKnownRequestError && RETRIABLE_CODES.has(error.code);
      if (!retriable || attempt >= attempts) throw error;
      // Attente exponentielle courte et désynchronisée entre transactions rivales.
      const backoff = Math.min(2000, 100 * 2 ** (attempt - 1)) + Math.random() * 100;
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
