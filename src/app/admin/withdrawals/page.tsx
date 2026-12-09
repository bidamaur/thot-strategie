import { getSessionUserByToken, toPublicProfile } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminWithdrawalsPanel from "@/components/admin/admin-withdrawals-panel";

export default async function AdminWithdrawalsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("thot_session")?.value ?? null;
  const user = await getSessionUserByToken(token);

  if (!user || !user.isAdmin) {
    redirect("/");
  }

  return <AdminWithdrawalsPanel adminUser={toPublicProfile(user)} />;
}
