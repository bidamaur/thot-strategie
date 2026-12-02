"use client";

import { Download, Lock, RotateCcw, Swords } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

interface Opponent {
  opponentId: string;
  username: string;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  lastPlayedAt: string;
  cumulativeScore: { wins: number; losses: number; draws: number; lastResetAt: string | null } | null;
  resetRequest: { incoming: boolean; requestedAt: string | null } | null;
}

interface HistoryGame {
  id: string;
  createdAt: string;
  gameType: "CHESS" | "CHECKERS";
  draughtsVariant: string | null;
  mode: string;
  result: "WIN" | "LOSS" | "DRAW";
  opponent: string;
}

interface HistoryPage {
  items: HistoryGame[];
  resets: { createdAt: string; wins: number; losses: number; draws: number }[];
  nextCursor: string | null;
  historyDays: number;
}

const resultLabels = { WIN: "Victoire", LOSS: "Défaite", DRAW: "Nulle" };
const resultStyles = { WIN: "text-accent", LOSS: "text-danger", DRAW: "text-ink-muted" };

function historyPeriod(days: number) {
  return days === 0 ? "historique complet" : `les ${days} derniers jours`;
}

export function OpponentScores() {
  const [items, setItems] = useState<Opponent[]>([]);
  const [historyDays, setHistoryDays] = useState(30);
  const [cumulativeEnabled, setCumulativeEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [historyLocked, setHistoryLocked] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [histories, setHistories] = useState<Record<string, HistoryPage>>({});
  const [historyErrors, setHistoryErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/player/opponent-scores", { cache: "no-store" });
      const json = await response.json().catch(() => ({}));
      setLoading(false);
      if (!response.ok) {
        setError(json.error ?? "Impossible de charger les scores.");
        return;
      }
      setItems(json.items);
      setHistoryDays(json.historyDays);
      setCumulativeEnabled(json.cumulativeEnabled);
      setHistoryLocked(json.historyLocked);
    } catch {
      setLoading(false);
      setError("Connexion impossible : les scores n’ont pas pu être chargés.");
    }
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => void load(), 0);
    return () => clearTimeout(handle);
  }, [load]);

  const loadHistory = useCallback(async (opponentId: string, cursor?: string | null) => {
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const response = await fetch(`/api/player/opponent-scores/${encodeURIComponent(opponentId)}${query}`, { cache: "no-store" });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setHistoryErrors((current) => ({ ...current, [opponentId]: json.error ?? "Historique indisponible." }));
        return;
      }
      setHistoryErrors((current) => ({ ...current, [opponentId]: "" }));
      setHistories((current) => ({
        ...current,
        [opponentId]: {
          ...json,
          items: cursor ? [...(current[opponentId]?.items ?? []), ...json.items] : json.items,
        },
      }));
    } catch {
      setHistoryErrors((current) => ({ ...current, [opponentId]: "Connexion impossible : historique indisponible." }));
    }
  }, []);

  async function act(opponent: Opponent, action: "propose" | "accept" | "decline") {
    if (action === "propose" && !window.confirm(
      `Proposer à ${opponent.username} de remettre le score à zéro ? Les parties déjà jouées resteront dans l’historique.`,
    )) return;
    if (action === "accept" && !window.confirm(
      `Accepter la remise à zéro du score avec ${opponent.username} ? L’historique des parties restera conservé.`,
    )) return;
    setBusy(opponent.opponentId);
    setNotice("");
    try {
      const response = await fetch("/api/player/opponent-scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opponentId: opponent.opponentId, action }),
      });
      const json = await response.json().catch(() => ({}));
      setBusy(null);
      if (!response.ok) {
        setError(json.error ?? "Impossible de traiter cette demande.");
        return;
      }
      setNotice(
        action === "propose" ? `Demande envoyée à ${opponent.username}.`
          : action === "accept" ? `Score remis à zéro avec ${opponent.username}.`
            : `Demande refusée.`,
      );
      await load();
      if (action === "accept" && expanded === opponent.opponentId) {
        await loadHistory(opponent.opponentId);
      }
    } catch {
      setBusy(null);
      setError("Connexion impossible : la demande n’a pas pu être traitée.");
    }
  }

  function toggleHistory(opponentId: string) {
    const next = expanded === opponentId ? null : opponentId;
    setExpanded(next);
    if (next && !histories[next]) void loadHistory(next);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Swords className="size-5 text-accent" /> Scores par adversaire</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Résultats individuels conservés · {historyPeriod(historyDays)}
            {cumulativeEnabled ? " · score courant cumulatif" : " · cumul des scores désactivé"}
          </p>
        </div>
        {historyLocked ? (
          <Link href="/premium" className="btn btn-ghost min-h-0 px-3 py-2 text-xs"><Lock className="size-3.5 text-gold" /> Historique détaillé et exports Premium</Link>
        ) : (
          <div className="flex gap-2">
            <Link href="/api/player/opponent-scores/export?format=csv" download prefetch={false} className="btn btn-ghost min-h-0 px-3 py-2 text-xs">
              <Download className="size-3.5" /> CSV
            </Link>
            <Link href="/api/player/opponent-scores/export?format=pdf" download prefetch={false} className="btn btn-ghost min-h-0 px-3 py-2 text-xs">
              <Download className="size-3.5" /> PDF
            </Link>
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-sm text-accent">{notice}</p>}
      {loading && <div className="card h-24 animate-pulse" />}
      {!loading && !error && items.length === 0 && (
        <p className="card p-6 text-center text-sm text-ink-muted">Aucune partie terminée contre un autre joueur pendant {historyPeriod(historyDays)}.</p>
      )}
      {!loading && items.length > 0 && (
        <ul className="card divide-y divide-line">
          {items.map((opponent) => (
            <li key={opponent.opponentId} className="p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-2">
                  <span className="font-semibold text-ink-muted">{opponent.username.slice(0, 1).toUpperCase()}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{opponent.username}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {opponent.played} partie{opponent.played > 1 ? "s" : ""} sur {historyPeriod(historyDays)} · {opponent.wins} V · {opponent.draws} N · {opponent.losses} D · dernière le {new Date(opponent.lastPlayedAt).toLocaleDateString("fr-FR")}
                  </p>
                  {cumulativeEnabled && opponent.cumulativeScore && (
                    <p className="mt-1 text-xs text-ink-soft">
                      Score cumulatif : <strong className="tabular">{opponent.cumulativeScore.wins} – {opponent.cumulativeScore.losses}</strong>
                      {opponent.cumulativeScore.draws > 0 && ` · ${opponent.cumulativeScore.draws} nulle${opponent.cumulativeScore.draws > 1 ? "s" : ""}`}
                      {opponent.cumulativeScore.lastResetAt && ` · depuis le ${new Date(opponent.cumulativeScore.lastResetAt).toLocaleDateString("fr-FR")}`}
                    </p>
                  )}
                  {opponent.resetRequest && (
                    <p className="mt-1 text-xs text-gold">
                      {opponent.resetRequest.incoming ? "Cette personne propose de remettre le score à zéro." : "Votre demande de réinitialisation attend sa réponse."}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {historyLocked ? (
                    <Link href="/premium" className="btn btn-ghost min-h-0 px-3 py-1.5 text-xs"><Lock className="size-3.5 text-gold" /> Historique</Link>
                  ) : (
                    <button type="button" className="btn btn-ghost min-h-0 px-3 py-1.5 text-xs" aria-expanded={expanded === opponent.opponentId} onClick={() => toggleHistory(opponent.opponentId)}>
                      {expanded === opponent.opponentId ? "Masquer les parties" : "Voir les parties"}
                    </button>
                  )}
                  {cumulativeEnabled && opponent.resetRequest?.incoming && (
                    <>
                      <button type="button" disabled={busy === opponent.opponentId} className="btn btn-primary min-h-0 px-3 py-1.5 text-xs" onClick={() => void act(opponent, "accept")}>Accepter</button>
                      <button type="button" disabled={busy === opponent.opponentId} className="btn btn-ghost min-h-0 px-3 py-1.5 text-xs" onClick={() => void act(opponent, "decline")}>Refuser</button>
                    </>
                  )}
                  {cumulativeEnabled && !opponent.resetRequest && opponent.cumulativeScore &&
                    (opponent.cumulativeScore.wins + opponent.cumulativeScore.losses + opponent.cumulativeScore.draws > 0) && (
                      <button type="button" disabled={busy === opponent.opponentId} className="btn btn-ghost min-h-0 px-3 py-1.5 text-xs" onClick={() => void act(opponent, "propose")}>
                        <RotateCcw className="size-3.5" /> Remettre à zéro
                      </button>
                    )}
                </div>
              </div>

              {expanded === opponent.opponentId && (
                <div className="mt-3 rounded-xl border border-line bg-surface-2/50 p-3">
                  {historyErrors[opponent.opponentId] && <p role="alert" className="text-xs text-danger">{historyErrors[opponent.opponentId]}</p>}
                  {!historyErrors[opponent.opponentId] && !histories[opponent.opponentId] && <p className="text-xs text-ink-muted">Chargement des parties…</p>}
                  {histories[opponent.opponentId] && (
                    <>
                      {histories[opponent.opponentId]!.resets.length > 0 && (
                        <ul className="mb-2 space-y-1 border-b border-line pb-2 text-xs text-gold">
                          {histories[opponent.opponentId]!.resets.map((reset) => (
                            <li key={reset.createdAt}>
                              Score remis à zéro le {new Date(reset.createdAt).toLocaleDateString("fr-FR")} :
                              {" "}{reset.wins} – {reset.losses} · {reset.draws} nulle{reset.draws > 1 ? "s" : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                      <ul className="divide-y divide-line">
                        {histories[opponent.opponentId]!.items.map((game) => (
                          <li key={game.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                            <span className="text-ink-muted">{new Date(game.createdAt).toLocaleDateString("fr-FR")}</span>
                            <span className={resultStyles[game.result]}>{resultLabels[game.result]}</span>
                            <span className="text-ink-soft">{game.gameType === "CHESS" ? "Échecs" : game.draughtsVariant === "ENGLISH" ? "Dames anglaises" : "Dames internationales"} · {game.mode}</span>
                          </li>
                        ))}
                        {histories[opponent.opponentId]!.items.length === 0 && <li className="py-2 text-xs text-ink-muted">Aucune partie dans cette période.</li>}
                      </ul>
                      {histories[opponent.opponentId]!.nextCursor && (
                        <button type="button" className="mt-2 text-xs text-accent underline" onClick={() => void loadHistory(opponent.opponentId, histories[opponent.opponentId]!.nextCursor)}>
                          Charger les parties suivantes
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
