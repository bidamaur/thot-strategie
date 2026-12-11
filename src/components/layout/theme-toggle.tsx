"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  THEME_EVENT,
  applyTheme,
  readThemePreference,
  resolveTheme,
  setThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/client/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun; hint: string }[] = [
  { value: "system", label: "Système", icon: Monitor, hint: "Suit votre appareil" },
  { value: "light", label: "Clair", icon: Sun, hint: "Fond clair, reposant le jour" },
  { value: "dark", label: "Sombre", icon: Moon, hint: "Bleu nuit, idéal le soir" },
];

/** État du thème partagé via le système : préférence persistée + thème système de l'appareil. */
function subscribeToTheme(onStoreChange: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMediaChange = () => {
    // En mode automatique, le changement système ré-applique immédiatement le thème résolu.
    if (readThemePreference() === "system") applyTheme("system");
    onStoreChange();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === "thot.theme") onStoreChange();
  };
  media.addEventListener("change", onMediaChange);
  window.addEventListener(THEME_EVENT, onStoreChange);
  window.addEventListener("storage", onStorage);
  return () => {
    media.removeEventListener("change", onMediaChange);
    window.removeEventListener(THEME_EVENT, onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function themeSnapshot(): string {
  const preference = readThemePreference();
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  return `${preference}|${resolveTheme(preference, systemDark)}`;
}

const SERVER_THEME_SNAPSHOT = "light|light";

function useThemePreference(): [ThemePreference, ResolvedTheme, (p: ThemePreference) => void] {
  const snapshot = useSyncExternalStore(
    subscribeToTheme,
    themeSnapshot,
    () => SERVER_THEME_SNAPSHOT,
  );
  const [preferenceRaw, resolvedRaw] = snapshot.split("|");
  const preference = (preferenceRaw === "dark" || preferenceRaw === "system"
    ? preferenceRaw
    : "light") as ThemePreference;
  const resolved = (resolvedRaw === "light" ? "light" : "dark") as ResolvedTheme;

  const choose = useCallback((next: ThemePreference) => {
    setThemePreference(next);
  }, []);

  return [preference, resolved, choose];
}

/**
 * Bouton d'apparence de la barre de navigation : menu Clair / Sombre / Système.
 * Le choix est persisté et appliqué immédiatement à toute l'application.
 */
export function ThemeToggle() {
  const [preference, resolved, choose] = useThemePreference();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const CurrentIcon = preference === "system" ? Monitor : resolved === "light" ? Sun : Moon;
  const activeLabel =
    preference === "system" ? "Thème système" : preference === "light" ? "Thème clair" : "Thème sombre";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${activeLabel} — changer d'apparence`}
        title={activeLabel}
        className="btn btn-ghost min-h-0 px-2.5 py-1.5"
      >
        <CurrentIcon size={15} aria-hidden />
        <span className="hidden xl:inline">{preference === "system" ? "Système" : resolved === "light" ? "Clair" : "Sombre"}</span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Choisir l'apparence"
          className="card absolute right-0 top-full z-50 mt-2 w-56 p-1.5 shadow-deep"
        >
          {OPTIONS.map(({ value, label, icon: Icon, hint }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  choose(value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                  active ? "bg-accent/10 text-ink" : "text-ink-soft hover:bg-surface-2 hover:text-ink"
                }`}
              >
                <Icon size={16} className={active ? "text-accent" : "text-ink-muted"} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block truncate text-xs text-ink-muted">{hint}</span>
                </span>
                {active && <Check size={15} className="shrink-0 text-accent" aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Contrôle segmenté Clair / Sombre / Système pour la page Paramètres.
 * Autonome : lit et écrit la préférence persistée.
 */
export function ThemePreferenceControl() {
  const [preference, , choose] = useThemePreference();
  return (
    <div role="radiogroup" aria-label="Apparence de l'application" className="inline-flex flex-wrap gap-1 rounded-2xl border border-line bg-surface-2 p-1">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => choose(value)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              active ? "bg-surface text-ink shadow-soft" : "text-ink-muted hover:text-ink"
            }`}
          >
            <Icon size={15} className={active ? "text-accent" : undefined} aria-hidden />
            {label}
            {active && <Check size={14} className="text-accent" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
