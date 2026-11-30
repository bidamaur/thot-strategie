# =============================================================================
# THOT STRATÉGIE — Guide SSL / HTTPS (étape ultérieure)
# Quand vous voudrez passer en HTTPS sur le domaine dédié (ex: thot.propme.cm)
# =============================================================================

# Prérequis : nom de domaine pointant vers l'IP du serveur (A record)
# Exemple : thot.propme.cm  A  129.0.121.18

# 1. Installer Certbot (Let's Encrypt)
# sudo apt install certbot python3-certbot-nginx   # Debian/Ubuntu

# 2. Créer un bloc Nginx dédié pour le domaine Thot (NE PAS toucher propme.cm)
# /etc/nginx/sites-available/thot-ssl
#
# server {
#     listen 80;
#     server_name thot.propme.cm;
#     location /.well-known/acme-challenge/ { ... }
#     location / { return 301 https://$host$request_uri; }
# }

# 3. Obtenir le certificat
# sudo certbot --nginx -d thot.propme.cm

# 4. Mettre à jour .env
# NODE_ENV=production
# PORT=443 (ou laisser 8080 derrière Nginx SSL)
# APP_ORIGIN=https://thot.propme.cm
# DATABASE_URL=...

# 5. Redémarrer
# sudo systemctl restart thot-strategie nginx

# NOTE : tant qu'aucun domaine SSL n'est configuré, gardez APP_ORIGIN en HTTP
# et secure=false pour le cookie (déjà géré dynamiquement par le code).
