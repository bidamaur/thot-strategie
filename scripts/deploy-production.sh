#!/usr/bin/env bash
# =============================================================================
# THOT STRATÉGIE — Script de déploiement production
# À exécuter sur le serveur cible (ex: /srv/thot/app)
# Nécessite : node, npm, postgresql client
# =============================================================================
set -euo pipefail

APP_DIR="/srv/thot/app"
ENV_FILE=".env"

echo "=== Déploiement Thot Stratégie ==="
echo "Répertoire : $APP_DIR"

cd "$APP_DIR"

# 1. Vérifier que .env existe
if [ ! -f "$ENV_FILE" ]; then
  echo "ERREUR : $ENV_FILE introuvable. Copiez .env.production vers .env et adaptez les valeurs."
  exit 1
fi

# 2. Charger les variables d'environnement
set -a
. ./"$ENV_FILE"
set +a

echo "NODE_ENV=$NODE_ENV"
echo "PORT=$PORT"
echo "APP_ORIGIN=$APP_ORIGIN"

# 3. Installer les dépendances (si package.json/package-lock présents)
if [ -f package-lock.json ]; then
  echo "Installation des dépendances (npm ci)…"
  npm ci
else
  echo "Installation des dépendances (npm install)…"
  npm install
fi

# 4. Générer le client Prisma
echo "Génération du client Prisma…"
npx prisma generate

# 5. Appliquer les migrations de base de données
echo "Application des migrations Prisma…"
npx prisma migrate deploy

# 6. Build de l'application Next.js
echo "Build Next.js (production)…"
npm run build

# Les outils de build ne sont plus nécessaires au runtime.
echo "Suppression des dépendances de développement…"
npm prune --omit=dev

echo "=== Build terminé ==="
echo "Pour lancer l'app :"
echo "  cd $APP_DIR && NODE_ENV=production PORT=$PORT npx tsx server.ts"
echo "Ou via systemd : sudo systemctl restart thot-strategie"
