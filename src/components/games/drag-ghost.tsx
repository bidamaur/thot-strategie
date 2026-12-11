"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { BoardDrag } from "./use-board-pointer-drag";

/**
 * Pièce tenue pendant un glisser : exactement la taille de sa case, centrée
 * sous le doigt (ou le curseur). Rendue à la racine du document pour qu'aucun
 * conteneur (transformation, flou, défilement) ne puisse la décaler.
 *
 * La position suit le pointeur par mutation DOM directe (listener local) :
 * aucun re-render React pendant le glisser, donc aucune saccade mobile.
 */
export function DragGhost({
  drag,
  children,
  portalTarget,
}: {
  drag: BoardDrag | null;
  children: ReactNode;
  portalTarget?: HTMLElement | null;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const pointerId = drag?.pointerId;

  useEffect(() => {
    if (pointerId === undefined) return;
    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const el = elRef.current;
      if (!el) return;
      el.style.left = `${event.clientX}px`;
      el.style.top = `${event.clientY}px`;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [pointerId]);

  if (!drag || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={elRef}
      aria-hidden="true"
      className="drag-ghost pointer-events-none fixed z-[90] flex items-center justify-center drop-shadow-[0_6px_6px_rgb(0_0_0/0.45)]"
      style={{
        left: drag.x,
        top: drag.y,
        width: drag.size,
        height: drag.size,
        transform: "translate(-50%, -50%) scale(1.04)",
      }}
    >
      {children}
    </div>,
    portalTarget ?? document.fullscreenElement ?? document.body,
  );
}
