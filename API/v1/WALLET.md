# WALLET

## GET /api/wallet

Solde et informations du portefeuille.

**Authentification**: Requise

**Réponse 200**:
```json
{
  "wallet": {
    "balance": 5000.00,
    "lockedBalance": 1000.00,
    "availableBalance": 4000.00,
    "currency": "FCFA"
  }
}
```

---

## GET /api/wallet/transactions

Historique des transactions.

**Authentification**: Requise

**Query**: `?limit=50&offset=0&type=DEPOSIT`

---

## POST /api/wallet/withdrawal

Demander un retrait.

**Authentification**: Requise

**Body**:
```json
{
  "amount": 5000,
  "paymentMethod": "ORANGE_MONEY | MTN_MOMO",
  "phoneNumber": "+237600000000",
  "idempotencyKey": "string (optional)"
}
```

**Réponse 201**:
```json
{
  "success": true,
  "withdrawal": {
    "id": "string",
    "amount": 5000,
    "status": "PENDING",
    "createdAt": "ISO date"
  }
}
```

**Limites**: Min 1000 FCFA, Max 500000 FCFA
**Commission**: 5% par défaut

---

## POST /api/wallet/buy-mock

Achat de points (mode test).

**Authentification**: Requise

---

## Admin: Gestion des retraits

### GET /api/admin/withdrawals

Lister les demandes de retrait (admin).

**Authentification**: Requise (admin)

**Query**: `?status=PENDING`

### POST /api/admin/withdrawals/[id]

Traiter un retrait (approuver/rejeter/payer).

**Authentification**: Requise (admin)

**Body**: `{ "action": "APPROVE | REJECT | PAY", "note": "string" }`

## Types de transactions

| Type | Description |
|------|-------------|
| DEPOSIT | Dépôt |
| WITHDRAWAL | Retrait |
| GAME_BET | Mise de partie |
| GAME_WIN | Gain de partie |
| TOURNAMENT_ENTRY | Inscription tournoi |
| TOURNAMENT_PRIZE | Prix de tournoi |
| COMMISSION | Commission plateforme |
| REFUND | Remboursement |
