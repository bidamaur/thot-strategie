"use client";

import { Chess, type Square } from "chess.js";
import { Crown, Eye, Heart, LoaderCircle, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { ChessPieceSVG } from "@/components/chess/chess-piece-svg";
import {
  applyDraughtsMove,
  createDraughtsPosition,
  getLegalDraughtsMoves,
  type DraughtsPosition,
} from "@/lib/engine/draughts";
import type {
  OnlinePly,
  SpectatorClientToServerEvents,
  SpectatorServerToClientEvents,
} from "@/types";

type SpectatorSocket = Socket<
  SpectatorServerToClientEvents,
  SpectatorClientToServerEvents
>;
type SpectatorMatch = Parameters<
  SpectatorServerToClientEvents["spectator_state"]
>[0];

function replayChess(moves: OnlinePly[]): Chess {
  const game = new Chess();
  for (const move of moves) {
    if (move.kind !== "CHESS") throw new Error("Historique d’échecs invalide.");
    game.move({
      from: move.from as Square,
      to: move.to as Square,
      promotion: move.promotion ?? "q",
    });
  }
  return game;
}

function replayDraughts(
  moves: OnlinePly[],
  variant: "ENGLISH" | "INTERNATIONAL",
): DraughtsPosition {
  return moves.reduce((position, move) => {
    if (move.kind !== "CHECKERS") throw new Error("Historique de dames invalide.");
    const legalMove = getLegalDraughtsMoves(position).find(
      (candidate) =>
        candidate.from.row === move.from.row &&
        candidate.from.col === move.from.col &&
        JSON.stringify(candidate.path) === JSON.stringify(move.path) &&
        JSON.stringify(candidate.captures) === JSON.stringify(move.captures),
    );
    if (!legalMove) throw new Error("Un coup reçu est invalide.");
    return applyDraughtsMove(position, legalMove);
  }, createDraughtsPosition(variant));
}

function statusLabel(match: SpectatorMatch) {
  if (match.status === "IN_PROGRESS") {
    return match.moves.length % 2 === 0
      ? `Au tour de ${match.whiteUsername}`
      : `Au tour de ${match.blackUsername}`;
  }
  if (!match.winnerId) return "Partie nulle";
  return match.winnerId === match.whitePlayerId
    ? `${match.whiteUsername} a gagné`
    : `${match.blackUsername} a gagné`;
}

export function SpectatorClient({ matchId }: { matchId: string }) {
  const socketRef = useRef<SpectatorSocket | null>(null);
  const hasMatchRef = useRef(false);
  const [match, setMatch] = useState<SpectatorMatch | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [supportError, setSupportError] = useState("");
  const [yourSupportPlayerId, setYourSupportPlayerId] = useState<string | null>(null);
  const [supporters, setSupporters] = useState({ white: 0, black: 0 });

  useEffect(() => {
    hasMatchRef.current = false;
    const socket: SpectatorSocket = io("/spectators", { withCredentials: true });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      setError("");
      socket.emit("watch_match", { matchId });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => {
      setConnected(false);
      setError("Impossible de se connecter au direct. Réessayez dans un instant.");
    });
    socket.on("spectator_state", (state) => {
      hasMatchRef.current = true;
      setMatch(state);
      setYourSupportPlayerId(state.yourSupportPlayerId);
      setSupporters({
        white: state.whiteSupporters,
        black: state.blackSupporters,
      });
      setSupportError("");
      setError("");
    });
    socket.on("spectator_update", (update) => {
      if (update.matchId !== matchId) return;
      setMatch((current) => current ? { ...current, ...update } : current);
    });
    socket.on("spectator_supporters", (update) => {
      if (update.matchId !== matchId) return;
      setSupporters({ white: update.white, black: update.black });
      setSupportError("");
      if (Object.prototype.hasOwnProperty.call(update, "yourSupportPlayerId")) {
        setYourSupportPlayerId(update.yourSupportPlayerId ?? null);
      }
    });
    socket.on("spectator_error", ({ message }) => {
      setSupportError(message);
      if (!hasMatchRef.current) setError(message);
    });

    return () => {
      socket.emit("unwatch_match", { matchId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId]);

  const chessGame = useMemo(() => {
    if (!match || match.gameType !== "CHESS") return null;
    try {
      return replayChess(match.moves);
    } catch {
      return null;
    }
  }, [match]);
  const draughtsPosition = useMemo(() => {
    if (!match || match.gameType !== "CHECKERS") return null;
    try {
      return replayDraughts(match.moves, match.draughtsVariant ?? "INTERNATIONAL");
    } catch {
      return null;
    }
  }, [match]);

  function support(playerId: string) {
    if (!connected || !match) return;
    setSupportError("");
    socketRef.current?.emit("support_player", {
      matchId: match.matchId,
      supportedPlayerId:
        yourSupportPlayerId === playerId ? null : playerId,
    });
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 text-ink sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="btn btn-ghost">← Accueil</Link>
        <span className="flex items-center gap-2 text-xs text-ink-muted">
          {connected ? <Wifi className="size-4 text-emerald-500" /> : <WifiOff className="size-4 text-amber-500" />}
          {connected ? "Direct connecté" : "Connexion au direct…"}
        </span>
      </div>

      {error && !match ? (
        <section className="card mx-auto max-w-lg p-6 text-center">
          <Eye className="mx-auto size-8 text-ink-muted" />
          <h1 className="mt-3 text-lg font-semibold">Partie indisponible</h1>
          <p role="alert" className="mt-2 text-sm text-ink-muted">{error}</p>
        </section>
      ) : !match ? (
        <p className="card mx-auto flex max-w-lg items-center justify-center gap-2 p-8 text-sm text-ink-muted">
          <LoaderCircle className="size-4 animate-spin" /> Chargement de la partie…
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="card p-3 sm:p-5">
            <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {match.gameType === "CHESS"
                    ? "Échecs"
                    : `Dames ${match.draughtsVariant === "ENGLISH" ? "8×8" : "10×10"}`}
                  {match.timeControlMinutes ? ` · ${match.timeControlMinutes} min` : ""}
                </p>
                <h1 className="mt-1 text-xl font-semibold">
                  {match.whiteUsername} <span className="text-ink-muted">contre</span> {match.blackUsername}
                </h1>
              </div>
              <span className="chip flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${match.status === "IN_PROGRESS" ? "animate-pulse bg-emerald-500" : "bg-ink-muted"}`} />
                {match.status === "IN_PROGRESS" ? "En direct" : "Terminée"}
              </span>
            </header>

            <div
              role="img"
              aria-label={`Plateau en lecture seule : ${match.whiteUsername} contre ${match.blackUsername}`}
              className="board-fit mx-auto grid aspect-square w-full overflow-hidden rounded-lg border-4 border-board-frame shadow-xl board-touch-zone p-1 sm:p-2 lg:p-3"
              style={{
                gridTemplateColumns: `repeat(${match.gameType === "CHESS" ? 8 : draughtsPosition?.board.length ?? 10}, minmax(0, 1fr))`,
              }}
            >
              {match.gameType === "CHESS" && chessGame &&
                Array.from({ length: 64 }, (_, index) => {
                  const row = Math.floor(index / 8);
                  const col = index % 8;
                  const square = `${String.fromCharCode(97 + col)}${8 - row}` as Square;
                  const piece = chessGame.get(square);
                  const light = (row + col) % 2 === 0;
                  return (
                    <div
                      key={square}
                      className={`board-square relative flex aspect-square items-center justify-center ${light ? "bg-board-light" : "bg-board-dark"}`}
                    >
                      {piece && (
                        <span className="relative z-[2] w-full h-full flex items-center justify-center overflow-hidden">
                          <ChessPieceSVG
                            color={piece.color}
                            type={piece.type}
                            size={95}
                          />
                        </span>
                      )}
                    </div>
                  );
                })}
              {match.gameType === "CHECKERS" && draughtsPosition &&
                draughtsPosition.board.flatMap((rowPieces, row) =>
                  rowPieces.map((piece, col) => {
                    const playable = (row + col) % 2 === 1;
                    const discClass = piece
                      ? `relative flex items-center justify-center overflow-hidden size-[92%] rounded-full border-3 shadow-[0_4px_12px_rgb(0_0_0/0.55)] ${
                          piece.color === "w"
                            ? "border-[#d4d0c4]/80 bg-gradient-to-b from-[#ffffff] via-[#f0ece0] to-[#e8dcc8] shadow-[inset_0_-2px_6px_rgb(0_0_0/0.15),inset_2px_-2px_8px_rgb(255_255_255/0.6)]"
                            : "border-[#1a1a1a]/80 bg-gradient-to-b from-[#3a3a3a] via-[#1a1a1a] to-[#000000] shadow-[inset_0_-2px_6px_rgb(0_0_0/0.6),inset_2px_-2px_8px_rgb(255_255_255/0.15)]"
                        }`
                      : "";
                    return (
                      <div
                        key={`${row}-${col}`}
                        className={`board-square flex aspect-square items-center justify-center ${playable ? "bg-board-dark" : "bg-board-light"}`}
                      >
                        {piece && (
                          <span className="relative z-[2] w-full h-full flex items-center justify-center overflow-hidden">
                            <span className="piece-container">
                              <span className={discClass}>
                                {piece.king && <Crown className="size-1/2" />}
                              </span>
                            </span>
                          </span>
                        )}
                      </div>
                    );
                  }),
                )}
              {((match.gameType === "CHESS" && !chessGame) ||
                (match.gameType === "CHECKERS" && !draughtsPosition)) && (
                <p className="col-span-full self-center p-4 text-center text-sm text-ink-muted">
                  Le plateau ne peut pas être reconstitué à partir des coups reçus.
                </p>
              )}
            </div>

            <p className="mt-4 text-center text-sm text-ink-muted">{statusLabel(match)}</p>
          </section>

          <aside className="space-y-4">
            <section className="card p-4">
              <h2 className="flex items-center gap-2 font-semibold">
                <Heart className="size-4 text-rose-500" /> Qui soutenez-vous ?
              </h2>
              {match.canSupport ? (
                <div className="mt-3 grid gap-2">
                  {[
                    { id: match.whitePlayerId, username: match.whiteUsername, count: supporters.white, side: "Blancs" },
                    { id: match.blackPlayerId, username: match.blackUsername, count: supporters.black, side: "Noirs" },
                  ].map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => support(player.id)}
                      disabled={!connected || match.status !== "IN_PROGRESS"}
                      aria-pressed={yourSupportPlayerId === player.id}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition disabled:opacity-50 ${yourSupportPlayerId === player.id ? "border-rose-400/50 bg-rose-500/10 text-rose-700" : "border-line bg-surface-2 hover:border-accent/40"}`}
                    >
                      <span>{player.username} <span className="text-xs text-ink-muted">({player.side})</span></span>
                      <span className="flex items-center gap-1 text-xs tabular-nums">
                        <Heart className="size-3.5" /> {player.count}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  {match.isAuthenticated
                    ? "Les joueurs de la partie ne peuvent pas voter."
                    : (
                      <>
                        Connectez-vous pour soutenir un joueur.{" "}
                        <Link href="/" className="text-accent underline">Se connecter</Link>
                      </>
                    )}
                </p>
              )}
              {supportError && <p role="alert" className="mt-3 text-xs text-danger">{supportError}</p>}
              <p className="mt-3 text-xs leading-5 text-ink-muted">
                Votre soutien est compté une seule fois par compte et disparaît à votre départ.
              </p>
            </section>

            <section className="card p-4 text-sm text-ink-muted">
              <p className="font-medium text-ink">Mode spectateur</p>
              <p className="mt-1">Le plateau est consultable en lecture seule. Aucun coup ni message ne peut être envoyé.</p>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
