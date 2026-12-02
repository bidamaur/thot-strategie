import { SpectatorClient } from "@/components/match/spectator-client";

interface SpectatorPageProps {
  params: Promise<{ matchId: string }>;
}

export default async function SpectatorPage({ params }: SpectatorPageProps) {
  const { matchId } = await params;
  return <SpectatorClient matchId={matchId} />;
}
