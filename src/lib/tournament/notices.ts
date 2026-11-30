import { Prisma } from "@/generated/prisma-client";
import { notify, type NotifyInput } from "@/lib/community/notifications";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings/service";

/**
 * Notifications de déroulement d'un tournoi, idempotentes :
 *  - START : le tournoi commence (inscriptions complètes ou démarrage anticipé) ;
 *  - MATCH:<id> : une partie du joueur est prête (nouvelle ronde, tour suivant) ;
 *  - END : tournoi terminé, avec la place du joueur.
 * Chaque envoi est d'abord enregistré dans TournamentNotice (clé unique) : un
 * même événement n'est jamais notifié deux fois, quel que soit le chemin qui
 * déclenche la synchronisation. Ne fait jamais échouer l'action principale.
 */

const isUnique = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

async function claim(tournamentId: string, userId: string, kind: string): Promise<boolean> {
  try {
    await prisma.tournamentNotice.create({ data: { tournamentId, userId, kind } });
    return true;
  } catch (error) {
    if (isUnique(error)) return false;
    throw error;
  }
}

const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);

export async function syncTournamentNotices(tournamentId: string): Promise<number> {
  try {
    const t = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: {
        id: true, name: true, type: true, status: true, winnerId: true,
        participants: { select: { userId: true, placement: true } },
        bracketMatches: {
          where: { status: "WAITING", playerWhiteId: { not: null }, playerBlackId: { not: null } },
          select: { id: true, round: true, playerWhiteId: true, playerBlackId: true, playerWhite: { select: { username: true } }, playerBlack: { select: { username: true } } },
        },
      },
    });
    if (!t || t.status === "DRAFT" || t.status === "OPEN") return 0;
    const winner = t.winnerId ? await prisma.user.findUnique({ where: { id: t.winnerId }, select: { username: true } }) : null;
    const link = `/tournois/${t.id}`;
    const out: NotifyInput[] = [];
    const total = t.participants.length;

    for (const p of t.participants) {
      if (await claim(t.id, p.userId, "START")) {
        out.push({
          userId: p.userId, type: "TOURNAMENT_UPDATE", link,
          title: `Le tournoi « ${t.name} » commence`,
          body: t.type === "ARENA" ? "Lancez une recherche depuis la page du tournoi pour être apparié." : "Ouvrez le tournoi pour jouer votre partie.",
        });
      }
    }

    // Parties prêtes (sauf Arena : l'appariement se fait pendant que le joueur attend sur la page).
    if (t.status === "IN_PROGRESS" && t.type !== "ARENA") {
      const deadline = t.type === "SURVIVAL_BANK" ? 0 : await getSetting("tournaments.matchDeadlineHours");
      for (const m of t.bracketMatches) {
        for (const [me, opponent] of [[m.playerWhiteId!, m.playerBlack?.username], [m.playerBlackId!, m.playerWhite?.username]] as const) {
          if (await claim(t.id, me, `MATCH:${m.id}`)) {
            out.push({
              userId: me, type: "TOURNAMENT_UPDATE", link,
              title: `Votre partie du tournoi « ${t.name} » est prête`,
              body: `Ronde ${m.round}${opponent ? ` contre ${opponent}` : ""}. Lancez la partie depuis la page du tournoi${deadline ? ` (à jouer dans les ${deadline} h)` : ""}.`,
            });
          }
        }
      }
    }

    if (t.status === "COMPLETED") {
      for (const p of t.participants) {
        if (await claim(t.id, p.userId, "END")) {
          const won = p.userId === t.winnerId || p.placement === 1;
          out.push({
            userId: p.userId, type: "TOURNAMENT_UPDATE", link,
            title: won ? `Victoire ! Vous remportez le tournoi « ${t.name} »` : `Le tournoi « ${t.name} » est terminé`,
            body: p.placement
              ? `Vous terminez ${ordinal(p.placement)} sur ${total}.${!won && winner ? ` Vainqueur : ${winner.username}.` : ""}`
              : winner ? `Vainqueur : ${winner.username}.` : "Consultez le classement final.",
          });
        }
      }
    }

    if (out.length) await notify(out);
    return out.length;
  } catch (error) {
    console.error("Notifications de tournoi :", error);
    return 0;
  }
}

/** Invitations à un tournoi (création avec invités, ou route d'invitation). */
export async function notifyTournamentInvites(tournamentId: string, inviterId: string, userIds: string[]) {
  if (userIds.length === 0) return;
  try {
    const [t, inviter] = await Promise.all([
      prisma.tournament.findUnique({ where: { id: tournamentId }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: inviterId }, select: { username: true } }),
    ]);
    if (!t) return;
    await notify(
      userIds.map((userId) => ({
        userId,
        actorId: inviterId,
        type: "TOURNAMENT_INVITE" as const,
        title: `${inviter?.username ?? "Un joueur"} vous invite au tournoi « ${t.name} »`,
        link: `/tournois/${tournamentId}`,
      })),
    );
  } catch (error) {
    console.error("Notification d’invitation :", error);
  }
}
