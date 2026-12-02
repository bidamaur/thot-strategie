import { getSettings } from "@/lib/settings/service";

export async function arePaidTournamentsOpen(): Promise<boolean> {
  const settings = await getSettings(["money.enabled", "money.tournamentsEnabled"] as const);
  return settings["money.enabled"] && settings["money.tournamentsEnabled"];
}
