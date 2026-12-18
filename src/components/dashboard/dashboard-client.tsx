"use client";

import { CountryPaymentNotice, CountrySelect } from "@/components/ui/country";
import { HomeRankings } from "./home-rankings";
import { AdSlot } from "@/components/ads/ad-slot";
import { EngagementPanel } from "@/components/dashboard/engagement-panel";
import { LiveMatches } from "@/components/match/live-matches";
import {
  ArrowRight,
  Bot,
  Coins,
  Crown,
  Flame,
  LoaderCircle,
  Medal,
  Search,
  Sparkles,
  Swords,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  DRAUGHTS_VARIANTS,
  type DraughtsVariant,
} from "@/lib/engine/game-settings";
import { getMedal, MEDAL_TIERS } from "@/lib/medals";

interface UserProfile {
  id: string;
  username: string;
  name?: string | null;
  email?: string | null;
  age?: number | null;
  isAdmin: boolean;
  isPremium: boolean;
  premiumLevel?: number;
  premiumExpiresAt?: string | null;
  pointsFree: number;
  walletReal: string;
  walletLocked?: string;
  moneyVerified?: boolean;
  elo: number;
  draughtsVariant: DraughtsVariant;
  country: string | null;
  city: string | null;
  neighborhood: string | null;
  avatar: string | null;
}

function formatPoints(value: number): string {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCfa(value: string): string {
  return `${new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value))} FCFA`;
}

/** Progression vers la prochaine médaille, à partir des seuils réels (medals.ts). */
function medalProgress(points: number) {
  const current = getMedal(points);
  const next = MEDAL_TIERS.find((tier) => tier.min > points) ?? null;
  if (!next) {
    return { current, next: null, percent: 100, remaining: 0 };
  }
  const floor = current?.min ?? 0;
  const span = Math.max(1, next.min - floor);
  const percent = Math.min(100, Math.max(0, Math.round(((points - floor) / span) * 100)));
  return { current, next, percent, remaining: next.min - points };
}

function formatExpiry(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export function DashboardClient() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [password, setPassword] = useState("");
  const [activationEmail, setActivationEmail] = useState("");
  const [activationCode, setActivationCode] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [selectedEmoji, setSelectedEmoji] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [savingPreference, setSavingPreference] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  // Le formulaire de profil est replié : l'accueil sert d'abord à jouer.
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("profil") === "1") {
      const handle = setTimeout(() => setEditOpen(true), 0);
      return () => clearTimeout(handle);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await response.json()) as {
          user?: UserProfile;
          error?: string;
        };

        if (response.status === 401) {
          if (active) setLoading(false);
          return;
        }
        if (!response.ok || !data.user) {
          throw new Error(data.error ?? "Impossible de charger votre profil.");
        }
        if (!active) return;

        setProfile(data.user);
        setUsername(data.user.username);
        setCountry(data.user.country ?? "");
        setCity(data.user.city ?? "");
        setNeighborhood(data.user.neighborhood ?? "");
        setAvatar(data.user.avatar ?? null);
      } catch (caughtError) {
        if (active) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : "Une erreur inattendue est survenue.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  async function handleContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAuthNotice("");
    setSubmitting(true);

    try {
      const response = await fetch(
        authMode === "register" ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            authMode === "register"
              ? { name, username, email, country, city, age, password }
              : { identifier: email, password },
          ),
        },
      );
      const data = (await response.json()) as {
        user?: UserProfile;
        error?: string;
        requiresEmailActivation?: boolean;
        email?: string;
        message?: string;
      };

      if (data.requiresEmailActivation) {
        setActivationEmail(data.email ?? email);
        setActivationCode("");
        setPassword("");
        setAuthNotice(data.message ?? "Saisissez le code envoyé par e-mail.");
        return;
      }
      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible de vous connecter.");
      }

      window.localStorage.setItem(
        "thot-strategie-draughts-variant",
        data.user.draughtsVariant,
      );
      setProfile(data.user);
      setUsername(data.user.username);
      setActivationEmail("");
      setActivationCode("");
      setCountry(data.user.country ?? "");
      setCity(data.user.city ?? "");
      setNeighborhood(data.user.neighborhood ?? "");
      setPassword("");
      window.dispatchEvent(new Event("thot:auth-changed"));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Une erreur inattendue est survenue.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAuthNotice("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: activationEmail, code: activationCode }),
      });
      const data = (await response.json()) as { user?: UserProfile; error?: string };
      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible de confirmer l'adresse e-mail.");
      }
      setProfile(data.user);
      setActivationEmail("");
      setActivationCode("");
      window.localStorage.setItem(
        "thot-strategie-draughts-variant",
        data.user.draughtsVariant,
      );
      setCountry(data.user.country ?? "");
      setCity(data.user.city ?? "");
      setUsername(data.user.username);
      setNeighborhood(data.user.neighborhood ?? "");
      setAvatar(data.user.avatar ?? null);
      window.dispatchEvent(new Event("thot:auth-changed"));
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Impossible de confirmer l'adresse e-mail.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisconnect() {
    setError("");
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setError(data.error ?? "Impossible de fermer la session.");
      return;
    }
    setProfile(null);
    window.dispatchEvent(new Event("thot:auth-changed"));
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setError("");
    setSavingProfile(true);
    try {
      const response = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          country,
          city,
          neighborhood,
        }),
      });
      const data = (await response.json()) as {
        user?: UserProfile;
        error?: string;
      };
      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible de sauvegarder le profil.");
      }
      setProfile(data.user);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Impossible de sauvegarder le profil.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveAvatar() {
    if (!profile) return;
    setError("");
    setSavingProfile(true);
    try {
      const response = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar }),
      });
      const data = (await response.json()) as {
        user?: UserProfile;
        error?: string;
      };
      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible de sauvegarder l'avatar.");
      }
      setProfile(data.user);
      setAvatar(data.user.avatar ?? null);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Impossible de sauvegarder l'avatar.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const response = await fetch("/api/user/avatar", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as {
        user?: { avatar: string | null };
        avatarUrl?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Impossible d'uploader l'avatar.");
      }
      setAvatar(data.avatarUrl ?? data.user?.avatar ?? null);
      if (data.user) {
        const userAvatar = data.user.avatar;
        setProfile((current) =>
          current ? { ...current, avatar: userAvatar } : current,
        );
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Impossible d'uploader l'avatar.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleDraughtsVariantChange(variant: DraughtsVariant) {
    if (!profile) return;
    const previousVariant = profile.draughtsVariant;
    setError("");
    setSavingPreference(true);

    try {
      const response = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draughtsVariant: variant }),
      });
      const data = (await response.json()) as {
        user?: UserProfile;
        error?: string;
      };
      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible d’enregistrer la préférence.");
      }

      setProfile(data.user);
    } catch (caughtError) {
      setProfile((current) =>
        current ? { ...current, draughtsVariant: previousVariant } : current,
      );
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Impossible d’enregistrer la préférence.",
      );
    } finally {
      setSavingPreference(false);
    }
  }
  const medal = profile ? getMedal(profile.pointsFree) : null;
  const progress = profile ? medalProgress(profile.pointsFree) : null;
  const premiumExpiry = formatExpiry(profile?.premiumExpiresAt);
  const inputCls =
    "mt-2 w-full rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:ring-2 focus:ring-accent/15";
  const labelCls = "mb-2 mt-5 block text-xs font-medium text-ink-muted";

  const playCards = [
    {
      href: "/match/ia",
      icon: Bot,
      title: "Contre l’IA",
      text: "Entraînez-vous à votre rythme, sans pression.",
      iconCls: "bg-accent/10 text-accent",
    },
    {
      href: "/tournois",
      icon: Trophy,
      title: "Tournois",
      text: "Compétitions ouvertes à tous les niveaux.",
      iconCls: "bg-gold/15 text-gold",
    },
    {
      href: "/tournois",
      icon: Flame,
      title: "Survival",
      text: "Prolongez votre série le plus longtemps possible.",
      iconCls: "bg-danger/10 text-danger",
    },
  ];

  return (
    <main className="relative flex-1 overflow-hidden text-ink">
      <div className="pointer-events-none absolute -left-40 top-[-18rem] h-[38rem] w-[38rem] rounded-full bg-accent/10 blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 top-80 h-[30rem] w-[30rem] rounded-full bg-gold/10 blur-[120px]" />

      <div className="relative mx-auto flex w-full max-w-7xl flex-col px-4 pb-12 sm:px-8">
        {/* ── Question immédiate : que voulez-vous faire ? JOUER. ── */}
        <section className="pb-8 pt-10 sm:pt-14">
          <p className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-accent" aria-hidden />
            Dames · Échecs · Stratégie
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            Que voulez-vous{" "}
            <span className="font-display font-normal italic text-accent">faire&nbsp;?</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-ink-muted">
            {profile
              ? `Bon retour, ${profile.username} — votre prochaine partie commence ici.`
              : "Jouez gratuitement aux dames et aux échecs contre de vrais adversaires, entraînez-vous contre l’IA, participez à des tournois et rejoignez des clubs."}
          </p>
          {loading && (
            <p className="mt-4 flex items-center gap-3 text-sm text-ink-muted" role="status">
              <LoaderCircle className="animate-spin" size={18} />
              Chargement de votre espace…
            </p>
          )}
        </section>

        {/* ── A. JOUER : la partie en ligne en vedette, puis les autres modes ── */}
        <section aria-label="Jouer" className="space-y-3">
          <Link
            href="/match/en-ligne"
            className="group relative block overflow-hidden rounded-3xl border border-line-accent bg-gradient-to-br from-accent/15 via-surface to-surface p-6 shadow-soft transition hover:border-accent/60 hover:shadow-deep sm:p-8"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold tracking-wider text-accent-ink">
              <span className="size-1.5 animate-pulse rounded-full bg-accent-ink" aria-hidden />
              EN LIGNE
            </span>
            <span className="mt-4 flex flex-wrap items-end justify-between gap-4">
              <span className="max-w-xl">
                <span className="block text-2xl font-semibold sm:text-3xl">Partie en ligne</span>
                <span className="mt-2 block text-sm leading-6 text-ink-muted sm:text-base">
                  Affrontez un joueur réel, aux échecs ou aux dames. Classée, amicale ou rémunérée — à vous de choisir.
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition group-hover:bg-accent-strong">
                Jouer maintenant
                <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </span>
            <Swords
              className="pointer-events-none absolute -bottom-6 -right-4 size-36 text-accent/10 transition-transform duration-300 group-hover:scale-105 sm:size-44"
              aria-hidden
            />
          </Link>

          {/* CTA principal : recherche rapide avec préférences utilisateur */}
          {profile && (
            <button
              type="button"
              onClick={() => window.location.href = "/match/en-ligne?autoJoin=true"}
              className="cta-find-opponent w-full sm:w-auto flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-gradient-to-r from-accent to-accent-strong text-accent-ink font-semibold text-lg shadow-lg shadow-accent/40 transition hover:from-accent-strong hover:to-accent hover:shadow-accent/50 focus:outline-none focus:ring-4 focus:ring-accent/30"
              aria-label="Rechercher un adversaire maintenant"
            >
              <Search size={20} aria-hidden />
              <span className="hidden sm:inline">Rechercher un adversaire</span>
              <span className="sm:hidden">Jouer</span>
            </button>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {playCards.map(({ href, icon: Icon, title, text, iconCls }) => (
              <Link
                key={title}
                href={href}
                className="group flex items-center gap-4 rounded-2xl border border-line bg-surface p-5 shadow-soft transition hover:border-line-strong hover:shadow-deep"
              >
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${iconCls}`}>
                  <Icon size={22} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{title}</span>
                  <span className="mt-0.5 block text-sm leading-5 text-ink-muted">{text}</span>
                </span>
                <ArrowRight size={17} className="shrink-0 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
              </Link>
            ))}
          </div>
        </section>

        {/* ── B+C. Progression compacte et distinctions réelles (connecté) ── */}
        {profile && (
          <section aria-label="Votre progression" className="card mt-6 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2 text-accent">
                  {avatar ? (
                    avatar.startsWith("http") || avatar.startsWith("/") ? (
                      <img src={avatar} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="text-xl" aria-hidden>{avatar}</span>
                    )
                  ) : (
                    <UserRound size={22} aria-hidden />
                  )}
                </span>
                <span>
                  <span className="flex items-center gap-1.5 font-semibold">
                    {profile.username}
                    {profile.isPremium && <Crown size={15} className="text-gold" aria-label="Premium" />}
                  </span>
                  <span className="block text-xs text-ink-muted">
                    {medal ? `${medal.emoji} ${medal.label}` : "Aucun rang pour l’instant"}
                  </span>
                </span>
              </div>

              <dl className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs">
                  <Medal size={13} className="text-gold" aria-hidden />
                  <dt className="text-ink-muted">ELO</dt>
                  <dd className="font-semibold tabular-nums">{profile.elo}</dd>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs">
                  <Coins size={13} className="text-accent" aria-hidden />
                  <dt className="text-ink-muted">Points</dt>
                  <dd className="font-semibold tabular-nums">{formatPoints(profile.pointsFree)}</dd>
                </div>
                <Link
                  href="/portefeuille"
                  className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs transition hover:border-line-strong"
                  title="Voir le détail du portefeuille"
                >
                  <Wallet size={13} className="text-gold" aria-hidden />
                  <span className="text-ink-muted">Argent</span>
                  <span className="font-semibold tabular-nums">{formatCfa(profile.walletReal)}</span>
                </Link>
              </dl>

              <span className="ml-auto flex items-center gap-4 text-xs font-medium">
                <Link href="/mes-parties" className="text-accent hover:underline">Mes parties</Link>
                <Link href="/classements" className="text-accent hover:underline">Classements</Link>
              </span>
            </div>

            {progress && (
              <div className="mt-5 border-t border-line pt-4">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="font-medium text-ink-soft">
                    {progress.current
                      ? `${progress.current.emoji} ${progress.current.label}`
                      : "Progression"}
                    {progress.next
                      ? ` · plus que ${formatPoints(progress.remaining)} pts pour ${progress.next.emoji} ${progress.next.label}`
                      : " · niveau maximum atteint"}
                  </span>
                  <span className="tabular-nums text-ink-muted">{progress.percent} %</span>
                </div>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.percent}
                  aria-label="Progression vers la prochaine médaille"
                >
                  <span className="block h-full rounded-full bg-gradient-to-r from-accent to-gold transition-all" style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              {medal ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 font-semibold text-gold">
                  {medal.emoji} Distinction · {medal.label}
                </span>
              ) : (
                <span className="text-ink-muted">
                  Gagnez vos premiers points en jouant pour débloquer la médaille{" "}
                  {MEDAL_TIERS[0] ? `${MEDAL_TIERS[0].emoji} ${MEDAL_TIERS[0].label}` : "Débutant"}.
                </span>
              )}
              {profile.isPremium && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 font-semibold text-gold">
                  <Crown size={13} aria-hidden />
                  Premium{profile.premiumLevel ? ` niveau ${profile.premiumLevel}` : ""}
                </span>
              )}
            </div>
          </section>
        )}

        {profile && <div className="mt-6"><EngagementPanel /></div>}

        {/* ── D. Statut : Premium ou gratuit, jamais les mêmes blocs ── */}
        {profile &&
          (profile.isPremium ? (
            <section aria-label="Abonnement Premium" className="mt-6 flex flex-wrap items-center gap-4 rounded-3xl border border-gold/40 bg-gold/10 p-5 sm:p-6">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gold/20 text-gold">
                <Crown size={22} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">
                  Premium{profile.premiumLevel ? ` niveau ${profile.premiumLevel}` : ""}
                </h2>
                <p className="mt-1 text-sm leading-6 text-ink-muted">
                  Parties en ligne illimitées incluses avec votre niveau.
                  {premiumExpiry ? ` Abonnement actif jusqu’au ${premiumExpiry}.` : ""}
                </p>
              </div>
              <span className="flex flex-wrap gap-2 text-sm font-medium">
                <Link href="/mes-parties" className="rounded-full border border-gold/40 px-3.5 py-2 text-gold transition hover:bg-gold/15">Mes statistiques</Link>
                <Link href="/tournois" className="rounded-full border border-gold/40 px-3.5 py-2 text-gold transition hover:bg-gold/15">Mes tournois</Link>
              </span>
            </section>
          ) : (
            <section aria-label="Avantages Premium" className="mt-6 flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-surface-2 p-5 sm:p-6">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gold/15 text-gold">
                <Sparkles size={22} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Passez Premium</h2>
                <p className="mt-1 text-sm leading-6 text-ink-muted">
                  Parties en ligne illimitées, statistiques avancées et distinctions exclusives. Sans engagement sur les jeux gratuits.
                </p>
              </div>
              <Link href="/premium" className="btn btn-primary min-h-11 px-4 py-2 text-sm">
                Découvrir Premium
                <ArrowRight size={15} aria-hidden />
              </Link>
            </section>
          ))}

        {/* ── Authentification (déconnecté) : formulaires inchangés ── */}
        {!profile && !loading && activationEmail && (
          <form onSubmit={handleVerifyEmail} className="card mt-8 max-w-xl p-6 sm:p-8">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserRound size={17} className="text-accent" aria-hidden />
              Confirmer votre adresse e-mail
            </div>
            <p className="mt-2 text-sm leading-6 text-ink-muted">
              Un code à 6 chiffres a été envoyé à <strong className="text-ink-soft">{activationEmail}</strong>. Il est valable 24 heures.
            </p>
            <label htmlFor="activation-code" className={labelCls}>
              Code d’activation
            </label>
            <input
              id="activation-code"
              name="activation-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={activationCode}
              onChange={(event) => setActivationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${inputCls} text-center font-mono text-lg tracking-[0.35em]`}
            />
            <button type="submit" disabled={submitting} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? <LoaderCircle className="animate-spin" size={17} /> : <ArrowRight size={17} />}
              Confirmer et accéder à la plateforme
            </button>
            <button
              type="button"
              onClick={() => {
                setActivationEmail("");
                setActivationCode("");
                setAuthMode("login");
                setAuthNotice("");
                setError("");
              }}
              className="mt-4 w-full text-center text-sm text-accent hover:underline"
            >
              Retour à la connexion
            </button>
          </form>
        )}

        {!profile && !loading && !activationEmail && (
          <form onSubmit={handleContinue} className="card mt-8 max-w-xl p-6 sm:p-8">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserRound size={17} className="text-accent" aria-hidden />
              {authMode === "login" ? "Se connecter" : "Créer un nouveau profil"}
            </div>
            <p className="mt-2 text-sm leading-6 text-ink-muted">
              {authMode === "login"
                ? "Connectez-vous avec votre adresse e-mail et votre mot de passe."
                : "Renseignez votre identité, une adresse e-mail valide et un mot de passe d’au moins 8 caractères."}
            </p>
            {authMode === "register" && (
              <>
                <label htmlFor="register-name" className={labelCls}>
                  Nom complet
                </label>
                <input
                  id="register-name"
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={inputCls}
                />
              </>
            )}
            <label htmlFor={authMode === "login" ? "login-email" : "username"} className={labelCls}>
              {authMode === "login" ? "Adresse e-mail ou pseudo (anciens comptes)" : "Pseudo"}
            </label>
            <input
              id={authMode === "login" ? "login-email" : "username"}
              name={authMode === "login" ? "email" : "username"}
              type="text"
              autoComplete={authMode === "login" ? "username" : "nickname"}
              required
              minLength={authMode === "register" ? 3 : undefined}
              maxLength={authMode === "register" ? 24 : 254}
              pattern={authMode === "register" ? "[A-Za-z0-9_]{3,24}" : undefined}
              value={authMode === "login" ? email : username}
              onChange={(event) => authMode === "login" ? setEmail(event.target.value) : setUsername(event.target.value)}
              placeholder={authMode === "login" ? "vous@exemple.com" : "Ex. joueur_01"}
              className={`${inputCls} min-w-0 flex-1`}
            />
            {authMode === "register" && (
              <>
                <label htmlFor="register-email" className={labelCls}>
                  Adresse e-mail personnelle
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="vous@exemple.com"
                  className={inputCls}
                />
                <div className="mt-5 space-y-2 text-xs font-medium text-ink-muted">
                  <label htmlFor="register-country">Pays</label>
                  <CountrySelect id="register-country" value={country} onChange={setCountry} />
                </div>
                <label htmlFor="register-city" className={labelCls}>
                  Ville
                </label>
                <input
                  id="register-city"
                  name="city"
                  autoComplete="address-level2"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  className={inputCls}
                />
                <label htmlFor="register-age" className={labelCls}>
                  Âge <span className="text-ink-faint">(facultatif)</span>
                </label>
                <input
                  id="register-age"
                  name="age"
                  type="number"
                  min={13}
                  max={120}
                  value={age}
                  onChange={(event) => setAge(event.target.value)}
                  className={inputCls}
                />
              </>
            )}
            <label htmlFor="password" className={labelCls}>
              Mot de passe
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={authMode === "login" ? "current-password" : "new-password"}
              required
              minLength={authMode === "register" ? 8 : undefined}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputCls}
            />
            <button type="submit" disabled={submitting} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60">
              {submitting && <LoaderCircle className="animate-spin" size={17} />}
              {authMode === "login" ? "Se connecter" : "Créer mon profil"}
            </button>
            <button
              type="button"
              onClick={() => {
                setError("");
                setAuthNotice("");
                setAuthMode((current) => current === "login" ? "register" : "login");
              }}
              className="mt-4 w-full text-center text-sm font-medium text-accent hover:underline"
            >
              {authMode === "login" ? "Pas encore de compte ? Créer un profil" : "Déjà un compte ? Se connecter"}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 max-w-xl rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {authNotice && (
          <p role="status" className="mt-4 max-w-xl rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-ink">
            {authNotice}
          </p>
        )}
        {!profile && !loading && (
          <p className="mt-5 max-w-xl text-xs leading-5 text-ink-faint">
            Les mots de passe sont stockés sous forme hachée et la session est protégée par un cookie HttpOnly.
          </p>
        )}

        {/* ── Profil : replié, après le jeu (fonctionnalités inchangées) ── */}
        {profile && (
          <details
            open={editOpen}
            onToggle={(event) => setEditOpen(event.currentTarget.open)}
            className="group card mt-6 p-5 sm:p-6"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-1 py-1 text-sm font-medium text-ink-soft hover:text-ink">
              <span>Profil, avatar et préférences</span>
              <ArrowRight size={15} className="shrink-0 transition-transform group-open:rotate-90" aria-hidden />
            </summary>

            <form onSubmit={handleSaveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label htmlFor="profile-username" className="text-xs font-medium text-ink-muted sm:col-span-2">
                Pseudo
                <input
                  id="profile-username"
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_]{3,24}"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className={inputCls}
                />
              </label>
              <div className="space-y-2 text-xs font-medium text-ink-muted sm:col-span-2">
                <label htmlFor="profile-country">Pays de résidence</label>
                <CountrySelect id="profile-country" value={country} onChange={setCountry} />
                <CountryPaymentNotice />
              </div>
              {([
                ["city", "Ville", city, setCity],
                ["neighborhood", "Quartier", neighborhood, setNeighborhood],
              ] as const).map(([id, label, value, setValue]) => (
                <label key={id} htmlFor={`profile-${id}`} className="text-xs font-medium text-ink-muted">
                  {label}
                  <input
                    id={`profile-${id}`}
                    maxLength={80}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    className={inputCls}
                  />
                </label>
              ))}
              <button type="submit" disabled={savingProfile} className="btn btn-primary min-h-11 px-4 py-3 text-sm disabled:opacity-50 sm:col-span-2">
                {savingProfile && <LoaderCircle className="animate-spin" size={16} />}
                {savingProfile ? "Enregistrement…" : "Enregistrer mon profil"}
              </button>
            </form>

            <div className="mt-5 rounded-2xl border border-line bg-surface-2 p-4">
              <h3 className="mb-3 text-xs font-medium uppercase tracking-wider text-ink-soft">
                Avatar
              </h3>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-ink-muted">Emoji</span>
                  <div className="flex flex-wrap gap-1">
                    {["😀", "😎", "🤖", "👑", "🔥", "💎", "🎯", "🐎", "⚔️", "🛡️"].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          setAvatar(emoji);
                          setSelectedEmoji(emoji);
                        }}
                        className={`p-1.5 text-xs transition ${selectedEmoji === emoji ? "rounded-full bg-accent/15 ring-2 ring-accent" : "rounded-full hover:bg-surface-3"}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex w-full items-center gap-3">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleUploadAvatar}
                    disabled={uploadingAvatar}
                    aria-label="Image d’avatar"
                    className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-muted outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAvatar}
                    disabled={savingProfile || !avatar}
                    className="btn btn-primary min-h-11 shrink-0 px-4 py-2 text-sm disabled:opacity-50"
                  >
                    {savingProfile ? <LoaderCircle className="animate-spin" size={14} /> : "Enregistrer l’avatar"}
                  </button>
                </div>
              </div>
              {uploadingAvatar && (
                <p className="mt-2 text-xs text-ink-muted">Upload de l’image en cours…</p>
              )}
              {avatar && avatar.startsWith("/") && (
                <img src={avatar} alt="Avatar" className="mt-3 h-24 w-24 rounded-xl border border-line object-cover" />
              )}
            </div>

            <div className="mt-5">
              <label htmlFor="profile-draughts-variant" className="mb-2 block text-xs font-medium text-ink-muted">
                Variante de dames préférée pour jouer contre l’IA
              </label>
              <select
                id="profile-draughts-variant"
                value={profile.draughtsVariant}
                disabled={savingPreference}
                onChange={(event) => void handleDraughtsVariantChange(event.target.value as DraughtsVariant)}
                className="w-full rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink outline-none focus:border-accent disabled:opacity-60"
              >
                {DRAUGHTS_VARIANTS.map((variant) => (
                  <option key={variant.value} value={variant.value}>
                    {variant.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-ink-faint">
                {savingPreference ? "Enregistrement..." : "Cette préférence est sauvegardée sur votre profil."}
              </p>
            </div>
          </details>
        )}

        <div className="mt-10">
          <LiveMatches />
        </div>

        <div className="mt-8">
          <HomeRankings />
        </div>

        <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-line pt-5 text-xs text-ink-faint sm:flex-row">
          <span>THOT STRATÉGIE · Jeux de dames et d’échecs</span>
          <span className="flex gap-4">
            <Link href="/premium" className="hover:text-ink">Premium</Link>
            <button type="button" className="hover:text-ink" onClick={() => window.dispatchEvent(new Event("thot:install"))}>
              Installer l’application
            </button>
          </span>
        </footer>
      </div>
      <div className="mx-auto mt-8 w-full max-w-7xl">
        <AdSlot placement="home" />
      </div>
    </main>
  );
}
