"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Clock, Phone, RefreshCw, X } from "lucide-react";
import Link from "next/link";

interface WithdrawalRow {
  id: string;
  username: string;
  email: string | null;
  amount: string;
  commission: string;
  netAmount: string;
  status: string;
  paymentMethod: string;
  phoneNumber: string;
  note: string | null;
  processedBy: string | null;
  processedAt: string | null;
  createdAt: string;
}

export default function AdminWithdrawalsPanel({ adminUser }: { adminUser: any }) {
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/withdrawals?status=${encodeURIComponent(statusFilter)}&limit=100`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error("Impossible de charger les retraits.");
      const json = await res.json();
      setWithdrawals(json.withdrawals ?? []);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const statusLabel = (s: string) => {
    switch (s) {
      case "PENDING": return "En attente";
      case "APPROVED": return "Approuvé";
      case "REJECTED": return "Rejeté";
      case "PAID": return "Payé";
      default: return s;
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "PENDING": return "text-yellow-400 bg-yellow-900/20 border-yellow-500/30";
      case "APPROVED": return "text-blue-400 bg-blue-900/20 border-blue-500/30";
      case "REJECTED": return "text-red-400 bg-red-900/20 border-red-500/30";
      case "PAID": return "text-emerald-400 bg-emerald-900/20 border-emerald-500/30";
      default: return "text-zinc-400";
    }
  };

  const process = async (id: string, action: "APPROVE" | "REJECT" | "PAY") => {
    setProcessingId(id);
    try {
      const res = await fetch(`/api/admin/withdrawals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? "Erreur lors du traitement.");
      }
      void load();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Erreur lors du traitement.");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Gestion des retraits</h1>
          <p className="text-zinc-400 text-sm">
            Validez ou rejetez les demandes de retrait de points argent des joueurs.
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-2 border border-line-strong hover:bg-surface-3 transition text-sm"
        >
          <RefreshCw className="w-4 h-4" /> Actualiser
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-900/20 p-4 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        {["PENDING", "APPROVED", "REJECTED", "PAY"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s === "PAY" ? "PAID" : s)}
            className={`px-3 py-1.5 rounded text-xs font-medium transition ${
              statusFilter === (s === "PAY" ? "PAID" : s)
                ? "bg-yellow-500 text-black"
                : "text-zinc-400 hover:bg-surface-2 hover:text-white"
            }`}
          >
            {statusLabel(s)}
          </button>
        ))}
      </div>

      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-surface-2 border-b border-line">
            <tr>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Joueur</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Montant</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Commission</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Net à verser</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Méthode</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase">Statut</th>
              <th className="px-4 py-3 text-xs font-semibold text-zinc-400 uppercase text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {withdrawals.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-zinc-500">
                  Aucune demande de retrait.
                </td>
              </tr>
            )}
            {withdrawals.map((w) => (
              <tr key={w.id} className="hover:bg-surface-2/50 transition">
                <td className="px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-white">{w.username}</p>
                    <p className="text-xs text-zinc-500">{w.email ?? "—"}</p>
                  </div>
                </td>
                <td className="px-4 py-3 tabular text-sm font-medium text-white">
                  {w.amount} FCFA
                </td>
                <td className="px-4 py-3 tabular text-sm text-zinc-400">
                  -{w.commission} FCFA
                </td>
                <td className="px-4 py-3 tabular text-sm font-medium text-accent">
                  {w.netAmount} FCFA
                </td>
                <td className="px-4 py-3 text-sm text-zinc-300">
                  {w.paymentMethod === "orange_money" ? "Orange Money" : "MTN Mobile Money"}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${statusColor(w.status)}`}>
                    {statusLabel(w.status)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {w.status === "PENDING" && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => process(w.id, "APPROVE")}
                        disabled={processingId === w.id}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-900/30 border border-emerald-500/30 hover:bg-emerald-900/50 transition text-xs text-emerald-400"
                      >
                        <Check className="w-3 h-3" /> Approuver
                      </button>
                      <button
                        onClick={() => process(w.id, "REJECT")}
                        disabled={processingId === w.id}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-red-900/30 border border-red-500/30 hover:bg-red-900/50 transition text-xs text-red-400"
                      >
                        <X className="w-3 h-3" /> Rejeter
                      </button>
                    </div>
                  )}
                  {w.status === "APPROVED" && (
                    <button
                      onClick={() => process(w.id, "PAY")}
                      disabled={processingId === w.id}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-blue-900/30 border border-blue-500/30 hover:bg-blue-900/50 transition text-xs text-blue-400"
                    >
                      <Phone className="w-3 h-3" /> Marquer payé
                    </button>
                  )}
                  {w.status !== "PENDING" && w.status !== "APPROVED" && (
                    <span className="text-xs text-zinc-500">Traité</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 p-4 rounded-lg bg-surface-2 border border-line-strong">
        <h3 className="text-sm font-semibold text-white mb-3">Commission plateforme</h3>
        <p className="text-xs text-ink-muted mb-3">
          La commission sur les retraits est paramétrable par l'administrateur dans les réglages (clé :
          <code className="text-xs bg-zinc-800 px-1">withdrawal.commissionPercent</code>, défaut 5 %).
          Elle est prélevée sur le montant demandé et reste dans les caisses de la plateforme.
        </p>
      </div>
    </div>
  );
}
