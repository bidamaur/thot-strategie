"use client";

import { Chess, SQUARES, type PieceSymbol, type Square } from "chess.js";
import {
  ArrowLeft,
  Bot,
  Check,
  Maximize2,
  Minimize2,
  RotateCcw,
  Swords,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DIFFICULTIES, humanColorFor, type Difficulty, type FirstPlayer } from "@/lib/engine/game-settings";
import { requestComputerMove } from "@/lib/game-ai-client";
import { playPieceMoveSound, waitForOpponent } from "@/lib/game-feedback";
import { planChessMove, shouldAnimateMove, usePieceMotion } from "@/components/board/motion-plans";
import { PieceMotionLayer, prefersReducedMotion } from "@/components/board/piece-motion";
import { ChessPieceSVG } from "@/components/chess/chess-piece-svg";
import { animationMs } from "@/lib/board-prefs";
import { useBoardPrefs } from "@/lib/client/board-prefs-store";
import { DifficultySelector } from "@/components/games/difficulty-selector";
import { GameResultModal } from "@/components/games/game-result-modal";
import { useBoardPointerDrag } from "@/components/games/use-board-pointer-drag";
import { DragGhost } from "@/components/games/drag-ghost";
import { useBoardTouchGuard } from "@/components/games/use-board-touch-guard";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

interface LastMove {
  from: Square;
  to: Square;
}

interface LocalChessGameProps {
  initialDifficulty: Difficulty;
  ownMoveAnimationsEnabled?: boolean;
  /** Niveau maximal accessible (offre gratuite : 3, Premium : 5). */
  maxLevel?: Difficulty;
  /** Partie offerte du jour contre le niveau 5 (une seule partie). */
  trial?: boolean;
  /** Qui joue le premier coup (choisi au lancement de l'entraînement). */
  firstPlayer: FirstPlayer;
}

// Camp au trait dans la position initiale, selon le moteur d'échecs.
const STARTING_COLOR = new Chess().turn();

function getKingSquare(game: Chess, color: "w" | "b"): Square | null {
  for (const [row, squares] of game.board().entries()) {
    for (const [file, piece] of squares.entries()) {
      if (piece?.type === "k" && piece.color === color) {
        return `${FILES[file]}${8 - row}` as Square;
      }
    }
  }
  return null;
}

function replayHistory(history: string[]): Chess {
  const game = new Chess();
  for (const move of history) game.move(move);
  return game;
}

export function LocalChessGame({
  initialDifficulty,
  ownMoveAnimationsEnabled = false,
  maxLevel = 5,
  trial = false,
  firstPlayer,
}: LocalChessGameProps) {
  const humanColor = humanColorFor(firstPlayer, STARTING_COLOR);
  const aiColor = humanColor === "w" ? "b" : "w";
  // Le joueur a toujours ses pièces en bas : échiquier retourné s'il joue les noirs.
  const flipped = humanColor === "b";
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalDestinations, setLegalDestinations] = useState<Square[]>([]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [engineError, setEngineError] = useState("");
  const [boardFullscreen, setBoardFullscreen] = useState(false);
  const [boardFullscreenElement, setBoardFullscreenElement] = useState<HTMLDivElement | null>(null);
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [adCountdown, setAdCountdown] = useState(0);
  const boardPrefs = useBoardPrefs();
  // Numéro de partie utilisé pour garder des identifiants d'animation uniques.
  const [gameSeq, setGameSeq] = useState(0);
  const boardZoneRef = useBoardTouchGuard();

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setBoardFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled) setIsPremium(Boolean(data?.user?.isPremium));
      })
      .catch(() => {
        if (!cancelled) setIsPremium(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Compte à rebours de la publicité pour les utilisateurs non Premium.
  useEffect(() => {
    if (adCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setAdCountdown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adCountdown]);

  const game = replayHistory(moveHistory);
  const isGameOver = game.isGameOver();
  const isThinking = game.turn() === aiColor && !isGameOver;
  const isHumanTurn = game.turn() === humanColor && !isGameOver;
  const checkedKing = game.isCheck() ? getKingSquare(game, game.turn()) : null;
  const result = isGameOver
    ? game.isCheckmate()
      ? game.turn() === aiColor
        ? "win"
        : "loss"
      : "draw"
    : null;

  useEffect(() => {
    const currentGame = replayHistory(moveHistory);
    if (currentGame.turn() !== aiColor || currentGame.isGameOver()) return;
    let cancelled = false;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      const activeGame = replayHistory(moveHistory);
      void requestComputerMove({
        game: "chess",
        fen: activeGame.fen(),
        difficulty,
      }, controller.signal)
        .then(async (computerMove) => {
          if (cancelled) return;
          if (!computerMove || "captures" in computerMove) {
            setEngineError("Le moteur n’a retourné aucun coup possible.");
            return;
          }

          if (!(await waitForOpponent(550 + Math.random() * 550, controller.signal))) {
            return;
          }
          if (cancelled) return;

          const playedMove = activeGame.move({
            from: computerMove.from,
            to: computerMove.to,
            promotion: computerMove.promotion ?? "q",
          });
          playPieceMoveSound();
          setLastMove({ from: playedMove.from, to: playedMove.to });
          setMoveHistory(activeGame.history());
          setEngineError("");
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setEngineError(
              error instanceof Error ? error.message : "Erreur du moteur de jeu.",
            );
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [aiColor, difficulty, moveHistory]);

  const selectSquare = useCallback((square: Square) => {
    if (!isHumanTurn) return;
    const activeGame = replayHistory(moveHistory);

    if (selectedSquare && legalDestinations.includes(square)) {
      const move = activeGame.move({
        from: selectedSquare,
        to: square,
        promotion: "q",
      });
      playPieceMoveSound();
      setLastMove({ from: move.from, to: move.to });
      setMoveHistory(activeGame.history());
      setSelectedSquare(null);
      setLegalDestinations([]);
      setEngineError("");
      return;
    }

    const piece = activeGame.get(square);
    if (piece?.color === humanColor) {
      setSelectedSquare(square);
      setLegalDestinations(
        activeGame.moves({ square, verbose: true }).map((move) => move.to),
      );
      return;
    }

    setSelectedSquare(null);
    setLegalDestinations([]);
  }, [humanColor, isHumanTurn, legalDestinations, moveHistory, selectedSquare]);

  const handleDrop = useCallback(
    (from: string, to: string) => {
      const source = SQUARES.find((square) => square === from);
      const destination = SQUARES.find((square) => square === to);
      if (!isHumanTurn || !source || !destination) return;

      const activeGame = replayHistory(moveHistory);
      const legalMove = activeGame
        .moves({ square: source, verbose: true })
        .find((candidate) => candidate.to === destination);
      if (!legalMove) {
        selectSquare(source);
        return;
      }

      const move = activeGame.move({
        from: source,
        to: destination,
        promotion: "q",
      });
      playPieceMoveSound();
      setLastMove({ from: move.from, to: move.to });
      setMoveHistory(activeGame.history());
      setSelectedSquare(null);
      setLegalDestinations([]);
      setEngineError("");
    },
    [isHumanTurn, moveHistory, selectSquare],
  );
  const { drag, beginDrag, consumeClick } = useBoardPointerDrag(handleDrop);

  // Essai offert : une seule partie au niveau 5 ; la suivante repasse au niveau autorisé.
  const [trialActive, setTrialActive] = useState(trial);

  function startNewGame() {
    if (trialActive) {
      setTrialActive(false);
      setDifficulty((d) => (d > maxLevel ? maxLevel : d));
    }
    setMoveHistory([]);
    setSelectedSquare(null);
    setLegalDestinations([]);
    setLastMove(null);
    setEngineError("");
    setGameSeq((value) => value + 1);
  }

  const undoMove = useCallback(() => {
    if (moveHistory.length === 0) return;
    if (isGameOver) return;
    if (isPremium === false && adCountdown === 0) {
      setAdCountdown(5);
      return;
    }
    setMoveHistory((previous) => previous.slice(0, -1));
    setSelectedSquare(null);
    setLegalDestinations([]);
    setLastMove(null);
    setEngineError("");
    if (adCountdown > 0) setAdCountdown(0);
  }, [moveHistory.length, isGameOver, isPremium, adCountdown]);

  const enterBoardFullscreen = useCallback(() => {
    setBoardFullscreen(true);
    const el = boardFullscreenElement;
    if (el?.requestFullscreen) {
      void el.requestFullscreen().catch((error) => {
        console.error("Plein écran indisponible :", error);
        setBoardFullscreen(false);
      });
    }
  }, [boardFullscreenElement]);

  const exitBoardFullscreen = useCallback(() => {
    setBoardFullscreen(false);
    if (document.fullscreenElement === boardFullscreenElement) {
      void document.exitFullscreen().catch((error) => {
        console.error("Impossible de quitter le plein écran :", error);
      });
    }
  }, [boardFullscreenElement]);

  const motionCandidate = useMemo(() => {
    const last = replayHistory(moveHistory).history({ verbose: true }).at(-1);
    if (!last) return null;
    return planChessMove({
      id: `ia:${gameSeq}:${moveHistory.length}`,
      move: last,
      renderPiece: renderPieceGhost,
      toDisplay: (square) => {
        const r = 8 - Number(square[1]);
        const c = square.charCodeAt(0) - 97;
        return flipped ? { r: 7 - r, c: 7 - c } : { r, c };
      },
    });
  }, [moveHistory, gameSeq, flipped]);

  function renderPieceGhost(color: "w" | "b", type: string) {
    return (
      <ChessPieceSVG
        color={color}
        type={type as PieceSymbol}
        size={84}
      />
    );
  }
  const lastMoverColor = moveHistory.length % 2 === 1 ? "w" : "b";
  const motion = usePieceMotion(
    motionCandidate,
    shouldAnimateMove({
      isOwnMove: moveHistory.length > 0 && lastMoverColor === humanColor,
      ownMoveAnimationsEnabled,
      boardAnimationsEnabled: boardPrefs.animation !== "none" && !prefersReducedMotion(),
    }),
  );

  return (
    <main className="game-no-select relative min-h-screen overflow-hidden bg-canvas text-ink">
      <div className="pointer-events-none absolute -left-40 top-[-18rem] h-[38rem] w-[38rem] rounded-full bg-emerald-500/10 blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 top-80 h-[30rem] w-[30rem] rounded-full bg-amber-400/5 blur-[120px]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 pb-10 sm:px-8">
        <header className="flex items-center justify-between border-b border-white/10 py-5">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/10 text-emerald-200">
              <Swords size={21} />
            </span>
            <span className="text-sm font-bold tracking-[0.18em]">
              THOT <span className="text-emerald-300">STRATÉGIE</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-white/65 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Retour au dashboard</span>
            <span className="sm:hidden">Retour</span>
          </Link>
        </header>

        <section className="flex-1 py-8 sm:py-10">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-emerald-300">
                <span className="h-px w-7 bg-emerald-300/70" />
                PARTIE LOCALE
              </p>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Échecs <span className="font-serif font-normal italic text-emerald-200">contre l’IA</span>
              </h1>
              <p className="mt-2 text-sm text-white/45">
                Vous jouez les {humanColor === "w" ? "blancs" : "noirs"} ·{" "}
                {firstPlayer === "ai" ? "l’IA commence" : "vous commencez"}.
              </p>
            </div>
            <button
              type="button"
              onClick={startNewGame}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white/75 transition hover:border-emerald-200/30 hover:text-white"
            >
              <RotateCcw size={16} />
              Nouvelle partie
            </button>
            <button
              type="button"
              onClick={boardFullscreen ? exitBoardFullscreen : enterBoardFullscreen}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white/75 transition hover:border-emerald-200/30 hover:text-white"
              aria-label={boardFullscreen ? "Quitter le plein écran" : "Afficher le plateau en plein écran"}
              title={boardFullscreen ? "Quitter le plein écran" : "Plein écran"}
            >
              {boardFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              <span className="hidden sm:inline">{boardFullscreen ? "Quitter le plein écran" : "Plein écran"}</span>
            </button>
            <button
              type="button"
              onClick={undoMove}
              disabled={moveHistory.length === 0 || isGameOver}
              className={`inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium transition ${isPremium === false && adCountdown === 0 ? "text-white/40 hover:text-white/60" : "text-white/75 hover:text-white hover:border-emerald-200/30"}`}
              aria-label="Revenir au coup précédent"
              title={moveHistory.length === 0 ? "Aucun coup à annuler" : isPremium === false && adCountdown === 0 ? "Publicité requise (hors Premium)" : "Revenir au coup précédent"}
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">
                {isPremium === false && adCountdown > 0
                  ? `Publicité ${adCountdown}s…`
                  : isPremium === false && adCountdown === 0
                    ? "Publicité requise"
                    : "Annuler le coup"}
              </span>
            </button>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.65fr)]">
            <section
              aria-label="Échiquier"
              className="mx-auto w-full max-w-[680px] rounded-3xl border border-white/10 bg-white/[0.035] p-3 shadow-2xl shadow-black/30 sm:p-5"
            >
              <div
                className={`mb-3 flex items-center justify-between rounded-xl border px-3 py-2 ${
                  isThinking
                    ? "border-amber-200/20 bg-amber-200/[0.05]"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-300/10 text-xl">
                    {aiColor === "w" ? "♔" : "♚"}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Adversaire</p>
                    <p className="text-xs text-white/40">IA locale · {DIFFICULTIES.find((item) => item.value === difficulty)?.label}</p>
                  </div>
                </div>
                <Bot className="text-emerald-200/70" size={20} />
              </div>

              <div
                className={
                  boardFullscreen
                    ? "fixed inset-0 z-[100] flex h-[100dvh] w-screen flex-col items-center justify-center bg-canvas px-2 pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
                    : "relative"
                }
              >
                {boardFullscreen && (
                  <button
                    type="button"
                    onClick={exitBoardFullscreen}
                    className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.5rem)] z-10 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white shadow-lg"
                    aria-label="Quitter le plein écran du plateau"
                  >
                    <Minimize2 className="size-4" />
                    Fermer
                  </button>
                )}
                <div
                  ref={(el) => {
                    boardZoneRef(el);
                    setBoardFullscreenElement(el);
                  }}
                  className="board-touch-zone relative grid touch-none select-none grid-cols-8 overflow-hidden aspect-square w-full max-w-full p-2 sm:p-3 lg:p-4 rounded-xl border-[4px] border-black/40 shadow-[0_30px_80px_-24px_rgb(0_0_0/0.9)] sm:border-[8px]"
                >
                {Array.from({ length: 8 }, (_, row) =>
                  FILES.map((file, column) => {
                    // Case affichée → case réelle (rotation de 180° si échiquier retourné).
                    const square = (flipped
                      ? `${FILES[7 - column]}${row + 1}`
                      : `${file}${8 - row}`) as Square;
                    const piece = game.get(square);
                    const isLight = (row + column) % 2 === 0;
                    const isSelected = selectedSquare === square;
                    const isLegalDestination = legalDestinations.includes(square);
                    const isLastMoveSquare =
                      lastMove?.from === square || lastMove?.to === square;
                    const isCheckedKing = checkedKing === square;
                    const isCaptureSquare = isLegalDestination && piece !== null;

                    return (
                      <button
                        key={square}
                        type="button"
                        data-square={square}
                        aria-label={`${square}${piece ? `, ${piece.color === "w" ? "blanc" : "noir"} ${piece.type}` : ""}`}
                        aria-pressed={isSelected}
                        disabled={!isHumanTurn}
                        onClick={() => {
                          if (consumeClick()) return;
                          selectSquare(square);
                        }}
                        onPointerDown={(event) => {
                          if (!isHumanTurn || piece?.color !== humanColor) return;
                          selectSquare(square);
                          beginDrag(event, square, piece.type, piece.color as "w" | "b", piece.type);
                        }}
                        className={[
                          "board-square relative flex aspect-square touch-none select-none items-center justify-center transition-colors duration-150 focus:z-10 focus:outline-none",
                          isLight ? "bg-board-light" : "bg-board-dark",
                          isSelected ? "is-selected" : "",
                          isLastMoveSquare ? "is-last-move" : "",
                          isCheckedKing ? "is-check" : "",
                          isCaptureSquare ? "is-capture" : "",
                          isLegalDestination && !isCaptureSquare ? "is-legal-move" : "",
                          isHumanTurn ? "cursor-pointer" : "cursor-default",
                        ].filter(Boolean).join(" ")}
                      >
                        {piece && !motion.isHidden(square) && (
                          <span
                            key={motion.promotionKey === square ? `promo${gameSeq}:${moveHistory.length}` : "p"}
                            aria-hidden="true"
                            className={`absolute inset-0 z-[2] flex items-center justify-center ${drag?.from === square ? "opacity-0" : ""}`}
                          >
                            <ChessPieceSVG
                              color={piece.color as "w" | "b"}
                              type={piece.type}
                              size={isSelected ? 100 : 95}
                              className={`${isSelected ? "piece-selected" : ""} ${motion.promotionKey === square ? "piece-promote" : ""}`}
                            />
                          </span>
                        )}
                        {column === 0 && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-1 top-0.5 z-[3] text-[10px] font-semibold sm:left-1.5 sm:top-1 ${
                              isLight ? "text-board-dark" : "text-board-light"
                            }`}
                          >
                            {square[1]}
                          </span>
                        )}
                        {row === 7 && (
                          <span
                            aria-hidden="true"
                            className={`absolute bottom-0 right-1 z-[3] text-[10px] font-semibold sm:right-1.5 ${
                              isLight ? "text-board-dark" : "text-board-light"
                            }`}
                          >
                            {square[0]}
                          </span>
                        )}
                      </button>
                    );
                  }),
                ).flat()}
                {motion.active && (
                  <PieceMotionLayer
                    plan={motion.active.plan}
                    size={8}
                    stepMs={animationMs(boardPrefs)}
                    style={boardPrefs.animation === "lift" ? "lift" : "slide"}
                    onDone={motion.finish}
                  />
                )}
              </div>
              </div>

              <div
                className={`mt-3 flex items-center justify-between rounded-xl border px-3 py-2 ${
                  isHumanTurn
                    ? "border-emerald-200/25 bg-emerald-200/[0.06]"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-white/[0.08] text-xl">
                    {humanColor === "w" ? "♔" : "♚"}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Vous</p>
                    <p className="text-xs text-white/40">
                      {humanColor === "w" ? "Blancs" : "Noirs"}{isHumanTurn ? " · à vous" : ""}
                    </p>
                  </div>
                </div>
                {isGameOver && (
                  <span className="flex items-center gap-1.5 rounded-full border border-emerald-200/15 bg-emerald-200/[0.07] px-3 py-1.5 text-xs text-emerald-100">
                    <Check size={13} />
                    Partie terminée
                  </span>
                )}
              </div>
            </section>

            <aside className="grid gap-4">
              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <DifficultySelector
                  value={difficulty}
                  onChange={setDifficulty}
                  disabled={moveHistory.length > 0}
                  maxLevel={maxLevel}
                  unlocked={trialActive ? 5 : null}
                />
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <p className="text-xs font-semibold tracking-[0.18em] text-white/40">
                  ÉTAT DE LA PARTIE
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <span
                    className={`size-2.5 rounded-full ${
                      isThinking
                        ? "animate-pulse bg-amber-300"
                        : isGameOver
                          ? "bg-white/30"
                          : "bg-emerald-300"
                    }`}
                  />
                  <p aria-live="polite" className="text-sm font-medium text-white/85">
                    {isGameOver
                      ? "Partie terminée"
                      : engineError
                        ? "Erreur de calcul de l’IA."
                        : isThinking
                          ? "Tour de l’adversaire"
                          : "À vous de jouer"}
                  </p>
                </div>
                {engineError && (
                  <p role="alert" className="mt-3 text-xs text-red-200">
                    {engineError}
                  </p>
                )}
                <p className="mt-4 border-t border-white/[0.08] pt-4 text-xs leading-5 text-white/40">
                  Glissez une pièce blanche vers une case surlignée, ou cliquez
                  une fois sur la pièce puis sur sa destination. Les promotions
                  se font automatiquement en dame.
                </p>
              </section>

              <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
                  <div>
                    <p className="text-xs font-semibold tracking-[0.18em] text-white/40">
                      COUPS JOUÉS
                    </p>
                    <p className="mt-1 text-sm text-white/65">
                      {moveHistory.length === 0
                        ? "La partie n’a pas encore commencé"
                        : `${Math.ceil(moveHistory.length / 2)} demi-coup${moveHistory.length > 1 ? "s" : ""}`}
                    </p>
                  </div>
                  <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs tabular-nums text-white/55">
                    {moveHistory.length}
                  </span>
                </div>
                <div
                  aria-label="Historique des coups"
                  className="max-h-64 min-h-24 overflow-y-auto p-3"
                >
                  {moveHistory.length === 0 ? (
                    <p className="px-2 py-5 text-center text-sm text-white/30">
                      Les coups apparaîtront ici.
                    </p>
                  ) : (
                    <ol className="grid grid-cols-[2rem_1fr_1fr] gap-x-2 gap-y-1">
                      {Array.from(
                        { length: Math.ceil(moveHistory.length / 2) },
                        (_, index) => (
                          <li
                            key={index}
                            className="contents text-sm tabular-nums"
                          >
                            <span className="py-2 text-white/30">{index + 1}.</span>
                            <span className="rounded-lg bg-emerald-300/[0.08] px-3 py-2 text-emerald-100">
                              {moveHistory[index * 2]}
                            </span>
                            <span className="rounded-lg px-3 py-2 text-white/65">
                              {moveHistory[index * 2 + 1] ?? ""}
                            </span>
                          </li>
                        ),
                      )}
                    </ol>
                  )}
                </div>
              </section>

              <div className="rounded-2xl border border-amber-200/10 bg-amber-200/[0.035] p-4">
                <p className="text-xs font-semibold text-amber-100/70">
                  Partie d’entraînement
                </p>
                <p className="mt-1 text-xs leading-5 text-white/40">
                  Entraînement local : le solde de points est modifié uniquement
                  pour les matchs dont le résultat est validé par le serveur.
                </p>
              </div>
            </aside>
          </div>
        </section>
      </div>
      <DragGhost drag={drag}>
        {drag && (
          <ChessPieceSVG
            color={drag.color}
            type={drag.type}
            size={drag.size}
          />
        )}
      </DragGhost>
      {result && (
        <GameResultModal
          result={result}
          gameName="Échecs"
          onNewGame={startNewGame}
        />
      )}
    </main>
  );
}
