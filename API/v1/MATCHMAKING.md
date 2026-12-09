# MATCHMAKING

## POST /api/matchmaking/join (via Socket.IO)

Rejoindre la file d'attente de matchmaking.

**Événement Socket**: `join_queue`

**Payload**:
```json
{
  "gameType": "CHESS | CHECKERS",
  "draughtsVariant": "ENGLISH | INTERNATIONAL (optional)",
  "mode": "CASUAL | RATED | MONEY",
  "stake": 0,
  "timeControl": { "initial": 900, "increment": 0 },
  "rated": true
}
```

## POST /api/matchmaking/leave (via Socket.IO)

Quitter la file d'attente.

**Événement Socket**: `leave_queue`

## GET /api/matchmaking/status (via Socket.IO)

Statut de la file d'attente.

**Événement Socket**: `queue_update`

**Réponse**:
```json
{
  "waiting": 5,
  "estimatedWait": 30,
  "position": 2
}
```

## Timeout

La file d'attente a un timeout de 30 secondes. Si aucun adversaire n'est trouvé,
un événement `queue_timeout` est émis au joueur.

## Critères de matchmaking

- Type de jeu (échecs/dames)
- Variante de dames
- Mode (casual/rated/money)
- Mise (pour parties avec argent)
- Contrôle du temps
- Points ELO (fourchette)
- Localisation (optionnel)
