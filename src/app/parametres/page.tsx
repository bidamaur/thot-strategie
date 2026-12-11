import type { Metadata } from "next";
import { BoardSettings } from "@/components/board/board-settings";
import { ThemePreferenceControl } from "@/components/layout/theme-toggle";
import { PageHeader, PageShell } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Paramètres de jeu" };

export default function GameSettingsPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Préférences"
        title="Paramètres de jeu"
        description="Choisissez l’apparence du plateau, l’animation des pièces et votre manière de jouer. Vos choix vous suivent sur tous vos appareils."
      />
      <div className="card mb-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold">Apparence</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Clair, sombre, ou automatique selon votre appareil. Votre choix est conservé sur cet appareil.
        </p>
        <div className="mt-4">
          <ThemePreferenceControl />
        </div>
      </div>
      <div className="card p-4 sm:p-6">
        <BoardSettings />
      </div>
    </PageShell>
  );
}
