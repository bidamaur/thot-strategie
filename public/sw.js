/*
 * Service worker de Thot Stratégie.
 *
 * Stratégie volontairement prudente :
 *  - JAMAIS de cache pour l'API, le temps réel (socket.io), le portefeuille
 *    ou toute réponse liée à la session : ces données doivent toujours venir
 *    du serveur ;
 *  - cache « d'abord » uniquement pour les fichiers statiques versionnés
 *    (/_next/static/…, dont le nom change à chaque version) et les icônes ;
 *  - pour les pages de jeu contre l'IA : « réseau d'abord, puis cache » afin
 *    de permettre le mode hors connexion après une première visite en ligne.
 *  - hors connexion, une navigation affiche une page explicative : le jeu en
 *    ligne nécessite une connexion, rien n'est simulé.
 */

const VERSION = "thot-v1";
const STATIC_CACHE = `${VERSION}-static`;
const IA_CACHE = `${VERSION}-ia`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

// Pages de jeu contre l'IA pouvant être consultées hors connexion après
// une première visite en ligne. Le HTML initial ne contient pas de données
// utilisateur sensibles (la partie est initialisée côté client).
const IA_PAGES = ["/match/ia", "/match/ia/dames", "/match/ia/echecs"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)));
  // Pas de skipWaiting automatique : la nouvelle version attend que le joueur
  // accepte de recharger (jamais pendant une partie).
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"))
  );
}

function isIAPage(url) {
  return url.origin === self.location.origin && IA_PAGES.includes(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    // Pages de jeu IA : réseau d'abord, puis cache (mode hors connexion).
    if (isIAPage(url)) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response.ok && response.type === "basic") {
              const copy = response.clone();
              void caches.open(IA_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() =>
            caches.match(request).then((cached) => cached || caches.match(OFFLINE_URL)),
          ),
      );
      return;
    }
    // Autres pages : réseau uniquement ; page hors connexion si injoignable.
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok && response.type === "basic") {
              const copy = response.clone();
              void caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
  // Tout le reste (API, socket.io, /media, pages) : comportement normal du navigateur.
});
