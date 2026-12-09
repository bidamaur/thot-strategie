# COMMUNITY

## GET /api/community/me

Profil communautaire de l'utilisateur connecté.

**Authentification**: Requise

---

## GET /api/community/feed

Fil d'actualité de la communauté.

**Authentification**: Requise

**Query**: `?limit=20&offset=0`

---

## POST /api/community/posts

Créer un post.

**Authentification**: Requise

**Body**: `{ "content": "string", "imageUrl": "string (optional)" }`

---

## GET /api/community/posts/[postId]

Détails d'un post.

---

## POST /api/community/posts/[postId]/comments

Ajouter un commentaire.

**Authentification**: Requise

**Body**: `{ "content": "string" }`

---

## POST /api/community/posts/[postId]/reaction

Réagir à un post.

**Authentification**: Requise

**Body**: `{ "type": "LIKE | LOVE | LAUGH | WOW | SAD | ANGRY" }`

---

## GET /api/community/friends

Liste des amis.

**Authentification**: Requise

---

## POST /api/community/friends

Envoyer une demande d'ami.

**Authentification**: Requise

**Body**: `{ "username": "string" }`

---

## GET /api/community/rooms

Liste des salons de discussion.

**Authentification**: Requise

---

## GET /api/community/rooms/[slug]

Détails d'un salon.

---

## GET /api/community/notifications

Notifications de l'utilisateur.

**Authentification**: Requise

**Query**: `?unread=true&limit=20`

---

## GET /api/clubs

Liste des clubs.

**Authentification**: Non requise

---

## GET /api/clubs/[slug]

Détails d'un club.

---

## POST /api/clubs/[slug]/logo

Upload du logo d'un club.

**Authentification**: Requise (admin du club)

---

## Clubs: Interclub

### GET /api/interclub

Matchs inter-clubs.

### GET /api/interclub/[matchId]

Détails d'un match inter-club.

---

## Modération (Admin)

### GET /api/admin/community/moderation

File de modération.

**Authentification**: Requise (admin)

### GET /api/admin/community/rooms

Gestion des salons (admin).

---

## Signalements

### POST /api/community/reports

Signaler un contenu.

**Authentification**: Requise

**Body**: `{ "targetType": "POST | COMMENT | USER", "targetId": "string", "reason": "string" }`
