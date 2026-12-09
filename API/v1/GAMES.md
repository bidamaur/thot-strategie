# GAMES (Parties)

## GET /api/match/active

Récupérer la partie active de l'utilisateur connecté.

**Authentification**: Requise

**Réponse 200**:
```json
{
  "match": {
    "id": "string",
    "gameType": "CHESS | CHECKERS",
    "mode": "CASUAL | RATED | MONEY",
    "status": "WAITING | IN_PROGRESS | FINISHED",
    "whitePlayerId": "string",
    "blackPlayerId": "string",
    "fen": "string (chess position)",
    "moves": [{ "from": "e2", "to": "e4", "san": "e4" }],
    "timeControl": { "initial": 900, "increment": 0 },
    "startedAt": "ISO date"
  }
}
```

---

## GET /api/match/public

Lister les parties publiques en cours.

**Authentification**: Non requise

**Query**: `?limit=20&offset=0`

---

## GET /api/match/[matchId]/session

Récupérer les détails d'une session de match (pour reconnexion).

**Authentification**: Requise (doit être participant ou spectateur)

---

## GET /api/games/[matchId]/bet

Récupérer les informations de pari d'une partie avec mise.

**Authentification**: Requise

---

## POST /api/match/exit

Demander à quitter une partie en cours.

**Authentification**: Requise

**Body**: `{ "matchId": "string", "reason": "string" }`

---

## POST /api/match/[matchId]/resign (via Socket.IO)

Abandonner une partie (voir SOCKET_EVENTS.md).

---

## Types de parties

| gameType | Description |
|----------|-------------|
| CHESS | Échecs (règles standard FIDE) |
| CHECKERS | Dames (anglaise ou internationale) |

## Variantes de dames

| draughtsVariant | Description |
|----------------|-------------|
| ENGLISH | Dames anglaises (8x8, prise simple) |
| INTERNATIONAL | Dames internationales (10x10, prise multiple obligatoire) |

## Modes de partie

| mode | Description |
|------|-------------|
| CASUAL | Partie amicale (pas d'impact ELO) |
| RATED | Partie classée (impact ELO) |
| MONEY | Partie avec mise financière |

## Statuts

| status | Description |
|--------|-------------|
| WAITING | En attente d'adversaire |
| IN_PROGRESS | En cours |
| FINISHED | Terminée |
| ABORTED | Annulée (< N coups) |
| DRAW | Nulle |
