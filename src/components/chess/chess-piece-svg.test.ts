import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChessPieceSVG } from "./chess-piece-svg";

describe("ChessPieceSVG", () => {
  it("renders filled SVG silhouettes for every piece and color with unique gradients", () => {
    const pieces = ["k", "q", "r", "b", "n", "p"] as const;
    const colors = ["w", "b"] as const;
    const markup = renderToStaticMarkup(
      createElement(
        "div",
        null,
        ...pieces.flatMap((type) =>
          colors.map((color) => createElement(ChessPieceSVG, { key: `${color}-${type}`, type, color })),
        ),
      ),
    );
    const svgs = Array.from(markup.matchAll(/<svg\b[\s\S]*?<\/svg>/g), ([svg]) => svg);
    const ids = Array.from(markup.matchAll(/\sid="([^"]+)"/g), ([, id]) => id);

    expect(svgs).toHaveLength(pieces.length * colors.length);
    expect(svgs.every((svg) => svg.includes("<path"))).toBe(true);
    expect(markup).not.toContain("&lt;path");
    expect(new Set(ids).size).toBe(ids.length);
  });
});
