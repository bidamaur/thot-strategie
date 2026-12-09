# DATA MODELS

## User

```typescript
interface User {
  id: string;           // cuid
  username: string;     // unique, 3-20 chars
  email: string;        // unique
  isAdmin: boolean;
  isPremium: boolean;
  elo: number;          // default 1200
  pointsFree: number;   // points gratuits
  country: string | null;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

## Match

```typescript
interface Match {
  id: string;
  gameType: "CHESS" | "CHECKERS";
  draughtsVariant: "ENGLISH" | "INTERNATIONAL" | null;
  mode: "CASUAL" | "RATED" | "MONEY";
  status: "WAITING" | "IN_PROGRESS" | "FINISHED" | "ABORTED" | "DRAW";
  whitePlayerId: string;
  blackPlayerId: string;
  fen: string;           // position FEN (chess) ou état sérialisé (draughts)
  moves: Move[];
  timeControl: { initial: number; increment: number };
  betAmount: number | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  winnerId: string | null;
  result: "WHITE_WIN" | "BLACK_WIN" | "DRAW" | "ABORT" | null;
}
```

## Move

```typescript
interface Move {
  from: string;         // e.g. "e2"
  to: string;           // e.g. "e4"
  san: string;          // notation SAN
  piece: string;        // pièce déplacée
  captured: string | null;
  promotion: string | null;
  timestamp: number;
  sequenceNumber: number;
}
```

## Tournament

```typescript
interface Tournament {
  id: string;
  name: string;
  type: TournamentType;
  scope: TournamentScope;
  gameType: "CHESS" | "CHECKERS";
  status: "OPEN" | "IN_PROGRESS" | "FINISHED" | "CANCELLED";
  entryFee: number;
  maxParticipants: number;
  currentParticipants: number;
  startDate: Date;
  endDate: Date | null;
  prizePool: number;
  platformFee: number;
  config: TournamentConfig;
}
```

## Wallet

```typescript
interface Wallet {
  balance: number;           // solde total
  lockedBalance: number;     // solde bloqué (mises, retraits en cours)
  availableBalance: number;  // solde disponible
  currency: "FCFA";
}
```

## BalanceTransaction

```typescript
interface BalanceTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;      // unique reference
  note: string | null;
  createdAt: Date;
}
```

## Notification

```typescript
interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  data: Record<string, unknown> | null;
  createdAt: Date;
}
```
