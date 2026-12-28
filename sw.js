/* Service worker (US-28) : site installable et consultable hors ligne.
   - Pages, CSS, JS et icônes : mis en cache à l'installation. Les pages sont servies
     réseau d'abord (pour voir tout de suite un déploiement), le cache en secours.
   - data/*.json : réseau d'abord, le cache en secours, avec l'en-tête X-Bd-Hors-Ligne
     (date des données) pour que le site affiche « Hors ligne ou réseau lent : données du … ».
   - Le secours sert si le réseau échoue, répond 5xx ou dépasse DELAI_RESEAU (BUG-04).
   - Couvertures et polices : gardées au fil des visites, dans deux caches séparés. Une image
     n'est servie depuis le cache d'abord que si son code de réponse a pu être lu (CORS).
   VERSION doit valoir le N de ?v=N des pages : scripts/verifier_donnees.py le contrôle. */
'use strict';

const VERSION = 26;
const CACHE_SITE = 'bd-site-v' + VERSION;
const CACHE_DONNEES = 'bd-donnees';
const CACHE_IMAGES = 'bd-images-v2'; // v2 (BUG-04) : l'ancien cache pouvait contenir des images refusées
const CACHE_POLICES = 'bd-polices';
const CACHES = [CACHE_SITE, CACHE_DONNEES, CACHE_IMAGES, CACHE_POLICES];
const DELAI_RESEAU = 3000; // ms avant de servir la copie locale
const MAX_IMAGES = 400; // couvertures des séries et des tomes (US-33)

const PAGES = ['index.html', 'serie.html', 'stats.html', 'bilan.html', 'reco.html', 'auteur.html'];
const FICHIERS = ['./', ...PAGES, 'css/style.css?v=' + VERSION, 'js/app.js?v=' + VERSION, 'manifest.webmanifest',
  'img/icone.svg', 'img/icone-192.png', 'img/icone-512.png', 'img/apple-touch-icon.png'];
const DONNEES = ['data/series.json', 'data/albums.json', 'data/reco.json', 'data/couvertures.json', 'data/couvertures_tomes.json',
  'data/teintes.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const site = await caches.open(CACHE_SITE);
    // « reload » : sans passer par le cache HTTP, qui peut garder l'ancienne page 10 minutes.
    await site.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })));
    // Données : au mieux, pour qu'une première visite suffise à tout consulter hors ligne.
    const donnees = await caches.open(CACHE_DONNEES);
    await Promise.all(DONNEES.map(d => fetch(d, { cache: 'no-cache' }).then(r => r.ok && donnees.put(d, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms.filter(n => n.startsWith('bd-') && !CACHES.includes(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

/** Écriture en cache au mieux : un stockage plein ne doit pas faire perdre la réponse (BUG-04). */
async function garder(cache, cle, reponse) {
  try { await cache.put(cle, reponse); return true; } catch (erreur) { return false; }
}

/** Réseau d'abord ; s'il échoue, répond 5xx ou tarde, la copie en cache (marquée pour les données).
    Une réponse arrivée après le délai met quand même le cache à jour pour la visite suivante. */
async function reseauDabord(e, nomCache, cle, marquer) {
  const cache = await caches.open(nomCache);
  const reseau = fetch(e.request).then(async reponse => {
    if (reponse.ok) await garder(cache, cle, reponse.clone());
    return reponse;
  });
  e.waitUntil(reseau.catch(() => {}));
  const copie = await cache.match(cle, { ignoreSearch: !marquer });
  if (!copie) return reseau;
  const delai = new Promise(ok => setTimeout(ok, DELAI_RESEAU, null));
  const reponse = await Promise.race([reseau.catch(() => null), delai]);
  if (reponse && reponse.status < 500) return reponse;
  if (!marquer) return copie;
  const entetes = new Headers(copie.headers);
  entetes.set('X-Bd-Hors-Ligne', copie.headers.get('date') || 'inconnue');
  return new Response(await copie.blob(), { status: copie.status, statusText: copie.statusText, headers: entetes });
}

/** Images et polices d'autres sites. Demandées en CORS pour lire le code de réponse : seule une
    réponse réussie est gardée, puis servie sans repasser par le réseau. Un site sans CORS donne une
    réponse « opaque » (code invisible) : elle ne sert que de secours hors ligne et l'image est
    redemandée à chaque visite, pour ne pas garder un refus (BUG-04). */
async function cacheDabord(requete, nomCache, max) {
  const cache = await caches.open(nomCache);
  const copie = await cache.match(requete);
  if (copie && copie.type !== 'opaque') return copie;
  let reponse;
  try {
    reponse = await fetch(requete.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (sansCors) {
    try {
      reponse = await fetch(requete);
    } catch (erreur) {
      if (copie) return copie;
      throw erreur;
    }
  }
  if ((reponse.ok || reponse.type === 'opaque') && await garder(cache, requete, reponse.clone()) && max) {
    const cles = await cache.keys();
    if (cles.length > max) await cache.delete(cles[0]);
  }
  return reponse;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const memeOrigine = url.origin === self.location.origin;
  const chemin = memeOrigine ? url.pathname.slice(new URL(self.registration.scope).pathname.length) : '';

  if (memeOrigine && chemin.startsWith('data/') && chemin.endsWith('.json')) {
    e.respondWith(reseauDabord(e, CACHE_DONNEES, chemin, true));
  } else if (memeOrigine && (req.mode === 'navigate' || chemin.endsWith('.html') || chemin === '')) {
    // Pages : la page sans ses paramètres (serie.html?id=…) sert pour toutes les séries.
    e.respondWith(reseauDabord(e, CACHE_SITE, chemin || 'index.html', false)
      .catch(() => caches.match('index.html', { ignoreSearch: true })));
  } else if (memeOrigine) {
    e.respondWith(caches.match(req).then(c => c || fetch(req)));
  } else if (req.destination === 'image') {
    e.respondWith(cacheDabord(req, CACHE_IMAGES, MAX_IMAGES).catch(() => Response.error()));
  } else if (req.destination === 'font' || url.hostname === 'fonts.googleapis.com') {
    e.respondWith(cacheDabord(req, CACHE_POLICES).catch(() => Response.error()));
  }
});
