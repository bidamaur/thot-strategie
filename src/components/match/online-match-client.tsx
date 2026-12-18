"use client";

import { Chess, SQUARES, type PieceSymbol, type Square } from "chess.js";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Crown,
  Flag,
  Heart,
  Handshake,
  History,
  LoaderCircle,
  LogOut,
  Maximize2,
  MessageCircle,
  Minimize2,
  Send,
  Settings2,
  Swords,
  Trophy,
  UserRound,
  Users,
  Wifi,
  WifiOff,
  X,
  MoreHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { io, type Socket } from "socket.io-client";
import { BoardSettings } from "@/components/board/board-settings";
import { planChessMove, planDraughtsMove, shouldAnimateMove, usePieceMotion, type PlannedMotion } from "@/components/board/motion-plans";
import { PieceMotionLayer, prefersReducedMotion } from "@/components/board/piece-motion";
import { Modal } from "@/components/community/shared";
import { GameResultModal } from "@/components/games/game-result-modal";
import { SessionScore } from "./session-score";
import { OpponentProfileModal } from "@/components/match/opponent-profile-modal";
import { DragGhost } from "@/components/games/drag-ghost";
import { ChessPieceSVG } from "@/components/chess/chess-piece-svg";
import { useBoardTouchGuard } from "@/components/games/use-board-touch-guard";
import { animationMs, type BoardPrefs } from "@/lib/board-prefs";
import { useBoardPrefs, updateBoardPrefs } from "@/lib/client/board-prefs-store";
import { useVisualViewport } from "@/lib/client/use-visual-viewport";
import { type ChatEntry, mergeChatHistory, mergeChatMessage, newClientId, optimisticEntry } from "@/lib/client/chat-messages";
import { useBoardPointerDrag } from "@/components/games/use-board-pointer-drag";
import {
  applyDraughtsMove,
  createDraughtsPosition,
  getLegalDraughtsMoves,
  type DraughtsCoordinate,
  type DraughtsPiece,
  type DraughtsPosition,
} from "@/lib/engine/draughts";
import {
  autoDrawMessage,
  DEFAULT_DRAW_RULES,
  draughtsDrawCounters,
  draughtsDrawState,
  drawOfferBlock,
  gameProgressPercent,
  type AutoDrawRule,
  type DrawRules,
} from "@/lib/engine/draw-rules";
import { playPieceMoveSound } from "@/lib/game-feedback";
import { classifyIncomingPly } from "@/server/move-protocol";
import type {
  ClientToServerEvents,
  OnlineDraughtsPly,
  OnlinePly,
  ServerToClientEvents,
} from "@/types";

type OnlineSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type PlayerColor = "w" | "b";
const EMPTY_ONLINE_MOVES: OnlinePly[] = [];

interface MatchState {
  matchId: string;
  gameType: "CHESS" | "CHECKERS";
  playerId: string;
  playerColor: PlayerColor;
  opponentUsername: string;
  opponentAvatar: string | null;
  draughtsVariant: "ENGLISH" | "INTERNATIONAL" | null;
  moves: OnlinePly[];
  ownMoveAnimationEnabled: boolean;
  status: "IN_PROGRESS" | "FINISHED" | "ABANDONED" | "ABORTED";
  winnerId: string | null;
  scoreDelta: number | null;
  mode?: "CASUAL" | "RATED" | "MONEY";
  stakeAmount?: number | null;
  timeControlMinutes?: number | null;
  chatEnabled?: boolean;
  tournamentId?: string | null;
  moneyChange?: number | null;
  moneyCommission?: number | null;
  pointsChange?: number | null;
  pointsBalance?: number | null;
  opponentPointsChange?: number | null;
  opponentPointsBalance?: number | null;
  eloChange?: number | null;
  eloBalance?: number | null;
  opponentEloChange?: number | null;
  opponentEloBalance?: number | null;
  drawOfferById: string | null;
  betEnabled: boolean;
  betAmount: number | null;
  betStatus: "PROPOSED" | "ACCEPTED" | "REJECTED" | "COUNTERED" | null;
  betProposedById: string | null;
  drawRules?: DrawRules;
  lastDrawDecline?: { byPlayerId: string; atPly: number } | null;
  drawRule?: AutoDrawRule | null;
  finishReason?:
    | "AUTO_DRAW"
    | "GAME_OVER"
    | "DRAW_OFFER"
    | "RESIGNATION"
    | "DISCONNECT_FORFEIT"
    | "TIME_OUT"
    | "ABORTED"
    | "NO_SHOW";
}

interface OnlineMatchClientProps {
  matchId: string;
}

interface OptimisticMove {
  matchId: string;
  moveId: string;
  ply: number;
  move: OnlinePly;
  animate: boolean;
  /** Coup posé au glisser : la pièce est déjà à destination, pas de rejeu. */
  instant?: boolean;
}

interface LastMoveMotion {
  matchId: string;
  moveId: string;
  playerId: string;
  ply: number;
  animate: boolean;
  instant?: boolean;
}

const coordinateKey = ({ row, col }: DraughtsCoordinate) => `${row},${col}`;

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

function getKingSquare(game: Chess, color: "w" | "b"): Square | null {
  for (const [r, squares] of game.board().entries()) {
    for (const [f, p] of squares.entries()) {
      if (p?.type === "k" && p.color === color) {
        return String.fromCharCode(97 + f) + String(8 - r) as Square;
      }
    }
  }
  return null;
}

// Apparence des pièces : la même pour le plateau et pour le calque d'animation.
const DRAUGHTS_DISC =
  "relative flex size-[90%] items-center justify-center rounded-full overflow-hidden border-3 shadow-[0_4px_12px_rgb(0_0_0/0.55)]";
const draughtsColors = (color: string) =>
  color === "w"
    ? "border-[#d4d0c4]/80 bg-gradient-to-b from-[#ffffff] via-[#f0ece0] to-[#e8dcc8] shadow-[inset_0_-2px_6px_rgb(0_0_0/0.15),inset_2px_-2px_8px_rgb(255_255_255/0.6)]"
    : "border-[#1a1a1a]/80 bg-gradient-to-b from-[#3a3a3a] via-[#1a1a1a] to-[#000000] shadow-[inset_0_-2px_6px_rgb(0_0_0/0.6),inset_2px_-2px_8px_rgb(255_255_255/0.15)]";
const CHESS_GLYPH = "text-[clamp(1.6rem,7.5vw,3.6rem)] leading-none text-zinc-900 drop-shadow-[0_1px_0_rgb(255_255_255/0.25)]";

function renderDraughtsGhost(piece: { color: string; king: boolean }) {
  return (
    <span className="piece-container">
      <span className={`${DRAUGHTS_DISC} ${draughtsColors(piece.color)}`}>
        {piece.king ? <Crown className="size-1/2" /> : null}
      </span>
    </span>
  );
}

function renderChessGhost(color: "w" | "b", type: string) {
  return (
    <ChessPieceSVG
      color={color}
      type={type as PieceSymbol}
      size={84}
    />
  );
}

function replayDraughts(
  moves: OnlinePly[],
  variant: "ENGLISH" | "INTERNATIONAL",
): DraughtsPosition | null {
  try {
    return moves.reduce((position, move) => {
      if (move.kind !== "CHECKERS") {
        throw new Error("Historique de dames invalide.");
      }
      const legalMove = getLegalDraughtsMoves(position).find(
        (candidate) =>
          coordinateKey(candidate.from) === coordinateKey(move.from) &&
          JSON.stringify(candidate.path) === JSON.stringify(move.path) &&
          JSON.stringify(candidate.captures) === JSON.stringify(move.captures),
      );
      if (!legalMove) throw new Error("Un coup reçu est invalide.");
      return applyDraughtsMove(position, legalMove);
    }, createDraughtsPosition(variant));
  } catch {
    return null;
  }
}

function SettingsModal({
  prefs,
  onClose,
  onConfirm,
}: {
  prefs: BoardPrefs;
  onClose: () => void;
  onConfirm: (prefs: BoardPrefs) => void;
}) {
  const [localPrefs, setLocalPrefs] = useState<BoardPrefs>(prefs);
  const [hasChanges, setHasChanges] = useState(false);

  const handleChange = (patch: Partial<BoardPrefs>) => {
    setLocalPrefs((prev) => {
      const next = { ...prev, ...patch };
      setHasChanges(JSON.stringify(next) !== JSON.stringify(prefs));
      return next;
    });
  };

  const handleClose = () => {
    if (hasChanges) {
      onConfirm(localPrefs);
    } else {
      onClose();
    }
  };

  return (
    <Modal title="Réglages du plateau" wide onClose={handleClose}>
      <BoardSettings prefs={localPrefs} onChange={handleChange} />
    </Modal>
  );
}

export function OnlineMatchClient({ matchId }: OnlineMatchClientProps) {
  const router = useRouter();
  const [match, setMatch] = useState<MatchState | null>(null);
  const [supporterCounts, setSupporterCounts] = useState({ white: 0, black: 0 });
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState("");
  const [networkNotice, setNetworkNotice] = useState("");
  const [pendingMove, setPendingMove] = useState(false);
  const [pendingAction, setPendingAction] = useState(false);
  const [leavingMatch, setLeavingMatch] = useState(false);
  const [rematchWaiting, setRematchWaiting] = useState(false);
  const [whiteTimeMs, setWhiteTimeMs] = useState<number | null>(null);
  const [blackTimeMs, setBlackTimeMs] = useState<number | null>(null);
  const [timeProposal, setTimeProposal] = useState<number | null>(null);
  const [timeProposalBy, setTimeProposalBy] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  // Nouvelle partie (revanche) dans le même écran : le chat repart de zéro.
  const [chatMatchId, setChatMatchId] = useState(matchId);
  if (chatMatchId !== matchId) {
    setChatMatchId(matchId);
    setChatMessages([]);
  }
  const [chatInput, setChatInput] = useState("");
  const [reconnectSeconds, setReconnectSeconds] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [optimisticMove, setOptimisticMove] = useState<OptimisticMove | null>(null);
  const [lastMoveMotion, setLastMoveMotion] = useState<LastMoveMotion | null>(null);
  const boardPrefs = useBoardPrefs();
  const boardZoneRef = useBoardTouchGuard();
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Profil de l'adversaire (consultation seule, sans effet sur la partie).
  const [profileOpen, setProfileOpen] = useState(false);
  const closeProfile = useCallback(() => setProfileOpen(false), []);
  const [betProposal, setBetProposal] = useState<{ amount: number; by: string } | null>(null);
  // Modales propositions sur mobile (sauf chat, déjà en modal).
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [betModalOpen, setBetModalOpen] = useState(false);
  const [proposalsMenuOpen, setProposalsMenuOpen] = useState(false);
  const [proposeTimeModalOpen, setProposeTimeModalOpen] = useState(false);
  const [proposeBetModalOpen, setProposeBetModalOpen] = useState(false);
  const [resignConfirmOpen, setResignConfirmOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [betProposalAmount, setBetProposalAmount] = useState("");
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" && window.innerWidth < 1024);
  const [boardFullscreen, setBoardFullscreen] = useState(false);
  const [boardFullscreenElement, setBoardFullscreenElement] = useState<HTMLDivElement | null>(null);
  // Dernier message chat affiché en bulle éphémère au-dessus du board (3 s).
  const [lastChatAnnounce, setLastChatAnnounce] = useState<{ id: string; text: string; from: string; ts: number } | null>(null);
  const chatAnnounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendChatMessage = () => {
    if (!chatInput.trim() || !socketRef.current || !match) return;
    const text = chatInput.trim().slice(0, 200);
    if (!text) return;
    // Affichage immédiat ; la confirmation du serveur (même clientId) le remplacera.
    const clientId = newClientId();
    setChatMessages((prev) => [...prev, optimisticEntry(clientId, match.playerId, text)]);
    socketRef.current.emit("chat_message", {
      matchId: match.matchId,
      message: text,
      clientId,
    });
    setChatInput("");
  };

  const socketRef = useRef<OnlineSocket | null>(null);
  const matchRef = useRef<MatchState | null>(null);
  const optimisticMoveRef = useRef<OptimisticMove | null>(null);
  const pendingMoveIdRef = useRef<string | null>(null);
  const pendingMoveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const chatViewport = useVisualViewport(chatOpen);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  // Ouverture du chat : rendu immédiat puis curseur dans le champ, dans le même
  // geste du joueur (condition pour que le clavier s'ouvre sur iPhone).
  const openChat = useCallback(() => {
    flushSync(() => setChatOpen(true));
    chatInputRef.current?.focus({ preventScroll: true });
    const list = chatContainerRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, []);

  const enterBoardFullscreen = useCallback(() => {
    setProposalsMenuOpen(false);
    setBoardFullscreen(true);
    const boardContainer = boardFullscreenElement;
    if (boardContainer?.requestFullscreen) {
      void boardContainer.requestFullscreen().catch((fullscreenError: unknown) => {
        console.error("Plein écran natif indisponible, affichage mobile conservé :", fullscreenError);
      });
    }
  }, [boardFullscreenElement, isMobile]);

  const exitBoardFullscreen = useCallback(() => {
    setBoardFullscreen(false);
    if (document.fullscreenElement === boardFullscreenElement) {
      void document.exitFullscreen().catch((fullscreenError: unknown) => {
        console.error("Impossible de quitter le plein écran natif :", fullscreenError);
      });
    }
  }, [boardFullscreenElement]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setBoardFullscreen(!!document.fullscreenElement);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && (boardFullscreen || document.fullscreenElement)) {
        exitBoardFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [boardFullscreen, exitBoardFullscreen]);
  const betAmountInputRef = useRef<HTMLInputElement | null>(null);
  const counterBetAmountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(typeof window !== "undefined" && window.innerWidth < 1024);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const scrollToBottom = () => {
      const full = chatContainerRef.current;
      if (full) {
        full.scrollTop = full.scrollHeight;
      } else {
        const mini = document.getElementById("chat-mini-messages");
        if (mini) {
          mini.scrollTop = mini.scrollHeight;
        }
      }
    };
    scrollToBottom();
  }, [chatMessages]);

  useEffect(() => {
    if (whiteTimeMs === null || blackTimeMs === null || !match || match.status !== "IN_PROGRESS") return;
    const interval = window.setInterval(() => {
      const isWhiteTurn = match.moves.length % 2 === 0;
      if (isWhiteTurn) {
        setWhiteTimeMs((t) => (t !== null && t > 0 ? t - 1000 : t));
      } else {
        setBlackTimeMs((t) => (t !== null && t > 0 ? t - 1000 : t));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [match?.moves.length, match?.status]);
  const rematchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const socket: OnlineSocket = io({
      withCredentials: true,
      // Reconnexion automatique après une perte de connexion (mobile : basculement
      // Wi-Fi → données mobiles, mise en veille, passage en arrière-plan).
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 5_000,
      // WebSocket en priorité, polling long en fallback.
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    let isRejoining = false;

    const rejoinMatch = () => {
      if (!matchId || isRejoining || !socket.connected) return;
      isRejoining = true;
      // Un seul join_match : Socket.IO garantit l'envoi tant que la socket est
      // connectée (les emits hors connexion sont bufferisés). Rejouer ce join
      // ne ferait que provoquer un second match_state destructeur pour
      // l'animation optimistic en cours.
      socket.emit("join_match", { matchId });
      setTimeout(() => {
        isRejoining = false;
      }, 3_000);
    };

    socket.on("connect", () => {
      setSocketConnected(true);
      setError("");
      rejoinMatch();
    });
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("reconnect_attempt" as any, (attemptNumber: number) => {
      setNetworkNotice(`Reconnexion (tentative ${attemptNumber})…`);
    });
    socket.on("reconnect" as any, () => {
      setNetworkNotice("");
      rejoinMatch();
    });
    socket.on("reconnect_failed" as any, () => {
      setNetworkNotice("Impossible de se reconnecter. Vérifiez votre connexion.");
    });
    socket.on("connect_error", () => {
      setError("Connexion refusée. Connectez-vous avec un compte joueur.");
    });

    // Réintégrer automatiquement la partie lorsque la connexion réseau revient
    // (passage en arrière-plan → premier plan, basculement Wi-Fi → 4G, etc.).
    const handleOnline = () => {
      if (!socket.connected) {
        socket.connect();
      } else if (matchId) {
        rejoinMatch();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }

    const clearPendingMoveTimeout = () => {
      if (pendingMoveTimeoutRef.current) {
        clearTimeout(pendingMoveTimeoutRef.current);
        pendingMoveTimeoutRef.current = null;
      }
    };

    socket.on("server_error", ({ message, moveId, code }) => {
      // Coup déjà validé par le serveur : ne pas afficher d'erreur ni annuler
      // l'optimiste, le move_accepted correspondant fait déjà foi.
      if (code === "DUPLICATE_MOVE") return;
      // Version désynchronisée : retour silencieux à l'état officiel du serveur.
      if (code === "VERSION_MISMATCH") {
        clearPendingMoveTimeout();
        pendingMoveIdRef.current = null;
        optimisticMoveRef.current = null;
        setOptimisticMove(null);
        setLastMoveMotion(null);
        setPendingMove(false);
        rejoinMatch();
        return;
      }
      if (moveId && pendingMoveIdRef.current === moveId) {
        clearPendingMoveTimeout();
        pendingMoveIdRef.current = null;
        optimisticMoveRef.current = null;
        setOptimisticMove(null);
        setPendingMove(false);
        setLastMoveMotion((current) => current?.moveId === moveId ? null : current);
      }
      setPendingAction(false);
      setLeavingMatch(false);
      setRematchWaiting(false);
      if (rematchTimeoutRef.current) {
        clearTimeout(rematchTimeoutRef.current);
        rematchTimeoutRef.current = null;
      }
      setError(message);
    });
    let reconnectInterval: ReturnType<typeof setInterval> | null = null;
    socket.on("player_disconnected", ({ gracePeriodMs }) => {
      const seconds = Math.ceil(gracePeriodMs / 1000);
      setReconnectSeconds(seconds);
      setNetworkNotice("Adversaire déconnecté. Reconnexion possible pendant");
      if (reconnectInterval) clearInterval(reconnectInterval);
      reconnectInterval = setInterval(() => {
        setReconnectSeconds((remaining) => Math.max(remaining - 1, 0));
      }, 1000);
    });
    const clearReconnectNotice = () => {
      if (reconnectInterval) clearInterval(reconnectInterval);
      reconnectInterval = null;
      setReconnectSeconds(0);
      setNetworkNotice("");
    };
    socket.on("player_reconnected", clearReconnectNotice);
    socket.on("player_reconnect_expired", () => {
      clearReconnectNotice();
      setNetworkNotice("Le délai de reconnexion de l’adversaire est expiré.");
    });
    socket.on("match_state", (state) => {
      const nextMatch: MatchState = {
        ...state,
        betStatus: state.betStatus as MatchState["betStatus"],
      };
      matchRef.current = nextMatch;
      setMatch(nextMatch);
      // Réconciliation : un match_state reçu pendant qu'un coup optimiste est
      // en vol (reconnexion, double join) ne doit annuler ni l'animation en
      // cours ni faire sauter la pièce. Si le serveur n'a pas encore validé
      // le coup (moves = ply-1), l'optimiste est conservé tel quel. S'il l'a
      // validé, on nettoie l'optimiste mais on garde le même id d'animation :
      // usePieceMotion ne rejoue pas un plan déjà terminé.
      const pending = optimisticMoveRef.current;
      const confirmsPending =
        pending?.matchId === state.matchId && state.moves.length >= pending.ply;
      const stillInFlight =
        pending?.matchId === state.matchId && state.moves.length === pending.ply - 1;
      if (confirmsPending) {
        clearPendingMoveTimeout();
        optimisticMoveRef.current = null;
        pendingMoveIdRef.current = null;
        setOptimisticMove(null);
        setPendingMove(false);
        setLastMoveMotion((current) =>
          current?.matchId === state.matchId && current.ply === state.moves.length
            ? current
            : null,
        );
      } else if (!stillInFlight) {
        clearPendingMoveTimeout();
        optimisticMoveRef.current = null;
        pendingMoveIdRef.current = null;
        setOptimisticMove(null);
        setLastMoveMotion(null);
        setPendingMove(false);
      }
      setWhiteTimeMs(state.whiteTimeMs);
      setBlackTimeMs(state.blackTimeMs);
      setSelectedSquare(null);
      setError("");
    });
    socket.on("match_supporters", (counts) => {
      if (counts.matchId !== matchId) return;
      setSupporterCounts({ white: counts.white, black: counts.black });
    });
    socket.on("move_accepted", (state) => {
      const current = matchRef.current;
      if (!current || current.matchId !== state.matchId) return;
      const pending = optimisticMoveRef.current;
      const newMove = state.move as OnlinePly | undefined;
      const newPly = state.ply ?? current.moves.length + 1;
      // Trou de synchronisation : un move_accepted a été perdu entre-temps.
      // Ne pas appliquer un coup isolé — repartir de l'état officiel complet.
      if (newMove && classifyIncomingPly(current.moves.length, newPly) === "gap") {
        rejoinMatch();
        return;
      }
      const isNewMove = Boolean(newMove) && newPly > current.moves.length;
      if (isNewMove && newMove) {
        const moveId = state.moveId ?? `ply-${newPly}`;
        const isOwnMove = state.playerId === current.playerId;
        const isPendingMove = isOwnMove &&
          pending?.matchId === state.matchId &&
          (pending.moveId === state.moveId || newPly >= pending.ply);
        setLastMoveMotion({
          matchId: state.matchId,
          moveId,
          playerId: state.playerId,
          ply: newPly,
          animate: !isOwnMove || (isPendingMove ? pending.animate : state.ownMoveAnimationEnabled),
          instant: isPendingMove ? pending.instant : undefined,
        });
        // Le coup propre joue son son à l'envoi (sans attendre le réseau) ;
        // ici, seul le coup de l'adversaire est sonorisé à la réception.
        if (!isOwnMove) playPieceMoveSound();
      }
      const nextMoves = isNewMove && newMove ? [...current.moves, newMove] : current.moves;
      const nextMatch: MatchState = {
        ...current,
        moves: nextMoves,
        status: state.status,
        winnerId: state.winnerId,
        drawOfferById: state.drawOfferById,
        ownMoveAnimationEnabled: state.ownMoveAnimationEnabled,
      };
      matchRef.current = nextMatch;
      setMatch(nextMatch);
      if (pending?.matchId === state.matchId && nextMoves.length >= pending.ply) {
        clearPendingMoveTimeout();
        optimisticMoveRef.current = null;
        pendingMoveIdRef.current = null;
        setOptimisticMove(null);
      }
      setWhiteTimeMs(state.whiteTimeMs);
      setBlackTimeMs(state.blackTimeMs);
      setPendingMove(false);
      setSelectedSquare(null);
      setError("");
    });
    socket.on("piece_animation_setting_updated", ({ enabled }) => {
      const current = matchRef.current;
      if (!current) return;
      const nextMatch = { ...current, ownMoveAnimationEnabled: enabled };
      matchRef.current = nextMatch;
      setMatch(nextMatch);
    });
    socket.on("time_proposed", ({ minutes, by }) => {
      setTimeProposal(minutes);
      setTimeProposalBy(by);
      if (isMobile && by !== match?.playerId) setTimeModalOpen(true);
    });
    socket.on("time_accepted", ({ minutes }) => {
      setTimeProposal(null);
      if (minutes) {
        setWhiteTimeMs(minutes * 60 * 1000);
        setBlackTimeMs(minutes * 60 * 1000);
      }
    });
    socket.on("time_rejected", () => {
      setTimeProposal(null);
    });
    socket.on("draw_offer_updated", ({ matchId: updatedMatchId, offeredByPlayerId, lastDrawDecline }) => {
      setMatch((current) =>
        current?.matchId === updatedMatchId
          ? { ...current, drawOfferById: offeredByPlayerId, lastDrawDecline: lastDrawDecline ?? current.lastDrawDecline ?? null }
          : current,
      );
      setPendingAction(false);
      if (isMobile && offeredByPlayerId !== match?.playerId) setDrawModalOpen(true);
    });
    socket.on("match_finished", ({
      matchId: finishedMatchId,
      winnerId,
      scoreDelta,
      pointsChange,
      pointsBalance,
      opponentPointsChange,
      opponentPointsBalance,
      eloChange,
      opponentEloChange,
      eloBalance,
      opponentEloBalance,
      status,
      reason,
      drawRule,
      mode,
      moneyChange,
      moneyCommission,
    }) => {
      const current = matchRef.current;
      if (current?.matchId === finishedMatchId) {
        const nextMatch: MatchState = {
          ...current,
          status,
          winnerId,
          scoreDelta,
          pointsChange,
          pointsBalance,
          opponentPointsChange,
          opponentPointsBalance,
          eloChange,
          opponentEloChange,
          eloBalance,
          opponentEloBalance,
          drawOfferById: null,
          finishReason: reason,
          drawRule: drawRule ?? null,
          mode: mode ?? current.mode,
          moneyChange: moneyChange ?? null,
          moneyCommission: moneyCommission ?? null,
        };
        matchRef.current = nextMatch;
        setMatch(nextMatch);
      }
      const pending = optimisticMoveRef.current;
      if (pending?.matchId === finishedMatchId) {
        clearPendingMoveTimeout();
        optimisticMoveRef.current = null;
        pendingMoveIdRef.current = null;
        setOptimisticMove(null);
        setLastMoveMotion((last) => last?.moveId === pending.moveId ? null : last);
      }
      setPendingMove(false);
      setPendingAction(false);
      clearReconnectNotice();
      setError("");
    });
    socket.on("rematch_waiting", ({ matchId: requestedMatchId }) => {
      if (requestedMatchId === matchId) setRematchWaiting(true);
    });
    socket.on("rematch_started", ({ previousMatchId, matchId: nextMatchId }) => {
      if (previousMatchId !== matchId) return;
      if (rematchTimeoutRef.current) {
        clearTimeout(rematchTimeoutRef.current);
        rematchTimeoutRef.current = null;
      }
      setRematchWaiting(false);
      setPendingMove(false);
      setPendingAction(false);
      setSelectedSquare(null);
      setError("");
      router.replace(`/match/${encodeURIComponent(nextMatchId)}`);
    });
    socket.on("rematch_expired", ({ matchId: expiredMatchId }) => {
      if (expiredMatchId !== matchId) return;
      if (rematchTimeoutRef.current) {
        clearTimeout(rematchTimeoutRef.current);
        rematchTimeoutRef.current = null;
      }
      setRematchWaiting(false);
      setError("L’adversaire n’a pas confirmé la nouvelle partie. Vous pouvez réessayer.");
    });
    socket.on("match_left", () => {
      setLeavingMatch(false);
      socket.disconnect();
      router.push("/match/en-ligne");
    });
    socket.on("chat_message", (message) => {
      if (message.matchId !== matchId) return;
      setChatMessages((prev) => mergeChatMessage(prev, message));
      const announce = { id: message.id, text: message.text, from: message.from, ts: Date.now() };
      setLastChatAnnounce(announce);
      if (chatAnnounceTimerRef.current) clearTimeout(chatAnnounceTimerRef.current);
      chatAnnounceTimerRef.current = setTimeout(() => setLastChatAnnounce(null), 30000);
    });
    socket.on("chat_history", ({ matchId: historyMatchId, messages }) => {
      if (historyMatchId !== matchId) return;
      setChatMessages((prev) => mergeChatHistory(prev, messages));
    });
    socket.on("bet_proposed", ({ matchId: betMatchId, amount, by }) => {
      if (betMatchId !== matchId) return;
      setMatch((current) =>
        current?.matchId === betMatchId
          ? {
              ...current,
              betEnabled: true,
              betAmount: amount,
              betStatus: "PROPOSED",
              betProposedById: by,
            }
          : current,
      );
      setPendingAction(false);
      setError("");
      if (isMobile && by !== match?.playerId) setBetModalOpen(true);
    });
    socket.on("bet_accepted", ({ matchId: betMatchId, amount, by }) => {
      if (betMatchId !== matchId) return;
      setMatch((current) =>
        current?.matchId === betMatchId
          ? {
              ...current,
              betEnabled: true,
              betAmount: amount,
              betStatus: "ACCEPTED",
              betProposedById: by,
            }
          : current,
      );
      setPendingAction(false);
      setError("");
    });
    socket.on("bet_rejected", ({ matchId: betMatchId, by }) => {
      if (betMatchId !== matchId) return;
      setMatch((current) =>
        current?.matchId === betMatchId
          ? {
              ...current,
              betEnabled: false,
              betAmount: null,
              betStatus: "REJECTED",
              betProposedById: null,
            }
          : current,
      );
      setPendingAction(false);
      setBetProposal(null);
      setError("");
    });
    socket.on("bet_countered", ({ matchId: betMatchId, amount, by }) => {
      if (betMatchId !== matchId) return;
      setMatch((current) =>
        current?.matchId === betMatchId
          ? {
              ...current,
              betEnabled: true,
              betAmount: amount,
              betStatus: "COUNTERED",
              betProposedById: by,
            }
          : current,
      );
      setPendingAction(false);
      setError("");
    });

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
      if (reconnectInterval) clearInterval(reconnectInterval);
      if (rematchTimeoutRef.current) {
        clearTimeout(rematchTimeoutRef.current);
        rematchTimeoutRef.current = null;
      }
      if (chatAnnounceTimerRef.current) clearTimeout(chatAnnounceTimerRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId, router]);

  const stateMatchId = match?.matchId;
  const stateGameType = match?.gameType;
  const statePlayerColor = match?.playerColor;
  const stateDraughtsVariant = match?.draughtsVariant;
  const stateStatus = match?.status;
  const stateMoves = match?.moves ?? EMPTY_ONLINE_MOVES;
  const stateDrawRules = match?.drawRules;
  const boardMoves = useMemo(() => {
    if (
      !optimisticMove ||
      optimisticMove.matchId !== stateMatchId ||
      optimisticMove.ply !== stateMoves.length + 1
    ) {
      return stateMoves;
    }
    return [...stateMoves, optimisticMove.move];
  }, [stateMatchId, stateMoves, optimisticMove]);
  const chessGame = useMemo(
    () => (stateGameType === "CHESS" ? replayChess(boardMoves) : null),
    [stateGameType, boardMoves],
  );
  const draughtsPosition = useMemo(
    () =>
      stateGameType === "CHECKERS"
        ? replayDraughts(
            boardMoves,
            stateDraughtsVariant ?? "INTERNATIONAL",
          )
        : null,
    [stateGameType, stateDraughtsVariant, boardMoves],
  );
  const draughtsBefore = useMemo(
    () =>
      stateGameType === "CHECKERS" && boardMoves.length > 0
        ? replayDraughts(boardMoves.slice(0, -1), stateDraughtsVariant ?? "INTERNATIONAL")
        : null,
    [stateGameType, stateDraughtsVariant, boardMoves],
  );
  const lastChessMove = useMemo(() => chessGame?.history({ verbose: true }).at(-1) ?? null, [chessGame]);
  const motionCandidate = useMemo((): PlannedMotion | null => {
    if (
      !stateMatchId ||
      !lastMoveMotion ||
      lastMoveMotion.matchId !== stateMatchId ||
      lastMoveMotion.ply !== boardMoves.length
    ) return null;
    const id = `${lastMoveMotion.matchId}:${lastMoveMotion.moveId}`;
    const flip = statePlayerColor !== "w";
    if (stateGameType === "CHESS" && lastChessMove) {
      return planChessMove({
        id,
        instant: lastMoveMotion.instant === true,
        move: lastChessMove,
        renderPiece: renderChessGhost,
        toDisplay: (square) => {
          const r = 8 - Number(square[1]);
          const c = square.charCodeAt(0) - 97;
          return flip ? { r: 7 - r, c: 7 - c } : { r, c };
        },
      });
    }
    const ply0 = boardMoves.at(-1);
    if (stateGameType === "CHECKERS" && ply0?.kind === "CHECKERS" && draughtsBefore && draughtsPosition) {
      const n = draughtsPosition.board.length;
      return planDraughtsMove({
        id,
        instant: lastMoveMotion.instant === true,
        move: ply0,
        before: draughtsBefore,
        after: draughtsPosition,
        keyOf: coordinateKey,
        renderPiece: renderDraughtsGhost,
        toDisplay: ({ row, col }) => (flip ? { r: n - 1 - row, c: n - 1 - col } : { r: row, c: col }),
      });
    }
    return null;
  }, [stateMatchId, stateGameType, statePlayerColor, lastMoveMotion, boardMoves, lastChessMove, draughtsBefore, draughtsPosition]);

  // Pièces capturées accumulées sur tout l'historique (déposées de chaque côté du board).
  const allCapturedPieces = useMemo<{ w: DraughtsPiece[]; b: DraughtsPiece[] }>(() => {
    if (boardMoves.length === 0 || stateGameType !== "CHECKERS") return { w: [], b: [] };
    const variant = stateDraughtsVariant ?? "INTERNATIONAL";
    const result: { w: DraughtsPiece[]; b: DraughtsPiece[] } = { w: [], b: [] };
    let position = createDraughtsPosition(variant);
    for (const raw of boardMoves) {
      if (raw.kind !== "CHECKERS") continue;
      const move = raw as OnlineDraughtsPly;
      const before = position;
      position = applyDraughtsMove(position, move);
      const fromKey = coordinateKey(move.from);
      for (let r = 0; r < before.board.length; r += 1) {
        for (let c = 0; c < before.board[r].length; c += 1) {
          const key = `${r},${c}`;
          if (key === fromKey) continue;
          const p = before.board[r]?.[c];
          const p2 = position.board[r]?.[c];
          if (p && !p2) result[p.color].push(p);
        }
      }
    }
    return result;
  }, [stateGameType, stateDraughtsVariant, boardMoves]);

  const motion = usePieceMotion(
    motionCandidate,
    boardPrefs.animation !== "none" &&
      !prefersReducedMotion() &&
      lastMoveMotion?.animate === true,
  );

  const remainingPieceCount =
    stateGameType === "CHESS"
      ? chessGame?.board().flat().filter(Boolean).length ?? 0
      : draughtsPosition?.board.flat().filter(Boolean).length ?? 0;

  const chessLegalMoves = useMemo(
    () =>
      chessGame && !chessGame.isGameOver()
        ? chessGame.moves({ verbose: true })
        : [],
    [chessGame],
  );
  const draughtsLegalMoves = useMemo(
    () => (draughtsPosition ? getLegalDraughtsMoves(draughtsPosition) : []),
    [draughtsPosition],
  );
  const isYourTurn =
    match?.status === "IN_PROGRESS" &&
    (chessGame?.turn() ?? draughtsPosition?.turn) === match?.playerColor &&
    !pendingMove &&
    !pendingAction;
  // Règles de nullité envoyées par le serveur (valeurs par défaut le temps de les recevoir).
  const drawRules: DrawRules = match?.drawRules ?? DEFAULT_DRAW_RULES;
  const offerBlock =
    match && match.status === "IN_PROGRESS"
      ? drawOfferBlock({
          plies: match.moves.length,
          progressPercent: gameProgressPercent(match.gameType, match.draughtsVariant, remainingPieceCount),
          playerId: match.playerId,
          lastDecline: match.lastDrawDecline ?? null,
          rules: drawRules,
        })
      : null;
  // Compteurs officiels (répétition, coups de dames, finales) affichés pendant la partie.
  const drawCounters = useMemo(() => {
    if (stateGameType !== "CHECKERS" || stateStatus !== "IN_PROGRESS") return [];
    const variant = stateDraughtsVariant ?? "INTERNATIONAL";
    try {
      const state = draughtsDrawState(
        variant,
        stateMoves.filter(
          (ply): ply is Extract<OnlinePly, { kind: "CHECKERS" }> => ply.kind === "CHECKERS",
        ),
      );
      return draughtsDrawCounters(variant, state, stateDrawRules ?? DEFAULT_DRAW_RULES);
    } catch {
      return [];
    }
  }, [stateGameType, stateStatus, stateDraughtsVariant, stateMoves, stateDrawRules]);
  const drawProgress = useMemo(() => {
    if (drawCounters.length === 0) return null;
    const king = drawCounters.find((c) => c.rule === "KING_MOVES");
    return king ?? drawCounters[0];
  }, [drawCounters]);
  const opponentOfferedDraw = !!match?.drawOfferById && match.drawOfferById !== match.playerId;
  const canOfferDraw =
    match?.status === "IN_PROGRESS" &&
    (opponentOfferedDraw || (offerBlock === null && !match.drawOfferById)) &&
    socketConnected &&
    !pendingAction;

  const sendMove = useCallback(
    (move: OnlinePly, options?: { instant?: boolean }) => {
      if (!match || !isYourTurn || !socketConnected) return;
      const moveId = newClientId();
      const animate = shouldAnimateMove({
        isOwnMove: true,
        ownMoveAnimationsEnabled: match.ownMoveAnimationEnabled,
        boardAnimationsEnabled: true,
      });
      const optimistic: OptimisticMove = {
        matchId: match.matchId,
        moveId,
        ply: match.moves.length + 1,
        move,
        animate,
        instant: options?.instant === true,
      };
      optimisticMoveRef.current = optimistic;
      pendingMoveIdRef.current = moveId;
      setOptimisticMove(optimistic);
      setLastMoveMotion({
        matchId: match.matchId,
        moveId,
        playerId: match.playerId,
        ply: optimistic.ply,
        animate,
        instant: optimistic.instant,
      });
      setPendingMove(true);
      setSelectedSquare(null);
      setError("");
      // Son immédiat : le retour visuel/sonore du coup propre ne dépend pas du réseau.
      playPieceMoveSound();
      if (pendingMoveTimeoutRef.current) clearTimeout(pendingMoveTimeoutRef.current);
      pendingMoveTimeoutRef.current = setTimeout(() => {
        pendingMoveTimeoutRef.current = null;
        // Ni move_accepted, ni server_error, ni ack : le serveur n'a pas tranché.
        // Annulation propre de l'anticipation + resynchronisation officielle.
        if (pendingMoveIdRef.current !== moveId) return;
        pendingMoveIdRef.current = null;
        optimisticMoveRef.current = null;
        setOptimisticMove(null);
        setLastMoveMotion((current) => current?.moveId === moveId ? null : current);
        setPendingMove(false);
        setError("Validation du coup trop longue : resynchronisation en cours…");
        socketRef.current?.emit("join_match", { matchId: match.matchId });
      }, 10_000);
      socketRef.current?.emit(
        "make_move",
        { matchId: match.matchId, move, moveId, expectedPly: optimistic.ply },
        (result) => {
          if (result?.ok && pendingMoveTimeoutRef.current) {
            clearTimeout(pendingMoveTimeoutRef.current);
            pendingMoveTimeoutRef.current = null;
          }
        },
      );
    },
    [isYourTurn, match, socketConnected],
  );

  const offerDraw = () => {
    if (!match || !canOfferDraw) return;
    setPendingAction(true);
    setError("");
    socketRef.current?.emit("offer_draw", { matchId: match.matchId });
  };

  const respondToDrawOffer = (accept: boolean) => {
    if (!match || !match.drawOfferById || match.drawOfferById === match.playerId) {
      return;
    }
    setPendingAction(true);
    setError("");
    setDrawModalOpen(false);
    socketRef.current?.emit("respond_draw_offer", {
      matchId: match.matchId,
      accept,
    });
  };

  const resignMatch = () => {
    if (
      !match ||
      match.status !== "IN_PROGRESS" ||
      !socketConnected ||
      pendingAction
    ) {
      return;
    }
    setResignConfirmOpen(true);
  };

  const confirmResign = () => {
    setResignConfirmOpen(false);
    setPendingAction(true);
    setError("");
    socketRef.current?.emit("resign_match", { matchId: match!.matchId });
  };

  const leaveMatch = () => {
    if (
      !match ||
      match.status !== "IN_PROGRESS" ||
      !socketConnected ||
      pendingAction
    ) {
      return;
    }
    setLeaveConfirmOpen(true);
  };

  const confirmLeave = () => {
    setLeaveConfirmOpen(false);
    setPendingAction(true);
    setLeavingMatch(true);
    setError("");
    socketRef.current?.emit("leave_match", { matchId: match!.matchId });
  };

  const proposeBet = (amount: number) => {
    if (!match || !socketConnected || pendingAction) return;
    if (match.moves.length > 0) {
      setError("La mise ne peut être proposée qu'avant le premier coup.");
      return;
    }
    setPendingAction(true);
    setError("");
    socketRef.current?.emit("propose_bet", { matchId: match.matchId, amount });
  };

  const respondToBet = (accept: boolean) => {
    if (!match || !socketConnected || pendingAction) return;
    if (match.betStatus !== "PROPOSED" && match.betStatus !== "COUNTERED") return;
    setPendingAction(true);
    setError("");
    setBetModalOpen(false);
    socketRef.current?.emit(
      accept ? "accept_bet" : "reject_bet",
      { matchId: match.matchId },
    );
  };

  const counterBet = (amount: number) => {
    if (!match || !socketConnected || pendingAction) return;
    if (match.betStatus !== "PROPOSED" && match.betStatus !== "COUNTERED") return;
    setPendingAction(true);
    setError("");
    setBetModalOpen(false);
    socketRef.current?.emit("counter_bet", { matchId: match.matchId, amount });
  };

  const requestRematch = () => {
    if (!match || !socketConnected || rematchWaiting) return;
    setError("");
    setRematchWaiting(true);
    if (rematchTimeoutRef.current) clearTimeout(rematchTimeoutRef.current);
    rematchTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("cancel_rematch", { matchId: match.matchId });
      setRematchWaiting(false);
      setError("Le serveur n’a pas répondu à la demande. Vous pouvez réessayer.");
      rematchTimeoutRef.current = null;
    }, 65_000);
    socketRef.current?.emit("request_rematch", { matchId: match.matchId });
  };

  const quitAfterMatch = () => {
    if (rematchTimeoutRef.current) {
      clearTimeout(rematchTimeoutRef.current);
      rematchTimeoutRef.current = null;
    }
    if (match && rematchWaiting) {
      socketRef.current?.emit("cancel_rematch", { matchId: match.matchId });
    }
    router.push("/dashboard");
  };

  const selectChessSquare = useCallback(
    (square: Square) => {
      if (!isYourTurn || !chessGame) return;
      if (
        selectedSquare &&
        chessLegalMoves.some(
          (move) => move.from === selectedSquare && move.to === square,
        )
      ) {
        sendMove({
          kind: "CHESS",
          from: selectedSquare,
          to: square,
          ...(chessGame.get(selectedSquare as Square)?.type === "p" &&
          (square.endsWith("8") || square.endsWith("1"))
            ? { promotion: "q" }
            : {}),
        });
        return;
      }

      const piece = chessGame.get(square);
      if (piece?.color === match?.playerColor) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [chessGame, chessLegalMoves, isYourTurn, match?.playerColor, selectedSquare, sendMove],
  );

  const selectDraughtsSquare = useCallback(
    (coordinate: DraughtsCoordinate) => {
      if (!isYourTurn || !draughtsPosition) return;
      const key = coordinateKey(coordinate);
      const legalMove = draughtsLegalMoves.find(
        (move) =>
          coordinateKey(move.from) === selectedSquare &&
          coordinateKey(move.path[move.path.length - 1]!) === key,
      );
      if (legalMove) {
        sendMove({ kind: "CHECKERS", ...legalMove });
        return;
      }
      const piece = draughtsPosition.board[coordinate.row]?.[coordinate.col];
      setSelectedSquare(
        piece?.color === match?.playerColor ? key : null,
      );
    },
    [
      draughtsLegalMoves,
      draughtsPosition,
      isYourTurn,
      match?.playerColor,
      selectedSquare,
      sendMove,
    ],
  );

  const handleDrop = useCallback(
    (from: string, to: string) => {
      if (!isYourTurn || from === to) {
        return;
      }
      if (match?.gameType === "CHESS") {
        const source = SQUARES.find((square) => square === from);
        const destination = SQUARES.find((square) => square === to);
        if (!source || !destination) {
          return;
        }
        if (
          chessLegalMoves.some(
            (move) => move.from === source && move.to === destination,
          )
        ) {
          const piece = chessGame?.get(source);
          // Glisser déposé : la pièce est déjà sous le doigt — pas de rejeu depuis l'origine.
          sendMove({
            kind: "CHESS",
            from: source,
            to: destination,
            ...(piece?.type === "p" &&
            (destination.endsWith("8") || destination.endsWith("1"))
              ? { promotion: "q" }
              : {}),
          }, { instant: true });
        } else {
          selectChessSquare(source);
        }
      } else if (match?.gameType === "CHECKERS") {
        const [fromRow, fromCol] = from.split(",").map(Number);
        const [toRow, toCol] = to.split(",").map(Number);
        const source = { row: fromRow, col: fromCol };
        const destination = { row: toRow, col: toCol };
        const legalMove = draughtsLegalMoves.find(
          (move) =>
            coordinateKey(move.from) === coordinateKey(source) &&
            coordinateKey(move.path[move.path.length - 1]!) ===
              coordinateKey(destination),
        );
        if (legalMove) sendMove({ kind: "CHECKERS", ...legalMove }, { instant: true });
        else selectDraughtsSquare(source);
      }
    },
    [
      chessGame,
      chessLegalMoves,
      draughtsLegalMoves,
      isYourTurn,
      match,
      selectChessSquare,
      selectDraughtsSquare,
      sendMove,
    ],
  );
  const { drag, beginDrag, consumeClick } = useBoardPointerDrag(handleDrop);

  const result =
    match?.status === "FINISHED" ||
    (match?.status === "ABANDONED" && match.winnerId !== null)
      ? match.winnerId === null
        ? "draw"
        : match.winnerId === match.playerId
          ? "win"
          : "loss"
      : null;

  const moveList = useMemo(() => {
    if (!stateGameType) return [] as string[];
    if (stateGameType === "CHESS") return chessGame?.history() ?? [];
    const size = draughtsPosition?.board.length ?? 10;
    const squareNumber = ({ row, col }: { row: number; col: number }) =>
      row * (size / 2) + Math.floor(col / 2) + 1;
    return boardMoves.map((ply) =>
      ply.kind === "CHECKERS"
        ? `${squareNumber(ply.from)}${ply.captures.length ? "x" : "-"}${squareNumber(ply.path[ply.path.length - 1]!)}`
        : "",
    );
  }, [stateGameType, boardMoves, chessGame, draughtsPosition]);

  const moveListRef = useRef<HTMLOListElement>(null);
  const mobileMovesRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = moveListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
    const strip = mobileMovesRef.current;
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }, [moveList.length]);

  if (!match) {
    return (
      <section className="card mx-auto w-full max-w-md p-8 text-center animate-fade-in">
        <LoaderCircle className="mx-auto mb-4 size-8 animate-spin text-accent" />
        <h2 className="text-lg font-semibold">Connexion à la partie</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Synchronisation du plateau et des joueurs…
        </p>
        {!socketConnected && (
          <p className="mt-3 text-sm text-gold">Connexion au serveur en cours.</p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </section>
    );
  }

  const gameName = match.gameType === "CHESS" ? "Échecs" : "Dames";
  const mode = match.mode ?? "CASUAL";
  const modeLabel = mode === "MONEY" ? "Rémunérée" : mode === "RATED" ? "Classée" : "Amicale";
  const resultDescription =
    match.finishReason === "RESIGNATION"
      ? match.winnerId === match.playerId
        ? "Votre adversaire a abandonné."
        : "Vous avez abandonné la partie."
      : match.finishReason === "DISCONNECT_FORFEIT"
        ? match.winnerId === match.playerId
          ? "Votre adversaire ne s’est pas reconnecté à temps."
          : "Vous ne vous êtes pas reconnecté à temps."
        : match.finishReason === "TIME_OUT"
          ? match.winnerId === match.playerId
            ? "Votre adversaire a dépassé le temps imparti."
            : "Vous avez dépassé le temps imparti."
          : match.finishReason === "NO_SHOW"
            ? match.winnerId === match.playerId
              ? "Votre adversaire ne s’est pas présenté : victoire par forfait."
              : "Vous ne vous êtes pas présenté à temps : défaite par forfait."
          : match.finishReason === "DRAW_OFFER"
            ? "La proposition de match nul a été acceptée."
          : match.drawRule
            ? autoDrawMessage(match.drawRule, drawRules, match.draughtsVariant)
          : match.winnerId === null && chessGame?.isGameOver()
            ? chessGame.isStalemate()
              ? "Match nul : pat."
              : chessGame.isInsufficientMaterial()
                ? "Match nul : matériel insuffisant pour mater."
                : chessGame.isThreefoldRepetition()
                  ? "Match nul : la même position s’est répétée trois fois."
                  : "Match nul : 50 coups sans prise ni mouvement de pion."
            : "Le résultat de la partie a été enregistré côté serveur.";
  const pointsChange =
    typeof match.pointsChange === "number" && Number.isFinite(match.pointsChange)
      ? match.pointsChange
      : null;
  const pointsMessage =
    mode === "MONEY"
      ? "0 point"
      : pointsChange === null
        ? "Points non disponibles"
        : `${pointsChange > 0 ? "+" : ""}${pointsChange} point${Math.abs(pointsChange) === 1 ? "" : "s"}`;

  // Dernier coup : surbrillance (préférence du joueur).
  const boardSize = match.gameType === "CHESS" ? 8 : draughtsPosition?.board.length ?? 10;
  const plyCount = boardMoves.length;
  const lastPly = boardMoves.at(-1);
  let lastFrom: string | null = null;
  let lastTo: string | null = null;
  if (lastPly?.kind === "CHESS") {
    lastFrom = lastPly.from;
    lastTo = lastPly.to;
  } else if (lastPly?.kind === "CHECKERS") {
    lastFrom = coordinateKey(lastPly.from);
    lastTo = coordinateKey(lastPly.path[lastPly.path.length - 1]!);
  }
  const isLastSquare = (key: string) => boardPrefs.lastMove && (key === lastFrom || key === lastTo);

  const whiteToMove = (chessGame?.turn() ?? draughtsPosition?.turn) === "w";
  const selfTime = match.playerColor === "w" ? whiteTimeMs : blackTimeMs;
  const opponentTime = match.playerColor === "w" ? blackTimeMs : whiteTimeMs;
  const selfActive = match.status === "IN_PROGRESS" && whiteToMove === (match.playerColor === "w");
  const opponentActive = match.status === "IN_PROGRESS" && !selfActive;
  const chatAvailable = match.chatEnabled !== false;
  const showFriendlyStake =
    mode !== "MONEY" && match.status === "IN_PROGRESS" && match.moves.length === 0;

  // Outils de cadence (avant le premier coup) : visibles aussi sur mobile.
  const showTimeTools =
    match.status === "IN_PROGRESS" &&
    ((timeProposal !== null && timeProposalBy === match.playerId) ||
      (timeProposal === null && match.moves.length === 0 && mode === "CASUAL"));

  const respondToTime = (accept: boolean) => {
    setTimeModalOpen(false);
    socketRef.current?.emit("respond_time", { matchId: match.matchId, accept });
  };

  // Barre d'actions unique (mobile et ordinateur) : icône + libellé court, toujours lisible.
  const toolbarButton = "flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors disabled:opacity-40";
  const gameToolbar = (
    <div className="flex gap-1 rounded-2xl border border-line bg-surface p-1">
      <button
        type="button"
        disabled={!canOfferDraw}
        onClick={offerDraw}
        title={
          opponentOfferedDraw
            ? "Accepter le nul proposé par votre adversaire"
            : offerBlock?.kind === "TOO_EARLY"
              ? "Possible une fois que chaque joueur a joué"
              : offerBlock?.kind === "PROGRESS"
                ? `Possible à ${offerBlock.minPercent} % de la partie (actuellement ${offerBlock.progress} %)`
                : offerBlock?.kind === "COOLDOWN"
                  ? "Votre adversaire vient de refuser le nul"
                  : "Proposer le match nul à votre adversaire"
        }
        className={`${toolbarButton} ${opponentOfferedDraw ? "bg-gold/15 text-gold" : "text-ink-soft hover:bg-surface-2"}`}
      >
        <Handshake className="size-5" />
        {opponentOfferedDraw
          ? "Accepter nul"
          : match.drawOfferById === match.playerId
            ? "Nul proposé"
            : offerBlock?.kind === "COOLDOWN"
              ? `Nul (${Math.ceil(offerBlock.remainingPlies / 2)})`
              : "Nul"}
      </button>
      <button
        type="button"
        disabled={!socketConnected || pendingAction}
        onClick={resignMatch}
        className={`${toolbarButton} table-wood-btn text-xs font-bold border-none text-[#2B1A10]`}
      >
        <Flag className="size-5" />
        Abandon
      </button>
      <button
        type="button"
        disabled={!socketConnected || pendingAction || leavingMatch}
        onClick={leaveMatch}
        title="Quitter la salle (60 s pour revenir)"
        className={`${toolbarButton} table-wood-btn text-xs font-bold border-none text-[#2B1A10]`}
      >
        <LogOut className="size-5" />
        {leavingMatch ? "…" : "Quitter"}
      </button>
      {chatAvailable && (
        <button type="button" onClick={openChat} className={`${toolbarButton} relative text-ink-soft hover:bg-surface-2 lg:hidden`}>
          <MessageCircle className="size-5" />
          Chat
          {chatMessages.length > 0 && (
            <span className="absolute right-2 top-1 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-ink">
              {Math.min(chatMessages.length, 9)}
            </span>
          )}
        </button>
      )}
      <button
        type="button"
        onClick={() => setProposalsMenuOpen(!proposalsMenuOpen)}
        className={`${toolbarButton} relative text-ink-soft hover:bg-surface-2 lg:hidden`}
        aria-label="Propositions"
      >
        <MoreHorizontal className="size-5" />
        Plus
      </button>
    </div>
  );

  // Menu déroulant des propositions (mobile uniquement) — s'ouvre sous le bouton "Plus".
  const proposalsMenu =
    isMobile && proposalsMenuOpen && match?.status === "IN_PROGRESS" ? (
      <div className="fixed bottom-[76px] left-4 right-4 z-[50] flex flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-xl animate-rise">
        {canOfferDraw && (
          <button
            type="button"
            onClick={() => { offerDraw(); setProposalsMenuOpen(false); }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg hover:bg-surface-2 text-ink"
          >
            <span className="flex items-center gap-2">
              <Handshake className="size-4" /> {opponentOfferedDraw ? "Accepter nul" : match.drawOfferById === match.playerId ? "Nul proposé" : "Proposer nul"}
            </span>
            {offerBlock?.kind === "COOLDOWN" ? <span className="text-xs text-ink-muted">{Math.ceil(offerBlock.remainingPlies / 2)}</span> : null}
          </button>
        )}
        {showTimeTools && timeProposal === null && (
          <button
            type="button"
            onClick={() => { setProposalsMenuOpen(false); setProposeTimeModalOpen(true); }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg hover:bg-surface-2 text-ink"
            disabled={!socketConnected || pendingAction}
          >
            <span className="flex items-center gap-2">
              <Clock className="size-4" /> Proposer le temps
            </span>
          </button>
        )}
        {showFriendlyStake && match.moves.length === 0 && (
          <button
            type="button"
            onClick={() => { setProposalsMenuOpen(false); setProposeBetModalOpen(true); }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg hover:bg-surface-2 text-ink"
            disabled={
              !socketConnected ||
              pendingAction ||
              typeof match.pointsBalance !== "number" ||
              match.pointsBalance < 1 ||
              typeof match.opponentPointsBalance !== "number" ||
              match.opponentPointsBalance < 1
            }
          >
            <span className="flex items-center gap-2">
              <Swords className="size-4" /> Défi en points
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setProposalsMenuOpen(false)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm rounded-lg hover:bg-surface-2 text-ink-muted"
        >
          <X className="size-4" /> Fermer
        </button>
      </div>
    ) : null;

      {/* Mobile : modal proposition de cadence (joueur) */}
      {isMobile && proposeTimeModalOpen && match?.status === "IN_PROGRESS" && match.moves.length === 0 && mode === "CASUAL" && (
        <Modal title="Choisir la cadence" onClose={() => setProposeTimeModalOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            Sélectionnez le temps de réflexion par joueur.
          </p>
          <div className="flex flex-wrap gap-2">
            {[3, 5, 10, 15].map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => {
                  socketRef.current?.emit("propose_time", { matchId: match.matchId, minutes });
                  setProposeTimeModalOpen(false);
                }}
                className={`btn min-h-0 px-3 py-2 text-sm ${minutes === 15 ? "btn-primary" : "btn-ghost"}`}
              >
                {minutes} min
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setProposeTimeModalOpen(false)}
            className="mt-3 btn btn-ghost w-full shrink-0"
          >
            Annuler
          </button>
        </Modal>
      )}

      {/* Mobile : modal défi en points (joueur) */}
      {isMobile && proposeBetModalOpen && match?.status === "IN_PROGRESS" && match.moves.length === 0 && (
        <Modal title="Défi en points" onClose={() => setProposeBetModalOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            Votre solde :{" "}
            {typeof match.pointsBalance === "number" ? match.pointsBalance.toString() : "–"} pts
          </p>
          <div className="mb-3">
            <input
              type="number"
              min="1"
              placeholder="Montant en pts"
              ref={betAmountInputRef}
              defaultValue={betProposalAmount}
              onChange={(e) => setBetProposalAmount(e.target.value.replace(/\D/g, ""))}
              className="field w-full"
              disabled={!socketConnected || pendingAction}
            />
          </div>
          {typeof match.pointsBalance === "number" && match.pointsBalance < 1 && (
            <p className="mb-3 text-xs text-danger">Solde insuffisant pour proposer un défi.</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const amount = Number(betProposalAmount || betAmountInputRef.current?.value || 0);
                if (!Number.isInteger(amount) || amount < 1) return;
                proposeBet(amount);
                setProposeBetModalOpen(false);
                setBetProposalAmount("");
              }}
              disabled={
                !socketConnected ||
                pendingAction ||
                typeof match.pointsBalance !== "number" ||
                match.pointsBalance < 1
              }
              className="btn btn-primary flex-1"
            >
              Proposer
            </button>
            <button
              type="button"
              onClick={() => { setProposeBetModalOpen(false); }}
              className="btn btn-ghost flex-1"
            >
              Annuler
            </button>
          </div>
        </Modal>
      )}

      {/* Mobile : modal proposition de cadence (adversaire) */}
      const drawOfferPanel =
        match.status === "IN_PROGRESS" && match.drawOfferById ? (
          match.drawOfferById === match.playerId ? (
            <p role="status" className="card-muted px-3 py-2 text-sm text-gold">
              Proposition de nulle envoyée…
            </p>
          ) : (
            <div className="card-muted flex items-center justify-between gap-2 px-3 py-2">
              <p className="text-sm text-gold">Nulle proposée</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!socketConnected || pendingAction}
                  onClick={() => respondToDrawOffer(true)}
                  className="btn btn-primary min-h-0 px-3 py-1.5"
                >
                  <Check className="size-4" /> Accepter
                </button>
                <button
                  type="button"
                  disabled={!socketConnected || pendingAction}
                  onClick={() => respondToDrawOffer(false)}
                  className="btn btn-ghost min-h-0 px-3 py-1.5"
                  aria-label="Refuser la nulle"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          )
        ) : null;

  const playerStrip = (who: "self" | "opponent") => {
    const isSelf = who === "self";
    const time = isSelf ? selfTime : opponentTime;
    const active = isSelf ? selfActive : opponentActive;
    const color = isSelf ? match.playerColor : match.playerColor === "w" ? "b" : "w";
    const rating = isSelf ? match.eloBalance : match.opponentEloBalance;
    const low = typeof time === "number" && time <= 30_000;
    const Identity = isSelf ? "div" : "button";
    return (
      <div className="board-fit flex items-center justify-between gap-3 px-1">
        <Identity
          {...(isSelf
            ? {}
            : {
                type: "button" as const,
                onClick: () => setProfileOpen(true),
                "aria-label": `Voir le profil de ${match.opponentUsername}`,
                title: "Voir le profil",
              })}
          className={`flex min-w-0 items-center gap-2.5 text-left ${
            isSelf ? "" : "-m-1 rounded-xl p-1 transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          }`}
        >
          <span
            className={`flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${
              active ? "border-accent/50" : "border-line"
            } bg-surface-2`}
          >
            {!isSelf && match.opponentAvatar ? (
              match.opponentAvatar.startsWith("http") || match.opponentAvatar.startsWith("/") ? (
                <img src={match.opponentAvatar} alt="" className="size-full object-cover" />
              ) : (
                <span className="text-lg">{match.opponentAvatar}</span>
              )
            ) : (
              <UserRound className="size-4 text-ink-muted" />
            )}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate text-sm font-semibold">
              <span className="truncate">{isSelf ? "Vous" : match.opponentUsername}</span>
              <span
                aria-label={color === "w" ? "Blancs" : "Noirs"}
                className={`size-2.5 shrink-0 rounded-full border ${
                  color === "w" ? "border-zinc-300 bg-zinc-100" : "border-zinc-500 bg-zinc-900"
                }`}
              />
            </p>
            <p className="tabular text-xs text-ink-muted">
              {mode !== "CASUAL" && typeof rating === "number" ? `${rating} ELO` : modeLabel}
            </p>
          </div>
        </Identity>
          {(color === "w" ? supporterCounts.white : supporterCounts.black) > 0 && (
            <span
              className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-rose-500"
              title={`${color === "w" ? supporterCounts.white : supporterCounts.black} supporter(s)`}
            >
              <Heart className="size-3.5 fill-current" />
              {color === "w" ? supporterCounts.white : supporterCounts.black}
            </span>
          )}
        {time !== null && (
          <span
            className={`tabular rounded-lg px-3 py-1.5 font-mono text-lg font-semibold transition-colors ${
              active
                ? low
                  ? "bg-danger/20 text-danger"
                  : "bg-accent text-accent-ink"
                : "bg-surface-2 text-ink-muted"
            }`}
            aria-label={`Temps ${isSelf ? "restant" : "de l'adversaire"}`}
          >
            {formatClock(time)}
          </span>
        )}
        {time === null && active && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-accent">
            <span className="size-2 animate-pulse rounded-full bg-accent" />
            {isSelf ? "À vous" : "Réfléchit…"}
          </span>
        )}
      </div>
    );
  };

  return (
    <div data-game-room className="table-wood game-no-select grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* ── Colonne plateau ───────────────────────────────────────── */}
      <section className="flex min-h-[calc(100dvh-4.75rem-env(safe-area-inset-top))] min-w-0 flex-col items-center gap-1.5 animate-fade-in sm:gap-2 lg:min-h-0">
        {/* Mobile : bandeau d'informations sur une ligne + coups en défilement horizontal. */}
        <div className="board-fit flex items-center gap-2 px-1 text-xs text-ink-muted lg:hidden">
          <span className={`chip shrink-0 ${mode === "MONEY" ? "chip-money" : mode === "RATED" ? "chip-rated" : "chip-casual"}`}>
            {mode === "MONEY" ? <Coins className="size-3.5" /> : mode === "RATED" ? <Trophy className="size-3.5" /> : <Users className="size-3.5" />}
            {modeLabel}
            {mode === "MONEY" && match.stakeAmount ? ` · ${formatCfa(match.stakeAmount)}` : ""}
          </span>
          <span className="min-w-0 truncate">
            {gameName}
            {match.gameType === "CHECKERS" ? (match.draughtsVariant === "ENGLISH" ? " 8×8" : " 10×10") : ""}
            {" · "}
            {match.timeControlMinutes ?? 15} min
          </span>
          {match.tournamentId && (
            <Link href={`/tournois/${encodeURIComponent(match.tournamentId)}`} className="shrink-0 text-accent" aria-label="Voir le tournoi">
              <Trophy className="size-4" />
            </Link>
          )}
          <button type="button" onClick={() => setSettingsOpen(true)} className="ml-auto shrink-0 rounded-lg p-1 text-ink-muted hover:text-ink" aria-label="Réglages du plateau">
            <Settings2 className="size-4" />
          </button>
          <button type="button" onClick={enterBoardFullscreen} className="shrink-0 rounded-lg p-1 text-ink-muted hover:text-ink" aria-label="Afficher le plateau en plein écran" title="Plein écran">
            <Maximize2 className="size-4" />
          </button>
          <span className="shrink-0" aria-label={socketConnected ? "Connecté" : "Reconnexion en cours"}>
            {socketConnected ? <Wifi className="size-3.5 text-accent" /> : <WifiOff className="size-3.5 animate-pulse text-danger" />}
          </span>
        </div>
        {moveList.length > 0 && (
          <ol
            ref={mobileMovesRef}
            aria-label="Coups joués"
            className="board-fit scrollbar-none tabular flex max-w-full gap-2 overflow-x-auto whitespace-nowrap px-1 font-mono text-xs text-ink-muted [mask-image:linear-gradient(to_right,transparent,black_1.5rem)] hidden lg:block"
          >
            {moveList.map((move, i) => (
              <li key={i} className={i === moveList.length - 1 ? "font-semibold text-accent" : undefined}>
                {i % 2 === 0 && <span className="mr-0.5 text-ink-muted/70">{i / 2 + 1}.</span>}
                {move}
              </li>
            ))}
          </ol>
        )}

        {!match.tournamentId && <SessionScore matchId={match.matchId} status={match.status} selfId={match.playerId} />}

        {playerStrip("opponent")}

        {/* Pièces capturées par l'adversaire (côté haut du board) = pièces du joueur perdues */}
        {match.gameType === "CHECKERS" && (
          <div className="board-fit mb-1 px-2 hidden lg:block">
            <div className="flex items-center justify-end gap-1 px-1 py-0.5">
              <span className="text-[10px] text-ink-muted/60 font-medium">Adversaire</span>
              <div className="flex gap-1">
                {allCapturedPieces[match.playerColor]?.slice(0, 6).map((p, i) => (
                  <span
                    key={i}
                    className={`relative size-5 rounded-full border border-line shadow-sm flex items-center justify-center ${
                      p.color === "w" ? "bg-[#E8EBC4] text-[#2B1A10] border-[#2B1A10]" : "bg-[#333333] text-[#F7EFE3] border-[#333333]"
                    }`}
                  >
                    {p.king ? <Crown className="size-[60%]" /> : "●"}
                  </span>
                ))}
                {allCapturedPieces[match.playerColor]?.length > 6 && (
                  <span className="text-[10px] font-semibold text-ink-muted">+{(allCapturedPieces[match.playerColor] ?? []).length - 6}</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div
          ref={setBoardFullscreenElement}
          className={boardFullscreen ? "board-fullscreen" : "board-fit relative"}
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
          {boardFullscreen && lastChatAnnounce && (
            <div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-[calc(100vw-2rem)] text-center pointer-events-none"
            >
              <span
                className="inline-block px-2.5 py-1.5 rounded-lg bg-black/80 text-xs text-white truncate max-w-[calc(100vw-4rem)] shadow-lg"
                title={lastChatAnnounce.text}
              >
                {lastChatAnnounce.from === match.playerId ? "Vous" : match.opponentUsername}:{" "}
                {lastChatAnnounce.text.length > 70 ? `${lastChatAnnounce.text.slice(0, 70)}…` : lastChatAnnounce.text}
              </span>
            </div>
          )}
          <div
            ref={boardZoneRef}
            className={`board-touch-zone relative grid touch-none select-none overflow-hidden p-1 sm:p-1.5 table-wood-board-wrap table-wood-board bg-thot-board-bg ${boardFullscreen ? "fixed inset-0 z-[50] p-2" : ""}`}
            style={{
              "--board-cols": match.gameType === "CHESS" ? 8 : draughtsPosition?.board.length ?? 10,
              gridTemplateColumns: `repeat(${match.gameType === "CHESS" ? 8 : draughtsPosition?.board.length ?? 10}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${match.gameType === "CHESS" ? 8 : draughtsPosition?.board.length ?? 10}, minmax(0, 1fr))`,
            } as React.CSSProperties}
          >
            {match.gameType === "CHESS" && chessGame &&
              Array.from({ length: 64 }, (_, index) => {
                const displayRow = Math.floor(index / 8);
                const displayCol = index % 8;
                const row = match.playerColor === "w" ? displayRow : 7 - displayRow;
                const col = match.playerColor === "w" ? displayCol : 7 - displayCol;
                const square = `${String.fromCharCode(97 + col)}${8 - row}` as Square;
                const piece = chessGame.get(square);
                const isSelected = selectedSquare === square;
                const isDestination = chessLegalMoves.some(
                  (move) => move.from === selectedSquare && move.to === square,
                );
                const isLast = isLastSquare(square);
                const isCheckKing = chessGame.inCheck() && piece?.type === "k" && square === getKingSquare(chessGame, chessGame.turn() as "w" | "b");
                const light = (row + col) % 2 === 0;
                const isCaptureSquare = isDestination && piece !== null;
                return (
                  <button
                    key={square}
                    type="button"
                    data-square={square}
                    aria-label={`${square}${piece ? `, ${piece.color === "w" ? "blanche" : "noire"} ${piece.type}` : ""}`}
                    disabled={!isYourTurn}
                    onPointerDown={(event) => {
                      if (piece?.color !== match.playerColor || !isYourTurn) return;
                      setSelectedSquare(square);
                      beginDrag(event, square, piece.type, piece.color as "w" | "b", piece.type);
                    }}
                    onClick={() => {
                      if (!consumeClick()) selectChessSquare(square);
                    }}
                    className={[
                      "board-square relative flex aspect-square items-center justify-center touch-none select-none focus:z-10 focus:outline-none",
                      light ? "table-wood-square-light" : "table-wood-square-dark",
                      isSelected ? "is-selected" : "",
                      isLast ? "is-last-move" : "",
                      isCheckKing ? "is-check" : "",
                      isCaptureSquare ? "is-capture" : "",
                      isDestination && !isCaptureSquare ? "is-legal-move" : "",
                      isYourTurn ? "cursor-pointer" : "cursor-default",
                    ].filter(Boolean).join(" ")}
                  >
                    {piece && !motion.isHidden(square) && (
                      <span
                        key={motion.promotionKey === square ? `promo${lastMoveMotion?.moveId ?? plyCount}` : "p"}
                        className="relative z-[2] w-full h-full flex items-center justify-center overflow-hidden"
                      >
                        <ChessPieceSVG
                          color={piece.color as "w" | "b"}
                          type={piece.type}
                          size={isSelected ? 100 : 95}
                          className={`${isSelected ? "piece-selected" : ""} ${motion.promotionKey === square ? "piece-promote" : ""}`}
                        />
                      </span>
                    )}
                    {displayCol === 0 && (
                      <span className={`board-coord pointer-events-none absolute left-0.5 top-0.5 text-[9px] font-semibold sm:text-[10px] ${light ? "text-board-dark" : "text-board-light"}`}>
                        {8 - row}
                      </span>
                    )}
                    {displayRow === 7 && (
                      <span className={`board-coord pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-semibold sm:text-[10px] ${light ? "text-board-dark" : "text-board-light"}`}>
                        {String.fromCharCode(97 + col)}
                      </span>
                    )}
                  </button>
                );
              })}

            {match.gameType === "CHECKERS" && draughtsPosition &&
              draughtsPosition.board.flatMap((rowPieces, displayRow) =>
                rowPieces.map((_, displayCol) => {
                  const row = match.playerColor === "w" ? displayRow : boardSize - 1 - displayRow;
                  const col = match.playerColor === "w" ? displayCol : boardSize - 1 - displayCol;
                  const coordinate = { row, col };
                  const key = coordinateKey(coordinate);
                  const piece = draughtsPosition.board[row]?.[col];
                  const playable = (row + col) % 2 === 1;
                  const selected = selectedSquare === key;
                  const isDestination = draughtsLegalMoves.some(
                    (move) =>
                      coordinateKey(move.from) === selectedSquare &&
                      coordinateKey(move.path[move.path.length - 1]!) === key,
                  );
                  const canMoveFrom =
                    isYourTurn &&
                    piece?.color === match.playerColor &&
                    draughtsLegalMoves.some((move) => coordinateKey(move.from) === key);
                  return (
                    <button
                      key={key}
                      type="button"
                      data-square={key}
                      aria-label={`Case ${row + 1}, ${col + 1}${piece ? `, pion ${piece.color === "w" ? "blanc" : "noir"}${piece.king ? " dame" : ""}` : ""}`}
                      disabled={!playable || !isYourTurn}
                      onPointerDown={(event) => {
                        if (piece?.color !== match.playerColor || !isYourTurn) return;
                        setSelectedSquare(key);
                        beginDrag(event, key, piece.king ? "q" : "p", piece.color, piece.king ? "q" : "p");
                      }}
                      onClick={() => {
                        if (!consumeClick() && playable) selectDraughtsSquare(coordinate);
                      }}
                      className={[
                        "board-square relative flex aspect-square items-center justify-center touch-none select-none focus:z-10 focus:outline-none",
                        playable ? "table-wood-square-dark" : "table-wood-square-light",
                        selected ? "is-selected" : "",
                        isLastSquare(key) ? "is-last-move" : "",
                      ].join(" ")}
                    >
                      {playable && (
                        <span className="board-coord pointer-events-none absolute left-0.5 top-0 text-[8px] font-semibold leading-tight text-board-light/80 sm:text-[10px]">
                          {row * (boardSize / 2) + Math.floor(col / 2) + 1}
                        </span>
                      )}
                      {boardPrefs.legalMoves && isDestination && (
                        <span aria-hidden="true" className="absolute z-[1] size-[30%] rounded-full bg-accent-strong/70" />
                      )}
                       {piece && !motion.isHidden(key) && (
                         <span
                           key={motion.promotionKey === key ? `promo${lastMoveMotion?.moveId ?? plyCount}` : "p"}
                           className="relative z-[2] w-full h-full flex items-center justify-center overflow-hidden"
                         >
                           <span className="piece-container">
                             <span
                               className={[
                                 DRAUGHTS_DISC,
                                 draughtsColors(piece.color),
                                 "piece-base piece-disc",
                                 selected ? "piece-selected" : "",
                                 boardPrefs.legalMoves && canMoveFrom && !selected ? "ring-2 ring-accent/60" : "",
                               ].join(" ")}
                             >
                               {piece.king ? <Crown className={`size-1/2 ${motion.promotionKey === key ? "crown-appear" : ""}`} /> : null}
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

        {/* Pièces capturées par le joueur (côté bas du board) = pièces adversaires gagnées */}
        {match.gameType === "CHECKERS" && (
          <div className="board-fit mb-1 px-2 hidden lg:block">
            <div className="flex items-center justify-start gap-1 px-1 py-0.5">
              <span className="text-[10px] text-ink-muted/60 font-medium">Vous</span>
              <div className="flex gap-1">
                {allCapturedPieces[match.playerColor === "w" ? "b" : "w"]?.slice(0, 6).map((p, i) => (
                  <span
                    key={i}
                    className={`relative size-5 rounded-full border border-line shadow-sm flex items-center justify-center ${
                      p.color === "w" ? "bg-[#E8EBC4] text-[#2B1A10] border-[#2B1A10]" : "bg-[#333333] text-[#F7EFE3] border-[#333333]"
                    }`}
                  >
                    {p.king ? <Crown className="size-[60%]" /> : "●"}
                  </span>
                ))}
                {allCapturedPieces[match.playerColor === "w" ? "b" : "w"]?.length > 6 && (
                  <span className="text-[10px] font-semibold text-ink-muted">+{(allCapturedPieces[match.playerColor === "w" ? "b" : "w"] ?? []).length - 6}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {playerStrip("self")}

        {/* Mobile/tablette : barre d'actions collée en bas de l'écran, toujours visible. */}
        {/* Messages (toutes tailles d'écran) */}
        <div className="board-fit space-y-2 empty:hidden">
          {error && (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          {networkNotice && (
            <p role="status" className="rounded-xl border border-gold/25 bg-gold/10 px-3 py-2 text-sm text-gold">
              {networkNotice}
              {reconnectSeconds > 0 && ` ${reconnectSeconds} s.`}
            </p>
          )}
        </div>

        {match.status === "IN_PROGRESS" && (
          <div className="board-fit sticky bottom-0 z-30 mt-auto space-y-1.5 rounded-t-2xl bg-canvas/95 pb-[calc(0.25rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md lg:hidden">
            {gameToolbar}
            {proposalsMenu}
          </div>
        )}
      
      {/* Top progress bar spanning game room (draw progress) */}
      {drawProgress && match.status === "IN_PROGRESS" && (
        <div className="board-fit sticky top-0 z-40 mt-3 px-3">
          <div className="card-muted rounded-xl border border-line px-3 py-2 text-xs text-ink-muted">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span>{drawProgress.label}</span>
              <span className="tabular font-semibold">{drawProgress.current}/{drawProgress.limit}</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-gold/70 transition-[width]"
                style={{ width: `${Math.min(100, (drawProgress.current / drawProgress.limit) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

        <DragGhost
          drag={drag}
          portalTarget={boardFullscreen ? boardFullscreenElement : null}
        >
          {match.gameType === "CHECKERS"
            ? renderDraughtsGhost({ color: match.playerColor, king: drag?.piece === "♛" })
            : drag && (
                <ChessPieceSVG
                  color={drag.color}
                  type={drag.type}
                  size={drag.size}
                />
              )}
        </DragGhost>
      </section>

      {/* ── Panneau latéral : informations secondaires ────────────── */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:self-start lg:overflow-y-auto">
        <div className={`card p-4 ${showTimeTools ? "" : "hidden lg:block"}`}>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`chip ${mode === "MONEY" ? "chip-money" : mode === "RATED" ? "chip-rated" : "chip-casual"}`}
            >
              {mode === "MONEY" ? <Coins className="size-3.5" /> : mode === "RATED" ? <Trophy className="size-3.5" /> : <Users className="size-3.5" />}
              {modeLabel}
              {mode === "MONEY" && match.stakeAmount ? ` · ${formatCfa(match.stakeAmount)}` : ""}
            </span>
            {match.tournamentId && (
              <Link href={`/tournois/${encodeURIComponent(match.tournamentId)}`} className="chip hover:text-ink">
                <Trophy className="size-3.5" /> Tournoi
              </Link>
            )}
            <button type="button" onClick={() => setSettingsOpen(true)} className="ml-auto rounded-lg p-1 text-ink-muted hover:text-ink" aria-label="Réglages du plateau" title="Réglages du plateau">
              <Settings2 className="size-4" />
            </button>
            <span className="flex items-center gap-1.5 text-xs text-ink-muted">
              {socketConnected ? <Wifi className="size-3.5 text-accent" /> : <WifiOff className="size-3.5 text-danger" />}
              {socketConnected ? "Connecté" : "Reconnexion…"}
            </span>
          </div>
          <p className="mt-3 text-sm font-semibold">
            {gameName}
            {match.gameType === "CHECKERS" && (
              <span className="font-normal text-ink-muted">
                {" "}· {match.draughtsVariant === "ENGLISH" ? "anglaises 8×8" : "internationales 10×10"}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {match.timeControlMinutes ?? 15} min par joueur
            {" · "}
            {mode === "MONEY"
              ? "points argent uniquement"
              : mode === "RATED"
                ? "compte pour votre ELO"
                : "n’affecte pas votre ELO"}
          </p>

          {timeProposal !== null && timeProposalBy && (
            <div className="card-muted mt-3 flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="flex items-center gap-1.5">
                <Clock className="size-4 text-gold" /> {timeProposal} min proposées
              </span>
              {timeProposalBy === match.playerId ? (
                <span className="text-xs text-ink-muted">En attente…</span>
              ) : (
                <span className="flex gap-1.5">
                  <button type="button" onClick={() => respondToTime(true)} className="btn btn-primary min-h-0 px-2.5 py-1 text-xs">Oui</button>
                  <button type="button" onClick={() => respondToTime(false)} className="btn btn-ghost min-h-0 px-2.5 py-1 text-xs">Non</button>
                </span>
              )}
            </div>
          )}
          {timeProposal === null && match.status === "IN_PROGRESS" && match.moves.length === 0 && mode === "CASUAL" && (
            <div className="mt-3">
              <p className="eyebrow mb-1.5">Proposer une cadence</p>
              <div className="flex flex-wrap gap-1.5">
                {[3, 5, 10, 15].map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => socketRef.current?.emit("propose_time", { matchId: match.matchId, minutes })}
                    className="btn btn-ghost min-h-0 px-2.5 py-1 text-xs"
                  >
                    {minutes} min
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {match.status === "IN_PROGRESS" && (
          <div className="card hidden space-y-2 p-3 lg:block">
            <p className="eyebrow px-1">Actions de la partie</p>
            {drawOfferPanel}
            {gameToolbar}
          </div>
        )}

        {showFriendlyStake && (
          <details id="defi-points" className="card group scroll-mt-20 p-4" open={match.betStatus === "PROPOSED" || match.betStatus === "COUNTERED"}>
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <Swords className="size-4 text-accent" /> Défi en points classiques
              </span>
              <ChevronDown className="size-4 text-ink-muted transition group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-xs text-ink-muted">
              Facultatif, avant le premier coup. Aucune valeur monétaire.
            </p>
            {(match.betStatus === "PROPOSED" || match.betStatus === "COUNTERED") &&
            match.betAmount !== null &&
            match.betProposedById ? (
              match.betProposedById === match.playerId ? (
                <div className="mt-3 space-y-2">
                  <p role="status" className="text-sm text-gold">
                    Défi de {match.betAmount} pts en attente de réponse.
                  </p>
                  {match.betStatus === "COUNTERED" && (
                    <button type="button" disabled={!socketConnected || pendingAction} onClick={() => respondToBet(false)} className="btn btn-ghost w-full">
                      Annuler
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <p className="text-sm text-gold">
                    {match.betStatus === "COUNTERED" ? "Contre-proposition" : "Défi proposé"} : {match.betAmount} pts
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={!socketConnected || pendingAction} onClick={() => respondToBet(true)} className="btn btn-primary">
                      <Check className="size-4" /> Accepter
                    </button>
                    <button type="button" disabled={!socketConnected || pendingAction} onClick={() => respondToBet(false)} className="btn btn-ghost">
                      <X className="size-4" /> Refuser
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input type="number" min="1" placeholder="Autre montant" ref={counterBetAmountInputRef} className="field" disabled={!socketConnected || pendingAction} />
                    <button
                      type="button"
                      disabled={!socketConnected || pendingAction}
                      onClick={() => {
                        const amount = Number(counterBetAmountInputRef.current?.value ?? 0);
                        if (Number.isInteger(amount) && amount >= 1) counterBet(amount);
                      }}
                      className="btn btn-ghost shrink-0"
                    >
                      Relancer
                    </button>
                  </div>
                </div>
              )
            ) : match.betStatus === "ACCEPTED" ? (
              <p className="mt-3 text-sm text-accent">Défi accepté : {match.betAmount} pts chacun.</p>
            ) : (
              <div className="mt-3 flex gap-2">
                <input type="number" min="1" placeholder="Montant" ref={betAmountInputRef} className="field" disabled={!socketConnected || pendingAction} />
                <button
                  type="button"
                  disabled={
                    !socketConnected ||
                    pendingAction ||
                    typeof match.pointsBalance !== "number" ||
                    match.pointsBalance < 1 ||
                    typeof match.opponentPointsBalance !== "number" ||
                    match.opponentPointsBalance < 1
                  }
                  onClick={() => {
                    const amount = Number(betAmountInputRef.current?.value ?? 0);
                    if (Number.isInteger(amount) && amount >= 1) proposeBet(amount);
                  }}
                  className="btn btn-primary shrink-0"
                >
                  Proposer
                </button>
              </div>
            )}
            <p className="mt-2 text-xs text-ink-muted tabular">
              Votre solde : {typeof match.pointsBalance === "number" ? match.pointsBalance : "—"} pts
            </p>
          </details>
        )}

        <div className="card hidden min-h-0 flex-col p-4 lg:flex">
          <p className="eyebrow flex items-center gap-1.5">
            <History className="size-3.5" /> Coups ({boardMoves.length})
          </p>
          {moveList.length === 0 ? (
            <p className="mt-2 text-xs text-ink-muted">La partie n’a pas encore commencé.</p>
          ) : (
            <ol
              ref={moveListRef}
              className="tabular mt-2 grid max-h-44 grid-cols-[2rem_1fr_1fr] gap-x-2 gap-y-0.5 overflow-y-auto font-mono text-xs lg:max-h-56"
            >
              {Array.from({ length: Math.ceil(moveList.length / 2) }, (_, i) => (
                <li key={i} className="contents">
                  <span className="text-ink-muted">{i + 1}.</span>
                  <span className={i * 2 === moveList.length - 1 ? "text-accent" : ""}>{moveList[i * 2]}</span>
                  <span className={i * 2 + 1 === moveList.length - 1 ? "text-accent" : ""}>{moveList[i * 2 + 1] ?? ""}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {chatAvailable && (
          <div className="card hidden min-h-[220px] flex-1 flex-col p-4 lg:flex">
            <div className="flex items-center justify-between">
              <p className="eyebrow flex items-center gap-1.5">
                <MessageCircle className="size-3.5" /> Chat
              </p>
              <button type="button" onClick={openChat} className="text-xs text-ink-muted hover:text-ink">
                Agrandir
              </button>
            </div>
            <div id="chat-mini-messages" className="mt-2 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-ink-muted">Aucun message.</p>
              ) : (
                chatMessages.slice(-30).map((m) => (
                  <p key={m.id} className="text-sm leading-5">
                    <span className={`font-semibold ${m.from === match.playerId ? "text-accent" : "text-gold"}`}>
                      {m.from === match.playerId ? "Vous" : match.opponentUsername}
                    </span>{" "}
                    <span className="break-words text-ink-soft">{m.text}</span>
                  </p>
                ))
              )}
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                sendChatMessage();
              }}
            >
              <input
                type="text"
                value={chatInput}
                maxLength={500}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message…"
                className="field"
                disabled={!socketConnected}
              />
              <button type="submit" disabled={!chatInput.trim() || !socketConnected} className="btn btn-primary shrink-0 px-3" aria-label="Envoyer">
                <Send className="size-4" />
              </button>
            </form>
          </div>
        )}

        {match.status !== "IN_PROGRESS" && (
          <Link href="/match/en-ligne" className="btn btn-ghost">
            <ArrowLeft className="size-4" /> Matchmaking
          </Link>
        )}
      </aside>

      {chatOpen && chatAvailable && (
        <div
          className={`fixed inset-x-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4 ${chatViewport ? "" : "top-0 h-dvh"}`}
          // Toujours au-dessus du clavier : la fenêtre suit la zone visible de l'écran.
          style={chatViewport ? { top: chatViewport.top, height: chatViewport.height } : undefined}
          onClick={() => setChatOpen(false)}
        >
          <section
            className="card flex max-h-[min(80dvh,calc(100%-0.5rem))] w-full max-w-lg flex-col rounded-b-none p-4 animate-rise sm:rounded-b-[var(--radius-card)] sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Chat — {match.opponentUsername}</h2>
              <button type="button" onClick={() => setChatOpen(false)} className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-3 hover:text-ink" aria-label="Fermer">
                <X className="size-5" />
              </button>
            </div>
            <div ref={chatContainerRef} className="mb-2 min-h-16 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1">
              {chatMessages.length === 0 ? (
                <p className="text-center text-xs text-ink-muted">Aucun message pour l’instant.</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.from === match.playerId ? "justify-end" : "justify-start"}`}>
                    <div className="max-w-[85%]">
                      <span
                        className={`inline-block break-words rounded-2xl px-3 py-1.5 text-sm ${
                          m.from === match.playerId ? "bg-accent/20 text-ink" : "bg-surface-3 text-ink"
                        }`}
                      >
                        {m.text}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-ink-muted">
                        {m.pending ? "Envoi…" : new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="scrollbar-none mb-2 flex gap-1 overflow-x-auto">
              {["👍", "👏", "😄", "😮", "🤝", "🔥", "😅", "🙏"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  // Garde le curseur (et le clavier) dans le champ de saisie.
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setChatInput((prev) => prev + emoji);
                    chatInputRef.current?.focus({ preventScroll: true });
                  }}
                  className="shrink-0 rounded-lg px-1.5 py-0.5 text-lg hover:bg-surface-3"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                sendChatMessage();
              }}
            >
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                maxLength={500}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Écrire un message…"
                // 16 px : évite le zoom automatique de l'iPhone à la saisie.
                className="field text-base"
                enterKeyHint="send"
                autoComplete="off"
                disabled={!socketConnected}
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || !socketConnected}
                // Envoyer sans fermer le clavier : le champ garde le curseur.
                onPointerDown={(event) => event.preventDefault()}
                className="btn btn-primary shrink-0"
                aria-label="Envoyer"
              >
                <Send className="size-4" />
              </button>
            </form>
          </section>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal
          prefs={boardPrefs}
          onClose={() => setSettingsOpen(false)}
          onConfirm={(newPrefs) => {
            updateBoardPrefs(newPrefs);
            window.location.reload();
          }}
        />
      )}

      {rematchWaiting && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
          <section role="dialog" aria-modal="true" aria-labelledby="rematch-waiting-title" className="card w-full max-w-md p-7 text-center animate-rise">
            <LoaderCircle className="mx-auto size-9 animate-spin text-accent" />
            <h2 id="rematch-waiting-title" className="mt-5 text-xl font-semibold">Revanche demandée</h2>
            <p className="mt-2 text-sm text-ink-muted">
              La partie redémarre dès que {match.opponentUsername} accepte.
              {mode === "MONEY" && match.stakeAmount ? ` Une nouvelle mise de ${formatCfa(match.stakeAmount)} sera bloquée.` : ""}
            </p>
            <button type="button" onClick={quitAfterMatch} className="btn btn-ghost mt-6 w-full">
              <LogOut size={16} /> Quitter
            </button>
          </section>
        </div>
      )}

      {match.status === "ABORTED" && !rematchWaiting && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
          <section role="dialog" aria-modal="true" className="card w-full max-w-md p-7 text-center animate-rise">
            <h2 className="text-xl font-semibold">Partie annulée</h2>
            <p className="mt-2 text-sm text-ink-muted">
              La partie s’est arrêtée avant de vraiment commencer : aucun point, aucun ELO
              {mode === "MONEY" ? " et les mises ont été intégralement rendues" : ""}.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Link href="/match/en-ligne" className="btn btn-primary">Nouvelle recherche</Link>
              <button type="button" onClick={quitAfterMatch} className="btn btn-ghost">Accueil</button>
            </div>
          </section>
        </div>
      )}

      {profileOpen && <OpponentProfileModal matchId={match.matchId} onClose={closeProfile} />}

      {/* Mobile : modal proposition de nulle (adversaire) */}
      {isMobile && drawModalOpen && match?.drawOfferById && match.drawOfferById !== match.playerId && (
        <Modal title="Match nul proposé" onClose={() => setDrawModalOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            {match.opponentUsername} vous propose le match nul.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { respondToDrawOffer(true); setDrawModalOpen(false); }}
              className="btn btn-primary flex-1"
            >
              <Check className="size-4" /> Accepter
            </button>
            <button
              type="button"
              onClick={() => { respondToDrawOffer(false); setDrawModalOpen(false); }}
              className="btn btn-ghost flex-1"
            >
              <X className="size-4" /> Refuser
            </button>
          </div>
        </Modal>
      )}

      {/* Mobile : modal proposition de cadence (adversaire) */}
      {isMobile && timeModalOpen && timeProposal !== null && timeProposalBy && timeProposalBy !== match.playerId && (
        <Modal title="Proposition de cadence" onClose={() => setTimeModalOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            {match.opponentUsername} propose {timeProposal} min par joueur.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { respondToTime(true); setTimeModalOpen(false); }}
              className="btn btn-primary flex-1"
            >
              Oui
            </button>
            <button
              type="button"
              onClick={() => { respondToTime(false); setTimeModalOpen(false); }}
              className="btn btn-ghost flex-1"
            >
              Non
            </button>
          </div>
        </Modal>
      )}

      {/* Mobile : modal défi en points (adversaire) */}
      {isMobile && betModalOpen && match?.betStatus === "PROPOSED" && match.betProposedById && match.betProposedById !== match.playerId && (
        <Modal title="Défi en points" onClose={() => setBetModalOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            {match.opponentUsername} vous défie pour {match.betAmount} pts.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { respondToBet(true); setBetModalOpen(false); }}
              className="btn btn-primary flex-1"
            >
              <Check className="size-4" /> Accepter
            </button>
            <button
              type="button"
              onClick={() => { respondToBet(false); setBetModalOpen(false); }}
              className="btn btn-ghost flex-1"
            >
              <X className="size-4" /> Refuser
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <input
              type="number"
              min="1"
              placeholder="Contre-proposition"
              ref={counterBetAmountInputRef}
              className="field flex-1"
              disabled={!socketConnected || pendingAction}
            />
            <button
              type="button"
              onClick={() => {
                const amount = Number(counterBetAmountInputRef.current?.value ?? 0);
                if (Number.isInteger(amount) && amount >= 1) { counterBet(amount); setBetModalOpen(false); }
              }}
              className="btn btn-ghost shrink-0"
            >
              Relancer
            </button>
          </div>
        </Modal>
      )}

      {resignConfirmOpen && match?.status === "IN_PROGRESS" && (
        <Modal title="Confirmer l’abandon" onClose={() => setResignConfirmOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            Votre adversaire remportera la partie immédiatement. Cette action est irréversible.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setResignConfirmOpen(false)} className="btn btn-ghost flex-1">
              Annuler
            </button>
            <button type="button" onClick={confirmResign} className="btn btn-danger flex-1">
              Abandonner
            </button>
          </div>
        </Modal>
      )}

      {leaveConfirmOpen && match?.status === "IN_PROGRESS" && (
        <Modal title="Quitter la partie" onClose={() => setLeaveConfirmOpen(false)} wide>
          <p className="mb-4 text-sm text-ink">
            Votre adversaire gagnera si vous ne revenez pas dans les 60 secondes.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setLeaveConfirmOpen(false)} className="btn btn-ghost flex-1">
              Rester
            </button>
            <button type="button" onClick={confirmLeave} className="btn btn-danger flex-1">
              Quitter
            </button>
          </div>
        </Modal>
      )}

      {result && !rematchWaiting && (
        <GameResultModal
          result={result}
          gameName={`${gameName} en ligne`}
          modeLabel={modeLabel}
          onNewGame={
            match.tournamentId
              ? () => router.push(`/tournois/${encodeURIComponent(match.tournamentId!)}`)
              : requestRematch
          }
          newGameLabel={match.tournamentId ? "Retour au tournoi" : undefined}
          onQuit={quitAfterMatch}
          description={resultDescription}
          pointsMessage={pointsMessage}
          pointsChange={mode === "MONEY" ? 0 : pointsChange}
          pointsBalance={match.pointsBalance}
          pointsOpponentName={match.opponentUsername}
          pointsOpponentChange={mode === "MONEY" ? 0 : match.opponentPointsChange}
          pointsOpponentBalance={match.opponentPointsBalance}
          showElo={mode === "RATED" || (match.eloChange ?? 0) !== 0}
          eloChange={match.eloChange}
          eloBalance={match.eloBalance}
          eloOpponentChange={match.opponentEloChange}
          eloOpponentBalance={match.opponentEloBalance}
          moneyChange={mode === "MONEY" ? match.moneyChange ?? 0 : null}
          moneyCommission={match.moneyCommission}
          actionError={error}
        />
      )}
    </div>
  );
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatCfa(value: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(value)} FCFA`;
}
