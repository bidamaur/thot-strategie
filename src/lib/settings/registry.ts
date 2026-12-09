/**
 * Registre central des paramètres métier administrables.
 *
 * Chaque règle configurable de la plateforme est déclarée ici avec sa valeur
 * par défaut, son type, ses bornes et sa catégorie. Les valeurs sont stockées
 * dans la table `TournamentConfig` (clé/valeur JSON) — les anciennes clés
 * (`survival_bank_*`, `platform_fee_percentage`, …) sont conservées telles
 * quelles pour rester compatibles avec le code existant.
 *
 * Ce fichier ne dépend d'aucun module serveur : il peut être importé côté client
 * (formulaire d'administration) comme côté serveur.
 */

import {
  DEFAULT_CAMPAIGNS,
  DEFAULT_EXPERIMENTS,
  DEFAULT_OBJECTIVES,
  validateCampaigns,
  validateExperiments,
  validateObjectives,
  type CampaignDef,
  type ExperimentDef,
  type ObjectiveDef,
} from "@/lib/engagement/definitions";

export type SettingCategory =
  | "points"
  | "rating"
  | "money"
  | "matchmaking"
  | "match"
  | "tournaments"
  | "survival"
  | "premium"
  | "monetization"
  | "clubs"
  | "community"
  | "storage"
  | "freePlan"
  | "engagement"
  | "pwa"
  | "accounts"
  | "analytics"
  | "ads"
  | "email";

export const SETTING_CATEGORIES: Record<
  SettingCategory,
  { label: string; description: string }
> = {
  points: {
    label: "Points classiques",
    description: "Points non rémunérés : gains, pertes, limites. Aucune valeur monétaire.",
  },
  rating: {
    label: "Classement ALO/ELO",
    description: "Coefficients, cadences, statut provisoire et catégories de niveau.",
  },
  money: {
    label: "Points argent",
    description: "Portefeuille rémunéré : activation, mises, commissions, limites anti-fraude.",
  },
  matchmaking: {
    label: "Matchmaking",
    description: "Tolérance ELO, élargissement de recherche, modes autorisés.",
  },
  match: {
    label: "Parties",
    description: "Annulation, reconnexion et règles communes à toutes les parties.",
  },
  tournaments: {
    label: "Tournois",
    description: "Formats autorisés, capacités, commissions et droits d'entrée.",
  },
  survival: {
    label: "Survival",
    description: "Capital initial, mises, élimination, réintégration et organisation.",
  },
  premium: {
    label: "Premium",
    description: "Niveaux, tarifs, privilèges et limites des abonnements.",
  },
  monetization: {
    label: "Monétisation",
    description: "Paiements Mobile Money (Orange, MTN), dons, liste d'attente et messages affichés aux joueurs. Les tarifs et durées sont dans « Premium ».",
  },
  clubs: {
    label: "Clubs",
    description: "Création, capacités et permissions des clubs.",
  },
  community: {
    label: "Communauté",
    description: "Fil, commentaires, amitiés, défis, salons, notifications et modération. Les privilèges Premium communautaires sont dans « Premium ».",
  },
  storage: {
    label: "Images et stockage",
    description: "Compression des images envoyées et emplacement de sauvegarde (dossier local ou réseau, ou serveur de fichiers compatible S3). Les clés d'accès S3 restent dans les variables d'environnement.",
  },
  freePlan: {
    label: "Offre gratuite",
    description: "Quota quotidien de parties, période de découverte. Les tournois, l'entraînement contre l'IA et les parties en cours ne sont jamais bloqués.",
  },
  engagement: {
    label: "Fidélisation et campagnes",
    description: "Parcours de bienvenue, objectifs quotidiens et hebdomadaires (récompenses en points classiques uniquement), campagnes et fréquence des sollicitations.",
  },
  pwa: {
    label: "Application installable",
    description: "Nom, couleurs et proposition d'installation de l'application (ordinateur, Android, iPhone).",
  },
  accounts: {
    label: "Comptes et sécurité",
    description: "Inscription et confirmation des adresses e-mail.",
  },
  analytics: {
    label: "Mesure d'audience",
    description: "Mesure interne avec ouvertures agrégées par adresse IP (administrateurs uniquement), rétention limitée et tests A/B.",
  },
  email: {
    label: "E-mail (SMTP)",
    description: "Serveur SMTP pour l'envoi des e-mails transactionnels.",
  },
  ads: {
    label: "Publicité",
    description: "Google AdSense : identifiants, emplacements actifs. Jamais affichée en salle de jeu.",
  },
};

type BaseDef = {
  key: string;
  category: SettingCategory;
  label: string;
  description?: string;
  /** Modification sensible : mise en avant dans l'interface d'administration. */
  critical?: boolean;
};

export type SettingDef =
  | (BaseDef & { type: "number"; default: number; min?: number; max?: number; integer?: boolean; unit?: string })
  | (BaseDef & { type: "boolean"; default: boolean })
  | (BaseDef & { type: "enum"; default: string; options: { value: string; label: string }[] })
  | (BaseDef & { type: "string"; default: string; maxLength: number; pattern?: string; placeholder?: string })
  | (BaseDef & { type: "json"; default: unknown });

export interface PremiumPrivileges {
  /** Nombre de tournois simultanément ouverts/en cours créés par le membre. */
  maxActiveTournaments: number;
  /** Capacité maximale d'un tournoi créé. */
  maxTournamentPlayers: number;
  /** Portée géographique maximale. */
  maxScope: "NEIGHBORHOOD" | "CITY" | "REGION" | "COUNTRY" | "CONTINENT" | "INTERNATIONAL";
  /** Formats de tournoi utilisables (en plus de Survival, ouvert à tous). */
  tournamentFormats: string[];
  privateTournaments: boolean;
  paidTournaments: boolean;
  customTournamentBranding: boolean;
  advancedStats: boolean;
  /** Profondeur d'historique consultable (jours, 0 = illimité). */
  historyDays: number;
  clubCreate: boolean;
  maxClubsOwned: number;
  maxClubMembers: number;
  clubChampionships: boolean;
  profileThemes: boolean;
  badge: boolean;
  /** Navigation sans publicité. */
  adFree?: boolean;
  // ── Communauté (aucun effet sur le jeu) ──
  /** Salons privés pouvant être créés et animés. */
  privateRooms?: number;
  /** Épingler des publications dans les espaces administrés (club, salon privé). */
  pinInOwnSpaces?: boolean;
  /** Statistiques communautaires avancées (portée des publications, activité). */
  communityStats?: boolean;
  /** Nombre d'amis invitables en une fois (tournoi, club). */
  maxBulkInvites?: number;
  /** Personnalisation de la page de club (logo, couleur). */
  clubCustomization?: boolean;
  /** Parties en ligne illimitées (sinon quota quotidien de l'offre gratuite, s'il est activé). */
  unlimitedGames?: boolean;
}

export interface PremiumTier {
  level: number;
  name: string;
  priceCfa: number;
  durationDays: number;
  tagline: string;
  /** Niveau proposé à l'achat (false : affiché mais non vendu). Absent = true. */
  available?: boolean;
  privileges: PremiumPrivileges;
}

const BASE_FORMATS = ["SURVIVAL_BANK"];

/** Code USSD : chiffres, * et #, avec {NUMERO} et {MONTANT} placés librement. */
export const USSD_PATTERN = "^[0-9*#]*(\\{(NUMERO|MONTANT)\\}[0-9*#]*){0,2}$";

export const DEFAULT_PREMIUM_TIERS: PremiumTier[] = [
  {
    level: 0,
    name: "Gratuit",
    priceCfa: 0,
    durationDays: 0,
    tagline: "Jouer, progresser et organiser des Survival.",
    privileges: {
      maxActiveTournaments: 1,
      maxTournamentPlayers: 16,
      maxScope: "CITY",
      tournamentFormats: BASE_FORMATS,
      privateTournaments: false,
      paidTournaments: false,
      customTournamentBranding: false,
      advancedStats: false,
      historyDays: 30,
      clubCreate: false,
      maxClubsOwned: 0,
      maxClubMembers: 30,
      clubChampionships: false,
      profileThemes: false,
      badge: false,
      privateRooms: 0,
      pinInOwnSpaces: false,
      communityStats: false,
      maxBulkInvites: 5,
      clubCustomization: false,
      unlimitedGames: false,
    },
  },
  {
    level: 1,
    name: "Bronze",
    priceCfa: 2_000,
    durationDays: 30,
    tagline: "Statistiques détaillées, parties illimitées et sans publicité.",
    privileges: {
      maxActiveTournaments: 2,
      maxTournamentPlayers: 16,
      // Jamais inférieur à l'offre gratuite (ville).
      maxScope: "CITY",
      tournamentFormats: [...BASE_FORMATS, "ARENA", "ELIMINATION"],
      privateTournaments: true,
      paidTournaments: false,
      customTournamentBranding: false,
      advancedStats: true,
      historyDays: 180,
      clubCreate: true,
      maxClubsOwned: 1,
      maxClubMembers: 50,
      clubChampionships: false,
      profileThemes: true,
      badge: true,
      privateRooms: 0,
      pinInOwnSpaces: true,
      communityStats: false,
      maxBulkInvites: 10,
      clubCustomization: false,
      adFree: true,
      unlimitedGames: true,
    },
  },
  {
    level: 2,
    name: "Argent",
    priceCfa: 5_000,
    durationDays: 30,
    tagline: "Clubs, tournois privés et formats avancés.",
    privileges: {
      maxActiveTournaments: 3,
      maxTournamentPlayers: 32,
      maxScope: "REGION",
      tournamentFormats: [...BASE_FORMATS, "ARENA", "ELIMINATION", "SWISS", "ROUND_ROBIN"],
      privateTournaments: true,
      paidTournaments: true,
      customTournamentBranding: true,
      advancedStats: true,
      historyDays: 365,
      clubCreate: true,
      maxClubsOwned: 1,
      maxClubMembers: 100,
      clubChampionships: true,
      profileThemes: true,
      badge: true,
      privateRooms: 1,
      pinInOwnSpaces: true,
      communityStats: true,
      maxBulkInvites: 20,
      clubCustomization: true,
      adFree: true,
      unlimitedGames: true,
    },
  },
  {
    level: 3,
    name: "Or",
    priceCfa: 10_000,
    durationDays: 30,
    tagline: "Organisateur national : tous les formats.",
    privileges: {
      maxActiveTournaments: 5,
      maxTournamentPlayers: 64,
      maxScope: "COUNTRY",
      tournamentFormats: [
        ...BASE_FORMATS, "ARENA", "ELIMINATION", "SWISS", "ROUND_ROBIN",
        "DOUBLE_ELIMINATION", "GROUPS_ELIMINATION", "LEAGUE",
      ],
      privateTournaments: true,
      paidTournaments: true,
      customTournamentBranding: true,
      advancedStats: true,
      historyDays: 0,
      clubCreate: true,
      maxClubsOwned: 2,
      maxClubMembers: 250,
      clubChampionships: true,
      profileThemes: true,
      badge: true,
      privateRooms: 3,
      pinInOwnSpaces: true,
      communityStats: true,
      maxBulkInvites: 50,
      clubCustomization: true,
      adFree: true,
      unlimitedGames: true,
    },
  },
  {
    level: 4,
    name: "Platine",
    priceCfa: 20_000,
    durationDays: 30,
    tagline: "Compétitions continentales et ligues.",
    privileges: {
      maxActiveTournaments: 10,
      maxTournamentPlayers: 64,
      maxScope: "CONTINENT",
      tournamentFormats: [
        ...BASE_FORMATS, "ARENA", "ELIMINATION", "SWISS", "ROUND_ROBIN",
        "DOUBLE_ELIMINATION", "GROUPS_ELIMINATION", "LEAGUE",
      ],
      privateTournaments: true,
      paidTournaments: true,
      customTournamentBranding: true,
      advancedStats: true,
      historyDays: 0,
      clubCreate: true,
      maxClubsOwned: 3,
      maxClubMembers: 500,
      clubChampionships: true,
      profileThemes: true,
      badge: true,
      privateRooms: 5,
      pinInOwnSpaces: true,
      communityStats: true,
      maxBulkInvites: 100,
      clubCustomization: true,
      adFree: true,
      unlimitedGames: true,
    },
  },
  {
    level: 5,
    name: "Diamant",
    priceCfa: 50_000,
    durationDays: 30,
    tagline: "Organisateur international sans limite.",
    privileges: {
      maxActiveTournaments: 25,
      maxTournamentPlayers: 64,
      maxScope: "INTERNATIONAL",
      tournamentFormats: [
        ...BASE_FORMATS, "ARENA", "ELIMINATION", "SWISS", "ROUND_ROBIN",
        "DOUBLE_ELIMINATION", "GROUPS_ELIMINATION", "LEAGUE",
      ],
      privateTournaments: true,
      paidTournaments: true,
      customTournamentBranding: true,
      advancedStats: true,
      historyDays: 0,
      clubCreate: true,
      maxClubsOwned: 5,
      maxClubMembers: 1000,
      clubChampionships: true,
      profileThemes: true,
      badge: true,
      privateRooms: 10,
      pinInOwnSpaces: true,
      communityStats: true,
      maxBulkInvites: 200,
      clubCustomization: true,
      adFree: true,
      unlimitedGames: true,
    },
  },
];

export const DEFAULT_RATING_LEVELS = [
  { label: "Débutant", minRating: 0 },
  { label: "Amateur", minRating: 1000 },
  { label: "Confirmé", minRating: 1200 },
  { label: "Expert", minRating: 1400 },
  { label: "Maître", minRating: 1600 },
  { label: "Grand Maître", minRating: 1800 },
  { label: "Grand Maître Élite", minRating: 2000 },
  { label: "Légende", minRating: 2200 },
];

/** Emplacements publicitaires disponibles (aucun en salle de jeu). */
export const AD_PLACEMENTS = [
  { id: "home", label: "Accueil" },
  { id: "play", label: "Recherche de partie" },
  { id: "tournaments", label: "Liste des tournois" },
  { id: "tournament", label: "Page d'un tournoi" },
  { id: "leaderboard", label: "Classements" },
  { id: "clubs", label: "Clubs" },
  { id: "wallet", label: "Portefeuille" },
  { id: "ai_trial", label: "Avant l'essai offert contre l'IA niveau 5" },
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number]["id"];

export const SETTING_DEFINITIONS = [
  // ── Points classiques ────────────────────────────────────────────────
  { key: "points.classic.enabled", category: "points", type: "boolean", default: true, label: "Points classiques actifs", description: "Attribuer/retirer des points classiques à l'issue des parties." },
  { key: "points.classic.winBase", category: "points", type: "number", default: 3, min: 0, max: 1000, integer: true, label: "Bonus de victoire", unit: "pts" },
  { key: "points.classic.pieceBonusCap", category: "points", type: "number", default: 10, min: 0, max: 1000, integer: true, label: "Plafond du bonus d'écart de pièces", unit: "pts" },
  { key: "points.classic.lossPercent", category: "points", type: "number", default: 100, min: 0, max: 100, integer: true, label: "Perte du vaincu (% du gain du vainqueur)", unit: "%" },
  { key: "points.classic.drawPoints", category: "points", type: "number", default: 0, min: 0, max: 100, integer: true, label: "Points pour une nulle", unit: "pts" },
  { key: "points.classic.floorAtZero", category: "points", type: "boolean", default: true, label: "Interdire un solde négatif", description: "La perte est plafonnée au solde disponible." },
  { key: "points.classic.casualAwards", category: "points", type: "boolean", default: true, label: "Points en parties amicales" },
  { key: "points.classic.ratedAwards", category: "points", type: "boolean", default: true, label: "Points en parties classées" },
  { key: "points.classic.dailyGainCap", category: "points", type: "number", default: 0, min: 0, max: 1_000_000, integer: true, label: "Plafond de gain quotidien (0 = illimité)", unit: "pts" },
  { key: "points.classic.friendlyStakesEnabled", category: "points", type: "boolean", default: true, label: "Défis en points classiques", description: "Mise amicale en points classiques proposée avant le premier coup." },
  { key: "points.classic.friendlyStakeMax", category: "points", type: "number", default: 1000, min: 1, max: 1_000_000, integer: true, label: "Défi maximum", unit: "pts" },

  // ── ALO / ELO ────────────────────────────────────────────────────────
  { key: "rating.initial", category: "rating", type: "number", default: 1200, min: 100, max: 3000, integer: true, label: "Classement initial" },
  { key: "rating.floor", category: "rating", type: "number", default: 100, min: 0, max: 2000, integer: true, label: "Classement plancher" },
  { key: "rating.provisionalGames", category: "rating", type: "number", default: 15, min: 0, max: 100, integer: true, label: "Parties avant classement confirmé" },
  { key: "rating.kProvisional", category: "rating", type: "number", default: 40, min: 1, max: 100, integer: true, label: "Coefficient K provisoire" },
  { key: "rating.kBeginner", category: "rating", type: "number", default: 40, min: 1, max: 100, integer: true, label: "K < seuil débutant" },
  { key: "rating.kAmateur", category: "rating", type: "number", default: 32, min: 1, max: 100, integer: true, label: "K amateur" },
  { key: "rating.kConfirmed", category: "rating", type: "number", default: 24, min: 1, max: 100, integer: true, label: "K confirmé" },
  { key: "rating.kExpert", category: "rating", type: "number", default: 20, min: 1, max: 100, integer: true, label: "K expert" },
  { key: "rating.kProfessional", category: "rating", type: "number", default: 16, min: 1, max: 100, integer: true, label: "K professionnel" },
  { key: "rating.bandBeginner", category: "rating", type: "number", default: 1200, min: 0, max: 4000, integer: true, label: "Seuil amateur" },
  { key: "rating.bandAmateur", category: "rating", type: "number", default: 1400, min: 0, max: 4000, integer: true, label: "Seuil confirmé" },
  { key: "rating.bandConfirmed", category: "rating", type: "number", default: 1600, min: 0, max: 4000, integer: true, label: "Seuil expert" },
  { key: "rating.bandExpert", category: "rating", type: "number", default: 1800, min: 0, max: 4000, integer: true, label: "Seuil professionnel" },
  { key: "rating.cadenceBulletMax", category: "rating", type: "number", default: 2, min: 1, max: 60, integer: true, label: "Bullet ≤ (minutes)", unit: "min" },
  { key: "rating.cadenceBlitzMax", category: "rating", type: "number", default: 5, min: 1, max: 120, integer: true, label: "Blitz ≤ (minutes)", unit: "min" },
  { key: "rating.cadenceRapidMax", category: "rating", type: "number", default: 15, min: 1, max: 240, integer: true, label: "Rapide ≤ (minutes)", unit: "min" },
  { key: "rating.levels", category: "rating", type: "json", default: DEFAULT_RATING_LEVELS, label: "Catégories de niveau", description: "Liste [{label, minRating}] triée par seuil croissant." },

  // ── Points argent ────────────────────────────────────────────────────
  { key: "money.enabled", category: "money", type: "boolean", default: false, critical: true, label: "Parties rémunérées actives", description: "Interrupteur général du mode rémunéré. À activer uniquement si le cadre légal le permet." },
  { key: "money.requireVerification", category: "money", type: "boolean", default: true, critical: true, label: "Vérification du compte obligatoire", description: "Seuls les comptes marqués « vérifiés » par un administrateur peuvent jouer en mode rémunéré." },
  { key: "money.minStake", category: "money", type: "number", default: 100, min: 1, max: 10_000_000, integer: true, label: "Mise minimale", unit: "FCFA" },
  { key: "money.maxStake", category: "money", type: "number", default: 10_000, min: 1, max: 10_000_000, integer: true, label: "Mise maximale", unit: "FCFA" },
  { key: "money.stakePresets", category: "money", type: "json", default: [100, 500, 1000, 5000], label: "Montants proposés", description: "Liste des mises proposées dans la recherche de partie." },
  { key: "money.commissionPercent", category: "money", type: "number", default: 10, min: 0, max: 50, label: "Commission plateforme sur le pot", unit: "%", critical: true },
  { key: "money.dailyStakeLimit", category: "money", type: "number", default: 50_000, min: 0, max: 100_000_000, integer: true, label: "Limite quotidienne de mises (0 = illimitée)", unit: "FCFA" },
  { key: "money.maxGamesVsSameOpponentPerDay", category: "money", type: "number", default: 3, min: 0, max: 100, integer: true, label: "Parties/jour contre le même adversaire (anti-collusion, 0 = illimité)" },
  { key: "money.affectsRating", category: "money", type: "boolean", default: false, label: "Les parties rémunérées comptent pour l'ELO" },
  { key: "money.tournamentsEnabled", category: "money", type: "boolean", default: false, critical: true, label: "Tournois payants actifs", description: "Désactivé par défaut. Nécessite aussi l'activation du mode rémunéré général ; à ouvrir uniquement après validation juridique et comptable." },

  // ── Matchmaking ──────────────────────────────────────────────────────
  { key: "matchmaking.casualEnabled", category: "matchmaking", type: "boolean", default: true, label: "Mode amical disponible" },
  { key: "matchmaking.ratedEnabled", category: "matchmaking", type: "boolean", default: true, label: "Mode classé disponible" },
  { key: "matchmaking.eloToleranceBase", category: "matchmaking", type: "number", default: 150, min: 0, max: 3000, integer: true, label: "Écart ELO initial toléré" },
  { key: "matchmaking.eloToleranceGrowthPerSec", category: "matchmaking", type: "number", default: 10, min: 0, max: 500, label: "Élargissement par seconde d'attente" },
  { key: "matchmaking.eloToleranceMax", category: "matchmaking", type: "number", default: 800, min: 0, max: 4000, integer: true, label: "Écart ELO maximum" },
  { key: "matchmaking.casualUsesElo", category: "matchmaking", type: "boolean", default: false, label: "Appliquer la tolérance ELO en amical" },
  { key: "matchmaking.avoidRepeatSeconds", category: "matchmaking", type: "number", default: 45, min: 0, max: 3600, integer: true, label: "Éviter le dernier adversaire pendant", unit: "s" },
  { key: "matchmaking.timeControlMin", category: "matchmaking", type: "number", default: 1, min: 1, max: 180, integer: true, label: "Cadence minimale", unit: "min" },
  { key: "matchmaking.timeControlMax", category: "matchmaking", type: "number", default: 60, min: 1, max: 180, integer: true, label: "Cadence maximale", unit: "min" },

  // ── Parties ──────────────────────────────────────────────────────────
  { key: "match.abortMovesThreshold", category: "match", type: "number", default: 2, min: 0, max: 10, integer: true, label: "Annulation sans conséquence avant N coups", description: "Un abandon/déconnexion avant ce nombre de demi-coups annule la partie (aucun point, ELO ou mise)." },
  { key: "match.exitRequestsEnabled", category: "match", type: "boolean", default: true, label: "Demandes de sortie de partie", description: "Quand un joueur ne peut pas lancer une partie parce que l’adversaire en a déjà une en cours, il peut lui demander de la quitter. Rien n’est arrêté sans l’accord explicite du joueur concerné." },
  { key: "match.exitRequestTtlMinutes", category: "match", type: "number", default: 10, min: 2, max: 120, integer: true, label: "Validité d’une demande de sortie", unit: "minutes" },
  { key: "match.exitRequestsPerHour", category: "match", type: "number", default: 5, min: 1, max: 50, integer: true, label: "Demandes de sortie par joueur et par heure", description: "Limite anti-harcèlement." },
  { key: "match.cumulativeOpponentScore", category: "match", type: "boolean", default: true, label: "Cumul du score entre deux joueurs", description: "Additionne les victoires et nulles de chaque affrontement terminé. Une remise à zéro acceptée conserve les résultats passés et annule les demandes en attente si le cumul est désactivé." },
  { key: "match.ownMoveAnimationsEnabled", category: "match", type: "boolean", default: false, label: "Animation des déplacements du joueur actif", description: "Désactivée par défaut : le joueur voit immédiatement son coup à destination. Les coups de l’adversaire restent animés." },
  { key: "match.chatEnabled", category: "match", type: "boolean", default: true, label: "Chat en partie" },
  { key: "match.drawRepetitionEnabled", category: "match", type: "boolean", default: true, label: "Dames : nul par triple répétition", description: "Même position, même joueur au trait, trois fois (FMJD, Lidraughts). Aux échecs, la répétition est toujours appliquée par le moteur." },
  { key: "match.draughtsKingMovesDrawInternational", category: "match", type: "number", default: 25, min: 0, max: 100, integer: true, label: "Dames internationales : nul après N coups chacun avec uniquement des dames", unit: "coups", description: "Règle FMJD des 25 coups : aucune prise, aucun pion joué. 0 désactive." },
  { key: "match.draughtsKingMovesDrawEnglish", category: "match", type: "number", default: 40, min: 0, max: 100, integer: true, label: "Dames anglaises : nul après N coups chacun sans prise ni pion avancé", unit: "coups", description: "Règle des 40 coups. 0 désactive." },
  { key: "match.draughtsEndgameDrawRules", category: "match", type: "boolean", default: true, label: "Dames internationales : finales des 16 et 5 coups", description: "Contre une dame seule : 3 pièces dont au moins une dame → nul après 16 coups chacun ; 2 pièces ou moins → nul après 5 coups chacun (FMJD)." },
  { key: "match.drawOfferMinProgressPercent", category: "match", type: "number", default: 0, min: 0, max: 100, integer: true, label: "Proposition de nul : avancement minimal", unit: "% de la partie", description: "0 = possible à tout moment, comme sur Lichess, Lidraughts et Chess.com. 70 = seulement après 7/10 des pièces prises." },
  { key: "match.drawOfferCooldownPlies", category: "match", type: "number", default: 10, min: 0, max: 200, integer: true, label: "Après un refus, délai avant de reproposer le nul", unit: "demi-coups", description: "Évite le harcèlement par propositions répétées." },
  { key: "match.timeoutInsufficientMaterialDraw", category: "match", type: "boolean", default: true, label: "Échecs : temps écoulé = nul si l'adversaire ne peut pas mater", description: "Roi seul, roi + fou ou roi + cavalier (Lichess, Chess.com)." },

  // ── Tournois (clés historiques conservées) ───────────────────────────
  { key: "allowed_tournament_types", category: "tournaments", type: "json", default: ["SURVIVAL_BANK", "ARENA", "SWISS", "ROUND_ROBIN", "ELIMINATION", "DOUBLE_ELIMINATION", "GROUPS_ELIMINATION", "LEAGUE"], label: "Formats autorisés" },
  { key: "tournament_max_players", category: "tournaments", type: "json", default: { min: 4, max: 64 }, label: "Capacité des tournois {min, max}" },
  { key: "platform_fee_percentage", category: "tournaments", type: "number", default: 10, min: 0, max: 50, label: "Commission sur les tournois payants", unit: "%", critical: true },
  { key: "entry_fee_min_cfa", category: "tournaments", type: "number", default: 100, min: 0, max: 10_000_000, integer: true, label: "Droit d'entrée minimum", unit: "FCFA" },
  { key: "tournaments.swissRounds", category: "tournaments", type: "number", default: 0, min: 0, max: 20, integer: true, label: "Rondes en système suisse (0 = automatique)" },
  { key: "tournaments.roundRobinMaxPlayers", category: "tournaments", type: "number", default: 20, min: 3, max: 40, integer: true, label: "Joueurs max. en toutes rondes / ligue" },
  { key: "tournaments.gamesRated", category: "tournaments", type: "boolean", default: true, label: "Les parties de tournoi comptent pour l'ELO" },
  { key: "tournaments.prizeSplitPercent", category: "tournaments", type: "json", default: [50, 30, 20], label: "Répartition des prix (1er, 2e, 3e) en %", description: "Trois pourcentages dont la somme vaut 100." },
  { key: "tournaments.groupSize", category: "tournaments", type: "number", default: 4, min: 3, max: 8, integer: true, label: "Joueurs par groupe (groupes + phase finale)" },
  { key: "tournaments.groupQualifiers", category: "tournaments", type: "number", default: 2, min: 1, max: 4, integer: true, label: "Qualifiés par groupe" },
  { key: "tournaments.arenaDefaultMinutes", category: "tournaments", type: "number", default: 60, min: 10, max: 1440, integer: true, label: "Durée par défaut d'une Arena", unit: "min" },
  { key: "tournaments.arenaMaxMinutes", category: "tournaments", type: "number", default: 240, min: 10, max: 1440, integer: true, label: "Durée maximale d'une Arena", unit: "min" },
  { key: "tournaments.matchDeadlineHours", category: "tournaments", type: "number", default: 24, min: 0, max: 720, integer: true, unit: "h", label: "Délai pour jouer un match de tournoi (0 = sans limite)", description: "Passé ce délai, un match jamais joué est arbitré (la meilleure tête de série passe) pour que le tournoi ne reste jamais bloqué. Hors Survival et Arena, qui ont leur propre échéance." },
  { key: "tournaments.noShowForfeitMinutes", category: "tournaments", type: "number", default: 5, min: 0, max: 120, integer: true, label: "Forfait si l'adversaire ne rejoint pas la partie (0 = désactivé)", unit: "min" },
  { key: "tournaments.freezeRulesOnStart", category: "tournaments", type: "boolean", default: true, label: "Figer les règles au démarrage", description: "Les paramètres sont copiés dans le tournoi à son lancement et ne changent plus." },

  // ── Survival ─────────────────────────────────────────────────────────
  { key: "community_tournament_min_points", category: "survival", type: "number", default: 5000, min: 0, max: 100_000_000, integer: true, label: "Points requis pour organiser un Survival", description: "Ouvert à tous les joueurs, Premium ou non." },
  { key: "survival_bank_initial_capital", category: "survival", type: "number", default: 500, min: 1, max: 1_000_000, integer: true, label: "Capital initial", unit: "pts" },
  { key: "survival_bank_min_bet", category: "survival", type: "number", default: 10, min: 1, max: 1_000_000, integer: true, label: "Mise minimale", unit: "pts" },
  { key: "survival_bank_max_bet", category: "survival", type: "number", default: 100, min: 1, max: 1_000_000, integer: true, label: "Mise maximale", unit: "pts" },
  { key: "survival.defaultDurationDays", category: "survival", type: "number", default: 7, min: 1, max: 365, integer: true, label: "Durée par défaut", unit: "jours" },
  { key: "survival.maxDurationDays", category: "survival", type: "number", default: 60, min: 1, max: 365, integer: true, label: "Durée maximale", unit: "jours" },
  { key: "survival.moneyEntryEnabled", category: "survival", type: "boolean", default: true, critical: true, label: "Survival avec inscription en points argent", description: "Nécessite aussi « Tournois payants actifs » et un niveau Premium autorisant les tournois payants." },
  { key: "survival.moneyGainCommissionPercent", category: "survival", type: "number", default: 10, min: 0, max: 50, label: "Commission sur les gains nets (Survival argent)", unit: "%", critical: true, description: "Prélevée à la clôture uniquement sur la part gagnée au-delà de la mise d'entrée." },
  { key: "survival_bank_rebuy_enabled", category: "survival", type: "boolean", default: false, label: "Réintégration autorisée par défaut" },
  { key: "survival_bank_rebuy_cost", category: "survival", type: "number", default: 0, min: 0, max: 1_000_000, integer: true, label: "Coût de réintégration", unit: "pts" },

  // ── Classements de l'accueil ─────────────────────────────────────────
  { key: "rankings.homeEnabled", category: "rating", type: "boolean", default: true, label: "Accueil : Top 20 des joueurs", description: "Indice Thot = 1000 × (poids ELO × centile ELO + poids points × centile points classiques)." },
  { key: "rankings.eloWeight", category: "rating", type: "number", default: 60, min: 0, max: 100, integer: true, unit: "%", label: "Top 20 : poids de l'ELO dans l'indice", description: "Le reste du poids va aux points classiques (non monétisés)." },
  { key: "rankings.minGames", category: "rating", type: "number", default: 3, min: 0, max: 1000, integer: true, unit: "parties", label: "Classements de l'accueil : parties classées minimum" },
  { key: "rankings.goldEnabled", category: "rating", type: "boolean", default: true, label: "Accueil : Top 10 Or (comptes monétisés)", description: "Affiché seulement si les parties rémunérées sont actives. Les montants ne sont jamais affichés." },
  { key: "rankings.goldEloWeight", category: "rating", type: "number", default: 50, min: 0, max: 100, integer: true, unit: "%", label: "Top 10 Or : poids de l'ELO dans l'indice", description: "Le reste du poids va aux points argent (solde disponible + bloqué)." },

  // ── Premium ──────────────────────────────────────────────────────────
  { key: "premium.tiers", category: "premium", type: "json", default: DEFAULT_PREMIUM_TIERS, critical: true, label: "Niveaux, tarifs et privilèges", description: "Tableau des niveaux 0 à 5 : nom, tarif (priceCfa, FCFA), durée (durationDays), mise en vente (available: true/false), privilèges et limites. Les tarifs affichés et payés viennent uniquement d'ici." },

  // ── Monétisation ─────────────────────────────────────────────────────
  { key: "payments.cm.enabled", category: "monetization", type: "boolean", default: true, critical: true, label: "Paiements Mobile Money au Cameroun", description: "Les joueurs camerounais peuvent déclarer un paiement Orange Money ou MTN Mobile Money. Chaque paiement est vérifié et validé par un administrateur." },
  { key: "payments.international.enabled", category: "monetization", type: "boolean", default: false, critical: true, label: "Paiements internationaux", description: "Aucun prestataire international n'est branché : les paiements hors Cameroun restent indisponibles jusqu'à l'intégration d'une solution conforme." },
  { key: "payments.internationalLaunchDate", category: "monetization", type: "string", default: "2027-02-01", maxLength: 10, pattern: "^\\d{4}-\\d{2}-\\d{2}$", placeholder: "2027-02-01", label: "Date prévisionnelle du lancement international", description: "Date indicative affichée sous la forme « février 2027 », sous réserve de disponibilité d'un prestataire conforme." },
  { key: "payments.orange.enabled", category: "monetization", type: "boolean", default: true, label: "Orange Money : actif" },
  { key: "payments.orange.number", category: "monetization", type: "string", default: "656716849", maxLength: 9, pattern: "^6\\d{8}$", placeholder: "656716849", critical: true, label: "Orange Money : numéro destinataire", description: "9 chiffres, sans indicatif." },
  { key: "payments.orange.ussd", category: "monetization", type: "string", default: "#150*1*1*{NUMERO}*{MONTANT}#", maxLength: 60, pattern: USSD_PATTERN, placeholder: "#150*1*1*{NUMERO}*{MONTANT}#", critical: true, label: "Orange Money : code USSD de transfert", description: "Placez {NUMERO} et {MONTANT} à l'endroit voulu : ils sont remplacés par le numéro destinataire et le montant exact. Vide : aucun code proposé, seules les instructions s'affichent." },
  { key: "payments.orange.instructions", category: "monetization", type: "string", default: "Composez le code sur le téléphone de votre compte Orange Money, vérifiez le bénéficiaire et le montant, puis confirmez avec votre code secret. Conservez le SMS de confirmation.", maxLength: 600, label: "Orange Money : instructions" },
  { key: "payments.mtn.enabled", category: "monetization", type: "boolean", default: true, label: "MTN Mobile Money : actif" },
  { key: "payments.mtn.number", category: "monetization", type: "string", default: "677125468", maxLength: 9, pattern: "^6\\d{8}$", placeholder: "677125468", critical: true, label: "MTN Mobile Money : numéro destinataire", description: "9 chiffres, sans indicatif." },
  { key: "payments.mtn.ussd", category: "monetization", type: "string", default: "*126*1*1*{NUMERO}*{MONTANT}#", maxLength: 60, pattern: USSD_PATTERN, placeholder: "*126*1*1*{NUMERO}*{MONTANT}#", critical: true, label: "MTN Mobile Money : code USSD de transfert", description: "Placez {NUMERO} et {MONTANT} à l'endroit voulu. Vide : aucun code proposé." },
  { key: "payments.mtn.instructions", category: "monetization", type: "string", default: "Composez le code sur le téléphone de votre compte MTN Mobile Money, vérifiez le bénéficiaire et le montant, puis confirmez avec votre code secret. Conservez le SMS de confirmation.", maxLength: 600, label: "MTN Mobile Money : instructions" },
  { key: "payments.proofImageEnabled", category: "monetization", type: "boolean", default: true, label: "Capture d'écran du SMS (facultative) acceptée" },
  { key: "payments.submittedMessage", category: "monetization", type: "string", default: "Votre déclaration de paiement a été transmise à notre équipe administrative. Votre abonnement Premium sera activé après vérification effective de la transaction.", maxLength: 400, label: "Message après une déclaration de paiement Premium" },
  { key: "payments.comingSoonTitle", category: "monetization", type: "string", default: "Paiement international non disponible — date prévisionnelle : {DATE}.", maxLength: 160, label: "Titre du message « Premium bientôt disponible »", description: "{DATE} est remplacé par le mois prévisionnel (ex. février 2027), sans engagement de disponibilité." },
  { key: "payments.comingSoonBody", category: "monetization", type: "string", default: "Aucun prestataire international n'est actuellement intégré. Cette date est indicative et dépend de la disponibilité d'une solution conforme et des validations nécessaires.", maxLength: 500, label: "Texte du message « Premium bientôt disponible »" },
  { key: "waitlist.enabled", category: "monetization", type: "boolean", default: true, label: "Liste d'attente « Me prévenir au lancement »" },
  { key: "donations.enabled", category: "monetization", type: "boolean", default: true, label: "Dons actifs", description: "Bouton « Soutenir la plateforme ». Un don ne donne aucun avantage et n'active jamais le Premium." },
  { key: "donations.amounts", category: "monetization", type: "json", default: [500, 1000, 2500, 5000, 10000], label: "Montants de don proposés (FCFA)", description: "Liste d'entiers, ex. [500, 1000, 2500, 5000, 10000]." },
  { key: "donations.customAmountEnabled", category: "monetization", type: "boolean", default: true, label: "Montant de don libre" },
  { key: "donations.minAmount", category: "monetization", type: "number", default: 100, min: 50, max: 1_000_000, integer: true, unit: "FCFA", label: "Don minimum" },
  { key: "donations.maxAmount", category: "monetization", type: "number", default: 500_000, min: 100, max: 10_000_000, integer: true, unit: "FCFA", label: "Don maximum" },
  { key: "donations.submittedMessage", category: "monetization", type: "string", default: "Merci ! Votre déclaration de don a été transmise. Elle sera confirmée après vérification de la transaction.", maxLength: 400, label: "Message après une déclaration de don" },
  { key: "donations.internationalMessage", category: "monetization", type: "string", default: "Les dons hors Cameroun ne sont pas encore disponibles : aucun prestataire international n'est intégré. Date prévisionnelle : {DATE}, sous réserve d'une solution conforme.", maxLength: 400, label: "Message des dons hors Cameroun", description: "{DATE} est remplacé par le mois prévisionnel, sans engagement de disponibilité." },

  // ── Clubs ────────────────────────────────────────────────────────────
  // ── Publicité ────────────────────────────────────────────────────────
  // ── Communauté ───────────────────────────────────────────────────────
  { key: "community.enabled", category: "community", type: "boolean", default: true, label: "Espace communautaire actif" },
  { key: "community.postsEnabled", category: "community", type: "boolean", default: true, label: "Publication autorisée" },
  { key: "community.postMaxLength", category: "community", type: "number", default: 3000, min: 50, max: 20_000, integer: true, label: "Taille maximale d'une publication", unit: "caractères" },
  { key: "community.postsPerHour", category: "community", type: "number", default: 10, min: 1, max: 1000, integer: true, label: "Publications maximum par heure et par joueur" },
  { key: "community.imagesEnabled", category: "community", type: "boolean", default: true, label: "Images dans les publications" },
  { key: "community.imageMaxKb", category: "community", type: "number", default: 8192, min: 100, max: 20_480, integer: true, label: "Poids maximal d'une image envoyée (avant compression)", unit: "Ko" },
  { key: "community.minAccountAgeHours", category: "community", type: "number", default: 0, min: 0, max: 720, integer: true, label: "Ancienneté du compte requise pour publier", unit: "h", description: "Freine les comptes créés pour spammer. 0 = aucune restriction." },
  { key: "community.commentsEnabled", category: "community", type: "boolean", default: true, label: "Commentaires autorisés" },
  { key: "community.commentMaxLength", category: "community", type: "number", default: 1000, min: 20, max: 2000, integer: true, label: "Taille maximale d'un commentaire", unit: "caractères" },
  { key: "community.commentsPerHour", category: "community", type: "number", default: 60, min: 1, max: 1000, integer: true, label: "Commentaires maximum par heure et par joueur" },
  { key: "community.commentReactionsEnabled", category: "community", type: "boolean", default: true, label: "Réactions sur les commentaires" },
  { key: "community.friendRequestsPerDay", category: "community", type: "number", default: 30, min: 1, max: 1000, integer: true, label: "Demandes d'amitié maximum par jour" },
  { key: "community.friendRequestCooldownDays", category: "community", type: "number", default: 7, min: 0, max: 365, integer: true, label: "Délai avant de redemander après un refus", unit: "jours" },
  { key: "community.maxFriends", category: "community", type: "number", default: 500, min: 10, max: 10_000, integer: true, label: "Nombre maximum d'amis" },
  { key: "community.friendRequestMinGames", category: "community", type: "number", default: 0, min: 0, max: 1000, integer: true, label: "Parties jouées requises pour envoyer une demande d'amitié" },
  { key: "community.challengesEnabled", category: "community", type: "boolean", default: true, label: "Défis entre amis" },
  { key: "community.challengeExpiryMinutes", category: "community", type: "number", default: 10, min: 1, max: 1440, integer: true, label: "Expiration d'un défi sans réponse", unit: "min" },
  { key: "community.maxPendingChallenges", category: "community", type: "number", default: 5, min: 1, max: 100, integer: true, label: "Défis en attente maximum par joueur" },
  { key: "community.challengeMoneyEnabled", category: "community", type: "boolean", default: true, label: "Défis en points argent (si le mode rémunéré est ouvert)" },
  { key: "community.challengeNonFriends", category: "community", type: "boolean", default: false, label: "Autoriser les défis à des joueurs qui ne sont pas amis" },
  { key: "community.tournamentInvitesPerDay", category: "community", type: "number", default: 100, min: 1, max: 5000, integer: true, label: "Invitations aux tournois maximum par jour" },
  { key: "community.privateRoomsEnabled", category: "community", type: "boolean", default: true, label: "Salons privés (selon le niveau Premium)" },
  { key: "community.disabledNotificationTypes", category: "community", type: "json", default: [], label: "Types de notifications désactivés pour tous", description: "Liste de types : FRIEND_REQUEST, FRIEND_ACCEPTED, POST_COMMENT, COMMENT_REPLY, POST_REACTION, CHALLENGE_RECEIVED, CHALLENGE_ACCEPTED, CHALLENGE_DECLINED, TOURNAMENT_INVITE, CLUB_INVITE, ROOM_PINNED, MODERATION." },
  { key: "community.reportAutoHideThreshold", category: "community", type: "number", default: 5, min: 0, max: 100, integer: true, label: "Masquage automatique après N signalements distincts", description: "0 = jamais : seul un modérateur masque." },
  // ── Images et stockage ───────────────────────────────────────────────
  { key: "storage.driver", category: "storage", type: "enum", default: "filesystem", critical: true, options: [{ value: "filesystem", label: "Dossier (local ou partage réseau monté)" }, { value: "s3", label: "Serveur de fichiers compatible S3 (S3, MinIO, R2…)" }], label: "Emplacement de sauvegarde des images" },
  { key: "storage.fsRoot", category: "storage", type: "string", default: "storage/uploads", maxLength: 300, pattern: "^[^<>|?*]+$", placeholder: "storage/uploads, /mnt/images ou \\\\nas\\images", critical: true, label: "Dossier de sauvegarde", description: "Relatif au dossier de l'application ou absolu (disque dédié, partage réseau). Changer de dossier ne déplace pas les images déjà enregistrées." },
  { key: "storage.publicBaseUrl", category: "storage", type: "string", default: "", maxLength: 300, pattern: "^(https?://[^ ]+)?$", placeholder: "https://images.thot-strategie.cm", label: "Adresse publique des images", description: "Vide : les images sont servies par l'application (/media/…). Renseignez l'adresse d'un autre serveur ou CDN qui expose le même dossier ou le compartiment S3." },
  { key: "storage.s3Endpoint", category: "storage", type: "string", default: "", maxLength: 300, pattern: "^(https?://[^ /]+)?$", placeholder: "https://s3.eu-west-3.amazonaws.com", label: "S3 : adresse du serveur", description: "Clés d'accès : variables d'environnement STORAGE_S3_ACCESS_KEY_ID et STORAGE_S3_SECRET_ACCESS_KEY." },
  { key: "storage.s3Bucket", category: "storage", type: "string", default: "", maxLength: 63, pattern: "^([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])?$", label: "S3 : compartiment (bucket)" },
  { key: "storage.s3Region", category: "storage", type: "string", default: "us-east-1", maxLength: 40, pattern: "^[a-z0-9-]+$", label: "S3 : région", description: "« auto » pour Cloudflare R2, « us-east-1 » pour MinIO." },
  { key: "images.quality", category: "storage", type: "number", default: 68, min: 30, max: 95, integer: true, label: "Qualité de compression WebP", description: "Plus bas = fichiers plus légers. 60–70 reste net à l'écran." },
  { key: "images.maxPostDimension", category: "storage", type: "number", default: 1600, min: 400, max: 4000, integer: true, label: "Taille maximale des images de publication", unit: "px" },
  { key: "images.maxAvatarDimension", category: "storage", type: "number", default: 256, min: 64, max: 1024, integer: true, label: "Taille maximale des avatars", unit: "px" },
  { key: "images.maxLogoDimension", category: "storage", type: "number", default: 320, min: 64, max: 1024, integer: true, label: "Taille maximale des logos de club", unit: "px" },
  // ── Offre gratuite ───────────────────────────────────────────────────
  { key: "freePlan.dailyGamesEnabled", category: "freePlan", type: "boolean", default: true, critical: true, label: "Limiter le nombre de parties gratuites par jour", description: "Activé (décision du 23/11/2026). Ne concerne que les parties en ligne amicales et classées lancées par le joueur ; le Premium « parties illimitées » n'est pas limité." },
  { key: "freePlan.dailyGames", category: "freePlan", type: "number", default: 25, min: 1, max: 500, integer: true, label: "Parties en ligne gratuites par jour", unit: "parties", description: "Comptées au lancement ; les parties annulées avant le 2e coup ne comptent pas. Remise à zéro à minuit (heure du serveur)." },
  { key: "freePlan.newPlayerGraceDays", category: "freePlan", type: "number", default: 0, min: 0, max: 90, integer: true, label: "Période de découverte sans limite", unit: "jours", description: "Les nouveaux comptes jouent sans limite pendant cette période." },
  { key: "freePlan.countFriendChallenges", category: "freePlan", type: "boolean", default: true, label: "Les défis entre amis comptent dans le quota", description: "Les revanches comptent toujours : ce sont de nouvelles parties." },
  { key: "ai.freeMaxLevel", category: "freePlan", type: "number", default: 3, min: 1, max: 5, integer: true, label: "Entraînement : niveau d'IA maximal de l'offre gratuite", description: "Les niveaux supérieurs sont réservés au Premium (sauf l'essai quotidien du niveau 5)." },
  { key: "ai.dailyTrialEnabled", category: "freePlan", type: "boolean", default: true, label: "Entraînement : une partie offerte par jour contre le niveau 5", description: "Pour les joueurs gratuits, après une publicité. Le joueur reçoit une notification chaque jour où l'essai est disponible." },
  { key: "ai.trialAdSeconds", category: "freePlan", type: "number", default: 15, min: 0, max: 120, integer: true, unit: "s", label: "Durée de la publicité avant l'essai du niveau 5", description: "Vérifiée par le serveur : la partie ne peut pas démarrer avant la fin du délai." },
  { key: "freePlan.warnAtRemaining", category: "freePlan", type: "number", default: 2, min: 0, max: 50, integer: true, label: "Prévenir le joueur quand il reste N parties" },
  // ── Fidélisation ─────────────────────────────────────────────────────
  { key: "engagement.onboardingEnabled", category: "engagement", type: "boolean", default: true, label: "Parcours de bienvenue (premiers pas) sur l'accueil" },
  { key: "engagement.objectivesEnabled", category: "engagement", type: "boolean", default: true, label: "Objectifs quotidiens et hebdomadaires" },
  { key: "engagement.objectives", category: "engagement", type: "json", default: DEFAULT_OBJECTIVES, label: "Objectifs", description: "Liste [{id, period: daily|weekly, metric, target, rewardPoints, label, enabled}]. Mesures : games_played, games_won, rated_games, tournament_games, community_posts, friend_games. Récompense en points classiques uniquement." },
  { key: "engagement.objectiveRewardsEnabled", category: "engagement", type: "boolean", default: true, label: "Récompenser les objectifs en points classiques", description: "Désactivé : les objectifs restent affichés sans récompense. Jamais d'ELO ni de points argent." },
  { key: "engagement.promptsEnabled", category: "engagement", type: "boolean", default: true, label: "Fenêtres et bandeaux de sollicitation", description: "Jamais en salle de jeu ; une seule sollicitation à la fois." },
  { key: "engagement.promptMinIntervalHours", category: "engagement", type: "number", default: 20, min: 0, max: 720, integer: true, label: "Délai minimum entre deux fenêtres importantes", unit: "h" },
  { key: "engagement.campaigns", category: "engagement", type: "json", default: DEFAULT_CAMPAIGNS, label: "Campagnes et messages promotionnels", description: "Liste [{id, enabled, audience: all|free|premium|new, kind: modal|banner, title, body, ctaLabel, ctaHref (lien interne), pages, startsAt, endsAt, maxShows, cooldownDays, variantB}]." },
  { key: "engagement.premiumHintsEnabled", category: "engagement", type: "boolean", default: true, label: "Messages Premium contextuels discrets", description: "Statistiques, historique, quota atteint, organisation de tournoi. Jamais en salle de jeu." },
  // ── Application installable ──────────────────────────────────────────
  { key: "pwa.appName", category: "pwa", type: "string", default: "Thot Stratégie — Dames & Échecs", maxLength: 60, label: "Nom complet de l'application" },
  { key: "pwa.shortName", category: "pwa", type: "string", default: "Thot", maxLength: 12, label: "Nom court (sous l'icône)" },
  { key: "pwa.themeColor", category: "pwa", type: "string", default: "#0f1513", maxLength: 7, pattern: "^#[0-9a-fA-F]{6}$", label: "Couleur du thème" },
  { key: "pwa.backgroundColor", category: "pwa", type: "string", default: "#0f1513", maxLength: 7, pattern: "^#[0-9a-fA-F]{6}$", label: "Couleur de l'écran de démarrage" },
  { key: "pwa.installPromptEnabled", category: "pwa", type: "boolean", default: true, label: "Proposer l'installation" },
  { key: "pwa.installPromptMinVisits", category: "pwa", type: "number", default: 3, min: 1, max: 50, integer: true, label: "Visites avant la première proposition", description: "Jamais à la première visite." },
  { key: "pwa.installPromptCooldownDays", category: "pwa", type: "number", default: 21, min: 1, max: 365, integer: true, label: "Délai avant de reproposer après un refus", unit: "jours" },
  { key: "pwa.installPromptMaxDismissals", category: "pwa", type: "number", default: 2, min: 1, max: 10, integer: true, label: "Refus après lesquels on ne propose plus" },
  { key: "pwa.installMessage", category: "pwa", type: "string", default: "Installez Thot sur votre écran d'accueil : ouverture instantanée, plein écran, sans passer par le navigateur.", maxLength: 200, label: "Message de proposition d'installation" },
  { key: "auth.emailActivationRequired", category: "accounts", type: "boolean", default: false, critical: true, label: "Exiger la confirmation de l'e-mail à l'inscription", description: "Désactivé par défaut. Si activé, un code envoyé par e-mail doit être saisi avant la première connexion." },
  // ── Mesure d'audience ────────────────────────────────────────────────
  { key: "analytics.enabled", category: "analytics", type: "boolean", default: true, label: "Mesure d'audience interne", description: "Événements stockés sur vos serveurs et ouvertures agrégées par adresse IP (administrateurs uniquement, rétention limitée). Aucun service tiers ; les navigateurs « Ne pas suivre » sont respectés." },
  { key: "analytics.retentionDays", category: "analytics", type: "number", default: 180, min: 7, max: 730, integer: true, label: "Conservation des événements", unit: "jours" },
  { key: "analytics.experiments", category: "analytics", type: "json", default: DEFAULT_EXPERIMENTS, label: "Tests A/B", description: "Liste [{id, enabled, variants, description}]. Expériences branchées : premium_hero (A/B), install_prompt (banner/card)." },
  { key: "ads.enabled", category: "ads", type: "boolean", default: true, label: "Publicité active" },
  { key: "ads.clientId", category: "ads", type: "string", default: "", maxLength: 40, pattern: "^ca-pub-[0-9]{10,20}$", placeholder: "ca-pub-0000000000000000", label: "Identifiant éditeur AdSense", description: "Format ca-pub-XXXXXXXXXXXXXXXX. Vide = espaces réservés affichés sans annonce." },
  { key: "ads.slots", category: "ads", type: "json", default: { home: "", play: "", tournaments: "", tournament: "", leaderboard: "", clubs: "", wallet: "", ai_trial: "" }, label: "Identifiants des blocs d'annonces", description: "Un identifiant AdSense (data-ad-slot) par emplacement." },
  { key: "ads.placements", category: "ads", type: "json", default: ["home", "play", "tournaments", "tournament", "leaderboard", "clubs", "wallet", "ai_trial"], label: "Emplacements actifs" },
  { key: "ads.showPlaceholder", category: "ads", type: "boolean", default: true, label: "Afficher l'espace réservé tant qu'AdSense n'est pas configuré" },

  { key: "clubs.enabled", category: "clubs", type: "boolean", default: true, label: "Clubs actifs" },
  { key: "clubs.minPointsToCreate", category: "clubs", type: "number", default: 2000, min: 0, max: 100_000_000, integer: true, label: "Points requis pour créer un club sans Premium (0 = Premium obligatoire)" },
  { key: "clubs.defaultMaxMembers", category: "clubs", type: "number", default: 30, min: 2, max: 10_000, integer: true, label: "Capacité d'un club non Premium" },
  { key: "clubs.interclubEnabled", category: "clubs", type: "boolean", default: true, label: "Rencontres interclubs" },
  { key: "clubs.interclubRequiresPremium", category: "clubs", type: "boolean", default: true, label: "Lancer une rencontre interclubs exige le privilège Premium « championnats de club »", description: "Accepter un défi reste possible pour tout responsable de club." },
  { key: "clubs.interclubMaxBoards", category: "clubs", type: "number", default: 8, min: 1, max: 20, integer: true, label: "Échiquiers maximum par rencontre interclubs" },
  { key: "clubs.interclubProposalExpiryHours", category: "clubs", type: "number", default: 72, min: 1, max: 720, integer: true, label: "Délai de réponse à un défi interclubs", unit: "h" },
  // ── Retrait de points argent ──────────────────────────────────────────
  { key: "withdrawal.enabled", category: "money", type: "boolean", default: false, critical: true, label: "Retrait de points argent activé", description: "Permet aux joueurs de demander le retrait de leurs points argent vers Mobile Money." },
  { key: "withdrawal.commissionPercent", category: "money", type: "number", default: 5, min: 0, max: 50, integer: true, unit: "%", label: "Commission plateforme sur le retrait", description: "Pourcentage prélevé sur le montant demandé (ex. 5 % = 5 FCFA de frais pour 100 FCFA demandés)." },
  { key: "withdrawal.minAmount", category: "money", type: "number", default: 1000, min: 1, max: 1000000, integer: true, unit: "FCFA", label: "Retrait minimum", description: "Montant minimum qu'un joueur peut demander." },
  { key: "withdrawal.maxAmount", category: "money", type: "number", default: 500000, min: 1, max: 10000000, integer: true, unit: "FCFA", label: "Retrait maximum", description: "Montant maximum qu'un joueur peut demander par retrait." },
  { key: "withdrawal.paymentMethods", category: "money", type: "json", default: ["orange_money", "mtn_money"], label: "Méthodes de retrait autorisées", description: "Liste des moyens de paiement proposés pour le retrait (ex. [\"orange_money\", \"mtn_money\"])." },
] as const satisfies readonly SettingDef[];

export type SettingKey = (typeof SETTING_DEFINITIONS)[number]["key"];

type DefByKey<K extends SettingKey> = Extract<(typeof SETTING_DEFINITIONS)[number], { key: K }>;

export type SettingValue<K extends SettingKey> =
  DefByKey<K> extends { type: "number" } ? number
  : DefByKey<K> extends { type: "boolean" } ? boolean
  : DefByKey<K> extends { type: "enum" } ? string
  : DefByKey<K> extends { type: "string" } ? string
  : K extends "premium.tiers" ? PremiumTier[]
  : K extends "rating.levels" ? typeof DEFAULT_RATING_LEVELS
  : K extends "money.stakePresets" ? number[]
  : K extends "donations.amounts" ? number[]
  : K extends "ads.slots" ? Record<string, string>
  : K extends "ads.placements" ? string[]
  : K extends "community.disabledNotificationTypes" ? string[]
  : K extends "engagement.objectives" ? ObjectiveDef[]
  : K extends "engagement.campaigns" ? CampaignDef[]
  : K extends "analytics.experiments" ? ExperimentDef[]
  : K extends "allowed_tournament_types" ? string[]
  : K extends "tournament_max_players" ? { min: number; max: number }
  : K extends "tournaments.prizeSplitPercent" ? [number, number, number]
  : unknown;

const DEF_MAP = new Map<string, SettingDef>(
  (SETTING_DEFINITIONS as readonly SettingDef[]).map((def) => [def.key, def]),
);

export function getSettingDef(key: string): SettingDef | undefined {
  return DEF_MAP.get(key);
}

export function getSettingDefault<K extends SettingKey>(key: K): SettingValue<K> {
  return structuredClone(DEF_MAP.get(key)!.default) as SettingValue<K>;
}

/**
 * Valide une valeur selon sa définition. Retourne la valeur normalisée ou
 * un message d'erreur lisible.
 */
export function validateSettingValue(
  key: string,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  const def = DEF_MAP.get(key);
  if (!def) return { ok: true, value }; // clé libre héritée : acceptée telle quelle
  switch (def.type) {
    case "number": {
      const n = typeof value === "string" ? Number(value) : value;
      if (typeof n !== "number" || !Number.isFinite(n)) return { ok: false, error: `${def.label} : nombre attendu.` };
      if (def.integer && !Number.isInteger(n)) return { ok: false, error: `${def.label} : entier attendu.` };
      if (def.min !== undefined && n < def.min) return { ok: false, error: `${def.label} : minimum ${def.min}.` };
      if (def.max !== undefined && n > def.max) return { ok: false, error: `${def.label} : maximum ${def.max}.` };
      return { ok: true, value: n };
    }
    case "boolean":
      if (typeof value !== "boolean") return { ok: false, error: `${def.label} : vrai/faux attendu.` };
      return { ok: true, value };
    case "enum":
      if (!def.options.some((o) => o.value === value)) return { ok: false, error: `${def.label} : valeur non autorisée.` };
      return { ok: true, value };
    case "string": {
      if (typeof value !== "string") return { ok: false, error: `${def.label} : texte attendu.` };
      const trimmed = value.trim();
      if (trimmed.length > def.maxLength) return { ok: false, error: `${def.label} : ${def.maxLength} caractères maximum.` };
      if (trimmed && def.pattern && !new RegExp(def.pattern).test(trimmed)) {
        return { ok: false, error: `${def.label} : format invalide.` };
      }
      return { ok: true, value: trimmed };
    }
    case "json":
      return validateJsonSetting(key, value, def.label);
  }
}

function validateJsonSetting(
  key: string,
  value: unknown,
  label: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: false, error: `${label} : valeur requise.` };
  if (key === "engagement.objectives" || key === "engagement.campaigns" || key === "analytics.experiments") {
    const error =
      key === "engagement.objectives" ? validateObjectives(value)
      : key === "engagement.campaigns" ? validateCampaigns(value)
      : validateExperiments(value);
    return error ? { ok: false, error } : { ok: true, value };
  }
  if (key === "community.disabledNotificationTypes") {
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && /^[A-Z_]{3,40}$/.test(v))) {
      return { ok: false, error: "Liste de types de notification attendue (ex. [\"POST_REACTION\"])." };
    }
    return { ok: true, value };
  }
  if (key === "premium.tiers") {
    if (!Array.isArray(value) || value.length === 0) return { ok: false, error: "Les niveaux Premium doivent être une liste non vide." };
    const levels = new Set<number>();
    for (const tier of value as PremiumTier[]) {
      if (typeof tier !== "object" || tier === null || !Number.isInteger(tier.level) || tier.level < 0 || tier.level > 10) {
        return { ok: false, error: "Chaque niveau Premium doit avoir un niveau entier (0-10)." };
      }
      if (levels.has(tier.level)) return { ok: false, error: `Niveau Premium ${tier.level} en double.` };
      levels.add(tier.level);
      if (typeof tier.name !== "string" || !tier.name.trim()) return { ok: false, error: `Niveau ${tier.level} : nom requis.` };
      if (typeof tier.priceCfa !== "number" || tier.priceCfa < 0) return { ok: false, error: `Niveau ${tier.level} : tarif invalide.` };
      if (typeof tier.privileges !== "object" || tier.privileges === null) return { ok: false, error: `Niveau ${tier.level} : privilèges requis.` };
      if (!Number.isInteger(tier.priceCfa)) return { ok: false, error: `Niveau ${tier.level} : tarif entier attendu (FCFA).` };
      if (tier.level > 0 && (!Number.isInteger(tier.durationDays) || tier.durationDays < 1 || tier.durationDays > 3660)) {
        return { ok: false, error: `Niveau ${tier.level} : durée entre 1 et 3660 jours.` };
      }
      if (tier.available !== undefined && typeof tier.available !== "boolean") return { ok: false, error: `Niveau ${tier.level} : « available » doit valoir true ou false.` };
    }
    if (!levels.has(0)) return { ok: false, error: "Le niveau 0 (gratuit) est obligatoire." };
    return { ok: true, value };
  }
  if (key === "ads.slots") {
    if (typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "Objet {emplacement: identifiant} attendu." };
    for (const [placement, slot] of Object.entries(value as Record<string, unknown>)) {
      if (!AD_PLACEMENTS.some((p) => p.id === placement)) return { ok: false, error: `Emplacement inconnu : ${placement}.` };
      if (typeof slot !== "string" || (slot !== "" && !/^\d{6,20}$/.test(slot))) {
        return { ok: false, error: `Identifiant d'emplacement invalide pour ${placement} (chiffres uniquement).` };
      }
    }
    return { ok: true, value };
  }
  if (key === "ads.placements") {
    if (!Array.isArray(value) || !value.every((v) => AD_PLACEMENTS.some((p) => p.id === v))) {
      return { ok: false, error: `Emplacements autorisés : ${AD_PLACEMENTS.map((p) => p.id).join(", ")}.` };
    }
    return { ok: true, value };
  }
  if (key === "donations.amounts") {
    if (!Array.isArray(value) || value.length === 0 || value.length > 8 || !value.every((v) => Number.isInteger(v) && v > 0 && v <= 10_000_000)) {
      return { ok: false, error: "Entre 1 et 8 montants entiers positifs." };
    }
    return { ok: true, value: [...new Set(value as number[])].sort((a, b) => a - b) };
  }
  if (key === "money.stakePresets") {
    if (!Array.isArray(value) || !value.every((v) => Number.isInteger(v) && v > 0)) {
      return { ok: false, error: "Les montants proposés doivent être des entiers positifs." };
    }
    return { ok: true, value: [...new Set(value as number[])].sort((a, b) => a - b) };
  }
  if (key === "rating.levels") {
    if (!Array.isArray(value) || !value.every((l) => typeof l?.label === "string" && Number.isFinite(l?.minRating))) {
      return { ok: false, error: "Chaque catégorie doit avoir un libellé et un seuil." };
    }
    return { ok: true, value: [...value].sort((a, b) => a.minRating - b.minRating) };
  }
  if (key === "tournament_max_players") {
    const v = value as { min?: unknown; max?: unknown };
    if (!Number.isInteger(v.min) || !Number.isInteger(v.max) || (v.min as number) < 2 || (v.max as number) < (v.min as number)) {
      return { ok: false, error: "Capacité invalide : {min ≥ 2, max ≥ min}." };
    }
    return { ok: true, value };
  }
  if (key === "tournaments.prizeSplitPercent") {
    if (
      !Array.isArray(value) ||
      value.length !== 3 ||
      !value.every((v) => Number.isInteger(v) && v >= 0) ||
      (value as number[]).reduce((a, b) => a + b, 0) !== 100
    ) {
      return { ok: false, error: "Trois pourcentages entiers dont la somme vaut 100." };
    }
    return { ok: true, value };
  }
  if (key === "allowed_tournament_types") {
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) return { ok: false, error: "Liste de formats attendue." };
    return { ok: true, value };
  }
  return { ok: true, value };
}


