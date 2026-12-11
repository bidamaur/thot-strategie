/**
 * Thème d'affichage : préférence utilisateur (clair / sombre / système),
 * persistée localement et appliquée avant le premier rendu (script de boot)
 * pour éviter tout flash de mauvaise couleur.
 *
 * - `data-theme` sur <html> contient le thème RÉSOLU ("light" | "dark") :
 *   c'est lui que ciblent les variables CSS de `globals.css`.
 * - `data-theme-preference` contient le choix ("system" | "light" | "dark").
 */

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "thot.theme";
export const THEME_EVENT = "thot:theme-changed";

/** Thème clair par défaut du navigateur = fond clair cassé (thème du manifest PWA). */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  dark: "#101B2D",
  light: "#F6F1E7",
};

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  // Défaut des nouveaux appareils/utilisateurs : thème clair.
  return value === "dark" || value === "system" ? value : "light";
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return systemPrefersDark ? "dark" : "light";
}

export function readThemePreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "light";
  }
}

export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(
    preference,
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[resolved]);
  return resolved;
}

export function setThemePreference(preference: ThemePreference): ResolvedTheme {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Stockage indisponible (navigation privée…) : le thème reste appliqué en session.
  }
  const resolved = applyTheme(preference);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: preference }));
  return resolved;
}

/**
 * Exécuté dans le <head> avant le premier rendu : lit la préférence, résout
 * le thème système si nécessaire et pose les attributs sur <html>. Aucune
 * dépendance, jamais d'exception propagée.
 */
export const THEME_BOOT_SCRIPT = `try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var pref=(p==="dark"||p==="system")?p:"light";var sysDark=window.matchMedia("(prefers-color-scheme: dark)").matches;var r=pref==="system"?(sysDark?"dark":"light"):pref;var d=document.documentElement;d.dataset.theme=r;d.dataset.themePreference=pref;var m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement("meta");m.setAttribute("name","theme-color");document.head.appendChild(m);}m.setAttribute("content",r==="dark"?"${THEME_COLORS.dark}":"${THEME_COLORS.light}");}catch(e){document.documentElement.dataset.theme="light";}`;
