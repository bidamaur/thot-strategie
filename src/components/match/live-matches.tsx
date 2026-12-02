"use client";

import { Eye, LoaderCircle, Radio, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

interface LiveMatch {
  matchId: string;
  gameType: "CHESS" | "CHECKERS";
  draughtsVariant: "ENGLISH" | "INTERNATIONAL" | null;
  createdAt: string;
  moveCount: number;
  whiteUsername: string;
  blackUsername: string;
}

export function LiveMatches() {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestInProgress = useRef(false);

  const load = useCallback(async () => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    try {
      const response = await fetch("/api/match/public", { cache: "no-store" });
      const data = (await response.json()) as {
        matches?: LiveMatch[];
        error?: string;
      };
      if (!response.ok || !data.matches) {
        throw new Error(data.error ?? "Impossible de charger les parties.");
      }
      setMatches(data.matches);
      setError("");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Impossible de charger les parties.",
      );
    } finally {
      requestInProgress.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadIfVisible = () => {
      if (!document.hidden) void load();
    };
    loadIfVisible();
    const interval = window.setInterval(loadIfVisible, 30_000);
    document.addEventListener("visibilitychange", loadIfVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", loadIfVisible);
    };
  }, [load]);

  return (
    <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.035] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-emerald-200">
            <Radio className="size-4" /> EN DIRECT
          </p>
          <h2 className="mt-2 text-xl font-semibold text-white">Parties à suivre</h2>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded-lg p-2 text-white/55 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          aria-label="Actualiser les parties en cours"
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
      {loading && matches.length === 0 ? (
        <p className="mt-5 flex items-center gap-2 text-sm text-white/55">
          <LoaderCircle className="size-4 animate-spin" /> Recherche des parties…
        </p>
      ) : error && matches.length === 0 ? null : matches.length === 0 ? (
        <p className="mt-5 text-sm text-white/50">Aucune partie en cours pour le moment.</p>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((match) => (
            <li key={match.matchId}>
              <Link
                href={`/match/${encodeURIComponent(match.matchId)}/spectate`}
                className="group flex h-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/10 p-4 transition hover:border-emerald-200/30 hover:bg-emerald-200/[0.05]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">
                    {match.whiteUsername} <span className="text-white/35">contre</span> {match.blackUsername}
                  </span>
                  <span className="mt-1 block text-xs text-white/45">
                    {match.gameType === "CHESS"
                      ? "Échecs"
                      : `Dames ${match.draughtsVariant === "ENGLISH" ? "8×8" : "10×10"}`}
                    {" · "}
                    {Math.floor(match.moveCount / 2)} coups joués
                  </span>
                </span>
                <Eye className="size-4 shrink-0 text-emerald-200/65 transition group-hover:text-emerald-100" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
