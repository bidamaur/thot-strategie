# THOT STRATÉGIE — Activer les logs détaillés Prisma en production

## 1. Modifier src/lib/prisma.ts pour logger les requêtes SQL

Remplacer le contenu de `src/lib/prisma.ts` temporairement en production :

```ts
import { PrismaClient } from "../generated/prisma-client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: [
      { level: "query", emit: "event" },
      { level: "error", emit: "event" },
      { level: "warn", emit: "event" },
      { level: "info", emit: "event" },
    ],
  });

// Afficher les requêtes SQL dans les logs serveur
prisma.$on("query", (e) => {
  console.log(`[Prisma Query] ${e.query} ${e.params ? JSON.stringify(e.params) : ""}`);
});
prisma.$on("error", (e) => {
  console.error(`[Prisma Error] ${e.message}`);
});

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

Puis redémarrer :
```bash
sudo systemctl restart thot-strategie
```

Les requêtes SQL et erreurs apparaîtront dans :
```bash
journalctl -u thot-strategie -f --no-pager
```

## 2. Après diagnostic, revenir au mode production

Remettre `src/lib/prisma.ts` à l'état initial (logs uniquement en erreur) :

```ts
import { PrismaClient } from "../generated/prisma-client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

Puis rebuild + redémarrer :
```bash
npm run build
sudo systemctl restart thot-strategie
```

## 3. Causes les plus probables de "Impossible de créer le profil"

| Cause | Comment vérifier | Comment corriger |
|-------|------------------|------------------|
| Base de données non joignable | `psql` échoue ou timeout | Vérifier `DATABASE_URL`, mot de passe, serveur Postgres démarré |
| Migrations non appliquées | `npx prisma migrate status` | `npx prisma migrate deploy` |
| Table `User` manquante | `SELECT count(*) FROM "User"` échoue | `npx prisma migrate deploy` |
| Conflit pseudo unique (P2002) | Logs montrent P2002 | Choisir un autre pseudo |
| Cookie/session non lié | Erreur à la création mais pas à la DB | Vérifier `prisma.userSession.create` |

## 4. Vérifier l'état des migrations Prisma

Sur le serveur :
```bash
cd /srv/thot/app
npx prisma migrate status
npx prisma migrate deploy
```

## 5. Tester directement avec Prisma (script Node)

Créer temporairement `scripts/test-db.ts` :

```ts
import { prisma } from "../src/lib/prisma";

async function main() {
  try {
    const count = await prisma.user.count();
    console.log("Utilisateurs en base :", count);
    const test = await prisma.user.create({
      data: { username: "diag_prod", passwordHash: "test" },
      select: { id: true, username: true },
    });
    console.log("Création OK :", test);
    await prisma.user.delete({ where: { id: test.id } });
    console.netlog("Nettoyage OK");
  } catch (e) {
    console.error("ERREUR :", e);
  } finally {
    await prisma.$disconnect();
  }
}
main();
```

Lancer :
```bash
npx tsx scripts/test-db.ts
```

## 6. Coup annulé et liste des parties en cours indisponible

Ces deux symptômes peuvent indiquer que le schéma de production n'a pas reçu les migrations attendues par la version déployée :

- les coups en ligne sont enregistrés dans `MatchMove` ;
- la liste publique lit `Match.plyCount`.

La migration `20261202100000_match_move_log` crée ces éléments et reprend l'historique déjà stocké dans `movesHistory`. Vérifier son état sur le serveur, avec l'environnement de base de données de production :

```bash
cd /srv/thot/app
npm run db:migrate:status
```

Le client Prisma est généré dans `src/generated/prisma-client`, un dossier ignoré par Git. Après une mise à jour du schéma, `git pull` ne met donc pas ce client à jour. Générer le client avant le build :

```bash
npm run db:generate
```

Le script `build` lance également cette génération automatiquement.

Après vérification d'une sauvegarde récente, appliquer les migrations en attente avant de redémarrer la nouvelle version :

```bash
npm run db:migrate:deploy
npm run build
sudo systemctl restart thot-strategie
```

`db:migrate:deploy` applique toutes les migrations en attente, pas uniquement celle des coups. Si la migration des références de paiement s'arrête sur des doublons actifs, ne pas la contourner ni marquer les migrations comme appliquées : résoudre les doublons indiqués, puis relancer le déploiement. Ne pas démarrer la nouvelle version tant que la migration `match_move_log` reste en attente.
