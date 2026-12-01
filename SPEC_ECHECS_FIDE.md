# Spécification technique — Module Échecs (FIDE)

**Version :** 1.0  
**Référence :** FIDE Laws of Chess, édition en vigueur (2023, 10e édition)  
**Langage d'implémentation :** TypeScript / React  
**Objet :** SPÉCIFICATION TECHNIQUE pour l'IA d'implémentation du module échecs. Aucune ambiguïté tolérée.

---

## Sommaire

1. Documentation des règles (Volet 1) — sections A à G
2. Checklist d'audit (Volet 2)
3. Plan d'implémentation priorisé
4. Cas de test automatisés
5. Recommandations design (Volet 3)
6. Annexes : FEN, PGN, UCI, formules Elo, références FIDE

---

## 1. Documentation des règles (Volet 1)

### A. Plateau et matériel

#### A.1 Dimensions et notation
- Le plateau est un carré de **8×8 cases** (64 cases).
- Alternance claire / sombre. La case en bas à droite (depuis la position du joueur blanc) est **claire (h1)**.
- Notation algébrique : colonnes `a` à `h` (de la gauche du blanc), rangées `1` à `8` (de la maison du blanc vers celle du noir).
- Case `a1` = coin bas gauche du blanc. Case `h8` = coin haut droit du blanc.
- Exemples : `e4`, `d5`, `a1`, `h8`.

#### A.2 Pièces
| Pièce | Symbole (Blanc) | Symbole (Noir) | Valeur relative |
|-------|-----------------|----------------|-----------------|
| Roi   | K               | k              | infini          |
| Dame  | Q               | q              | 9               |
| Tour  | R               | r              | 5               |
| Fou   | B               | b              | 3               |
| Cavalier | N            | n              | 3               |
| Pion  | p (pas de lettre en SAN) | p | 1 |

- Chaque joueur commence avec 16 pièces : 1 roi, 1 dame, 2 tours, 2 fous, 2 cavaliers, 8 pions.

#### A.3 Position initiale (FEN de départ)
```
rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
```
Disposition par rangée (rangée 8 = haut, rangée 1 = bas, depuis le blanc) :
- Rangée 8 (noir) : Tour a8, Cavalier b8, Fou c8, Dame d8, Roi e8, Fou f8, Cavalier g8, Tour h8.
- Rangée 7 (noir) : 8 pions.
- Rangées 2-6 : vides.
- Rangée 2 (blanc) : 8 pions.
- Rangée 1 (blanc) : Tour a1, Cavalier b1, Fou c1, Dame d1, Roi e1, Fou f1, Cavalier g1, Tour h1.
- Blancs jouent en premier.

---

### B. Déplacement et capture de chaque pièce

#### B.1 Règles générales
- Une pièce ne peut pas sauter par-dessus une autre pièce (sauf le cavalier).
- Une pièce ne peut pas capturer une pièce de sa propre couleur.
- Une pièce capture en se déplaçant sur la case occupée par une pièce adverse (celle-ci est retirée du plateau).
- Un coup est **légal** uniquement s'il ne laisse pas le roi de son propre camp en échec (voir G : génération des coups légaux).

#### B.2 Roi (K)
- Se déplace d'**une seule case** dans n'importe quelle direction (horizontale, verticale, diagonale).
- **Ne peut pas se déplacer en échec** (sur une case attaquée par une pièce adverse).
- Ne peut pas capturer une pièce protégée (case attaquée).
- Exemple FEN légale : `4k3/8/8/8/8/8/8/4K3 w - - 0 1` → le roi blanc à e1 peut aller à d1, e2, f1, f2, d2 si ces cases ne sont pas attaquées.
- Cas illégal : roi se déplaçant sur une case attaquée par un cavalier adverse.

#### B.3 Dame (Q)
- Se déplace sur un nombre illimité de cases en ligne (rangée, colonne) ou en diagonale.
- Ne peut pas sauter par-dessus les pièces.
- Exemple : `4q3/8/8/8/8/8/8/4K3 w - - 0 1` → dame à d8 contrôle toute la 8e rangée, la colonne d, et les deux diagonales.

#### B.4 Tour (R)
- Se déplace sur un nombre illimité de cases en ligne (rangée ou colonne).
- Ne peut pas sauter par-dessus les pièces.
- Impliqué dans le roque.

#### B.5 Fou (B)
- Se déplace sur un nombre illimité de cases en diagonale.
- Reste toujours sur la même couleur de case.
- Ne peut pas sauter par-dessus les pièces.

#### B.6 Cavalier (N)
- Se déplace en « L » : 2 cases dans une direction puis 1 case perpendiculaire (ou l'inverse).
- **Saute par-dessus** les pièces (propriétaires ou adversaires).
- Attaque toujours des cases de la couleur opposée à sa case de départ.
- Exemple : cavalier à e4 attaque c3, c5, d2, d6, f2, f6, g3, g5.

#### B.7 Pion (p)
- Avance d'**une case vers l'avant** (vers la rangée 8 pour les blancs, vers la rangée 1 pour les noirs) si la case est vide.
- Depuis sa case initiale (rangée 2 pour les blancs, rangée 7 pour les noirs), peut avancer de **deux cases** si les deux cases devant sont vides.
- Capture en **diagonale** d'une case vers l'avant (une case seulement), uniquement sur une pièce adverse.
- Ne peut pas capturer en avanstraight.
- **Promotion** : lorsqu'un pion atteint la dernière rangée (8e pour les blancs, 1re pour les noirs), il DOIT être promu à dame, tour, fou ou cavalier (du même couleur). Le choix appartient au joueur.
- **Sous-promotion** autorisée (tour, fou, cavalier, pas seulement dame).
- **Prise en passant** (voir C.3).

Exemple FEN : `4P3/8/8/8/8/8/8/4k3 w - - 0 1` → pion blanc à e4 peut aller à e5 (si vide) et capturer sur d5/f5 (si pièce noire).

---

### C. Règles spéciales (subtilités critiques)

#### C.1 Roque (O-O et O-O-O)

**Définition :** Le roque est un coup double du roi et d'une tour du même camp, effectué en un seul coup.

**Conditions EXACTES (toutes doivent être remplies simultanément) :**

1. Le **roi et la tour concernée n'ont jamais été déplacés** auparavant (même s'ils sont revenus à leur case initiale, le droit au roque est perdu définitivement).
2. Toutes les cases entre le roi et la tour sont **vides**.
3. Le roi **n'est pas en échec** au moment du roque.
4. Le roi **ne traverse pas** une case attaquée par une pièce adverse.
5. Le roi **ne finit pas** sur une case attaquée.
6. La tour peut être attaquée (cela n'interdit pas le roque), mais elle ne doit pas être « clouée » de manière à empêcher le mouvement (en pratique, si la tour est clouée, le roi ne peut pas roquer de ce côté car cela déplacerait une pièce clouée — voir G).

**Petit roque (O-O) :** Roi de e1 vers g1, tour de h1 vers f1 (blancs). Symétrique pour les noirs (e8→g8, h8→f8).
**Grand roque (O-O-O) :** Roi de e1 vers c1, tour de a1 vers d1 (blancs). Symétrique pour les noirs (e8→c8, a8→d8).

**Cas limites :**
- Roque interdit si le roi est en échec (même si le roque le sortirait d'échec — ce n'est pas autorisé).
- Roque interdit si le roi traverse une case attaquée (ex: petit roque interdit si f1 est attaqué).
- Roque interdit si la case d'arrivée est attaquée (ex: petit roque interdit si g1 est attaqué).
- Roque interdit si une pièce se trouve entre le roi et la tour.
- Roque interdit si le roi ou la tour a déjà bougé, même s'ils sont revenus.

Exemple FEN (petit roque possible) : `r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1` → blancs peuvent jouer O-O (g1) et O-O-O (c1).
Exemple FEN (roque interdit, roi en échec) : `r3k2r/8/4q3/8/8/8/8/R3K2R w KQkq - 0 1` → dame noire à d5 attaque e4 et... (vérifier si e1 est attaqué).

#### C.2 Prise en passant

**Définition :** Capture spéciale d'un pion qui vient d'avancer de deux cases.

**Conditions EXACTES :**
1. Un pion adverse vient d'avancer de **deux cases** depuis sa case initiale (coup précédent immédiat).
2. La case d'arrivée de ce pion est adjacente (colonne voisine) à la case d'un pion du joueur.
3. La capture doit être effectuée **immédiatement au coup suivant** uniquement (droit perdu si pas joué tout de suite).
4. Le pion capturé se trouve sur la case qu'il a traversée (la case intermédiaire), pas sur sa case d'arrivée finale.
5. La case cible (derrière le pion capturé, dans la colonne du pion capturé) doit être vide (le pion capturé y passe).
6. La prise en passant qui mettrait le roi du joueur en échec est **interdite** (clouage).

**Mécanique :** Si un pion noir avance de e7 à e5, le pion blanc sur d5 peut capturer en passant en se déplaçant sur e6 (case intermédiaire), et le pion noir sur e5 est retiré.

Exemple FEN : `4k3/8/8/1PpP3/8/8/8/4K3 w - - 0 1` → blanc à d5, noir vient de jouer f7-f5 (ou d7-d5). Blanc peut capturer en passant : dxe6 (prenant le pion noir sur e5, arrivant sur e6).

**Test unitaire suggéré :** Vérifier qu'après `e4 e5`, le coup `dxe6` est illégal (pas de prise en passant possible). Après `e4 e5 d4 d5`, `cxd6` est illégal. Après `e4 e5 d4 exd4`, `c3` puis `dxc3` en passant...

#### C.3 Promotion

**Définition :** Quand un pion atteint la dernière rangée adverse.

**Conditions EXACTES :**
1. Le pion atteint la rangée 8 (blancs) ou 1 (noirs).
2. Le joueur DOIT choisir une pièce de promotion : dame, tour, fou ou cavalier (même couleur).
3. La promotion est obligatoire (le pion ne reste pas pion).
4. La promotion peut se faire **avec capture** (le pion capture sur la dernière rangée et promeut).
5. La **sous-promotion** est autorisée (tour, fou, cavalier).
6. Plusieurs reines (ou autres pièces) du même couleur peuvent coexister sur le plateau.

**Notation SAN :** `e8=Q`, `e8=R`, `e8=B`, `e8=N`. Avec capture : `dxe8=Q`.

Exemple FEN : `4k3/8/8/8/8/4P3/8/4K3 w - - 0 1` → pion blanc à e7 peut aller à e8 et promouvoir. Coups légaux : `e8=Q`, `e8=R`, `e8=B`, `e8=N`.

---

### D. Conditions de fin de partie

#### D.1 Échec et mat (victoire)
- Le roi est en échec et aucun coup légal ne peut le sortir d'échec.
- Résultat : victoire pour le joueur donnant mat.

#### D.2 Pat (stalemate, nulle)
- Le joueur à jouer n'est **pas en échec** mais n'a **aucun coup légal**.
- Résultat : nulle.

**Piège d'implémentation :** Ne pas confondre pat et mat. Si le roi est en échec et sans coup légal → mat. Si le roi n'est PAS en échec et sans coup légal → pat.

Exemple FEN (pat) : `k7/8/8/8/8/8/8/6KQ w - - 0 1` → roi noir à a1, pas en échec, aucun coup légal (cases b1, a2, b2 contrôlées par la dame ou occupées). C'est un pat.

#### D.3 Matériel insuffisant (nulle)
- Roi contre roi → nulle.
- Roi + fou contre roi → nulle.
- Roi + cavalier contre roi → nulle.
- Roi + fou contre roi + fou **même couleur** → nulle.
- Dans ces cas, aucun camp ne peut forcer un mat.

**Règle FIDE :** La nulle par matériel insuffisant peut être déclarée immédiatement (le jeu est terminé).

#### D.4 Règle des 50 coups (et 75 coups)
- **50 coups :** Si aucun pion n'a bougé et aucune prise n'a eu lieu pendant 50 coups consécutifs (50 coups par chaque joueur = 100 demi-coups), le joueur à jouer peut réclamer la nulle.
- **75 coups :** Même condition mais à 75 coups (150 demi-coups), la nulle est **automatique** (l'arbitre l'intervient, même sans réclamation).
- Un « coup » = un demi-coup (un coup d'un seul joueur). Le compteur se remet à zéro à chaque mouvement de pion ou prise.

#### D.5 Répétition de position (3 fois)
- Si la même position se produit **3 fois** avec le même joueur à jouer et les mêmes droits de roque et prises en passant possibles, le joueur peut réclamer la nulle.
- La position inclut : placement des pièces, joueur à jouer, droits de roque, prise en passant possible.
- Les coups entre les répétitions n'ont pas besoin d'être identiques.

#### D.6 Autres fins de partie
- Abandon : un joueur abandonne, l'autre gagne.
- Accord mutuel : nulles.
- Timeout (délai dépassé) : le joueur perd, sauf si l'adversaire n'a pas de matériel suffisant pour mat → nulle.
- Proposition de nulle : un joueur propose la nulle, l'autre accepte ou refuse.
- Adjudication : décision de l'arbitre (rare en ligne).

#### D.7 Pendule et time control
- **Time control classique :** temps de base + incrément par coup (ex: 90 min + 30s/coup).
- **Delay (temps différé) :** le chronomètre ne démarre qu'après un délai fixé.
- **Flag (chute) :** si le temps d'un joueur atteint zéro avant qu'il ait complété son coup, il perd, sauf si l'adversaire ne peut pas mat → nulle.
- Le coup est considéré joué quand la pièce est relâchée sur la case d'arrivée (et le pendule appuyé en présentiel).

---

### E. Notation et protocole

#### E.1 Notation algébrique complète (SAN)
- Pièce : K, Q, R, B, N (le pion n'a pas de lettre).
- Capture : `x` (ex: `Nxe5`).
- Déplacement de pion : juste la case d'arrivée (ex: `e4`), capture : `exd5`.
- Échec : `+`. Échec et mat : `#`.
- Roque petit : `O-O`. Roque grand : `O-O-O`.
- Promotion : `e8=Q`. Capture avec promotion : `dxe8=Q#`.
- Désambiguïsation : si deux pièces du même type peuvent aller à la même case, on précise la colonne ou la rangée de départ (ex: `Nbd2`, `R1e2`).
- Prise en passant : `exd6 e.p.` (le « e.p. » est optionnel en SAN strict).

#### E.2 Notation FEN (Forsyth-Edwards)
Format : `placement actif roque passant demi-coups coups`
- `placement` : rangées de 8 à 1, séparées par `/`. Pièces blanches en majuscules, noires en minuscules. Cases vides = chiffre. Ex: `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR`.
- `actif` : `w` ou `b`.
- `roque` : `KQkq` (droits de roque blanc/roi, blanc/dame, noir/roi, noir/dame). `-` si aucun.
- `passant` : case de prise en passant possible (ex: `e3`) ou `-`.
- `demi-coups` : compteur de la règle des 50 coups.
- `coups` : numéro du coup complet (s'incrémente après le coup des noirs).

#### E.3 Notation PGN
Structure :
- **Tags** entre crochets : `[Event "..."]`, `[Site "..."]`, `[Date "..."]`, `[Round "..."]`, `[White "..."]`, `[Black "..."]`, `[Result "1-0"|"0-1"|"1/2-1/2"]`, etc.
- **Mouvements** : numérotation `1. e4 e5 2. Cf3 Cc6 ...`
- **Commentaires** : entre accolades `{ commentaire }`.
- **Variantes** : entre parenthèses `( ... )`.
- **Résultat final** : `1-0` (blancs gagnent), `0-1` (noirs gagnent), `1/2-1/2` (nulle), `*` (partie en cours).

#### E.4 UCI (Universal Chess Interface) — commandes minimales
- `uci` : initialisation du moteur.
- `debug on/off` : débogage.
- `isready` : le moteur répond `readyok`.
- `setoption name <id> value <x>` : configuration.
- `ucinewgame` : nouvelle partie.
- `position fen <fen>` ou `position startpos moves <moves>` : définir la position.
- `go <options>` : commencer le calcul (ex: `go wtime 300000 btime 300000 winc 0 binc 0`).
- `stop` : arrêter le calcul.
- `ponderhit` : le coup prévu a été joué.
- `quit` : quitter.

---

### F. Règles de compétition FIDE (pertinentes en ligne)

#### F.1 Touch-move (pièce touchée)
- En présentiel : si un joueur touche une pièce de son camp, il doit la déplacer (si un coup légal existe). S'il touche une pièce adverse, il doit la capturer (si possible).
- **En digital (clic/glisser) :** la règle de touch-move ne s'applique pas directement. Le coup est considéré joué quand le joueur relâche la pièce sur une case de destination valide et confirme (ou quand le temps est écoulé pour un premove).

#### F.2 Gestion du temps
- Incrément : temps ajouté après chaque coup.
- Delay : temps avant que le chronomètre ne démarre.
- Flag : perte par dépassement de temps.

#### F.3 Fair-play
- Détection d'utilisation de moteurs (analyse des coups, cohérence avec les meilleurs coups moteur, temps de réflexion anormalement constant).
- Détection d'assistance externe.
- Sanctions : avertissement, perte de partie, exclusion.

#### F.4 Classement Elo
**Formule :**
```
nouveau_Elo = ancien_Elo + K * (résultat - espérance)
espérance = 1 / (1 + 10^((adversaire_Elo - ancien_Elo) / 400))
```
- Résultat : 1 (victoire), 0.5 (nulle), 0 (défaite).
- **K-factor :**
  - K = 40 : nouveau joueur (moins de 30 parties) ou moins de 18 ans et moins de 2300.
  - K = 20 : joueur standard.
  - K = 10 : joueur très fort (≥ 2400) et beaucoup de parties.

#### F.5 Arbitrage
- Réclamation : un joueur peut réclamer une nulle (50 coups, répétition).
- Appel : décision de l'arbitre en dernier ressort.

---

### G. Cas limites et pièges d'implémentation

| Cas limite | Description | Gestion |
|------------|-------------|---------|
| Clouage absolu | Une pièce est clouée car la déplacer mettrait le roi en échec. Cette pièce ne peut pas bouger. | Filtrer dans la génération de coups légaux. |
| Clouage relatif | Une pièce clouée peut bouger mais expose le roi (coup illégal). | Même filtrage. |
| Roque avec tour attaquée | La tour peut être attaquée, le roque est autorisé si le roi ne traverse/finit pas en échec. | Vérifier seulement les cases du roi (départ, traversée, arrivée). |
| Prise en passant en échec | Une prise en passant qui découvre une attaque sur le roi est interdite. | Vérifier le clouage après le coup. |
| Promotion donnant mat | Une promotion peut donner échec et mat. | Traiter comme un coup normal, vérifier mat après. |
| Répétition vs 50 coups | Deux règles de nulle distinctes. Une répétition à 3 peut survenir avant 50 coups. | Compteurs indépendants. |
| Détection du pat | Roi non en échec + aucun coup légal. | Générer tous les coups légaux, si vide et pas d'échec → pat. |
| Génération des coups légaux | Tous les coups pseudo-légaux qui laissent le roi en échec doivent être filtrés. | Pour chaque pseudo-coup : l'appliquer, vérifier si le roi est attaqué, annuler sinon. |

**Règle d'or :** Un coup est légal = pseudo-légal ET ne laisse pas son propre roi en échec.

---

## 2. Checklist d'audit (Volet 2)

### A. Plateau et matériel
- [ ] Plateau 8×8 correctement orienté (h1 clair pour les blancs).
- [ ] Notation algébrique a1–h8 implémentée.
- [ ] Position initiale exacte (FEN de départ).
- [ ] 16 pièces par joueur avec bons symboles/positions.
- [ ] Alternance claire/sombre des cases.

### B. Déplacements et captures
- [ ] Roi : 1 case, toutes directions, pas d'échec.
- [ ] Dame : lignes + diagonales illimitées.
- [ ] Tour : lignes illimitées.
- [ ] Fou : diagonales illimitées, même couleur de case.
- [ ] Cavalier : en L, saute par-dessus.
- [ ] Pion : 1 case avant, 2 cases depuis initiale, capture diagonale, pas de capture straight.
- [ ] Interdiction de sauter (sauf cavalier).
- [ ] Interdiction de capturer sa propre pièce.

### C. Règles spéciales
- [ ] Roque petit (O-O) avec toutes les 6 conditions.
- [ ] Roque grand (O-O-O) avec toutes les 6 conditions.
- [ ] Roque interdit si roi en échec.
- [ ] Roque interdit si case traversée attaquée.
- [ ] Roque interdit si case d'arrivée attaquée.
- [ ] Roque interdit si roi/tour déjà déplacés.
- [ ] Prise en passant : conditions exactes, immédiat uniquement.
- [ ] Prise en passant interdite si met en échec.
- [ ] Promotion obligatoire à la dernière rangée.
- [ ] Choix dame/tour/fou/cavalier.
- [ ] Sous-promotion autorisée.
- [ ] Promotion avec capture.

### D. Fin de partie
- [ ] Échec et mat détecté.
- [ ] Pat détecté (roi pas en échec, aucun coup légal).
- [ ] Matériel insuffisant (KvK, K+BvK, K+NvK, K+BvK même couleur).
- [ ] Répétition 3 fois (nulle réclamable).
- [ ] Règle des 50 coups (nulle réclamable).
- [ ] Règle des 75 coups (nulle automatique).
- [ ] Abandon.
- [ ] Accord mutuel de nulle.
- [ ] Timeout (flag) avec matériel insuffisant → nulle.
- [ ] Proposition de nulle.

### E. Notation
- [ ] SAN complet (pièces, captures, échec, mat, roque, promotion, en passant, désambiguïsation).
- [ ] FEN import/export.
- [ ] PGN import/export (tags, commentaires, variantes).
- [ ] UCI commandes minimales.

### F. Compétition
- [ ] Gestion du temps (incrément, delay, flag).
- [ ] Fair-play (détection moteur — optionnel).
- [ ] Classement Elo (formule + K-factors).
- [ ] Proposition/réponse nulle.

---

## 3. Plan d'implémentation priorisé

| Priorité | Fonctionnalité | Effort estimé | Critère d'acceptation |
|----------|----------------|---------------|----------------------|
| **P0** | Génération des coups légaux (filtrage roi en échec) | 2 jours | Tous les coups renvoyés ne laissent pas le roi en échec. |
| **P0** | Détection mat et pat | 1 jour | Mat = roi en échec + aucun coup légal. Pat = pas d'échec + aucun coup légal. |
| **P0** | Déplacements de base (toutes pièces sauf roque/en passant/promotion) | 1.5 jours | Chaque pièce se déplace correctement selon ses règles. |
| **P0** | FEN import/export | 1 jour | FEN de départ correcte, import/export symétrique. |
| **P0** | SAN notation (génération et parse) | 2 jours | SAN généré correspond aux coups joués, parse réversible. |
| **P1** | Roque (petit et grand) avec toutes conditions | 1.5 jour | 6 conditions vérifiées, cas limites gérés. |
| **P1** | Prise en passant | 1 jour | Immédiat uniquement, interdit si échec. |
| **P1** | Promotion et sous-promotion | 1 jour | 4 choix disponibles, capture+promo possible. |
| **P1** | Règle des 50/75 coups | 1 jour | Compteur remis à zéro sur pion/prise, nulle à 50/75. |
| **P1** | Répétition 3 fois | 1 jour | Détection de position identique (y compris droits de roque). |
| **P1** | Gestion du temps (flag, incrément) | 1.5 jours | Timeout détecté, nulle si matériel insuffisant. |
| **P2** | Matériel insuffisant (nulle automatique) | 0.5 jour | Détection KvK, K+BvK, etc. |
| **P2** | PGN import/export complet | 1.5 jours | Tags, commentaires, variantes supportés. |
| **P2** | UCI interface (minimale) | 2 jours | Commandes uci, isready, position, go, stop. |
| **P2** | Proposition de nulle | 0.5 jour | Offre, acceptation, refus. |

**Total estimé : ~18-20 jours.**

---

## 4. Cas de test automatisés

### Tests unitaires (Jest/Vitest)

```ts
// Test : génération des coups légaux (filtrage échec)
test('ne génère pas de coup laissant le roi en échec', () => {
  const board = new Board('r1bqk2r/pppp1ppp/2n2n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 4 4');
  const moves = board.legalMoves();
  // Le coup Cf3-g5 laisse le roi en échec ? Vérifier absence.
  expect(moves).not.toContain('Ng5');
});

// Test : mat
test('détecte l'échec et mat', () => {
  const board = new Board('r1bqk2r/pppp1ppp/2n2n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 4 4');
  // ... position de mat
  expect(board.isCheckmate()).toBe(true);
});

// Test : pat
test('détecte le pat (pas le mat)', () => {
  const board = new Board('k7/8/8/8/8/8/8/6KQ w - - 0 1');
  expect(board.isStalemate()).toBe(true);
  expect(board.isCheckmate()).toBe(false);
});

// Test : roque petit
test('autorise le petit roque quand toutes conditions remplies', () => {
  const board = new Board('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  expect(board.legalMoves()).toContain('O-O');
});

// Test : roque interdit si roi en échec
test('interdit le roque si le roi est en échec', () => {
  const board = new Board('r3k2r/8/4q3/8/8/8/8/R3K2R w KQkq - 0 1');
  // Vérifier que O-O est absent si e1/f1/g1 attaqué
  expect(board.legalMoves()).not.toContain('O-O');
});

// Test : roque interdit si case traversée attaquée
test('interdit le roque si le roi traverse une case attaquée', () => {
  // ... FEN où f1 est attaqué
});

// Test : prise en passant
test('autorise la prise en passant immédiatement après avance de 2 cases', () => {
  const board = new Board('4k3/8/8/1PpP3/8/8/8/4K3 w - - 0 1'); // noir vient de jouer ...f5 ou ...d5
  expect(board.legalMoves()).toContain('dxc6 e.p.'); // selon FEN exacte
});

// Test : prise en passant pas autorisée au coup d'après
test('interdit la prise en passant si ce n\'est pas le coup suivant', () => {
  const board = new Board('...'); // un coup intermédiaire a été joué
  expect(board.legalMoves()).not.toContain('coup en passant');
});

// Test : promotion
test('propose 4 choix de promotion', () => {
  const board = new Board('4k3/8/8/8/8/4P3/8/4K3 w - - 0 1');
  const promotions = board.promotionOptions('e7e8');
  expect(promotions).toEqual(['e8=Q', 'e8=R', 'e8=B', 'e8=N']);
});

// Test : matériel insuffisant
test('déclare nulle par matériel insuffisant KvK', () => {
  const board = new Board('k7/8/8/8/8/8/8/6K w - - 0 1');
  expect(board.isInsufficientMaterial()).toBe(true);
});

// Test : règle des 50 coups
test('permet la nulle à 50 coups sans pion ni prise', () => {
  const board = new Board(fenAvecCompteur50);
  expect(board.canClaimDrawFiftyMoveRule()).toBe(true);
});

// Test : SAN génération
test('génère le SAN correct pour un coup', () => {
  const board = new Board(startFen);
  board.play('e4');
  expect(board.lastSan()).toBe('e4');
  board.play('e5');
  expect(board.lastSan()).toBe('e5');
});

// Test : FEN round-trip
test('FEN import/export est symétrique', () => {
  const board = new Board(startFen);
  board.play('e4');
  const fen = board.fen();
  const restored = new Board(fen);
  expect(restored.fen()).toBe(fen);
});
```

### Tests d'intégration
- [ ] Partie complète : ouverture → milieu → fin (mat ou nulle).
- [ ] Roque puis mat.
- [ ] Prise en passant puis promotion.
- [ ] Timeout avec mat possible → perte, sans mat → nulle.
- [ ] Proposition de nulle acceptée/refusée.

---

## 5. Recommandations design (Volet 3)

### Plateau
- **Thèmes :** bois, marbre, vert tournoi, nuit, minimaliste. Sélecteur accessible.
- **Coordonnées :** lettres (a-h) en bas, chiffres (1-8) sur le côté, option « afficher/masquer ».
- **Highlight des coups légaux :** points ou cercles translucides sur les cases de destination quand une pièce est sélectionnée.
- **Dernier coup :** bordure ou surlignage des cases de départ et d'arrivée.
- **Échec :** bordure rouge autour du roi attaqué.
- **Roque possible :** indicateur discret sur le roi et la tour concernés.
- **Prise en passant :** indicateur sur la case intermédiaire quand disponible.

### Pièces
- **Sets :** plusieurs jeux de pièces (classique, moderne, ou stylisé).
- **Accessibilité :** contrastes élevés, formes distinctes (pas seulement couleur), support daltonisme (patterns ou bordures colorées).
- **Taille :** adaptative selon la taille du plateau (mobile vs desktop).

### Panneau de coups
- **Notation :** SAN/PGN avec numérotation.
- **Navigation :** cliquer sur un coup dans la liste rejoue la position (sans modifier la partie en cours).
- **Horloge :** affichage du temps restant pour chaque joueur, indicateur du joueur à jouer.
- **Captures :** pièces capturées affichées de chaque côté (blanc en haut, noir en bas, ou inversé).

### Interactions
- **Drag & drop :** glisser une pièce pour la déplacer, snap-back si invalide.
- **Click-to-move :** cliquer la pièce puis la case de destination.
- **Premoves :** préparer un coup à l'avance (adversaire jouant), exécuté automatiquement.
- **Flip board :** retourner le plateau pour voir du côté des noirs.
- **Confirmation :** non requise pour les coups légaux (rapide), requise pour l'abandon ou la nulle.
- **Undo :** disponible en partie amicale (non classée), pas en classé.

### Analyse (hors scope strict mais recommandé)
- **Évaluation :** barème en pions (ex: +1.5 = avantage blanc).
- **Flèches :** flèches dessinables sur le plateau pour l'analyse.
- **Moteur :** intégration UCI pour l'analyse post-partie.
- **Revue de partie :** navigation dans l'historique avec évaluation à chaque coup.

### Responsive mobile
- Plateau occupant la majorité de l'écran.
- Barre d'actions en bas (boutons compacts, icônes + libellés courts).
- Propositions (nul, temps, défi) dans un menu déroulant « Plus » (trois points) pour libérer l'espace.
- Messages chat récents en bulle éphémère au-dessus du board (3 s).
- Pièces capturées en bandes fines de chaque côté du board.
- PWA : manifest.json, service worker, installation comme application native (iOS/Android).

### Accessibilité (WCAG)
- Contrastes conformes (AA minimum, AAA recommandé).
- Navigation au clavier (Tab, Enter, flèches).
- Labels ARIA pour toutes les interactions.
- Support lecteur d'écran.
- Modes clair/sombre.

### Onboarding
- Tutoriel interactif : roque, prise en passant, promotion, pat.
- Explications contextuelles au survol/clic sur les règles spéciales.

---

## 6. Annexes

### A. FEN (Forsyth-Edwards)
Exemple complet : `rnbqkbnr/pppppppp/8/8/4N3/8/PPPP1PPP/RNBQKB1R b KQkq - 1 2`

### B. PGN (structure)
```
[Event "Thot Stratégie"]
[Site "En ligne"]
[Date "2026.12.01"]
[Round "1"]
[White "Joueur1"]
[Black "Joueur2"]
[Result "1/2-1/2"]

1. e4 e5 2. Cf3 Cc6 3. Fc4 Fc5 4. O-O Cf6 1/2-1/2
```

### C. UCI (commandes minimales)
```
uci
isready
ucinewgame
position startpos moves e2e4 e7e5
go wtime 300000 btime 300000
stop
quit
```

### D. Formules Elo
```
Espérance(J1) = 1 / (1 + 10^((Elo2 - Elo1) / 400))
Nouvel Elo1 = Elo1 + K * (Résultat - Espérance(J1))
```
K = 40 (débutant), 20 (standard), 10 (grand maître).

### E. Références FIDE
- **FIDE Laws of Chess**, 10e édition, 2023. Disponible sur fide.com.
- Articles clés : 1 (but du jeu), 2 (déplacement des pièces), 3 (acte de jouer), 4 (rouge et mat), 5 (fin de partie), 6 (pendule), 7 (irrégularités), 8 (notation), 9 (nulle), 10 (score), 11 (fair-play), 12 (arbitrage).

---

**Fin de la spécification.** Ce document sert de référence unique pour l'implémentation du module échecs. Toute déviation aux règles FIDE doit être documentée et justifiée.