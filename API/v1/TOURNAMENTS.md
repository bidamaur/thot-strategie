# TOURNAMENTS

## GET /api/tournaments

Lister les tournois disponibles.

**Authentification**: Non requise

**Query**: `?status=OPEN&gameType=CHESS&limit=20&offset=0`

**Réponse 200**:
```json
{
  "tournaments": [{
    "id": "string",
    "name": "string",
    "type": "ELIMINATION | SWISS | ARENA | ...",
    "gameType": "CHESS | CHECKERS",
    "status": "OPEN | IN_PROGRESS | FINISHED",
    "entryFee": 0,
    "maxParticipants": 32,
    "currentParticipants": 16,
    "startDate": "ISO date",
    "prizePool": 10000
  }]
}
```

---

## GET /api/tournaments/[tournamentId]

Détails d'un tournoi.

---

## POST /api/tournaments/[tournamentId]/join

Rejoindre un tournoi.

**Authentification**: Requise

**Body**: `{ "entryFee": 0 }` (si applicable)

---

## POST /api/tournaments/[tournamentId]/start

Démarrer un tournoi (admin/créateur).

**Authentification**: Requise (admin ou créateur)

---

## Types de tournois

| Type | Description |
|------|-------------|
| ELIMINATION | Élimination simple |
| DOUBLE_ELIMINATION | Double élimination |
| GROUPS_ELIMINATION | Phase de groupes puis élimination |
| SWISS | Système suisse |
| ROUND_ROBIN | Round robin (tous contre tous) |
| LEAGUE | Ligue avec classement |
| SURVIVAL_BANK | Survival (capital-based, paris par match) |
| ARENA | Arène (temps limité, top-3 récompensés) |

## Scopes

| Scope | Description |
|-------|-------------|
| LOCAL | Tournoi local |
| REGIONAL | Régional |
| NATIONAL | National |
| CONTINENTAL | Continental |
| GLOBAL | Mondial |
| CLUB | Club |
| PRIVATE | Privé |
