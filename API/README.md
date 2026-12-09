# THOT STRATÉGIE — API Documentation

Ce dossier contient la documentation technique de l'API REST et du protocole Socket.IO
de la plateforme THOT STRATÉGIE.

## Structure

```
API/
├── README.md
└── v1/
    ├── README.md
    ├── openapi.yaml
    ├── AUTHENTICATION.md
    ├── USERS.md
    ├── GAMES.md
    ├── SOCKET_EVENTS.md
    ├── MATCHMAKING.md
    ├── TOURNAMENTS.md
    ├── RANKINGS.md
    ├── WALLET.md
    ├── COMMUNITY.md
    ├── NOTIFICATIONS.md
    ├── ERRORS.md
    ├── SECURITY.md
    ├── DATA_MODELS.md
    └── examples/
        ├── authentication.json
        ├── game.json
        ├── move.json
        ├── tournament.json
        └── socket-events.json
```

## Version

- **API Version**: v1
- **Base URL**: `https://thot-strategie.cm/api/v1` (production) / `http://localhost:3000/api/v1` (dev)
- **Socket.IO URL**: `wss://thot-strategie.cm` (production) / `ws://localhost:3000` (dev)

## Authentification

L'API utilise des sessions basées sur des cookies HTTP-only signés (HMAC-SHA256).
Le token de session est stocké dans un cookie `thot_session`.

Pour les clients mobiles (futurs), l'authentification par token Bearer sera supportée
via le même endpoint `/api/v1/auth/login`.

## Conventions

- Toutes les routes sont préfixées par `/api/v1/`
- Les réponses JSON utilisent le format `{ success: boolean, ... }`
- Les erreurs utilisent le format `{ error: string, code?: string }`
- Les dates sont en ISO 8601
- Les montants sont en FCFA (entiers ou décimaux selon le contexte)
- Les identifiants sont des UUID (cuid)
