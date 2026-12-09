# ERRORS

## Format d'erreur standard

```json
{
  "error": "Message d'erreur lisible",
  "code": "ERROR_CODE (optionnel)",
  "details": {} 
}
```

## Codes HTTP

| Code | Signification |
|------|---------------|
| 200 | OK |
| 201 | Créé |
| 400 | Requête invalide |
| 401 | Non authentifié |
| 403 | Accès refusé |
| 404 | Ressource non trouvée |
| 409 | Conflit (doublon) |
| 422 | Entité non traitable |
| 429 | Trop de requêtes |
| 500 | Erreur serveur |

## Codes d'erreur applicatifs

| Code | Description |
|------|-------------|
| AUTH_INVALID_CREDENTIALS | Identifiants invalides |
| AUTH_ACCOUNT_LOCKED | Compte verrouillé |
| AUTH_EMAIL_NOT_VERIFIED | Email non vérifié |
| AUTH_SESSION_EXPIRED | Session expirée |
| AUTH_RATE_LIMITED | Trop de tentatives |
| GAME_NOT_FOUND | Partie non trouvée |
| GAME_NOT_YOUR_TURN | Pas votre tour |
| GAME_INVALID_MOVE | Coup invalide |
| GAME_ALREADY_FINISHED | Partie déjà terminée |
| GAME_PLAYER_NOT_IN_MATCH | Joueur non dans la partie |
| MATCHMAKING_ALREADY_IN_QUEUE | Déjà en file d'attente |
| MATCHMAKING_QUEUE_TIMEOUT | Timeout de la file (30s) |
| TOURNAMENT_FULL | Tournoi complet |
| TOURNAMENT_ALREADY_JOINED | Déjà inscrit |
| TOURNAMENT_NOT_OPEN | Tournoi non ouvert |
| WALLET_INSUFFICIENT_FUNDS | Solde insuffisant |
| WALLET_WITHDRAWAL_MIN | Montant minimum non atteint |
| WALLET_WITHDRAWAL_MAX | Montant maximum dépassé |
| WALLET_WITHDRAWAL_PENDING | Retrait déjà en cours |
| PERMISSION_DENIED | Permission refusée |
| VALIDATION_ERROR | Erreur de validation |
| SERVER_ERROR | Erreur serveur interne |
