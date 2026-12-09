# NOTIFICATIONS

## GET /api/community/notifications

Liste des notifications de l'utilisateur connecté.

**Authentification**: Requise

**Query**: `?unread=true&limit=20&offset=0`

**Réponse 200**:
```json
{
  "notifications": [{
    "id": "string",
    "type": "FRIEND_REQUEST | GAME_INVITE | TOURNAMENT_START | ...",
    "title": "string",
    "message": "string",
    "read": false,
    "createdAt": "ISO date",
    "data": {}
  }],
  "unreadCount": 5
}
```

---

## Types de notifications

| Type | Description |
|------|-------------|
| FRIEND_REQUEST | Demande d'ami |
| FRIEND_ACCEPTED | Ami accepté |
| GAME_INVITE | Invitation de partie |
| TOURNAMENT_START | Début de tournoi |
| TOURNAMENT_RESULT | Résultat de tournoi |
| MATCH_RESULT | Résultat de partie |
| DRAW_OFFER | Proposition de nulle |
| REMATCH_REQUEST | Demande de revanche |
| SYSTEM | Notification système |
| MODERATION | Action de modération |

---

## Marquage comme lu

Les notifications sont marquées comme lues lors de la consultation
ou via l'événement Socket.IO `notification_read`.
