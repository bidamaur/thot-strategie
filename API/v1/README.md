# THOT STRATÉGIE API v1

## Vue d'ensemble

Cette documentation décrit l'API REST et le protocole Socket.IO de la plateforme
THOT STRATÉGIE, une plateforme de jeux en ligne (échecs et dames) avec
matchmaking, tournois, classements, économie virtuelle et communauté.

## Base URL

- **Production**: `https://thot-strategie.cm/api/v1`
- **Développement**: `http://localhost:3000/api/v1`

## Authentification

Voir [AUTHENTICATION.md](./AUTHENTICATION.md)

## Endpoints disponibles

| Domaine | Fichier | Description |
|---------|---------|-------------|
| Authentification | [AUTHENTICATION.md](./AUTHENTICATION.md) | Login, register, logout, session |
| Utilisateurs | [USERS.md](./USERS.md) | Profils, statistiques, avatars |
| Parties | [GAMES.md](./GAMES.md) | Matchs, coups, historique |
| Matchmaking | [MATCHMAKING.md](./MATCHMAKING.md) | File d'attente, recherche |
| Tournois | [TOURNAMENTS.md](./TOURNAMENTS.md) | Tournois, inscriptions, résultats |
| Classements | [RANKINGS.md](./RANKINGS.md) | Leaderboards, ELO |
| Portefeuille | [WALLET.md](./WALLET.md) | Soldes, transactions, retraits |
| Communauté | [COMMUNITY.md](./COMMUNITY.md) | Amis, posts, clubs, salons |
| Notifications | [NOTIFICATIONS.md](./NOTIFICATIONS.md) | Notifications utilisateur |
| Socket.IO | [SOCKET_EVENTS.md](./SOCKET_EVENTS.md) | Événements temps réel |
| Erreurs | [ERRORS.md](./ERRORS.md) | Codes d'erreur |
| Sécurité | [SECURITY.md](./SECURITY.md) | Sécurité et permissions |
| Modèles | [DATA_MODELS.md](./DATA_MODELS.md) | Schémas de données |

## Statut de l'API

L'API est en version 1. Les routes actuelles utilisent le préfixe `/api/`
sans version. La migration vers `/api/v1/` est en cours.

Les routes documentées ici correspondent aux routes existantes sous `/api/`.
