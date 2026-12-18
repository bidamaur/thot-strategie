"use client";

import {
  ArrowLeft,
  Bot,
  Check,
  Crown,
  Maximize2,
  Minimize2,
  RotateCcw,
  Swords,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DIFFICULTIES, humanColorFor, type Difficulty, type DraughtsVariant, type FirstPlayer } from "@/lib/engine/game-settings";
import {
  applyDraughtsMove,
  createDraughtsPosition,
  getLegalDraughtsMoves,
  type DraughtsCoordinate,
  type DraughtsMove,
  type DraughtsPosition,
} from "@/lib/engine/draughts";
import { requestComputerMove } from "@/lib/game-ai-client";
import { playPieceMoveSound, waitForOpponent } from "@/lib/game-feedback";
import { planDraughtsMove, shouldAnimateMove, usePieceMotion } from "@/components/board/motion-plans";
import { PieceMotionLayer, prefersReducedMotion } from "@/components/board/piece-motion";
import { animationMs } from "@/lib/board-prefs";
import { getBoardPrefs, useBoardPrefs } from "@/lib/client/board-prefs-store";
import { DifficultySelector } from "@/components/games/difficulty-selector";
import { GameResultModal } from "@/components/games/game-result-modal";
import { useBoardPointerDrag } from "@/components/games/use-board-pointer-drag";
import { DragGhost } from "@/components/games/drag-ghost";
import { useBoardTouchGuard } from "@/components/games/use-board-touch-guard";
import {
  autoDrawMessage,
  draughtsDrawCounters,
  draughtsDrawState,
  draughtsDrawVerdict,
  type DraughtsAutomaticDrawRules,
} from "@/lib/engine/draw-rules";

interface LocalDraughtsGameProps {
  initialDifficulty: Difficulty;
  ownMoveAnimationsEnabled?: boolean;
  drawRules: DraughtsAutomaticDrawRules;
  /** Niveau maximal accessible (offre gratuite : 3, Premium : 5). */
  maxLevel?: Difficulty;
  /** Partie offerte du jour contre le niveau 5 (une seule partie). */
  trial?: boolean;
  initialVariant: DraughtsVariant;
  /** Qui joue le premier coup (choisi au lancement de l'entraînement). */
  firstPlayer: FirstPlayer;
}

interface LastMove {
  from: DraughtsCoordinate;
  to: DraughtsCoordinate;
  /** Coup complet et positions avant/après : servent uniquement à l'animation. */
  move: DraughtsMove;
  before: DraughtsPosition;
  after: DraughtsPosition;
  seq: number;
  isOwnMove: boolean;
}

// Apparence des pions : identique sur le plateau et dans le calque d'animation.
const crownClasses = (color: string) => (color === "w" ? "size-1/2 text-black" : "size-1/2 text-white");

function renderPieceGhost(piece: { color: string; king: boolean }) {
  return (
    <span className="piece-container">
      <span className={piece.color === "w" ? "table-wood-piece-light" : "table-wood-piece-dark"}>
        {piece.king && <Crown className={crownClasses(piece.color)} />}
      </span>
    </span>
  );
}

function squareKey(square: DraughtsCoordinate): string {
  return `${square.row},${square.col}`;
}

function parseSquareKey(value: string): DraughtsCoordinate | null {
  const [row, col] = value.split(",").map(Number);
  if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
  return { row, col };
}

function replayDraughtsHistory(moves: DraughtsMove[], variant: DraughtsVariant): DraughtsPosition {
  let position = createDraughtsPosition(variant);
  for (const move of moves) {
    position = applyDraughtsMove(position, move);
  }
  return position;
}

function notation(move: DraughtsMove): string {
  const destination = move.path[move.path.length - 1];
  if (!destination) return "";
  const letter = (index: number) => String.fromCharCode(97 + index);
  const coordinate = ({ row, col }: DraughtsCoordinate) =>
    `${letter(col)}${row + 1}`;
  const from = coordinate(move.from);
  const path = move.path.map(coordinate).join(move.captures.length ? "×" : "-");
  return `${from}${move.captures.length ? "×" : "-"}${path}`;
}

function moveDestination(move: DraughtsMove): DraughtsCoordinate | undefined {
  return move.path[move.path.length - 1];
}

function endsAt(move: DraughtsMove, key: string): boolean {
  const destination = moveDestination(move);
  return destination !== undefined && squareKey(destination) === key;
}

function getPieceLabel(
  piece: NonNullable<DraughtsPosition["board"][number][number]>,
): string {
  return `${piece.color === "w" ? "blanche" : "noire"}${piece.king ? " dame" : ""}`;
}

export function LocalDraughtsGame({
  initialDifficulty,
  ownMoveAnimationsEnabled = false,
  drawRules,
  maxLevel = 5,
  trial = false,
  initialVariant,
  firstPlayer,
}: LocalDraughtsGameProps) {
  // Camp au trait dans la position initiale, selon le moteur (règles de la variante).
  const humanColor = humanColorFor(firstPlayer, createDraughtsPosition(initialVariant).turn);
  const aiColor = humanColor === "w" ? "b" : "w";
  // Le joueur a toujours ses pions en bas : damier retourné s'il joue les noirs.
  const flipped = humanColor === "b";
  const [position, setPosition] = useState(() =>
    createDraughtsPosition(initialVariant),
  );
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [moveHistory, setMoveHistory] = useState<DraughtsMove[]>([]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [engineError, setEngineError] = useState("");
  const [boardFullscreen, setBoardFullscreen] = useState(false);
  const [boardFullscreenElement, setBoardFullscreenElement] = useState<HTMLDivElement | null>(null);
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [adCountdown, setAdCountdown] = useState(0);
  const boardPrefs = useBoardPrefs();
  const moveSeqRef = useRef(0);
  const boardZoneRef = useBoardTouchGuard();
  const skipNextMotionRef = useRef(false);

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

  useEffect(() => {
    if (adCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setAdCountdown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adCountdown]);

  const legalMoves = useMemo(
    () => getLegalDraughtsMoves(position),
    [position],
  );
  const history = useMemo(() => moveHistory.map(notation), [moveHistory]);
  const drawState = useMemo(
    () => draughtsDrawState(position.variant, moveHistory),
    [moveHistory, position.variant],
  );
  const drawRule = legalMoves.length === 0
    ? null
    : draughtsDrawVerdict(position.variant, drawState, drawRules);
  const drawCounters = useMemo(
    () => draughtsDrawCounters(position.variant, drawState, drawRules),
    [drawRules, drawState, position.variant],
  );
  const isGameOver = legalMoves.length === 0 || drawRule !== null;
  const isThinking = position.turn === aiColor && !isGameOver;
  const isHumanTurn = position.turn === humanColor && !isGameOver;
  const result = drawRule
    ? "draw"
    : legalMoves.length === 0
      ? position.turn === aiColor ? "win" : "loss"
      : null;
  const resultDescription = drawRule
    ? autoDrawMessage(drawRule, drawRules, position.variant)
    : undefined;
  const selectedMoves = selectedSquare
    ? legalMoves.filter((move) => squareKey(move.from) === selectedSquare)
    : [];
  const destinations = new Set(
    selectedMoves.map((move) => {
      const last = move.path[move.path.length - 1];
      return last ? squareKey(last) : "";
    }),
  );

  const playMove = useCallback((move: DraughtsMove) => {
    const destination = moveDestination(move);
    if (!destination) return;
    const after = applyDraughtsMove(position, move);
    moveSeqRef.current += 1;
    setPosition(after);
    setLastMove({ from: move.from, to: destination, move, before: position, after, seq: moveSeqRef.current, isOwnMove: true });
    setMoveHistory((previous) => [...previous, move]);
    playPieceMoveSound();
    setSelectedSquare(null);
    setEngineError("");
  }, [position]);

  const handleDrop = useCallback(
    (from: string, to: string) => {
      if (!isHumanTurn) return;
      const move = legalMoves.find(
        (candidate) =>
          squareKey(candidate.from) === from &&
          endsAt(candidate, to),
      );
      if (move) {
        skipNextMotionRef.current = true;
        playMove(move);
        return;
      }

      const square = parseSquareKey(to);
      const piece = square ? position.board[square.row]?.[square.col] : null;
      if (piece?.color === humanColor) setSelectedSquare(to);
    },
    [humanColor, isHumanTurn, legalMoves, playMove, position],
  );
  const { drag, beginDrag, consumeClick } = useBoardPointerDrag(handleDrop);

  useEffect(() => {
    if (position.turn !== aiColor || isGameOver) return;
    let cancelled = false;
    const controller = new AbortController();

    void requestComputerMove({
      game: "draughts",
      position,
      variant: position.variant,
      difficulty,
    }, controller.signal)
      .then(async (move) => {
        if (cancelled) return;
        if (!move || !("captures" in move)) {
          setEngineError("Le moteur n’a retourné aucun coup possible.");
          return;
        }
        const nextPosition = applyDraughtsMove(position, move);
        const destination = moveDestination(move);
        if (!destination) {
          setEngineError("Le moteur a retourné un coup incomplet.");
          return;
        }
        if (!(await waitForOpponent(550 + Math.random() * 550, controller.signal))) {
          return;
        }
        if (cancelled) return;
        moveSeqRef.current += 1;
        setPosition(nextPosition);
        setLastMove({ from: move.from, to: destination, move, before: position, after: nextPosition, seq: moveSeqRef.current, isOwnMove: false });
        setMoveHistory((previous) => [...previous, move]);
        setEngineError("");
        // Un son par saut, au rythme de l'animation (comme auparavant).
        for (let hop = 0; hop < move.path.length; hop += 1) {
          window.setTimeout(playPieceMoveSound, (hop + 1) * animationMs(getBoardPrefs()));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEngineError(
            error instanceof Error ? error.message : "Erreur du moteur de jeu.",
          );
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [aiColor, difficulty, isGameOver, position]);

  function selectSquare(square: DraughtsCoordinate) {
    if (!isHumanTurn) return;
    const key = squareKey(square);
    const piece = position.board[square.row]?.[square.col];

    if (
      selectedSquare &&
      destinations.has(key)
    ) {
      const move = selectedMoves.find(
        (candidate) => endsAt(candidate, key),
      );
      if (move) playMove(move);
      return;
    }

    if (piece?.color === humanColor) {
      setSelectedSquare(key);
    } else {
      setSelectedSquare(null);
    }
  }

  // Essai offert : une seule partie au niveau 5 ; la suivante repasse au niveau autorisé.
  const [trialActive, setTrialActive] = useState(trial);

  function startNewGame() {
    if (trialActive) {
      setTrialActive(false);
      setDifficulty((d) => (d > maxLevel ? maxLevel : d));
    }
    setPosition(createDraughtsPosition(initialVariant));
    setMoveHistory([]);
    setLastMove(null);
    setSelectedSquare(null);
    setEngineError("");
  }

  const undoMove = useCallback(() => {
    if (moveHistory.length === 0) return;
    if (isGameOver) return;
    if (isPremium === false && adCountdown === 0) {
      setAdCountdown(5);
      return;
    }
    setMoveHistory((previous) => previous.slice(0, -1));
    setPosition(replayDraughtsHistory(moveHistory.slice(0, -1), initialVariant));
    setSelectedSquare(null);
    setLastMove(null);
    setEngineError("");
    if (adCountdown > 0) setAdCountdown(0);
  }, [moveHistory.length, isGameOver, isPremium, adCountdown, initialVariant]);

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

  const boardSize = position.board.length;
  const tableWoodBoardCls = "table-wood-board-wrap table-wood-board bg-thot-board-bg";
  const motionCandidate = useMemo(
    () => {
      if (skipNextMotionRef.current) {
        skipNextMotionRef.current = false;
        return null;
      }
      return lastMove
        ? planDraughtsMove({
            id: `ia:${lastMove.seq}`,
            move: lastMove.move,
            before: lastMove.before,
            after: lastMove.after,
            keyOf: squareKey,
            renderPiece: renderPieceGhost,
            toDisplay: ({ row, col }) =>
              flipped ? { r: boardSize - 1 - row, c: boardSize - 1 - col } : { r: row, c: col },
          })
        : null;
    },
    [lastMove, flipped, boardSize],
  );
  const motion = usePieceMotion(
    motionCandidate,
    shouldAnimateMove({
      isOwnMove: lastMove?.isOwnMove ?? false,
      ownMoveAnimationsEnabled,
      boardAnimationsEnabled: boardPrefs.animation !== "none" && !prefersReducedMotion(),
    }),
  );
  return (
    <main className="table-wood table-wood-safe game-no-select relative min-h-[100dvh] overflow-hidden">
      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-none flex-col px-2 sm:px-3 pb-2">
        <header className="table-wood-panel px-3 py-2 flex items-center justify-between gap-2 z-10 border-b border-thot-border">
          <Link
            href="/match/ia"
            className="table-wood-btn flex items-center gap-2 px-3 py-1.5 text-xs font-bold"
          >
            <ArrowLeft size={14} /> Retour
          </Link>
          <div className="flex-1 items-center justify-center gap-1 text-center sm:hidden md:hidden">
            <p className="text-[10px] font-semibold tracking-[0.15em] text-thot-text-soft">
              DAMES CONTRE LA MACHINE
            </p>
            <p className="text-xs font-semibold leading-tight">
              Dames{" "}
              <span className="font-serif font-normal italic text-thot-accent-gold">
                {initialVariant === "ENGLISH" ? "anglaises · 8×8" : "internationales · 10×10"}
              </span>
            </p>
          </div>
          <button
            type="button"
            className="table-wood-btn px-3 py-1.5 text-xs font-bold"
            aria-label="Menu"
            title="Menu"
          >
            ☰
          </button>
        </header>

        <section className="flex-1 py-8 sm:py-10">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-[0.22em] text-emerald-300">
                DAMES CONTRE LA MACHINE
              </p>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Dames{" "}
                <span className="font-serif font-normal italic text-emerald-200">
                  {initialVariant === "ENGLISH"
                    ? "anglaises · 8×8"
                    : "internationales · 10×10"}
                </span>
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

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.65fr)]">
            <section
              aria-label="Damier"
              className="mx-auto w-full max-w-[720px] rounded-3xl border border-white/10 bg-white/[0.035] p-3 shadow-2xl shadow-black/30 sm:p-5"
            >
              <div
                className={`mb-3 flex items-center gap-3 rounded-xl border px-3 py-2 ${
                  isThinking
                    ? "border-amber-200/20 bg-amber-200/[0.05]"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200">
                  <Bot size={21} />
                </span>
                <div>
                  <p className="text-sm font-semibold">Adversaire</p>
                  <p className="text-xs text-white/40">
                    IA locale · {DIFFICULTIES.find((item) => item.value === difficulty)?.label}
                  </p>
                </div>
              </div>

              <div
                className={boardFullscreen ? "board-fullscreen" : "relative"}
              >
                {boardFullscreen && (
                  <button
                    type="button"
                    onClick={exitBoardFullscreen}
                    className="table-wood-btn absolute right-3 top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-[60] inline-flex items-center gap-2 rounded-xl px-2.5 text-xs"
                    aria-label="Quitter le plein écran du plateau"
                  >
                    <Minimize2 className="size-4" />
                    Quitter le plein écran
                  </button>
                )}
                <div
                  ref={(el) => {
                    boardZoneRef(el);
                    setBoardFullscreenElement(el);
                  }}
                  className={`board-touch-zone relative grid touch-none select-none overflow-hidden p-1 sm:p-1.5 ${tableWoodBoardCls} ${boardFullscreen ? "fixed inset-0 z-[50] bg-thot-board-bg p-2" : ""}`}
                  style={{
                    "--board-cols": boardSize,
                    gridTemplateColumns: `repeat(${boardSize}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${boardSize}, minmax(0, 1fr))`,
                  } as React.CSSProperties}
                >
                {position.board.flatMap((_, displayRow) =>
                  position.board[displayRow].map((__, displayCol) => {
                    const rowIndex = flipped ? boardSize - 1 - displayRow : displayRow;
                    const colIndex = flipped ? boardSize - 1 - displayCol : displayCol;
                    const piece = position.board[rowIndex][colIndex];
                    const coordinate = { row: rowIndex, col: colIndex };
                    const key = squareKey(coordinate);
                    const playable = (rowIndex + colIndex) % 2 === 1;
                    const selected = selectedSquare === key;
                    const isDestination = destinations.has(key);
                    const isLastMove =
                      lastMove &&
                      (squareKey(lastMove.from) === key ||
                        squareKey(lastMove.to) === key);
                    const isDragging = drag?.from === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        data-square={key}
                        aria-label={
                          `${String.fromCharCode(97 + colIndex)}${rowIndex + 1}` +
                          (piece ? `, pion ${getPieceLabel(piece)}` : "")
                        }
                        aria-pressed={selected}
                        disabled={!playable || !isHumanTurn}
                        onPointerDown={(event) => {
                          if (piece?.color !== humanColor || !isHumanTurn) return;
                          setSelectedSquare(key);
                          beginDrag(
                            event,
                            key,
                            piece.king ? "q" : "p",
                            piece.color,
                            piece.king ? "q" : "p",
                          );
                        }}
                        onClick={() => {
                          if (consumeClick()) return;
                          if (playable) selectSquare(coordinate);
                        }}
                        className={[
                          "relative flex aspect-square items-center justify-center focus:z-10 focus:outline-none",
                          playable ? "table-wood-square-dark" : "table-wood-square-light",
                          playable && isHumanTurn ? "cursor-grab active:cursor-grabbing" : "",
                          selected ? "is-selected" : "",
                          isLastMove ? "is-last-move" : "",
                        ].join(" ")}
                      >
                        {isDestination && (
                          <span
                            aria-hidden="true"
                            className="absolute z-[1] size-3 rounded-full bg-emerald-200/70 sm:size-4"
                          />
                        )}
                        {piece && !motion.isHidden(key) && (
                          <span
                            key={motion.promotionKey === key ? `promo${lastMove?.seq}` : "p"}
                            aria-hidden="true"
                            className={`absolute inset-0 z-[2] flex items-center justify-center ${isDragging ? "opacity-0" : ""}`}
                          >
                            <span className="piece-container">
                              <span className={`piece-base piece-disc ${piece.color === "w" ? "table-wood-piece-light" : "table-wood-piece-dark"} ${selected ? "piece-selected" : ""}`}>
                                {piece.king && (
                                  <Crown className={`${crownClasses(piece.color)} ${motion.promotionKey === key ? "crown-appear" : ""}`} />
                                )}
                              </span>
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  }),
                )}
                {motion.active && (
                  <PieceMotionLayer
                    plan={motion.active.plan}
                    size={boardSize}
                    stepMs={animationMs(boardPrefs)}
                    style={boardPrefs.animation === "lift" ? "lift" : "slide"}
                    onDone={motion.finish}
                  />
                )}
              </div>
              </div>

              <div
                className={`mt-3 flex items-center gap-3 rounded-xl border px-3 py-2 ${
                  isHumanTurn
                    ? "border-emerald-200/25 bg-emerald-200/[0.06]"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-white/[0.08]">
                    <span
                      className={`size-6 rounded-full border-[3px] ${
                        humanColor === "w" ? "border-[#FFFFFF] bg-[#FFFFFF]" : "border-[#333333] bg-[#333333]"
                      }`}
                    />
                </span>
                <div>
                  <p className="text-sm font-semibold">Vous</p>
                  <p className="text-xs text-white/40">
                    Pions {humanColor === "w" ? "blancs" : "noirs"}{isHumanTurn ? " · à vous" : ""}
                  </p>
                </div>
              </div>
            </section>

            <aside className="grid gap-4">
              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <DifficultySelector
                  value={difficulty}
                  onChange={setDifficulty}
                  disabled={history.length > 0}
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
                {drawCounters.length > 0 && (
                  <ul aria-label="Progression des règles de match nul" className="mt-4 space-y-2 border-t border-white/[0.08] pt-3">
                    {drawCounters.map((counter) => (
                      <li key={counter.rule} className="flex items-center justify-between gap-3 text-xs text-white/55">
                        <span>{counter.label}</span>
                        <span className="shrink-0 tabular-nums">{counter.current}/{counter.limit}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 border-t border-white/[0.08] pt-4 text-xs leading-5 text-white/40">
                  {position.variant === "INTERNATIONAL"
                    ? "Prise obligatoire et prise de la plus grande quantité de pièces. Les dames se déplacent en diagonale sur plusieurs cases."
                    : "Prise obligatoire. Les pions capturent vers l’avant et les dames se déplacent d’une seule case."}
                </p>
              </section>

              <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
                  <div>
                    <p className="text-xs font-semibold tracking-[0.18em] text-white/40">
                      COUPS JOUÉS
                    </p>
                    <p className="mt-1 text-sm text-white/65">
                      {history.length === 0
                        ? "La partie n’a pas encore commencé"
                        : `${history.length} coups`}
                    </p>
                  </div>
                  {isGameOver && (
                    <Check className="text-emerald-200" size={18} />
                  )}
                </div>
                <ol className="max-h-52 min-h-20 space-y-1 overflow-y-auto p-3">
                  {history.length === 0 ? (
                    <li className="px-2 py-4 text-center text-sm text-white/30">
                      Les coups apparaîtront ici.
                    </li>
                  ) : (
                    history.map((move, index) => (
                      <li
                        key={`${index}-${move}`}
                        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
                      >
                        <span className="w-7 text-white/30">{index + 1}.</span>
                        <span
                          className={
                            index % 2 === 0
                              ? "text-emerald-100"
                              : "text-white/65"
                          }
                        >
                          {move}
                        </span>
                      </li>
                    ))
                  )}
                </ol>
              </section>

              <p className="rounded-2xl border border-amber-200/10 bg-amber-200/[0.035] p-4 text-xs leading-5 text-white/40">
                Entraînement local : le solde de points est modifié uniquement
                pour les matchs dont le résultat est validé par le serveur.
              </p>
            </aside>
          </div>
        </section>
      </div>

      <DragGhost drag={drag}>{renderPieceGhost({ color: humanColor, king: drag?.piece === "♛" })}</DragGhost>
      {result && (
        <GameResultModal
          result={result}
          gameName="Dames"
          onNewGame={startNewGame}
          description={resultDescription}
        />
      )}
    </main>
  );
}
