export interface OpponentScoreExportData {
  username: string;
  historyDays: number;
  cumulativeEnabled: boolean;
  opponents: {
    opponentId: string;
    username: string;
    wins: number;
    losses: number;
    draws: number;
    cumulativeScore: { wins: number; losses: number; draws: number; lastResetAt: string | null } | null;
  }[];
  resets: {
    createdAt: Date;
    opponent: string;
    wins: number;
    losses: number;
    draws: number;
  }[];
  games: {
    createdAt: Date;
    opponent: string;
    gameType: string;
    mode: string;
    result: string;
  }[];
}

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function opponentScoreCsv(data: OpponentScoreExportData): string {
  const rows: (string | number)[][] = [[
    "type", "adversaire", "date", "jeu", "mode", "résultat", "victoires", "défaites", "nulles",
  ]];
  for (const opponent of data.opponents) {
    const score = data.cumulativeEnabled
      ? opponent.cumulativeScore
      : { wins: opponent.wins, losses: opponent.losses, draws: opponent.draws };
    if (score) {
      rows.push([
        data.cumulativeEnabled ? "SCORE_CUMULÉ" : "BILAN_PÉRIODE",
        opponent.username,
        "",
        "",
        "",
        "",
        score.wins,
        score.losses,
        score.draws,
      ]);
    }
  }
  const events = [
    ...data.resets.map((reset) => ({ kind: "reset" as const, date: reset.createdAt, value: reset })),
    ...data.games.map((game) => ({ kind: "game" as const, date: game.createdAt, value: game })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const event of events) {
    if (event.kind === "reset") {
      rows.push([
        "REMISE_A_ZERO",
        event.value.opponent,
        event.value.createdAt.toISOString(),
        "",
        "",
        "",
        event.value.wins,
        event.value.losses,
        event.value.draws,
      ]);
    } else {
      rows.push([
        "PARTIE",
        event.value.opponent,
        event.value.createdAt.toISOString(),
        event.value.gameType,
        event.value.mode,
        event.value.result,
        "",
        "",
        "",
      ]);
    }
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

function pdfText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "?")
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

export function opponentScorePdfLines(data: OpponentScoreExportData): string[] {
  const period = data.historyDays === 0 ? "Historique complet" : `Historique des ${data.historyDays} derniers jours`;
  const lines = [
    `Historique des scores - ${data.username}`,
    period,
    data.cumulativeEnabled ? "Bilan des scores cumules des parties terminees." : "Cumul des scores desactive.",
    "",
    "BILAN PAR ADVERSAIRE",
  ];
  for (const opponent of data.opponents) {
    const score = data.cumulativeEnabled
      ? opponent.cumulativeScore
      : { wins: opponent.wins, losses: opponent.losses, draws: opponent.draws };
    const draws = score?.draws ?? 0;
    lines.push(`${opponent.username}: ${score?.wins ?? 0} victoires, ${score?.losses ?? 0} defaites, ${draws} nulle${draws > 1 ? "s" : ""}`);
  }
  lines.push("", "HISTORIQUE");
  const games = [...data.games].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const game of games) {
    lines.push(`${game.createdAt.toISOString().slice(0, 10)} - ${game.opponent} - ${game.gameType} - ${game.mode} - ${game.result}`);
  }
  return lines;
}

function wrapPdfLine(line: string, maxCharacters = 92): string[] {
  const words = line.split(/\s+/);
  const wrapped: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > maxCharacters) {
      if (current) wrapped.push(current);
      current = "";
      for (let index = 0; index < word.length; index += maxCharacters) {
        const part = word.slice(index, index + maxCharacters);
        if (part.length === maxCharacters) wrapped.push(part);
        else current = part;
      }
      continue;
    }
    if (!current) current = word;
    else if (current.length + word.length + 1 <= maxCharacters) current += ` ${word}`;
    else {
      wrapped.push(current);
      current = word;
    }
  }
  if (current || wrapped.length === 0) wrapped.push(current);
  return wrapped;
}

export function opponentScorePdf(data: OpponentScoreExportData): Uint8Array {
  const lines = opponentScorePdfLines(data).flatMap((line) => wrapPdfLine(line));
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 50) pages.push(lines.slice(i, i + 50));
  if (pages.length === 0) pages.push(["Aucune partie enregistree."]);

  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 4 + index * 2);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

  pages.forEach((pageLines, index) => {
    const pageId = pageIds[index]!;
    const contentId = pageId + 1;
    const content = [
      "BT",
      "/F1 10 Tf",
      "50 790 Td",
      "14 TL",
      ...pageLines.map((line) => `(${pdfText(line)}) Tj T*`),
      "ET",
      "BT",
      "/F1 8 Tf",
      "520 24 Td",
      `(${index + 1}/${pages.length}) Tj`,
      "ET",
    ].join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`);
  });

  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let length = chunks[0]!.length;
  objects.forEach((object, index) => {
    offsets.push(length);
    const chunk = Buffer.from(`${index + 1} 0 obj\n${object}\nendobj\n`, "ascii");
    chunks.push(chunk);
    length += chunk.length;
  });
  const xrefOffset = length;
  const xref = [
    `xref\n0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
  ].join("\n");
  const trailer = `\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  chunks.push(Buffer.from(`${xref}\n${trailer}`, "ascii"));
  return Buffer.concat(chunks);
}
