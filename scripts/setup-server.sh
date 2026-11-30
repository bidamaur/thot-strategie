#!/usr/bin/env bash
# =============================================================================
# THOT STRATÉGIE — Préparation système sur le serveur
# À exécuter en tant que root (ou sudo) sur /srv/thot/app
# Crée l'utilisateur, le dossier, prépare systemd et Nginx.
# =============================================================================
set -euo pipefail

APP_DIR="/srv/thot/app"
APP_USER="thot"
APP_GROUP="thot"

echo "=== Préparation système Thot Stratégie ==="

# 1. Créer l'utilisateur dédié s'il n'existe pas
if ! id "$APP_USER" &>/dev/null; then
  echo "Création de l'utilisateur $APP_USER…"
  useradd -r -m -s /bin/bash "$APP_USER"
else
  echo "Utilisateur $APP_USER déjà présent."
fi

# 2. S'assurer que le répertoire existe et appartient à l'utilisateur
mkdir -p "$APP_DIR"
chown -R "$APP_USER:$APP_GROUP" "$APP_DIR"
chmod 750 "$APP_DIR"

# 3. Installer systemd service
SERVICE_FILE="/etc/systemd/system/thot-strategie.service"
if [ -f "$APP_DIR/scripts/thot-strategie.service" ]; then
  cp "$APP_DIR/scripts/thot-strategie.service" "$SERVICE_FILE"
  # Remplacer WorkingDirectory et User par les valeurs réelles
  sed -i "s|WorkingDirectory=.*|WorkingDirectory=$APP_DIR|" "$SERVICE_FILE"
  sed -i "s|User=.*|User=$APP_USER|" "$SERVICE_FILE"
  sed -i "s|Group=.*|Group=$APP_GROUP|" "$SERVICE_FILE"
  echo "Service systemd installé : $SERVICE_FILE"
else
  echo "ATTENTION : scripts/thot-strategie.service introuvable dans $APP_DIR"
fi

# 4. Installer Nginx config (optionnel)
NGINX_FILE="/etc/nginx/sites-available/thot"
if [ -f "$APP_DIR/scripts/nginx-thot.conf" ]; then
  cp "$APP_DIR/scripts/nginx-thot.conf" "$NGINX_FILE"
  echo "Config Nginx installée : $NGINX_FILE"
  echo "À activer manuellement : ln -s $NGINX_FILE /etc/nginx/sites-enabled/thot"
  echo "Puis : nginx -t && systemctl reload nginx"
else
  echo "ATTENTION : scripts/nginx-thot.conf introuvable dans $APP_DIR"
fi

# 5. Rappel
echo ""
echo "=== Étapes restantes ==="
echo "1. Copier .env.production vers $APP_DIR/.env et adapter (DATABASE_URL, mot de passe)."
echo "2. Exécuter scripts/deploy-production.sh depuis $APP_DIR."
echo "3. sudo systemctl enable --now thot-strategie"
echo "4. Tester : curl http://129.0.121.18:8080/"
echo ""
echo "Ne touche PAS aux blocs Nginx existants pour propme.cm."
