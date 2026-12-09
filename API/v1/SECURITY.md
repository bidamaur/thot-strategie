# SECURITY

## Authentification

- Sessions basées sur des cookies HTTP-only signés (HMAC-SHA256)
- Expiration: 30 jours
- Renouvellement automatique à chaque requête
- SameSite=strict, Secure en production

## Autorisation

- Rôles: USER, ADMIN, MODERATOR
- Vérification côté serveur pour chaque action sensible
- Permissions granulaires par ressource

## Protection des données

- Mots de passe hashés (bcrypt)
- Tokens de session non exposés au client
- Données sensibles jamais loggées
- Rate limiting sur les endpoints sensibles

## Opérations financières

- Toutes les transactions sont atomiques (Prisma transactions)
- Verrouillage optimiste (conditional updateMany)
- Idempotency keys pour les retraits
- Commission calculée côté serveur
- Audit trail complet (AuditLog + BalanceTransaction)

## Protection Socket.IO

- Authentification via cookie à la connexion
- Validation de l'identité à chaque événement
- Vérification du droit de jouer avant chaque coup
- Rate limiting sur les événements
- Protection contre les coups dupliqués (idempotency)

## Validation des données

- Validation stricte côté serveur (Zod ou manuel)
- Les données client ne sont jamais considérées comme fiables
- Sanitization des entrées utilisateur
- Protection XSS via React (escaping automatique)

## Rate Limiting

| Endpoint | Limite |
|----------|--------|
| Login | 5 tentatives / 15 min |
| Register | 3 / heure |
| API général | 100 / min |
| Socket events | 30 / sec par socket |
| Matchmaking | 1 join / 5 sec |
