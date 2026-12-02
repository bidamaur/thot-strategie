import { requireActor } from "@/lib/community/core";
import { listPlayerDirectory } from "@/lib/community/friends";
import { communityRoute } from "@/lib/community/http";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q") ?? "";
  const cursor = params.get("cursor");
  return communityRoute(request, async (user) => {
    await requireActor(user!.id, "read");
    return listPlayerDirectory(user!.id, query, cursor, 24, user!.isAdmin);
  });
}
