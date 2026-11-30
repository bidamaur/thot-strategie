#!/usr/bin/env bash
# =============================================================================
# THOT STRATÉGIE — Diagnostic erreur création de compte (production)
# À exécuter sur le serveur dans /srv/thot/app
# =============================================================================
set -euo pipefail

APP_DIR="/srv/thot/app"
cd "$APP_DIR"

echo "=== DIAGNOSTIC THOT STRATÉGIE ==="
echo ""

# 1. Vérifier que le processus tourne
echo "--- 1. Processus et port ---"
ps aux | grep -E "tsx|node|next" | grep -v grep || echo "Aucun processus Node/tsx trouvé"
ss -tlnp | grep -E "8080|3000" || echo "Aucun port 8080/3000 en écoute"

# 2. Vérifier l'environnement
echo ""
echo "--- 2. Variables d'environnement (.env) ---"
grep -E "NODE_ENV|PORT|APP_ORIGIN|DATABASE_URL" .env 2>/dev/null || echo ".env introuvable"

# 3. Tester la base de données
echo ""
echo "--- 3. Connexion base de données ---"
if command -v psql &>/dev/null; then
  DB_URL=$(grep "^DATABASE_URL=" .env | cut -d= -f2- | tr -d '"')
  if [ -n "$DB_URL" ]; then
    echo "Tentative de connexion…"
    PGPASSWORD=$(echo "$DB_URL" | sed 's/.*://;s/@.*//') psql "$DB_URL" -c "SELECT count(*) AS users_count FROM \"User\";" 2>&1 || echo "ERREUR DB : voir ci-dessus"
  else
    echo "DATABASE_URL vide dans .env"
  fi
else
  echo "psql non installé, saut du test DB"
fi

# 4. Logs récents de l'application
echo ""
echo "--- 4. Logs système (si systemd) ---"
journalctl -u thot-strategie -n 60 --no-pager 2>/dev/null || echo "Aucun service systemd thot-strategie ou journalctl indisponible"

# 5. Test direct de l'API register
echo ""
echo "--- 5. Test API register (curl) ---"
curl -s -w "\nHTTP_CODE: %{http_code}\n" -X POST http://127.0.0.1:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"diag_prod","password":"Diag1234!"}' 2>&1 || echo "curl a échoué (serveur joignable ?)"

# 6. Test direct de l'API login (si l'utilisateur existe déjà)
echo ""
echo "--- 6. Test API login ---"
curl -s -w "\nHTTP_CODE: %{http_code}\n" -X POST http://127.0.0.1:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"diag_prod","password":"Diag1234!"}' 2>&1 || echo "curl a échoué"

echo ""
echo "=== FIN DU DIAGNOSTIC ==="
echo "Copiez l'intégralité de ce résultat et envoyez-le pour analyse."
