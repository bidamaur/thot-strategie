"use client";

import { useEffect, useId, useState, type CSSProperties } from "react";
import type { PieceSymbol } from "chess.js";
import type { ChessPieceColor } from "./chess-piece-models";

type ChessColor = "w" | "b";

interface ChessPieceSVGProps {
  color: ChessColor;
  type: PieceSymbol;
  size?: number;
  className?: string;
}

const WOOD = {
  w: {
    light: "#FFFDF8",
    mid: "#F5EFE0",
    dark: "#E3D8BE",
    shadow: "#C9B98E",
    base: "#D4C7A8",
    rim: "#FFFFFF",
  },
  b: {
    light: "#5A4A3E",
    mid: "#2E241E",
    dark: "#1A130E",
    shadow: "#0F0A07",
    base: "#251B16",
    rim: "#4A3A30",
  },
} as const;

interface PieceGradientIds {
  body: string;
  shade: string;
  contact: string;
}

interface ChessPieceAtlas {
  image: string;
  spritePosition: (color: ChessPieceColor, type: PieceSymbol) => {
    backgroundSize: string;
    backgroundPosition: string;
  };
}

let chessPieceAtlasPromise: Promise<ChessPieceAtlas | null> | undefined;

function loadChessPieceAtlas() {
  if (!chessPieceAtlasPromise) {
    chessPieceAtlasPromise = import("./chess-piece-models").then(async (models) => {
      const image = await models.renderChessPieceAtlas();
      return image ? { image, spritePosition: models.chessPieceSpritePosition } : null;
    });
  }
  return chessPieceAtlasPromise;
}

function renderBase(color: ChessColor, ids: PieceGradientIds) {
  const c = WOOD[color];

  return (
    <>
      <ellipse cx="50" cy="84" rx="29" ry="13" fill={c.base} />
      <ellipse cx="50" cy="84" rx="29" ry="13" fill={`url(#${ids.shade})`} opacity="0.35" />
      <ellipse cx="50" cy="76" rx="27" ry="11" fill="none" stroke={c.light} strokeWidth="1.5" opacity="0.5" />
      <ellipse cx="50" cy="92" rx="27" ry="11" fill="none" stroke={c.dark} strokeWidth="1" opacity="0.4" />
    </>
  );
}

function renderPieceBody(color: ChessColor, type: PieceSymbol, bodyGradientId: string) {
  const c = WOOD[color];
  const outline = color === "w" ? "#1A120E" : "#FFFFFF";
  const body = `url(#${bodyGradientId})`;

  switch (type) {
    case "k":
      return (
        <>
          <path d="M 28 74 Q 38 64 48 62 Q 58 64 68 74 L 72 50 Q 62 38 50 32 Q 38 38 28 50 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 28 74 Q 38 64 48 62 Q 58 64 68 74" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.5" />
          <ellipse cx="50" cy="62" rx="22" ry="7" fill={c.dark} opacity="0.5" />
          <ellipse cx="50" cy="62" rx="22" ry="7" fill="none" stroke={c.light} strokeWidth="1" opacity="0.3" />
          <path d="M 28 54 L 30 46 Q 32 42 36 42 L 38 48 Q 40 44 44 44 Q 48 44 50 48 Q 52 44 56 44 Q 58 48 60 42 Q 64 42 66 46 L 68 54 Q 50 60 28 54 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 30 46 Q 40 42 50 46 Q 60 42 66 46" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <path d="M 46 34 L 54 34 M 50 30 L 50 38" stroke={c.rim} strokeWidth="3" strokeLinecap="round" />
          <path d="M 46 34 L 54 34 M 50 30 L 50 38" stroke={c.shadow} strokeWidth="1" opacity="0.3" />
        </>
      );
    case "q":
      return (
        <>
          <path d="M 26 76 Q 38 66 48 64 Q 58 66 70 76 L 74 52 Q 64 40 50 34 Q 36 40 26 52 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 26 76 Q 38 66 48 64 Q 58 66 70 76" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.5" />
          <ellipse cx="50" cy="60" rx="20" ry="7" fill={c.dark} opacity="0.55" />
          <path d="M 24 56 L 26 48 Q 28 44 30 44 L 32 50 Q 34 46 38 46 Q 42 46 44 50 Q 46 46 50 46 Q 54 46 56 50 Q 58 44 60 44 Q 62 48 64 56 L 66 56 Q 50 62 24 56 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 26 48 Q 40 44 54 48 Q 68 44 70 48" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <circle cx="50" cy="46" r="3.5" fill={c.light} />
          <circle cx="47" cy="45.5" r="1.2" fill="#FFFFFF" opacity="0.8" />
        </>
      );
    case "r":
      return (
        <>
          <path d="M 24 76 Q 28 66 28 48 Q 28 42 32 42 L 68 42 Q 72 42 72 48 Q 72 66 76 76 Q 72 86 50 86 Q 28 86 24 76 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 32 42 Q 50 42 68 42" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <ellipse cx="50" cy="44" rx="20" ry="3" fill={c.dark} opacity="0.4" />
          <path d="M 26 42 V 32 H 38 V 42 M 50 42 V 32 H 62 V 42 M 74 42 V 32 H 86 V 42" fill={c.dark} stroke={c.light} strokeWidth="1" />
          <path d="M 36 46 Q 40 42 44 46 M 56 46 Q 60 42 64 46" fill="none" stroke={c.light} strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </>
      );
    case "b":
      return (
        <>
          <path d="M 28 76 Q 40 66 50 64 Q 60 66 72 76 L 74 52 Q 64 40 50 34 Q 36 40 26 52 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 28 76 Q 40 66 50 64 Q 60 66 72 76" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.5" />
          <ellipse cx="50" cy="58" rx="19" ry="6" fill={c.dark} opacity="0.55" />
          <path d="M 28 54 Q 38 42 50 36 Q 62 42 72 54 Q 62 58 50 60 Q 38 58 28 54 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 28 54 Q 40 46 52 54 Q 64 46 72 54" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <path d="M 44 38 L 56 38 Q 54 44 48 46 Q 42 44 46 38 Z" fill={c.shadow} opacity="0.45" />
          <path d="M 44 38 L 56 38 Q 54 44 48 46 Q 42 44 46 38 Z" fill="none" stroke={c.light} strokeWidth="1" opacity="0.3" />
          <circle cx="50" cy="36" r="2.5" fill={c.light} />
        </>
      );
    case "n":
      return (
        <>
          <path d="M 26 76 Q 40 66 50 64 Q 60 66 74 76 L 76 58 Q 72 46 62 42 Q 54 38 46 40 Q 38 42 32 52 Q 30 60 30 76 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 26 76 Q 40 66 50 64 Q 60 66 74 76" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.5" />
          <ellipse cx="50" cy="56" rx="17" ry="6" fill={c.dark} opacity="0.55" />
          <path d="M 44 40 Q 54 34 66 40 Q 72 46 70 56 Q 68 62 60 60 Q 52 60 46 54 Q 42 46 44 40 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 44 40 Q 54 34 66 40 Q 70 46 68 56" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <path d="M 50 34 Q 54 30 58 34 Q 56 38 54 38 Z" fill={c.dark} opacity="0.7" />
          <circle cx="62" cy="44" r="1.8" fill={outline} />
          <path d="M 46 42 Q 50 36 56 38 Q 62 42 66 48" fill="none" stroke={c.shadow} strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </>
      );
    case "p":
    default:
      return (
        <>
          <path d="M 29 78 C 35 73 39 68 40 62 C 41 57 43 54 47 52 C 48 51 47 49 47 47 L 47 43 L 53 43 L 53 47 C 53 49 52 51 53 52 C 57 54 59 57 60 62 C 61 68 65 73 71 78 C 66 84 58 86 50 86 C 42 86 34 84 29 78 Z" fill={body} stroke={outline} strokeWidth="2" />
          <path d="M 41 62 C 42 57 44 54 47 53 M 59 62 C 58 57 56 54 53 53" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
          <ellipse cx="50" cy="51" rx="9" ry="3" fill={c.dark} opacity="0.55" />
          <ellipse cx="50" cy="49.5" rx="8" ry="2" fill="none" stroke={c.light} strokeWidth="1" opacity="0.45" />
          <circle cx="50" cy="37" r="9.5" fill={body} stroke={outline} strokeWidth="2" />
          <circle cx="46.5" cy="33.5" r="3.2" fill={c.light} opacity="0.85" />
          <circle cx="47.5" cy="32.5" r="1.2" fill="#FFFFFF" opacity="0.7" />
          <path d="M 41 37 Q 50 32 59 37" fill="none" stroke={c.shadow} strokeWidth="1" opacity="0.4" />
        </>
      );
  }
}

function FallbackChessPiece({ color, type, size = 90, className }: ChessPieceSVGProps) {
  const instanceId = useId().replace(/:/g, "");
  const ids = {
    body: `${instanceId}-body`,
    shade: `${instanceId}-shade`,
    contact: `${instanceId}-contact`,
  };
  const c = WOOD[color];

  return (
    <svg
      width={`${size}%`}
      height={`${size}%`}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      className={`select-none drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] ${className ?? ""}`}
      style={{ display: "block", transform: "translateY(-6%)" }}
      aria-label={type}
    >
      <defs>
        <radialGradient id={ids.body} cx="40%" cy="30%" r="65%" fx="38%" fy="28%">
          <stop offset="0%" stopColor={c.light} stopOpacity="0.95" />
          <stop offset="40%" stopColor={c.mid} stopOpacity="0.95" />
          <stop offset="100%" stopColor={c.dark} stopOpacity="0.9" />
        </radialGradient>
        <linearGradient id={ids.shade} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c.shadow} stopOpacity="0.45" />
          <stop offset="50%" stopColor={c.shadow} stopOpacity="0.15" />
          <stop offset="100%" stopColor={c.shadow} stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id={ids.contact} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="black" stopOpacity="0.3" />
          <stop offset="100%" stopColor="black" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="26" ry="7" fill={`url(#${ids.contact})`} />
      {renderBase(color, ids)}
      {renderPieceBody(color, type, ids.body)}
    </svg>
  );
}

export function ChessPieceSVG({ color, type, size = 90, className }: ChessPieceSVGProps) {
  const [atlas, setAtlas] = useState<ChessPieceAtlas | null>(null);

  useEffect(() => {
    let active = true;
    void loadChessPieceAtlas()
      .then((loadedAtlas) => {
        if (active) setAtlas(loadedAtlas);
      })
      .catch((error: unknown) => {
        console.error("Impossible de générer les modèles 3D des pièces d'échecs.", error);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!atlas) return <FallbackChessPiece color={color} type={type} size={size} className={className} />;

  const position = atlas.spritePosition(color, type);
  const style: CSSProperties = {
    ...position,
    width: `${size}%`,
    height: `${size}%`,
    backgroundImage: `url("${atlas.image}")`,
    backgroundRepeat: "no-repeat",
    display: "block",
  };

  return (
    <span
      role="img"
      aria-label={type}
      className={`select-none drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] ${className ?? ""}`}
      style={{ ...style, transform: "translateY(-6%)" }}
    />
  );
}
