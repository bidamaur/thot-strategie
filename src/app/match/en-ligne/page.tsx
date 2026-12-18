import { Suspense } from "react";
import { MatchmakingClient } from "@/components/matchmaking/matchmaking-client";

export default function OnlineMatchPage() {
  return (
    <Suspense fallback={<div className="min-h-[50vh]" />}>
      <MatchmakingClient />
    </Suspense>
  );
}
