# RANKINGS

## GET /api/player/leaderboard

Classement général des joueurs.

**Authentification**: Non requise

**Query**: `?gameType=CHESS&limit=50&offset=0`

**Réponse 200**:
```json
{
  "rankings": [{
    "rank": 1,
    "userId": "string",
    "username": "string",
    "elo": 1850,
    "gamesPlayed": 120,
    "winRate": 0.65
  }]
}
```

---

## GET /api/player/rating

Rating ELO de l'utilisateur connecté.

**Authentification**: Requise

---

## GET /api/player/rating-history

Historique des changements de rating.

**Authentification**: Requise

**Query**: `?gameType=CHESS&limit=50`

---

## GET /api/player/stats

Statistiques détaillées de l'utilisateur.

**Authentification**: Requise

**Réponse 200**:
```json
{
  "stats": {
    "gamesPlayed": 150,
    "wins": 90,
    "losses": 45,
    "draws": 15,
    "winRate": 0.6,
    "currentStreak": 3,
    "bestStreak": 8,
    "elo": 1450,
    "peakElo": 1520
  }
}
```

---

## GET /api/rankings/home

Classement pour la page d'accueil (top joueurs).

**Authentification**: Non requise

---

## Système ELO

- Rating initial: 1200
- K-factor: variable selon expérience
- Mise à jour après chaque partie classée
- Séparé par type de jeu (échecs/dames)
- Historique complet conservé
