# AUTHENTICATION

## POST /api/auth/register

Créer un nouveau compte utilisateur.

**Authentification**: Non requise

**Body**:
```json
{
  "username": "string (3-20 chars)",
  "email": "string (valid email)",
  "password": "string (min 8 chars)",
  "country": "string (optional)"
}
```

**Réponse 201**:
```json
{
  "success": true,
  "message": "Compte créé. Vérifiez votre email."
}
```

**Erreurs**: 400 (validation), 409 (email/username existant), 429 (rate limit)

---

## POST /api/auth/login

Authentifier un utilisateur et créer une session.

**Authentification**: Non requise

**Body**:
```json
{
  "email": "string",
  "password": "string"
}
```

**Réponse 200**:
```json
{
  "success": true,
  "user": {
    "id": "string",
    "username": "string",
    "email": "string",
    "isAdmin": false,
    "isPremium": false,
    "elo": 1200,
    "pointsFree": 0
  }
}
```

**Cookies**: `thot_session` (HTTP-only, signed, 30j expiry)

**Erreurs**: 401 (identifiants invalides), 429 (trop de tentatives), 403 (compte désactivé)

---

## POST /api/auth/logout

Déconnecter l'utilisateur et supprimer la session.

**Authentification**: Requise (cookie)

**Réponse 200**: `{ "success": true }`

---

## GET /api/auth/me

Récupérer les informations de l'utilisateur connecté.

**Authentification**: Requise (cookie)

**Réponse 200**:
```json
{
  "user": {
    "id": "string",
    "username": "string",
    "email": "string",
    "isAdmin": false,
    "isPremium": false,
    "elo": 1200,
    "pointsFree": 0
  }
}
```

---

## POST /api/auth/verify-email

Vérifier l'email avec un token reçu par email.

**Authentification**: Non requise

**Body**: `{ "token": "string" }`

**Réponse 200**: `{ "success": true }`

---

## POST /api/auth/forgot-password

Demander un lien de réinitialisation de mot de passe.

**Authentification**: Non requise

**Body**: `{ "email": "string" }`

**Réponse 200**: `{ "success": true, "message": "Email envoyé si le compte existe" }`

---

## POST /api/auth/reset-password

Réinitialiser le mot de passe avec un token.

**Authentification**: Non requise

**Body**: `{ "token": "string", "password": "string" }`

**Réponse 200**: `{ "success": true }`

---

## Sécurité

- Sessions signées HMAC-SHA256
- Cookies HTTP-only, SameSite=strict, Secure en production
- Rate limiting sur login (5 tentatives / 15 min)
- Verrouillage de compte après échecs répétés
- Tokens de vérification email avec expiration (24h)
- Tokens de reset password avec expiration (1h)
