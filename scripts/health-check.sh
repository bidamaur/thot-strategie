#!/usr/bin/env bash
# =============================================================================
# THOT STRATÉGIE — Script de santé (health check)
# Vérifie que l'app répond et que la session fonctionne.
# À exécuter sur le serveur ou depuis l'extérieur.
# =============================================================================
set -euo pipefail

HOST="${1:-http://129.0.121.18:8080}"
TIMEOUT="${2:-10}"

echo "=== Health Check Thot Stratégie ==="
echo "Cible : $HOST"

# 1. Vérifier que le serveur répond
echo -n "1. Connexion racine... "
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$TIMEOUT" "$HOST/" 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "307" ] || [ "$HTTP_CODE" = "308" ]; then
  echo "OK ($HTTP_CODE)"
else
  echo "ÉCHEC ($HTTP_CODE)"
  exit 1
fi

# 2. Vérifier l'endpoint de session (nécessite un cookie valide, mais doit répondre 200/401)
echo -n "2. Endpoint /api/auth/me... "
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$TIMEOUT" -b "thot_session=test_invalide" "$HOST/api/auth/me" 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
  echo "OK ($HTTP_CODE)"
else
  echo "ÉCHEC ($HTTP_CODE)"
  exit 1
fi

# 3. Vérifier le port d'écoute côté serveur (si exécuté localement)
if command -v ss &>/dev/null; then
  echo -n "3. Port $PORT écouté... "
  if ss -tln | grep -q ":${PORT:-8080}"; then
    echo "OK"
  else
    echo "ATTENTION : port non trouvé par ss (peut-être Nginx reverse-proxy)"
  fi
fi

echo "=== Health Check terminé ==="
