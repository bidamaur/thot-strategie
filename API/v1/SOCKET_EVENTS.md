# SOCKET.IO EVENTS

## Connexion

**URL**: `ws://localhost:3000` (dev) / `wss://thot-strategie.cm` (prod)
**Namespace**: `/` (principal), `/spectators` (spectateurs)
**Authentification**: Cookie `thot_session` envoyé automatiquement

### Événements de connexion

| Événement | Direction | Payload | Description |
|-----------|-----------|---------|-------------|
| `connect` | S→C | `{}` | Connexion établie |
| `disconnect` | S→C | `{ reason }` | Déconnexion |
| `connect_error` | S→C | `{ message }` | Erreur de connexion |
| `presence_update` | S→C (broadcast) | `{ onlinePlayers: number }` | Nombre de joueurs en ligne |

---

## Matchmaking

### Client → Serveur

| Événement | Payload | Description |
|-----------|---------|-------------|
| `join_queue` | `{ gameType, draughtsVariant?, mode, stake?, timeControl, rated }` | Rejoindre la file |
| `leave_queue` | `{}` | Quitter la file |

### Serveur → Client

| Événement | Payload | Description |
|-----------|---------|-------------|
| `queue_update` | `{ waiting, estimatedWait, position }` | Statut de la file |
| `queue_timeout` | `{}` | Timeout (30s) sans adversaire |
| `match_found` | `{ matchId, opponent, color }` | Partie trouvée |

---

## Partie (Match)

### Client → Serveur

| Événement | Payload | Description |
|-----------|---------|-------------|
| `join_match` | `{ matchId }` | Rejoindre une partie |
| `make_move` | `{ matchId, from, to, promotion? }` | Jouer un coup |
| `resign_match` | `{ matchId }` | Abandonner |
| `offer_draw` | `{ matchId }` | Proposer nulle |
| `respond_draw_offer` | `{ matchId, accept: boolean }` | Répondre à une offre de nulle |
| `request_rematch` | `{ matchId }` | Demander revanche |
| `cancel_rematch` | `{ matchId }` | Annuler demande de revanche |
| `leave_match` | `{ matchId }` | Quitter la partie |
| `chat_message` | `{ matchId, message }` | Envoyer un message |
| `propose_bet` | `{ matchId, amount }` | Proposer une mise |
| `accept_bet` | `{ matchId }` | Accepter une mise |
| `reject_bet` | `{ matchId }` | Refuser une mise |
| `counter_bet` | `{ matchId, amount }` | Contre-proposition |
| `propose_time` | `{ matchId, timeControl }` | Proposer un contrôle du temps |
| `respond_time` | `{ matchId, accept: boolean }` | Répondre à une proposition de temps |

### Serveur → Client

| Événement | Payload | Description |
|-----------|---------|-------------|
| `match_state` | `{ match, moves, clocks, turn }` | État complet de la partie |
| `move_accepted` | `{ move, fen, clocks, turn }` | Coup accepté |
| `move_rejected` | `{ reason }` | Coup rejeté |
| `match_finished` | `{ result, winner, reason }` | Partie terminée |
| `player_disconnected` | `{ playerId, gracePeriod }` | Joueur déconnecté |
| `player_reconnected` | `{ playerId }` | Joueur reconnecté |
| `draw_offer_updated` | `{ offer: { from, expiresAt } }` | Offre de nulle mise à jour |
| `rematch_requested` | `{ from }` | Demande de revanche |
| `rematch_accepted` | `{ newMatchId }` | Revanche acceptée |
| `bet_proposed` | `{ amount, from }` | Mise proposée |
| `bet_accepted` | `{ amount }` | Mise acceptée |
| `chat_message` | `{ from, message, timestamp }` | Message de chat |
| `time_proposed` | `{ timeControl, from }` | Contrôle du temps proposé |
| `cut_match` | `{}` | Partie coupée (abandon technique) |

---

## Spectateurs

### Namespace: `/spectators`

| Événement | Direction | Payload | Description |
|-----------|-----------|---------|-------------|
| `watch_match` | C→S | `{ matchId }` | Regarder une partie |
| `unwatch_match` | C→S | `{ matchId }` | Arrêter de regarder |
| `support_player` | C→S | `{ matchId, playerId }` | Soutenir un joueur |
| `spectator_count` | S→C | `{ count }` | Nombre de spectateurs |

---

## Présence

| Événement | Direction | Payload | Description |
|-----------|-----------|---------|-------------|
| `presence_update` | S→C (broadcast) | `{ onlinePlayers: number }` | Mise à jour présence |

---

## Reconnexion

Lors de la reconnexion, le client doit:
1. Se reconnecter au Socket.IO
2. Émettre `join_match` avec le `matchId`
3. Le serveur renvoie `match_state` avec l'état complet
4. Le client met à jour son interface

**Grace period**: 120 secondes avant forfeit automatique

---

## Gestion des erreurs

Les erreurs Socket.IO sont émises via l'événement `error`:
```json
{
  "event": "make_move",
  "message": "Coup invalide",
  "code": "GAME_INVALID_MOVE"
}
```

## Reconnexion automatique

Le client Socket.IO est configuré avec:
- `reconnection: true`
- `reconnectionAttempts: 10`
- `reconnectionDelay: 1000`
- `reconnectionDelayMax: 5000`
- `timeout: 20000`

Le serveur détecte les connexions actives via heartbeat (pingInterval: 25000, pingTimeout: 60000).
