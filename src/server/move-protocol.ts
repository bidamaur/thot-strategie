/**
 * Protocole de réception des coups en ligne (pur, testable sans Socket.IO).
 *
 * Le serveur reste l'autorité : ces fonctions ne valident AUCUN coup au sens
 * des règles (chess.js / moteur de dames s'en chargent). Elles décident
 * uniquement de l'admission d'un événement `make_move` :
 * - déduplication par `moveId` (un même coup ne doit jamais être traité deux fois) ;
 * - version attendue : le client annonce le ply sur lequel il a joué
 *   (`expectedPly`). S'il est en retard ou en avance, on rejette avec
 *   VERSION_MISMATCH et le client se resynchronise, au lieu d'appliquer un
 *   coup sur un état différent du sien.
 */

export type MoveRejectCode =
  | "INVALID_MOVE"
  | "NOT_PARTICIPANT"
  | "NOT_JOINED"
  | "MATCH_FINISHED"
  | "BUSY"
  | "NOT_YOUR_TURN"
  | "ILLEGAL_MOVE"
  | "DUPLICATE_MOVE"
  | "VERSION_MISMATCH"
  | "SERVER_ERROR";

export interface MoveAdmissionInput {
  /** Identifiant unique du coup, émis par le client (absent = ancien client). */
  moveId?: string;
  /** Ply attendu par le client : `match.moves.length + 1` au moment de l'envoi. */
  expectedPly?: number;
  /** Nombre de coups déjà validés côté serveur (version actuelle de l'état). */
  currentPly: number;
  /** Le serveur a-t-il déjà traité ce `moveId` pour cette partie ? */
  duplicate: boolean;
}

export type MoveAdmission =
  | { accept: true }
  | { accept: false; code: MoveRejectCode };

export function evaluateMoveAdmission(input: MoveAdmissionInput): MoveAdmission {
  // Un coup déjà traité ne doit jamais l'être une seconde fois, même si
  // l'état a avancé depuis (relance réseau, double envoi, double tap).
  if (input.moveId && input.duplicate) {
    return { accept: false, code: "DUPLICATE_MOVE" };
  }
  // Versionning : le coup n'est jouable que sur la version annoncée.
  // Les anciens clients (sans expectedPly) restent acceptés : la validation
  // des règles par le moteur fait foi.
  if (
    input.expectedPly !== undefined &&
    input.expectedPly !== input.currentPly + 1
  ) {
    return { accept: false, code: "VERSION_MISMATCH" };
  }
  return { accept: true };
}

/** Ensemble borné des `moveId` traités pour une partie (éviction FIFO). */
export class ProcessedMoveIds {
  private readonly ids = new Set<string>();

  constructor(private readonly capacity = 512) {}

  has(moveId: string | undefined): boolean {
    return moveId !== undefined && this.ids.has(moveId);
  }

  add(moveId: string | undefined): void {
    if (!moveId) return;
    this.ids.add(moveId);
    while (this.ids.size > this.capacity) {
      const oldest = this.ids.values().next().value;
      if (oldest === undefined) break;
      this.ids.delete(oldest);
    }
  }

  get size(): number {
    return this.ids.size;
  }
}

/**
 * Classification d'un `move_accepted` entrant côté client :
 * - "apply"     : le coup attendu (ply = courant + 1) ;
 * - "duplicate" : déjà appliqué (réémission serveur, ack perdu puis rejoué) ;
 * - "gap"       : un coup intermédiaire a été perdu → resynchronisation requise.
 */
export type IncomingPlyClass = "apply" | "duplicate" | "gap";

export function classifyIncomingPly(
  currentPly: number,
  incomingPly: number,
): IncomingPlyClass {
  if (incomingPly === currentPly + 1) return "apply";
  if (incomingPly <= currentPly) return "duplicate";
  return "gap";
}
