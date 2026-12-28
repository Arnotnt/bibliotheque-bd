/* Bibliothèque BD d'Arnaud — logique commune aux pages (JavaScript vanilla, sans build). */
'use strict';

/* ---------- Utilitaires ---------- */

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Minuscules, sans accents : sert au tri et à la recherche. */
function normaliser(texte) {
  return String(texte || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Échappe une chaîne avant de l'insérer dans du HTML. */
function esc(texte) {
  return String(texte == null ? '' : texte).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function pluriel(n, singulier, plurielForme) {
  return n > 1 ? (plurielForme || singulier + 's') : singulier;
}

/** Pourcentage entier affiché : 100 seulement si tout y est, 0 seulement s'il n'y a rien. */
function pctEntier(n, total) {
  if (!total || !n) return 0;
  return n === total ? 100 : Math.min(99, Math.max(1, Math.round(n / total * 100)));
}

function pct(n, total) {
  return total ? (n / total * 100).toFixed(2) + '%' : '0%';
}

/* ---------- Thème clair / sombre ---------- */

const CLE_THEME = 'bd-theme';

function themeInitial() {
  try {
    const choix = localStorage.getItem(CLE_THEME);
    if (choix === 'light' || choix === 'dark') return choix;
  } catch (e) { /* stockage indisponible : on suit le système */ }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function appliquerTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const bouton = document.querySelector('.theme-toggle');
  if (bouton) bouton.setAttribute('aria-label', theme === 'dark' ? 'Éteindre la lampe (mode clair)' : 'Allumer la lampe (mode sombre)');
}

function initTheme() {
  appliquerTheme(themeInitial());
  const bouton = document.querySelector('.theme-toggle');
  if (!bouton) return;
  bouton.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    appliquerTheme(theme);
    try { localStorage.setItem(CLE_THEME, theme); } catch (e) { /* tant pis */ }
  });
}

/* ---------- Données ---------- */

/* Hors ligne (US-28) : le service worker sert la dernière copie des données avec l'en-tête
   X-Bd-Hors-Ligne (date de cette copie) ; on le signale en haut de la page. */
let donneesHorsLigne = null;

async function chargerJSON(chemin) {
  const reponse = await fetch(chemin, { cache: 'no-cache' });
  if (!reponse.ok) throw new Error(chemin + ' : HTTP ' + reponse.status);
  const horsLigne = reponse.headers.get('X-Bd-Hors-Ligne');
  if (horsLigne) donneesHorsLigne = horsLigne;
  return reponse.json();
}

function afficherHorsLigne(contenu) {
  if (!donneesHorsLigne || document.getElementById('hors-ligne')) return;
  const date = new Date(donneesHorsLigne);
  const texte = isNaN(date) ? 'Hors ligne ou réseau lent : dernières données enregistrées'
    : 'Hors ligne ou réseau lent : données du ' + date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  contenu.insertAdjacentHTML('afterbegin', '<p class="hors-ligne" id="hors-ligne" role="status">' + esc(texte) + '</p>');
}

function enregistrerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Mode hors ligne indisponible :', e));
}

async function chargerDonnees() {
  const [series, albums, couvertures, couverturesTomes, teintes] = await Promise.all([
    chargerJSON('data/series.json'),
    chargerJSON('data/albums.json'),
    chargerJSON('data/couvertures.json').catch(() => ({})), // facultatif : sans lui, visuels par défaut
    chargerJSON('data/couvertures_tomes.json').catch(() => ({})), // US-33, facultatif : sans lui, numéros des tomes
    chargerJSON('data/teintes.json').catch(() => ({})) // US-36, facultatif : sans lui, couleurs de repli
  ]);
  return { series, albums, couvertures, couverturesTomes, teintes };
}

/**
 * Statut de chaque tome de 1 à N (N = tomes_parus, ou plus grand tome connu s'il est supérieur).
 * possede+lu → 'lu' ; possede non lu → 'alire' ; lu non possédé → 'lnp' ; sinon → 'manquant'.
 */
function tomesDeLaSerie(serie, albumsDeLaSerie) {
  const parTome = new Map(albumsDeLaSerie.map(a => [a.tome, a]));
  const maxConnu = albumsDeLaSerie.reduce((m, a) => Math.max(m, a.tome), 0);
  const parus = Math.max(serie.tomes_parus || 0, maxConnu);
  const tomes = [];
  for (let n = 1; n <= parus; n++) {
    const album = parTome.get(n) || null;
    let statut = 'manquant';
    if (album && album.possede) statut = album.lu ? 'lu' : 'alire';
    else if (album && album.lu) statut = 'lnp';
    tomes.push({ tome: n, album, statut });
  }
  return tomes;
}

/** Série enrichie des compteurs calculés à partir des albums. */
function enrichir(serie, albumsDeLaSerie) {
  const tomes = tomesDeLaSerie(serie, albumsDeLaSerie);
  const compte = s => tomes.filter(t => t.statut === s).length;
  const lu = compte('lu');
  const alire = compte('alire');
  const lnp = compte('lnp');
  const manquants = compte('manquant');
  const possedes = lu + alire;
  return Object.assign({}, serie, {
    tomes,
    parus: tomes.length,
    possedes,
    lu,
    alire,
    lnp,
    lus: lu + lnp,
    manquants,
    incomplete: possedes > 0 && possedes < tomes.length,
    // Date d'ajout la plus récente d'un album de la série (tri « ajout récent », US-16).
    dateAjout: albumsDeLaSerie.reduce((m, a) => (a.date_ajout && a.date_ajout > m ? a.date_ajout : m), ''),
    texteRecherche: normaliser(serie.titre + ' ' + (serie.auteurs || []).join(' '))
  });
}

function enrichirTout({ series, albums, couvertures = {}, couverturesTomes = {}, teintes = {} }) {
  const parSerie = new Map();
  for (const a of albums) {
    if (!parSerie.has(a.serie_id)) parSerie.set(a.serie_id, []);
    parSerie.get(a.serie_id).push(a);
  }
  return series
    .map(s => {
      const e = Object.assign(enrichir(s, parSerie.get(s.id) || []), {
        couverture: couvertures[s.id] || null,
        teinte: teintes && /^#[0-9A-F]{6}$/i.test(teintes[s.id]) ? teintes[s.id] : null
      });
      // US-33 : couverture de chaque tome ({ serie_id: { "tome": url } }), null si inconnue.
      const parTome = (couverturesTomes && couverturesTomes[s.id]) || {};
      e.tomes.forEach(t => { t.couverture = typeof parTome[t.tome] === 'string' ? parTome[t.tome] : null; });
      return e;
    })
    .sort((a, b) => collator.compare(normaliser(a.titre), normaliser(b.titre)));
}

/* ---------- Affichage commun ---------- */

/* Couvertures (US-12, US-15) : data/couvertures.json (généré par scripts/couvertures.py) donne l'URL
   de l'image de chaque série : Open Library (EAN vérifié) ou surcharge manuelle. Aucune image n'est
   stockée dans le repo. Série absente : le visuel par défaut (initiales) reste affiché. */
function imageCouvertureHTML(s, grande = false) {
  if (!s.couverture) return '';
  return '<img class="cover-img" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"' +
    ' src="' + esc(grande ? s.couverture.replace(/^(https:\/\/covers\.openlibrary\.org\/.*)-M\.jpg$/, '$1-L.jpg') : s.couverture) + '">';
}

// Filet de sécurité si le service ne répond pas : on retire l'image, les initiales réapparaissent.
// (Les événements error ne remontent pas : écoute en phase de capture.)
document.addEventListener('error', e => {
  if (e.target.classList && e.target.classList.contains('cover-img')) e.target.remove();
}, true);

const MOTS_IGNORES = new Set(['le', 'la', 'les', 'l', 'de', 'des', 'du', 'd', 'et', 'un', 'une', 'en', 'a', 'au', 'aux', 'ou']);

/** Initiales pour la couverture par défaut : « Blake et Mortimer » → BM, « XIII » → XIII. */
function initiales(titre) {
  const mots = String(titre || '').split(/[\s'’\-–:,.()…]+/).filter(Boolean);
  if (mots.length && /^(\d+|[IVXLC]{2,})$/.test(mots[0])) return mots[0].slice(0, 4);
  const utiles = mots.filter(m => !MOTS_IGNORES.has(normaliser(m)));
  return (utiles.length ? utiles : mots).slice(0, 2).map(m => m[0].toUpperCase()).join('');
}

function auteursCourts(auteurs) {
  const liste = auteurs || [];
  return liste.length > 3 ? liste.slice(0, 3).join(', ') + ' et al.' : liste.join(', ');
}

function libelleBarre(s) {
  const parties = [s.possedes + ' possédés sur ' + s.parus + ' parus', s.lus + ' ' + pluriel(s.lus, 'lu')];
  if (s.alire) parties.push(s.alire + ' à lire');
  if (s.lnp) parties.push(s.lnp + ' ' + pluriel(s.lnp, 'lu non possédé', 'lus non possédés'));
  if (s.manquants) parties.push(s.manquants + ' ' + pluriel(s.manquants, 'manquant'));
  return parties.join(', ');
}

function barreHTML(s) {
  return '<div class="bar" role="img" aria-label="' + esc(libelleBarre(s)) + '">' +
    '<span class="seg-read" style="width:' + pct(s.lu, s.parus) + '"></span>' +
    '<span class="seg-toread" style="width:' + pct(s.alire, s.parus) + '"></span>' +
    '<span class="seg-lnp" style="width:' + pct(s.lnp, s.parus) + '"></span>' +
    '<span class="seg-miss" style="width:' + pct(s.manquants, s.parus) + '"></span>' +
    '</div>';
}

function noteBadgeHTML(note) {
  if (note == null) return '';
  return '<span class="note-badge"><span class="sr-only">Note </span>' + note + '<span class="sr-only"> sur 10</span></span>';
}

/* ---------- Badges « regard » et « coup de cœur » ---------- */

const SVG_BADGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const REGARDS = {
  'classique': { libelle: 'Classique', icone: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5"/>' },
  'jeunesse': { libelle: 'Jeunesse', icone: '<ellipse cx="12" cy="9" rx="5.5" ry="6.5"/><path d="M12 15.5l-1 1.5h2zM12 17c-1 2 1 3 0 5"/>' },
  'hors goût': { libelle: 'Hors goût', icone: '<path d="M12 3v18M12 6h7l2 2.5-2 2.5h-7M12 13H5l-2 2.5L5 18h7"/>' },
  'non suivi': { libelle: 'Non suivi', icone: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>' }
};
const ICONE_COEUR = '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>';

/** Badge « Coup de cœur » (US-26) : donné au cas par cas par Arnaud, indépendant de la note. */
function coeurBadgeHTML(s) {
  return s.coup_de_coeur
    ? '<span class="badge-regard badge-coeur" title="Coup de cœur" aria-label="Coup de cœur">' + SVG_BADGE + ICONE_COEUR + '</svg>Coup de cœur</span>'
    : '';
}

/** Badge du champ `regard` (DATA-03), ou '' si la série reflète les goûts actuels. */
function regardBadgeHTML(s) {
  const r = REGARDS[s.regard];
  if (!r) return '';
  const aide = r.libelle + ' : ne compte pas dans les recommandations';
  return '<span class="badge-regard" title="' + aide + '" aria-label="' + aide + '">' +
    SVG_BADGE + r.icone + '</svg>' + r.libelle + '</span>';
}

/* ---------- Série sur l'accueil : carte ou groupe de l'étagère (US-36) ---------- */

/** Couleur des tranches (data/teintes.json, relevée sur la couverture) ; sinon une couleur stable tirée de l'id. */
const TEINTES_REPLI = ['#365B7E', '#8A3B2E', '#2F6B57', '#7A5518', '#5B4A78', '#3D4756'];
const couleurTeinte = s => s.teinte || TEINTES_REPLI[[...s.id].reduce((n, c) => n + c.charCodeAt(0), 0) % TEINTES_REPLI.length];
function teinteStyle(s) {
  const teinte = couleurTeinte(s);
  // Texte blanc ou encre selon la luminance (WCAG) : contraste d'au moins 4,5:1.
  const [r, v, b] = [1, 3, 5].map(i => parseInt(teinte.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const clair = 0.2126 * r + 0.7152 * v + 0.0722 * b > 0.2;
  return '--teinte:' + teinte + ';--sur-teinte:' + (clair ? '#17223B' : '#FFFFFF');
}

/** Vrai si les tomes manquants comptent : une série de mes goûts, que je possède et que j'achète encore. */
const aCompleter = s => s.manquants > 0 && s.possedes > 0 && !s.regard && !s.achat_arrete;

/** État d'une série en quelques mots : seul ce qui demande une action est en couleur. */
function etatSerieHTML(s) {
  const actions = [];
  if (s.alire) actions.push('<span class="e-alire">' + s.alire + ' à lire</span>');
  if (aCompleter(s)) actions.push('<span class="e-manquant">' + s.manquants + ' ' + pluriel(s.manquants, 'tome à acheter', 'tomes à acheter') + '</span>');
  if (actions.length) return actions.join(' ');
  const tomes = n => n + ' ' + pluriel(n, 'tome');
  if (!s.possedes) return s.lus === s.parus ? tomes(s.parus) + ' ' + pluriel(s.parus, 'lu', 'lus') + ' ailleurs' : tomes(s.lus) + ' sur ' + s.parus + ', lu' + (s.lus > 1 ? 's' : '') + ' ailleurs';
  return s.possedes < s.parus ? tomes(s.possedes) + ' sur ' + s.parus : tomes(s.parus) + ', ' + pluriel(s.parus, 'lu', 'tous lus');
}

/* Carte d'une série ; titre en h2 sous le titre de page, h3 dans une section titrée en h2 (US-34).
   `grand` : grande case du mur de couvertures, avec l'image en grande taille. */
function carteHTML(s, { niveau = 'h2', grand = false } = {}) {
  const etat = s.alire || aCompleter(s) ? barreHTML(s) : '';
  return '<li' + (grand ? ' class="grand"' : '') + '><a class="card" href="' + lienSerie(s) + '" title="' + esc(s.titre) + '">' +
    '<div class="cover" style="' + teinteStyle(s) + '"><span class="cover-initials" aria-hidden="true">' + esc(initiales(s.titre)) + '</span>' +
    imageCouvertureHTML(s, grand) + '</div>' + noteBadgeHTML(s.note) +
    '<div class="card-body">' +
    '<' + niveau + '>' + esc(s.titre) + '</' + niveau + '>' +
    '<p class="card-authors">' + esc(auteursCourts(s.auteurs)) + '</p>' +
    (s.coup_de_coeur ? '<div class="card-badges">' + coeurBadgeHTML(s) + '</div>' : '') +
    '<div class="card-stats">' + etat + '<span>' + etatSerieHTML(s) + '</span></div></div></a></li>';
}

/** Étagère : le premier tome de face, puis la tranche des autres. Un manquant n'a sa place vide que si je compte l'acheter. */
function rayonHTML(s, { tomes, legende } = {}) {
  const poses = tomes || s.tomes.filter(t => t.statut !== 'manquant' || aCompleter(s));
  const [premier, ...autres] = poses.length ? poses : s.tomes;
  return '<li><a class="rayon" href="' + lienSerie(s) + '" title="' + esc(s.titre) + '" style="' + teinteStyle(s) + ';--n:' + autres.length + '">' +
    '<div class="livres" aria-hidden="true"><span class="face st-' + (premier ? premier.statut : 'lu') + '"><span class="cover-initials">' + esc(initiales(s.titre)) + '</span>' + imageCouvertureHTML(s) + '</span>' +
    autres.map(t => '<span class="tranche st-' + t.statut + '">' + t.tome + '</span>').join('') + '</div>' +
    '<div class="etiquette"><h3>' + esc(s.titre) + '</h3>' +
    (legende ? '<span class="r-sur10">' + legende + '</span>' : '<span class="sr-only">' + esc(libelleBarre(s)) + '. </span>') +
    '<span class="r-sur10">' + (s.note == null ? 'Pas encore noté' : s.note + ' sur\u00a010') + '</span>' + coeurBadgeHTML(s) + '</div></a></li>';
}

/** Rayon du haut : les séries notées 10, de face. */
function vedetteHTML(s) {
  return '<li><a href="' + lienSerie(s) + '" title="' + esc(s.titre) + '" style="' + teinteStyle(s) + '"><span class="sr-only">' + esc(s.titre) + '</span>' +
    '<span class="face"><span class="cover-initials" aria-hidden="true">' + esc(initiales(s.titre)) + '</span>' + imageCouvertureHTML(s, true) + '</span></a></li>';
}

/* Erreurs (BUG-02) : on distingue des données illisibles (fichier absent, JSON invalide)
   d'une erreur d'affichage (donnée inattendue). */
const MESSAGES_ERREUR = {
  donnees: { titre: 'Données illisibles', texte: 'Les fichiers de données n’ont pas pu être lus. Réessayez dans un instant.' },
  affichage: { titre: 'Erreur d’affichage', texte: 'Les données sont chargées, mais une valeur inattendue empêche d’afficher cette page.' }
};

function afficherErreur(conteneur, erreur, cause = 'donnees') {
  console.error(erreur);
  const m = MESSAGES_ERREUR[cause] || MESSAGES_ERREUR.donnees;
  conteneur.innerHTML = '<div class="message" role="alert"><h2>' + m.titre + '</h2><p>' + m.texte + '</p></div>';
}

/** Rend un encart ; s'il échoue sur une donnée inattendue, un message le remplace sans faire tomber la page. */
function encart(titre, rendu) {
  try {
    return rendu();
  } catch (erreur) {
    console.error('Encart « ' + titre + ' » :', erreur);
    return '<section class="panel encart-erreur" role="alert"><h2>' + esc(titre) + '</h2>' +
      '<p>Cet encart n’a pas pu s’afficher : une donnée est inattendue.</p></section>';
  }
}

/* ---------- Page : collection (index.html) ---------- */

const FILTRES = {
  tout: () => true,
  possedees: s => s.possedes > 0,
  lues: s => s.lus > 0 && s.alire === 0,
  alire: s => s.alire > 0,
  incompletes: s => s.incomplete,
  'coups-de-coeur': s => s.coup_de_coeur === true
};

/* Vue de l'accueil (US-20, US-36). Sans choix enregistré sur l'appareil : étagère sur écran large, cartes sur téléphone. */
const VUES = ['etagere', 'cartes', 'couvertures'];
const CLE_VUE = 'bd-vue-accueil'; // nouvelle clé : l'ancien choix ne connaissait pas l'étagère
const ECRAN_LARGE = window.matchMedia('(min-width: 700px)');
const vueParDefaut = () => ECRAN_LARGE.matches ? 'etagere' : 'cartes';

function vueMemorisee() {
  try {
    const v = localStorage.getItem(CLE_VUE);
    if (VUES.includes(v)) return v;
  } catch (e) { /* stockage indisponible */ }
  return null;
}

/* Regard (US-16) : valeur dans l'URL → test sur le champ `regard` (DATA-03). */
const FILTRES_REGARD = {
  toutes: () => true,
  gouts: s => !s.regard,
  classique: s => s.regard === 'classique',
  jeunesse: s => s.regard === 'jeunesse',
  'hors-gout': s => s.regard === 'hors goût',
  'non-suivi': s => s.regard === 'non suivi'
};

/* Tris (US-16) : à valeur égale, on départage toujours par titre. */
const parTitre = (a, b) => collator.compare(normaliser(a.titre), normaliser(b.titre));
const TRIS = {
  titre: { libelle: 'ordre alphabétique', comparer: parTitre },
  note: { libelle: 'par note', comparer: (a, b) => (b.note == null ? -1 : b.note) - (a.note == null ? -1 : a.note) || parTitre(a, b) },
  tomes: { libelle: 'par nombre de tomes', comparer: (a, b) => b.parus - a.parus || parTitre(a, b) },
  manquants: { libelle: 'par tomes manquants', comparer: (a, b) => b.manquants - a.manquants || parTitre(a, b) },
  ajout: { libelle: 'par ajout récent', comparer: (a, b) => b.dateAjout.localeCompare(a.dateAjout) || parTitre(a, b) }
};

/**
 * Séries retenues par les réglages de l'accueil, dans l'ordre demandé.
 * Recherche : titre + auteurs, sans accents ni casse.
 */
/** Vrai si `cle` est une entrée propre de `table` : « constructor » ou « toString » venus de
    l'URL ne sont pas des réglages (BUG-03). */
function estCle(table, cle) {
  return typeof cle === 'string' && Object.prototype.hasOwnProperty.call(table, cle);
}

function filtrerSeries(series, { filtre = 'tout', recherche = '', regard = 'toutes', suivies = false, tri = 'titre', genre = '' } = {}) {
  const garder = estCle(FILTRES, filtre) ? FILTRES[filtre] : FILTRES.tout;
  const garderRegard = estCle(FILTRES_REGARD, regard) ? FILTRES_REGARD[regard] : FILTRES_REGARD.toutes;
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  return series
    .filter(s => garder(s) && garderRegard(s) && (!suivies || s.suivie === true) &&
      (!genre || (s.genres || []).includes(genre)) &&
      mots.every(m => s.texteRecherche.includes(m)))
    .sort((estCle(TRIS, tri) ? TRIS[tri] : TRIS.titre).comparer);
}

/* « On lit quoi ce soir ? » (US-36) : un album de ma bibliothèque tiré au sort parmi les séries affichées. */
function installerTirage(seriesVisibles) {
  const bouton = document.getElementById('hasard');
  const boite = document.getElementById('tirage');
  if (!bouton || !boite || !boite.showModal) return;
  bouton.hidden = false;
  let dernier = null;
  function tirer() {
    const possedees = seriesVisibles().filter(s => s.possedes > 0);
    const aimees = possedees.filter(s => s.note >= 7); // on ne propose une série moins aimée que faute de mieux
    const choix = aimees.length ? aimees : possedees;
    const autres = choix.filter(s => s.id !== dernier);
    const s = (autres.length ? autres : choix)[Math.floor(Math.random() * (autres.length || choix.length))];
    if (!s) {
      boite.innerHTML = '<h2 id="tirage-titre">Aucun album à tirer</h2><p>Élargissez les filtres pour que le sort ait le choix.</p><div class="tirage-actions"><button type="button" class="toggle" data-fermer>Fermer</button></div>';
      return;
    }
    dernier = s.id;
    const possedes = s.tomes.filter(t => t.statut === 'lu' || t.statut === 'alire');
    const t = possedes.find(x => x.statut === 'alire') || possedes[0];
    const titre = t.album && t.album.titre;
    boite.innerHTML = '<div class="tirage-livre face" style="' + teinteStyle(s) + '"><span class="cover-initials" aria-hidden="true">' + esc(initiales(s.titre)) + '</span>' + imageCouvertureHTML(s, true) + '</div>' +
      '<div class="tirage-texte"><h2 id="tirage-titre">' + esc(s.titre) + '</h2>' +
      '<p class="r-sur10">' + esc(auteursCourts(s.auteurs)) + (s.note != null ? '. ' + s.note + '\u00a0sur\u00a010' : '') + '</p>' +
      '<p>' + (s.parus > 1 ? 'Commencez par le tome ' + t.tome + (titre ? ', ' + esc(titre) : '') : 'Un album, une histoire complète') + '.</p>' +
      (s.avis ? '<p class="tirage-avis">' + esc(s.avis) + '</p>' : '') +
      '<div class="tirage-actions"><a class="btn-hasard" href="' + lienSerie(s) + '">Voir la série</a>' +
      '<button type="button" class="toggle" data-encore>Un autre</button><button type="button" class="toggle" data-fermer>Fermer</button></div></div>';
  }
  bouton.addEventListener('click', () => { tirer(); boite.showModal(); });
  boite.addEventListener('click', e => {
    if (e.target === boite || e.target.closest('[data-fermer]')) boite.close();
    else if (e.target.closest('[data-encore]')) { tirer(); (boite.querySelector('[data-encore]') || boite.querySelector('[data-fermer]')).focus(); }
  });
}

function pageCollection(series) {
  let visibles = [];
  const liste = document.getElementById('liste-series');
  const compteur = document.getElementById('compteur');
  const champ = document.getElementById('recherche');
  const puces = [...document.querySelectorAll('.chips [data-filtre]')];
  const choixRegard = document.getElementById('f-regard');
  const boutonSuivies = document.getElementById('f-suivies');
  const choixTri = document.getElementById('f-tri');
  const reinit = document.getElementById('reinitialiser');
  const choixGenre = document.getElementById('f-genre');
  const boutonsVue = [...document.querySelectorAll('[data-vue]')];
  const vide = document.getElementById('aucun-resultat');
  const videTexte = document.getElementById('aucun-resultat-texte');

  // État initial lu dans l'URL (?q=…&filtre=…&regard=…&suivies=1&tri=…) pour pouvoir partager une vue.
  const params = new URLSearchParams(location.search);
  let filtre = estCle(FILTRES, params.get('filtre')) ? params.get('filtre') : 'tout';
  let suivies = params.get('suivies') === '1';
  champ.value = params.get('q') || '';
  choixRegard.value = estCle(FILTRES_REGARD, params.get('regard')) ? params.get('regard') : 'toutes';
  choixTri.value = estCle(TRIS, params.get('tri')) ? params.get('tri') : 'titre';

  // Genres (US-17, US-23) : liste déroulante des seuls genres présents, avec leur nombre de séries.
  const nbParGenre = new Map();
  series.forEach(s => (s.genres || []).forEach(g => nbParGenre.set(g, (nbParGenre.get(g) || 0) + 1)));
  const genresPresents = [...nbParGenre.keys()].sort((a, b) => nbParGenre.get(b) - nbParGenre.get(a) || collator.compare(a, b));
  let genre = nbParGenre.has(params.get('genre')) ? params.get('genre') : '';
  choixGenre.insertAdjacentHTML('beforeend', genresPresents.map(g =>
    '<option value="' + esc(g) + '">' + esc(g.charAt(0).toUpperCase() + g.slice(1)) + ' (' + nbParGenre.get(g) + ')</option>').join(''));

  // Vue : l'URL prime, sinon le dernier choix sur cet appareil, sinon celle qui convient à l'écran.
  let vueChoisie = VUES.includes(params.get('vue')) ? params.get('vue') : null;
  let vue = vueChoisie || vueMemorisee() || vueParDefaut();
  const vedettes = document.getElementById('vedettes');
  const teteRayons = document.getElementById('tete-rayons');
  const tiroir = document.getElementById('tiroir');
  const boutonTiroir = document.getElementById('ouvrir-reglages');
  document.getElementById('liste-vedettes').innerHTML = series.filter(s => s.note === 10).map(vedetteHTML).join('');

  const reglagesParDefaut = () =>
    !champ.value.trim() && filtre === 'tout' && choixRegard.value === 'toutes' && !suivies && choixTri.value === 'titre' && !genre;

  function majURL() {
    const p = new URLSearchParams();
    if (champ.value.trim()) p.set('q', champ.value.trim());
    if (filtre !== 'tout') p.set('filtre', filtre);
    if (choixRegard.value !== 'toutes') p.set('regard', choixRegard.value);
    if (suivies) p.set('suivies', '1');
    if (choixTri.value !== 'titre') p.set('tri', choixTri.value);
    if (genre) p.set('genre', genre);
    if (vueChoisie) p.set('vue', vueChoisie);
    const qs = p.toString();
    history.replaceState(null, '', qs ? '?' + qs : location.pathname);
  }

  function afficher() {
    const q = champ.value.trim();
    const resultats = visibles = filtrerSeries(series, { filtre, recherche: q, regard: choixRegard.value, suivies, tri: choixTri.value, genre });
    puces.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filtre === filtre)));
    choixGenre.value = genre;
    boutonsVue.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vue === vue)));
    liste.classList.toggle('mur', vue === 'couvertures');
    liste.classList.toggle('rayons', vue === 'etagere');
    // Le rayon des 10 n'a de sens que devant toute la collection.
    vedettes.hidden = teteRayons.hidden = vue !== 'etagere' || !reglagesParDefaut();
    boutonSuivies.setAttribute('aria-pressed', String(suivies));
    reinit.hidden = reglagesParDefaut();
    const actifs = [choixRegard.value !== 'toutes', genre, choixTri.value !== 'titre', suivies].filter(Boolean).length;
    document.getElementById('nb-reglages').innerHTML = actifs ? ' (' + actifs + '<span class="sr-only"> ' + pluriel(actifs, 'réglage actif', 'réglages actifs') + '</span>)' : '';
    compteur.textContent = resultats.length + ' ' + pluriel(resultats.length, 'série') + ', ' + resultats.reduce((n, s) => n + s.possedes, 0) + ' albums, ' + (estCle(TRIS, choixTri.value) ? TRIS[choixTri.value] : TRIS.titre).libelle;
    liste.innerHTML = resultats.map(vue === 'etagere' ? s => rayonHTML(s) : s => carteHTML(s, { grand: vue === 'couvertures' && s.note === 10 })).join('');
    liste.hidden = resultats.length === 0;
    vide.hidden = resultats.length > 0;
    if (!resultats.length) {
      const autresReglages = filtre !== 'tout' || choixRegard.value !== 'toutes' || suivies || genre;
      videTexte.textContent = q
        ? 'Aucun titre ni auteur ne correspond à « ' + q + ' »' + (autresReglages ? ' avec ces filtres.' : '.')
        : 'Aucune série ne correspond à ces filtres.';
    }
    majURL();
  }

  function toutEffacer() {
    champ.value = '';
    filtre = 'tout';
    suivies = false;
    choixRegard.value = 'toutes';
    choixTri.value = 'titre';
    genre = '';
    afficher();
  }

  champ.addEventListener('input', afficher);
  puces.forEach(b => b.addEventListener('click', () => { filtre = b.dataset.filtre; afficher(); }));
  choixRegard.addEventListener('change', afficher);
  choixTri.addEventListener('change', afficher);
  boutonSuivies.addEventListener('click', () => { suivies = !suivies; afficher(); });
  choixGenre.addEventListener('change', () => { genre = choixGenre.value; afficher(); });
  boutonsVue.forEach(b => b.addEventListener('click', () => {
    vue = vueChoisie = b.dataset.vue;
    try { localStorage.setItem(CLE_VUE, vue); } catch (e) { /* stockage indisponible : l'URL suffit */ }
    afficher();
  }));
  ECRAN_LARGE.addEventListener('change', () => {
    if (vueChoisie || vueMemorisee()) return;
    vue = vueParDefaut();
    afficher();
  });
  boutonTiroir.addEventListener('click', () => {
    tiroir.hidden = !tiroir.hidden;
    boutonTiroir.setAttribute('aria-expanded', String(!tiroir.hidden));
  });
  reinit.addEventListener('click', () => { toutEffacer(); champ.focus(); });
  document.getElementById('effacer').addEventListener('click', () => { toutEffacer(); champ.focus(); });
  afficher();
  installerTirage(() => visibles);
}

/* ---------- Page : série (serie.html?id=…) ---------- */

const STATUTS_TOME = {
  lu: 'Possédé · lu',
  alire: 'Possédé · à lire',
  lnp: 'Lu, non possédé',
  manquant: 'Manquant'
};

const ICONE_MANQUANT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>';

/** Regroupe les manquants consécutifs (3 ou plus) en une seule ligne pour les longues séries. */
function lignesDeTomes(tomes) {
  const lignes = [];
  for (let i = 0; i < tomes.length; i++) {
    const t = tomes[i];
    if (t.statut === 'manquant') {
      let j = i;
      while (j + 1 < tomes.length && tomes[j + 1].statut === 'manquant') j++;
      if (j - i + 1 >= 3) {
        lignes.push({ plage: true, de: t.tome, a: tomes[j].tome, nombre: j - i + 1 });
        i = j;
        continue;
      }
    }
    lignes.push(t);
  }
  return lignes;
}

/* Couverture d'un tome (US-33) : l'image si elle est connue, posée sur la case numérotée
   du statut ; si l'image manque ou ne se charge pas (hors ligne), la case reste visible. */
function vignetteTomeHTML(t) {
  return '<span class="vignette" aria-hidden="true"><span class="cell">' + t.tome + '</span>' +
    (t.couverture ? '<img class="cover-img" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' +
      esc(t.couverture) + '"><span class="pastille">' + t.tome + '</span>' : '') + '</span>';
}

/* Page série (US-33) : une carte par tome, comme les séries de l'accueil. */
function ligneTomeHTML(l) {
  if (l.plage) {
    return '<li class="tome-row st-manquant">' +
      '<span class="vignette" aria-hidden="true"><span class="cell range">' + l.de + '–' + l.a + '</span></span>' +
      '<span class="tome-titre"><span class="num">T' + l.de + ' à T' + l.a + '</span> <strong>' + l.nombre + ' tomes</strong></span>' +
      '<span class="tome-tag">' + ICONE_MANQUANT + 'Manquants</span></li>';
  }
  const titre = l.album && l.album.titre;
  const date = l.album && l.album.date_ajout;
  return '<li class="tome-row st-' + l.statut + '">' +
    vignetteTomeHTML(l) +
    '<span class="tome-titre"><span class="num">Tome ' + l.tome + '</span>' + (titre ? ' <strong>' + esc(titre) + '</strong>' : '') +
      (date ? '<span class="tome-date" title="Date d’ajout ou de lecture">' + dateAnnonce(date) + '</span>' : '') + '</span>' +
    '<span class="tome-tag">' + (l.statut === 'manquant' ? ICONE_MANQUANT : '') + STATUTS_TOME[l.statut] + '</span></li>';
}

function noteHTML(s) {
  if (s.note == null) {
    return '<div class="note-empty"><strong>Pas encore noté</strong><span>' +
      (s.avis ? esc(s.avis) : 'Aucun avis pour cette série.') + '</span></div>';
  }
  return '<div class="note-box"><div class="note-line"><span class="label">Ma note</span>' +
    '<span class="valeur">' + s.note + '</span><span class="sur">/10</span></div>' +
    (s.avis ? '<blockquote>' + esc(s.avis.trim()) + '</blockquote>' : '') + '</div>';
}

function compteursHTML(s) {
  let html = '<span class="c-own"><strong>' + s.possedes + '</strong> ' + pluriel(s.possedes, 'possédé') + ' / ' + s.parus + ' parus</span>' +
    '<span class="c-read"><strong>' + s.lus + '</strong> ' + pluriel(s.lus, 'lu') + '</span>';
  if (s.alire) html += '<span class="c-toread"><strong>' + s.alire + '</strong> à lire</span>';
  if (s.lnp) html += '<span class="c-lnp"><strong>' + s.lnp + '</strong> ' + pluriel(s.lnp, 'lu, non possédé', 'lus, non possédés') + '</span>';
  if (s.manquants) html += '<span class="c-miss"><strong>' + s.manquants + '</strong> ' + pluriel(s.manquants, 'manquant') + '</span>';
  // US-32 : série retirée de la liste « À acheter » ; ses manquants restent affichés.
  if (s.achat_arrete && (s.manquants || s.lnp)) html += '<span class="c-arret">Je n’achète plus cette série</span>';
  return '<div class="serie-counts">' + html + '</div>';
}

function annoncesSerieHTML(s) {
  const annonces = (s.a_paraitre || []).slice().sort((x, y) => x.tome - y.tome);
  if (!annonces.length) return '';
  return '<div class="annonces"><h2>À paraître</h2><ul>' + annonces.map(a =>
    '<li><strong>' + libelleTomeAnnonce(a) + '</strong><span>' + dateAnnonce(a.date) + aVerifierHTML(a) + '</span></li>'
  ).join('') + '</ul></div>';
}

const FRISE_MIN_TOMES = 12;

function serieHTML(s) {
  const statut = s.statut ? s.statut.charAt(0).toUpperCase() + s.statut.slice(1) : '';
  const tags = (statut ? '<span class="tag tag-statut">' + esc(statut) + '</span>' : '') +
    (s.genres || []).map(g => '<a class="tag tag-genre" href="index.html?genre=' + encodeURIComponent(g) + '" title="Toutes mes séries de ce genre">' +
      esc(g.charAt(0).toUpperCase() + g.slice(1)) + '</a>').join('') +
    coeurBadgeHTML(s) + regardBadgeHTML(s);
  return '<div class="serie-layout" style="' + teinteStyle(s) + '">' +
    '<section class="serie-info">' +
      '<div class="face" aria-hidden="true"><span class="cover-initials">' + esc(initiales(s.titre)) + '</span>' + imageCouvertureHTML(s, true) + '</div>' +
      '<div class="serie-title"><h1 class="' + (Math.max(...s.titre.split(/[\s-]+/).map(m => m.length)) > 11 || s.titre.length > 22 ? 'long-titre' : '') + '">' + esc(s.titre) + '</h1>' +
          '<p>' + auteursLiensHTML(s.auteurs) + '</p>' +
          (s.editeur ? '<p class="editeur">' + esc(s.editeur) + '</p>' : '') +
          (tags ? '<div class="tags">' + tags + '</div>' : '') +
      '</div>' +
      '<div class="serie-avis">' + noteHTML(s) +
      compteursHTML(s) +
      encart('À paraître', () => annoncesSerieHTML(s)) + '</div>' +
    '</section>' +
    '<section class="serie-tomes" aria-labelledby="titre-tomes">' +
      '<div class="tomes-head"><h2 id="titre-tomes">Tomes</h2><span>' + s.parus + ' parus</span></div>' +
      // Résumé en petites cases, utile seulement pour les longues séries (US-33).
      (s.parus > FRISE_MIN_TOMES ? '<ul class="tomes-grid" aria-hidden="true">' +
        s.tomes.map(t => '<li class="st-' + t.statut + '"><span class="cell">' + t.tome + '</span></li>').join('') +
      '</ul>' : '') +
      '<ol class="tomes-list">' + lignesDeTomes(s.tomes).map(ligneTomeHTML).join('') + '</ol>' +
    '</section>' +
  '</div>';
}

function pageSerie(series) {
  const conteneur = document.getElementById('serie');
  const id = new URLSearchParams(location.search).get('id');
  const serie = series.find(s => s.id === id);
  if (!serie) {
    document.title = 'Série introuvable — Bibliothèque BD d’Arnaud';
    conteneur.innerHTML = '<div class="message" role="alert"><h2>Série introuvable</h2>' +
      '<p>' + (id ? 'Aucune série ne correspond à l’identifiant « ' + esc(id) + ' ».' : 'Aucune série n’est indiquée dans l’adresse.') + '</p>' +
      '<a class="btn-primary" href="index.html">Retour à la collection</a></div>';
    return;
  }
  document.title = serie.titre + ' — Bibliothèque BD d’Arnaud';
  conteneur.innerHTML = serieHTML(serie);
}

/* ---------- Page : tableau de bord (stats.html) ---------- */

const NB_LIGNES_PANNEAU = 6;

function lienSerie(s) {
  return 'serie.html?id=' + encodeURIComponent(s.id);
}

/* Tomes annoncés (US-13) : date « AAAA », « AAAA-MM » ou « AAAA-MM-JJ », ou null. */
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function dateAnnonce(date) {
  if (!date) return 'Date inconnue';
  const [a, m, j] = String(date).split('-').map(Number);
  if (!a || (m !== undefined && !MOIS[m - 1])) return esc(date); // date mal formée : affichée telle quelle (BUG-02)
  if (j) return j + (j === 1 ? 'er' : '') + ' ' + MOIS[m - 1] + ' ' + a;
  if (m) return MOIS[m - 1].charAt(0).toUpperCase() + MOIS[m - 1].slice(1) + ' ' + a;
  return String(a);
}

/** Clé de tri : par date (les dates partielles en fin de période), « date inconnue » en dernier. */
function cleDateAnnonce(date) {
  if (!date) return '9999-99-99';
  const [a, m, j] = date.split('-');
  return a + '-' + (m || '12') + '-' + (j || '31');
}

function libelleTomeAnnonce(a) {
  return 'T' + a.tome + (a.titre ? ' · ' + esc(a.titre) : '');
}

function aVerifierHTML(a) {
  return a.a_verifier ? '<span class="tag-averifier" title="Date issue d’une seule source ou d’une précommande">à vérifier</span>' : '';
}

function aParaitreHTML(series) {
  const annonces = series.flatMap(s => (s.a_paraitre || []).map(a => ({ s, a })))
    .sort((x, y) => cleDateAnnonce(x.a.date).localeCompare(cleDateAnnonce(y.a.date)) ||
      collator.compare(x.s.titre, y.s.titre) || x.a.tome - y.a.tome);
  const lignes = annonces.map(({ s, a }) =>
    '<li><a href="' + lienSerie(s) + '"><span class="r-titre"><strong>' + esc(s.titre) + '</strong> ' +
    '<span class="r-tome">' + libelleTomeAnnonce(a) + '</span></span>' +
    '<span class="r-date">' + dateAnnonce(a.date) + aVerifierHTML(a) + '</span></a></li>'
  ).join('');
  return '<section class="panel" aria-labelledby="t-aparaitre">' +
    '<div class="panel-head"><div><h2 id="t-aparaitre">À paraître</h2>' +
    '<p>Prochains tomes annoncés, d’après la dernière veille</p></div></div>' +
    (annonces.length ? '<ul class="rows">' + lignes + '</ul>' : '<p>Aucune sortie annoncée pour le moment.</p>') +
  '</section>';
}

/** Les chiffres de la collection en une phrase (US-38). */
function resumeHTML(series) {
  const possedes = series.reduce((n, s) => n + s.possedes, 0);
  const lus = series.reduce((n, s) => n + s.lu, 0);
  const ailleurs = series.reduce((n, s) => n + s.lnp, 0);
  return '<p class="phrase"><strong>' + possedes + '</strong> ' + pluriel(possedes, 'album') + ' dans ma bibliothèque, lus à <strong>' + pctEntier(lus, possedes) + ' %</strong>' +
    (ailleurs ? ', et <strong>' + ailleurs + '</strong> ' + pluriel(ailleurs, 'autre lu', 'autres lus') + ' ailleurs' : '') + '.</p>';
}

function reste(liste, unite) {
  if (liste.length <= NB_LIGNES_PANNEAU) return '';
  const autres = liste.slice(NB_LIGNES_PANNEAU);
  const total = autres.reduce((n, x) => n + x.nombre, 0);
  return '<p class="panel-foot">+ ' + total + ' ' + unite(total) + ' dans ' + autres.length + ' ' +
    pluriel(autres.length, 'autre série', 'autres séries') + '</p>';
}

function pileHTML(series) {
  const pile = series.flatMap(s => s.tomes.filter(t => t.statut === 'alire').map(t => ({ s, tome: t.tome })));
  if (!pile.length) return ''; // tout est lu : l'encart n'apporte rien (US-25)
  const visibles = pile.slice(0, 12);
  return '<section class="panel" aria-labelledby="t-pile">' +
    '<div class="panel-head"><div><h2 id="t-pile">Pile à lire</h2><p>' + pile.length + ' ' + pluriel(pile.length, 'album possédé, pas encore lu', 'albums possédés, pas encore lus') + '</p></div></div>' +
    '<ul class="dos dos-alire">' + visibles.map(({ s, tome }) => dosHTML(s, s.titre + (s.parus > 1 ? ', tome ' + tome : ''))).join('') + '</ul>' +
    (pile.length > visibles.length ? '<p class="panel-foot">et ' + (pile.length - visibles.length) + ' ' + pluriel(pile.length - visibles.length, 'autre') + '</p>' : '') +
  '</section>';
}

/* À lire (US-25) : séries lues sans en posséder un seul album (lues chez un ami), et la suite à lire. */
function aLireHTML(series) {
  const lues = series.filter(s => s.lnp > 0 && s.possedes === 0)
    .map(s => ({ s, suite: s.tomes.filter(t => t.statut === 'manquant').map(t => t.tome) }))
    .sort((a, b) => (b.suite.length > 0) - (a.suite.length > 0) || TRIS.note.comparer(a.s, b.s));
  const lignes = lues.map(({ s, suite }) => {
    const lus = s.tomes.filter(t => t.statut === 'lnp').map(t => t.tome);
    return '<li><a href="' + lienSerie(s) + '"><span class="r-titre"><strong>' + esc(s.titre) + '</strong> ' +
      '<span class="r-tome">' + 'T' + plagesDeTomes(lus) + ' ' + pluriel(lus.length, 'lu', 'lus') + '</span></span>' +
      (suite.length
        ? '<span class="r-suite">Suite : T' + plagesDeTomes(suite) + '</span>'
        : '<span class="r-fini">Lue en entier</span>') +
      '<span class="bar" role="img" aria-label="' + lus.length + ' ' + pluriel(lus.length, 'tome lu', 'tomes lus') + ' sur ' + s.parus + '">' +
      '<span class="seg-lnp" style="width:' + pct(lus.length, s.parus) + '"></span>' +
      '<span class="seg-miss" style="width:' + pct(suite.length, s.parus) + '"></span></span></a></li>';
  }).join('');
  return '<section class="panel" aria-labelledby="t-alire">' +
    '<div class="panel-head"><div><h2 id="t-alire">À lire</h2><p>Séries lues ailleurs, que je ne possède pas : où j’en suis</p></div></div>' +
    (lues.length ? '<ul class="rows">' + lignes + '</ul>' : '<p>Aucune série lue sans être achetée.</p>') +
  '</section>';
}

/** Un album couché, vu par la tranche : piles du tableau de bord. */
const dosHTML = (s, texte) => '<li><a href="' + lienSerie(s) + '" title="' + esc(s.titre) + '" style="' + teinteStyle(s) + '"><span>' + esc(texte) + '</span></a></li>';

/** Répartition des notes : une pile d'albums par note, un album par série (US-38). */
function notesHTML(series) {
  const notees = series.filter(s => s.note != null);
  const premiere = Math.min(1, ...notees.map(s => s.note));
  const echelle = Array.from({ length: 11 - premiere }, (_, i) => i + premiere);
  const moyenne = notees.length ? virgule(notees.reduce((n, s) => n + s.note, 0) / notees.length) : null;
  const piles = echelle.map(n => {
    const pile = notees.filter(s => s.note === n).sort((a, b) => collator.compare(a.titre, b.titre));
    return '<li class="pile-note' + (pile.length ? '' : ' vide') + '"><span class="pile-nb" aria-hidden="true">' + (pile.length || '') + '</span>' +
      '<ul class="dos" aria-label="Notées ' + n + ' sur 10 : ' + pile.length + ' ' + pluriel(pile.length, 'série') + '">' + pile.map(s => dosHTML(s, s.titre)).join('') + '</ul>' +
      '<strong aria-hidden="true">' + n + '</strong></li>';
  }).join('');
  return '<section class="panel panel-large panneau-notes" aria-labelledby="t-notes">' +
    '<div class="panel-head"><div><h2 id="t-notes">Mes notes</h2><p>Un album par série, empilé sur sa note' +
    (moyenne ? '. Moyenne de ' + moyenne + ' sur 10' : '') + '.</p></div></div>' +
    '<ol class="piles" style="--cols:' + echelle.length + '">' + piles + '</ol></section>';
}

/* ---------- Mes goûts en chiffres (US-22) ---------- */

const MIN_SERIES_GROUPE = 2; // en dessous, une moyenne ne veut rien dire : groupe listé à part

const virgule = n => n.toFixed(1).replace('.', ',');

/** Moyenne des notes par clé (genre, éditeur…) : [{ cle, moyenne, nb }], meilleure moyenne d'abord. */
function moyennesPar(series, cles) {
  const groupes = new Map();
  series.filter(s => s.note != null).forEach(s => cles(s).forEach(c => {
    if (!groupes.has(c)) groupes.set(c, []);
    groupes.get(c).push(s.note);
  }));
  return [...groupes].map(([cle, notes]) => ({ cle, nb: notes.length, moyenne: notes.reduce((a, b) => a + b, 0) / notes.length }))
    .sort((a, b) => b.moyenne - a.moyenne || b.nb - a.nb || collator.compare(a.cle, b.cle));
}

function barresMoyennesHTML(titre, groupes, lien) {
  const retenus = groupes.filter(g => g.nb >= MIN_SERIES_GROUPE);
  const isoles = groupes.filter(g => g.nb < MIN_SERIES_GROUPE);
  const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1);
  const lignes = retenus.map(g => {
    const nom = lien ? '<a href="' + lien(g.cle) + '">' + esc(majuscule(g.cle)) + '</a>' : esc(majuscule(g.cle));
    return '<li><span class="g-nom">' + nom + '</span>' +
      '<span class="g-val"><strong>' + virgule(g.moyenne) + '</strong>/10 <small>· ' + g.nb + ' ' + pluriel(g.nb, 'série') + '</small></span>' +
      '<span class="bar" aria-hidden="true"><span class="seg-read" style="width:' + (g.moyenne * 10).toFixed(1) + '%"></span></span></li>';
  }).join('');
  return '<div class="gouts-bloc"><h3>' + titre + '</h3>' +
    (retenus.length ? '<ul class="gouts-barres">' + lignes + '</ul>' : '<p class="histo-note">Pas assez de séries pour comparer.</p>') +
    (isoles.length ? '<p class="histo-note">Une seule série : ' +
      isoles.map(g => esc(majuscule(g.cle)) + ' (' + g.moyenne + '/10)').join(', ') + '</p>' : '') +
  '</div>';
}

// Valeur du champ `regard` → valeur du filtre Regard de l'accueil (US-16).
const REGARD_VERS_URL = { 'classique': 'classique', 'jeunesse': 'jeunesse', 'hors goût': 'hors-gout', 'non suivi': 'non-suivi' };

function regardsHTML(series) {
  const lignes = [{ libelle: 'Mes goûts', nb: series.filter(s => !s.regard).length, regard: 'gouts' }]
    .concat(Object.keys(REGARDS).map(r => ({
      libelle: REGARDS[r].libelle, nb: series.filter(s => s.regard === r).length, regard: REGARD_VERS_URL[r]
    })));
  return '<div class="gouts-bloc"><h3>Regard sur mes séries</h3><ul class="gouts-regards">' +
    lignes.map(l => '<li><a href="index.html?regard=' + l.regard + '"><strong>' + l.nb + '</strong> ' + esc(l.libelle) + '</a></li>').join('') +
    '</ul><p class="histo-note">Total : ' + lignes.reduce((n, l) => n + l.nb, 0) + ' séries · « Mes goûts » = sans regard, elles guident les recommandations</p></div>';
}

function goutsContenuHTML(series, toutes) {
  const base = toutes ? series : series.filter(s => !s.regard);
  return '<p class="histo-note">' + base.length + ' ' + pluriel(base.length, 'série') +
      (toutes ? ', toutes incluses' : ' qui reflètent mes goûts (sans regard)') + ' · une série compte pour chacun de ses genres</p>' +
    barresMoyennesHTML('Par genre', moyennesPar(base, s => s.genres || []), g => 'index.html?genre=' + encodeURIComponent(g) + (toutes ? '' : '&regard=gouts')) +
    barresMoyennesHTML('Par éditeur', moyennesPar(base, s => (s.editeur ? [s.editeur] : [])));
}

function goutsHTML(series) {
  return '<section class="panel panel-large" aria-labelledby="t-gouts">' +
    '<div class="panel-head"><div><h2 id="t-gouts">Mes goûts en chiffres</h2><p>Note moyenne par genre et par éditeur</p></div>' +
    '<label class="gouts-toutes"><input type="checkbox" id="gouts-toutes"> Inclure toutes les séries</label></div>' +
    '<div id="gouts-contenu" aria-live="polite">' + goutsContenuHTML(series, false) + '</div>' +
    regardsHTML(series) +
  '</section>';
}

function pageStats(series, recos) {
  const conteneur = document.getElementById('stats');
  conteneur.innerHTML = '<h1 class="page-title">Tableau de bord</h1>' + encart('Chiffres clés', () => resumeHTML(series)) +
    encart('À acheter', () => achatsHTML(series, recos)) +
    '<div class="panels">' + encart('Pile à lire', () => pileHTML(series)) + encart('À paraître', () => aParaitreHTML(series)) +
    encart('À lire', () => aLireHTML(series)) + encart('Mes notes', () => notesHTML(series)) +
    encart('Mes goûts en chiffres', () => goutsHTML(series)) + '</div>';
  if (document.getElementById('total-envies')) initAchats();
  const toutes = document.getElementById('gouts-toutes');
  if (toutes) toutes.addEventListener('change', () => {
    document.getElementById('gouts-contenu').innerHTML = encart('Mes goûts en chiffres', () => goutsContenuHTML(series, toutes.checked));
  });
}

/* ---------- Page : auteur (auteur.html?nom=…, US-19) ---------- */

function lienAuteur(nom) {
  return 'auteur.html?nom=' + encodeURIComponent(nom);
}

/** Liste d'auteurs en liens vers leur page, séparés par des virgules. */
function auteursLiensHTML(auteurs) {
  return (auteurs || []).map(n => '<a class="lien-auteur" href="' + lienAuteur(n) + '">' + esc(n) + '</a>').join(', ');
}

const memeAuteur = nom => a => normaliser(a) === normaliser(nom);

function pageAuteur(series, recos) {
  const conteneur = document.getElementById('auteur');
  const nom = (new URLSearchParams(location.search).get('nom') || '').trim();
  const siennes = nom ? series.filter(s => (s.auteurs || []).some(memeAuteur(nom))) : [];
  const recosSiennes = nom ? recos.filter(r => (r.auteurs || []).some(memeAuteur(nom))) : [];

  if (!siennes.length && !recosSiennes.length) {
    document.title = 'Auteur introuvable — Bibliothèque BD d’Arnaud';
    conteneur.innerHTML = '<div class="message" role="alert"><h2>Auteur introuvable</h2>' +
      '<p>' + (nom ? 'Aucune série de ma collection ni recommandation n’est signée « ' + esc(nom) + ' ».' : 'Aucun auteur n’est indiqué dans l’adresse.') + '</p>' +
      '<a class="btn-primary" href="index.html">Retour à la collection</a></div>';
    return;
  }

  // Nom tel qu'écrit dans les données (accents, majuscules), plutôt que celui de l'URL.
  const nomAffiche = [...siennes, ...recosSiennes].flatMap(x => x.auteurs || []).find(memeAuteur(nom)) || nom;
  document.title = nomAffiche + ' — Bibliothèque BD d’Arnaud';
  const notees = siennes.filter(s => s.note != null);
  const moyenne = notees.length ? (notees.reduce((n, s) => n + s.note, 0) / notees.length).toFixed(1).replace('.', ',').replace(',0', '') : null;
  const resume = [siennes.length + ' ' + pluriel(siennes.length, 'série') + ' dans ma collection'];
  if (moyenne) resume.push('note moyenne ' + moyenne + '/10');
  if (recosSiennes.length) resume.push(recosSiennes.length + ' ' + pluriel(recosSiennes.length, 'recommandation'));

  const seriesParId = new Map(series.map(s => [s.id, s]));
  conteneur.innerHTML =
    '<a class="back-link" href="index.html">← Collection</a>' +
    '<div><h1 class="page-title">' + esc(nomAffiche) + '</h1><p class="count auteur-resume">' + resume.join(' · ') + '</p></div>' +
    (siennes.length
      ? '<section class="auteur-section" aria-labelledby="t-siennes"><h2 id="t-siennes">Dans ma collection</h2>' +
        '<ul class="series-grid">' + siennes.slice().sort(TRIS.note.comparer).map(s => carteHTML(s, { niveau: 'h3' })).join('') + '</ul></section>'
      : '') +
    (recosSiennes.length
      ? '<section class="auteur-section" aria-labelledby="t-recos"><h2 id="t-recos">À découvrir : recommandations</h2>' +
        '<ul class="reco-list">' + recosSiennes.map(r => recoHTML(r, seriesParId)).join('') + '</ul></section>'
      : '');
}

/* ---------- À acheter (US-18, intégré au tableau de bord par US-25) ---------- */

/** « 1 à 4, 9, 11 à 13 » à partir d'une liste triée de numéros. */
function plagesDeTomes(nums) {
  const plages = [];
  nums.forEach(n => {
    const der = plages[plages.length - 1];
    if (der && n === der[1] + 1) der[1] = n; else plages.push([n, n]);
  });
  return plages.map(([a, b]) => (a === b ? String(a) : a + (b === a + 1 ? ', ' : ' à ') + b)).join(', ');
}

/** Tomes parus non possédés (manquants ou lus non possédés) : ceux à acheter. */
function tomesAAcheter(s) {
  return s.tomes.filter(t => t.statut === 'manquant' || t.statut === 'lnp');
}

/* Fiche d'un tome à acheter (US-33) : couverture, numéro, titre et EAN, à montrer au libraire. */
function ficheTomeHTML(t) {
  const titre = t.album && t.album.titre;
  const ean = t.album && t.album.ean;
  return '<li class="fiche st-' + t.statut + '">' + vignetteTomeHTML(t) +
    '<span class="num">Tome ' + t.tome + '</span>' +
    (titre ? '<span class="titre">' + esc(titre) + '</span>' : '') +
    (ean ? '<span class="ean" title="EAN"><span class="sr-only">EAN </span>' + esc(ean) + '</span>' : '') +
    (t.statut === 'lnp' ? '<span class="deja-lu">déjà lu</span>' : '') + '</li>';
}

function envieHTML({ s, tomes }) {
  const dejaLus = tomes.filter(t => t.statut === 'lnp').length;
  return '<li class="envie" style="--n:' + tomes.length + '">' +
    '<div class="envie-tete"><h3><a href="' + lienSerie(s) + '">' + esc(s.titre) + '</a></h3>' +
      '<p class="auteurs">' + (s.note != null ? s.note + ' sur 10, ' : '') + tomes.length + ' ' + pluriel(tomes.length, 'tome') +
        (dejaLus ? ', dont ' + dejaLus + ' déjà ' + pluriel(dejaLus, 'lu') : '') + '</p></div>' +
    '<ul class="fiches">' + tomes.map(ficheTomeHTML).join('') + '</ul></li>';
}

function groupeEnviesHTML(titre, sousTitre, groupe, rendu = envieHTML) {
  const total = groupe.reduce((n, x) => n + x.tomes.length, 0);
  return '<section class="groupe-envies">' +
    '<h3 class="groupe-titre">' + titre + ' <span>' + total + ' ' + pluriel(total, 'tome') + (sousTitre ? ' · ' + sousTitre : '') + '</span></h3>' +
    (groupe.length ? '<ul class="envies">' + groupe.map(rendu).join('') + '</ul>' : '<p class="count">Rien à acheter : ces séries sont complètes.</p>') +
  '</section>';
}

/* Reco « intéressé » dans la liste à acheter (US-25) : toute la série est à acheter. */
function envieRecoHTML({ r, tomes }) {
  const cases = tomes.map(t => '<li class="fiche st-manquant"><span class="vignette" aria-hidden="true"><span class="cell">' + t.tome + '</span></span><span class="num">Tome ' + t.tome + '</span></li>').join('');
  return '<li class="envie" style="--n:' + tomes.length + '">' +
    '<div class="envie-tete"><h3><a href="reco.html?statut=' + encodeURIComponent('intéressé') + '#reco-' + encodeURIComponent(r.id) + '">' + esc(r.titre) + '</a></h3>' +
      '<p class="auteurs">Reco, ' + tomes.length + ' ' + pluriel(tomes.length, 'tome') + (r.statut_serie ? ', série ' + esc(r.statut_serie) : '') + '</p></div>' +
    '<ul class="fiches">' + cases + '</ul></li>';
}

/** Case à cocher d'une option de la liste (classiques, recos), avec un aperçu des titres. */
function optionAchatHTML(id, libelle, groupe, titre, vide) {
  const nb = groupe.reduce((n, x) => n + x.tomes.length, 0);
  const apercu = groupe.length
    ? '(' + esc(groupe.slice(0, 3).map(titre).join(', ')) + (groupe.length > 3 ? '…' : '') + ' · ' + nb + ' ' + pluriel(nb, 'tome') + ')'
    : '(' + vide + ')';
  return '<label' + (groupe.length ? '' : ' class="desactive"') + '><input type="checkbox" id="' + id + '"' + (groupe.length ? '' : ' disabled') + '> ' +
    '<span>' + libelle + ' <span class="hint">' + apercu + '</span></span></label>';
}

/* Liste à acheter, intégrée au tableau de bord (US-25, ex-page envies.html). */
function achatsHTML(series, recos) {
  const aAcheter = filtre => series.filter(filtre)
    .map(s => ({ s, tomes: tomesAAcheter(s) }))
    .filter(x => x.tomes.length)
    .sort((a, b) => TRIS.note.comparer(a.s, b.s));
  // Les séries jeunesse, hors goût et non suivi ne sont jamais proposées (validé par le PO, #50),
  // ni celles dont je ne possède aucun album, même lues ailleurs (US-24, #65) : elles sont dans « À lire ».
  // Ni celles que j'ai décidé de ne plus acheter (US-32, champ `achat_arrete`).
  const collectionnee = s => s.possedes > 0 && s.achat_arrete !== true;
  const gouts = aAcheter(s => !s.regard && collectionnee(s));
  const classiques = aAcheter(s => s.regard === 'classique' && collectionnee(s));
  const interesse = recos.filter(r => r.statut === 'intéressé' && r.tomes_parus > 0)
    .map(r => ({ r, tomes: Array.from({ length: r.tomes_parus }, (_, i) => ({ tome: i + 1 })) }))
    .sort((a, b) => collator.compare(a.r.titre, b.r.titre));
  return '<section class="panel achats" aria-labelledby="t-achats">' +
    '<div class="envies-head"><div><h2 id="t-achats">À acheter</h2>' +
      '<p>Les tomes parus qui me manquent, dans les séries qui me plaisent. Triés par note.</p></div>' +
      '<div class="envies-total" id="total-envies" aria-live="polite"></div></div>' +
    '<div class="envies-options">' +
      '<div class="envies-cases">' +
        optionAchatHTML('avec-classiques', 'Ajouter les classiques', classiques, x => x.s.titre, 'aucun') +
        optionAchatHTML('avec-recos', 'Ajouter les recos qui m’intéressent', interesse, x => x.r.titre, 'aucune reco marquée « intéressé » pour l’instant') +
      '</div>' +
      '<button type="button" class="btn-print" id="imprimer">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7"/></svg>' +
        'Imprimer la liste</button>' +
    '</div>' +
    groupeEnviesHTML('Mes séries', '', gouts) +
    '<div id="groupe-classiques" hidden>' + groupeEnviesHTML('Classiques', 'achetés par fidélité', classiques) + '</div>' +
    '<div id="groupe-recos" hidden>' + groupeEnviesHTML('Recos qui m’intéressent', 'séries à commencer', interesse, envieRecoHTML) + '</div>' +
  '</section>';
}

/** Options de la liste à acheter : case cochée ↔ groupe affiché ↔ paramètre d'URL. */
const OPTIONS_ACHAT = [
  { caseId: 'avec-classiques', groupeId: 'groupe-classiques', param: 'classiques' },
  { caseId: 'avec-recos', groupeId: 'groupe-recos', param: 'recos' }
];

function initAchats() {
  const total = document.getElementById('total-envies');
  const params = new URLSearchParams(location.search);
  const options = OPTIONS_ACHAT.map(o => Object.assign({}, o,
    { box: document.getElementById(o.caseId), groupe: document.getElementById(o.groupeId) }));
  options.forEach(o => { o.box.checked = !o.box.disabled && params.get(o.param) === '1'; });
  function maj() {
    const url = new URLSearchParams();
    options.forEach(o => {
      o.groupe.hidden = !o.box.checked;
      if (o.box.checked) url.set(o.param, '1');
    });
    const visibles = [...document.querySelectorAll('.achats .groupe-envies')].filter(g => !g.closest('[hidden]'));
    const nbTomes = visibles.reduce((n, g) => n + g.querySelectorAll('.fiches > li, .tomes-grid > li').length, 0);
    const nbSeries = visibles.reduce((n, g) => n + g.querySelectorAll('.envie').length, 0);
    total.innerHTML = nbTomes + '<small>' + pluriel(nbTomes, 'tome') + ' · ' + nbSeries + ' ' + pluriel(nbSeries, 'série') + '</small>';
    history.replaceState(null, '', url.toString() ? '?' + url : location.pathname);
  }
  options.forEach(o => o.box.addEventListener('change', maj));
  document.getElementById('imprimer').addEventListener('click', () => window.print());
  maj();
}

/* ---------- Page : recommandations (reco.html) ---------- */

// Ordre d'affichage : ce qui m'intéresse d'abord, les recos rejetées en dernier (grisées).
const STATUTS_RECO = ['intéressé', 'à découvrir', 'rejeté'];
const LIBELLES_STATUT_RECO = { 'intéressé': 'Intéressé', 'à découvrir': 'À découvrir', 'rejeté': 'Rejetée' };

function domaine(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
}

function dateCourte(iso) {
  const [a, m, j] = (iso || '').split('-').map(Number);
  return j ? j + (j === 1 ? 'er' : '') + ' ' + MOIS[m - 1] + ' ' + a : '';
}

function recoHTML(r, seriesParId) {
  const statut = STATUTS_RECO.includes(r.statut) ? r.statut : 'à découvrir';
  const liees = (r.series_liees || []).map(id => seriesParId.get(id)).filter(Boolean).map(s =>
    '<a href="' + lienSerie(s) + '">' + esc(s.titre) + (s.note != null ? ' <span class="r-note">' + s.note + '/10</span>' : '') + '</a>'
  ).join('');
  // Seules les adresses https:// deviennent des liens (BUG-02) : jamais de « javascript: » cliquable.
  const sources = (r.sources || []).map(u => /^https:\/\//.test(u)
    ? '<a href="' + esc(u) + '" rel="noopener" target="_blank">' + esc(domaine(u)) + '</a>'
    : esc(u)).join(', ');
  const meta = [r.editeur, r.tomes_parus ? r.tomes_parus + ' ' + pluriel(r.tomes_parus, 'tome') : '', r.statut_serie ? 'série ' + r.statut_serie : '']
    .filter(Boolean).map(esc).join(', ');
  return '<li id="reco-' + esc(r.id) + '" class="reco-card statut-' + (statut === 'rejeté' ? 'rejete' : statut === 'intéressé' ? 'interesse' : 'decouvrir') + '">' +
    '<div class="reco-livre" style="' + teinteStyle(r) + '"><h2>' + esc(r.titre) + '</h2><p>' + esc(auteursCourts(r.auteurs)) + '</p></div>' +
    '<div class="reco-mot"><p class="reco-statut">' + LIBELLES_STATUT_RECO[statut] + '</p>' +
      '<p class="reco-pourquoi">' + esc(r.pourquoi) + '</p></div>' +
    (liees ? '<div class="reco-liees"><span>Parce que j’ai aimé</span>' + liees + '</div>' : '') +
    '<p class="reco-meta">' + auteursLiensHTML(r.auteurs) + (meta ? '<br>' + meta : '') + (r.parution ? '<br>' + esc(r.parution) : '') + '</p>' +
    '<p class="reco-foot">Recommandée le ' + dateCourte(r.date_reco) + (sources ? '. Sources : ' + sources : '') + '</p>' +
  '</li>';
}

function pageReco(series, recos) {
  const liste = document.getElementById('liste-recos');
  const compteur = document.getElementById('compteur');
  const puces = [...document.querySelectorAll('.chips [data-filtre]')];
  const seriesParId = new Map(series.map(s => [s.id, s]));
  const triees = recos.slice().sort((a, b) =>
    STATUTS_RECO.indexOf(a.statut) - STATUTS_RECO.indexOf(b.statut) ||
    (b.date_reco || '').localeCompare(a.date_reco || '') || collator.compare(a.titre, b.titre));

  const params = new URLSearchParams(location.search);
  let filtre = STATUTS_RECO.includes(params.get('statut')) ? params.get('statut') : 'ouvertes';
  // BUG-03 : la liste est construite après le chargement, donc le navigateur ne trouve pas
  // l'ancre « #reco-<id> » (lien depuis « À acheter ») : on la garde et on y va nous-mêmes.
  let ancre = location.hash;
  // US-39 : les rejetées sont masquées par défaut, sauf si le lien en vise une.
  const visee = recos.find(r => ancre === '#reco-' + encodeURIComponent(r.id) || ancre === '#reco-' + r.id);
  if (visee && filtre === 'ouvertes' && visee.statut === 'rejeté') filtre = 'rejeté';
  const avecStatut = f => f === 'ouvertes' ? triees.filter(r => r.statut !== 'rejeté') : triees.filter(r => r.statut === f);
  puces.forEach(b => b.insertAdjacentHTML('beforeend', ' (' + avecStatut(b.dataset.filtre).length + ')'));

  function afficher() {
    const resultats = avecStatut(filtre);
    puces.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filtre === filtre)));
    compteur.textContent = resultats.length + ' ' + pluriel(resultats.length, 'recommandation') +
      (filtre === 'ouvertes' ? ' à explorer' : ', ' + LIBELLES_STATUT_RECO[filtre].toLowerCase() + (filtre !== 'à découvrir' && resultats.length > 1 ? 's' : ''));
    liste.innerHTML = resultats.length
      ? resultats.map(r => recoHTML(r, seriesParId)).join('')
      : '<li class="message rayon-vide"><h2>' + (filtre === 'ouvertes' ? 'Le rayon est vide' : 'Aucune recommandation avec ce statut') + '</h2>' +
        (filtre === 'ouvertes' ? '<p>De nouvelles idées arrivent avec la veille du 1er du mois.</p>' : '') + '</li>';
    const p = new URLSearchParams();
    if (filtre !== 'ouvertes') p.set('statut', filtre);
    history.replaceState(null, '', (p.toString() ? '?' + p : location.pathname) + ancre);
  }

  puces.forEach(b => b.addEventListener('click', () => { filtre = b.dataset.filtre; ancre = ''; afficher(); }));
  afficher();
  allerALaReco(ancre);
}

/** Fait défiler jusqu'à la reco visée par l'ancre « #reco-<id> », si elle est affichée. */
function allerALaReco(ancre) {
  if (!ancre || !ancre.startsWith('#reco-')) return;
  let id;
  try { id = decodeURIComponent(ancre.slice(1)); } catch (e) { return; }
  const cible = document.getElementById(id);
  if (!cible) return;
  cible.scrollIntoView({ block: 'start' });
  cible.classList.add('reco-ciblee');
}

/* ---------- Page : bilan de l'année (bilan.html?annee=AAAA, US-21) ---------- */

/* Un album lu compte dans l'année de sa date_ajout (première des deux dates : achat ou lecture).
   Les albums sans date ne comptent dans aucune année. */
function lecturesDatees(series) {
  return series.flatMap(s => s.tomes
    .filter(t => (t.statut === 'lu' || t.statut === 'lnp') && t.album)
    .map(t => ({ s, tome: t.tome, date: t.album.date_ajout || null, annee: t.album.date_ajout ? Number(String(t.album.date_ajout).slice(0, 4)) : null })));
}

/** Données du bilan d'une année : albums, séries, séries commencées et finies, genres, meilleures notes. */
function bilanAnnee(series, lectures, annee) {
  const lues = lectures.filter(l => l.annee === annee);
  const parSerie = new Map();
  lues.forEach(l => { if (!parSerie.has(l.s.id)) parSerie.set(l.s.id, { s: l.s, nombre: 0, tomes: [] });
    const x = parSerie.get(l.s.id);
    x.nombre++;
    x.tomes.push(l.s.tomes.find(t => t.tome === l.tome));
  });
  const seriesLues = [...parSerie.values()].sort((a, b) => b.nombre - a.nombre || TRIS.note.comparer(a.s, b.s));
  const lecturesDe = s => lectures.filter(l => l.s.id === s.id);
  // Commencée : sa première lecture datée est dans l'année, et aucune lecture de la série n'est sans date.
  const commencees = seriesLues.filter(({ s }) => {
    const l = lecturesDe(s);
    return l.every(x => x.annee) && Math.min(...l.map(x => x.annee)) === annee;
  });
  // Finie : tous les tomes parus sont lus, et la dernière lecture datée est dans l'année.
  const finies = seriesLues.filter(({ s }) => {
    const l = lecturesDe(s);
    return s.lus === s.parus && l.every(x => x.annee) && Math.max(...l.map(x => x.annee)) === annee;
  });
  const genres = new Map();
  lues.forEach(l => (l.s.genres || []).forEach(g => genres.set(g, (genres.get(g) || 0) + 1)));
  const topGenres = [...genres].map(([g, n]) => ({ g, n })).sort((a, b) => b.n - a.n || collator.compare(a.g, b.g));
  const notees = seriesLues.filter(x => x.s.note != null);
  const noteMax = notees.length ? Math.max(...notees.map(x => x.s.note)) : null;
  return { annee, albums: lues.length, seriesLues, commencees, finies, topGenres,
    meilleures: notees.filter(x => x.s.note === noteMax) };
}

function anneesHistoHTML(lectures, annees, choisie) {
  const compte = new Map(annees.map(a => [a, lectures.filter(l => l.annee === a).length]));
  const chrono = annees.slice().sort((a, b) => a - b);
  // BUG-06 : une année hors norme (1990 : 95 albums) écraserait toutes les autres. Au-delà du double
  // de la suivante, sa barre est plafonnée, coupée en pointillés, et une note le dit.
  const [premier = 0, second = 0] = [...compte.values()].sort((a, b) => b - a);
  const max = second && premier > 2 * second ? second * 1.15 : Math.max(1, premier);
  // Chaque barre est une pile : une tranche par album, à la couleur de sa série (US-37).
  const pileAlbums = a => {
    const tranches = lectures.filter(l => l.annee === a).slice(0, Math.floor(max));
    const pas = 100 / tranches.length;
    return 'linear-gradient(to top,' + tranches.map((l, i) => couleurTeinte(l.s) + ' ' + (i * pas).toFixed(2) + '% ' + ((i + 1) * pas).toFixed(2) + '%').join(',') + ')';
  };
  const horsEchelle = chrono.filter(a => compte.get(a) > max);
  const sansDate = lectures.filter(l => !l.annee).length;
  const aria = 'Albums lus par année : ' + chrono.map(a => a + ' : ' + compte.get(a)).join(', ') + '.';
  return '<section class="panel panel-large" aria-labelledby="t-annees">' +
    '<div class="panel-head"><div><h2 id="t-annees">Albums lus par année</h2>' +
    '<p>D’après la date d’ajout ou de lecture de chaque album · cliquer sur une année pour voir son bilan</p></div></div>' +
    '<div class="histo-defile"><div class="histo-large" style="--cols:' + chrono.length + '">' +
    '<div class="histo histo-annees" role="img" aria-label="' + esc(aria) + '" style="--cols:' + chrono.length + '">' +
    chrono.map(a => '<div data-barre="' + a + '"><b>' + compte.get(a) + '</b><i class="' + (a === choisie ? 'top' : '') + (compte.get(a) > max ? ' coupee' : '') + '" style="height:' +
      Math.max(2, Math.round(Math.min(1, compte.get(a) / max) * 130)) + 'px;background-image:' + pileAlbums(a) + '"></i></div>').join('') + '</div>' +
    '<div class="histo-axis histo-annees-axe" style="--cols:' + chrono.length + '">' +
    chrono.map(a => '<button type="button" data-annee="' + a + '"' + (a === choisie ? ' aria-current="true"' : '') + '>' + a + '</button>').join('') + '</div></div></div>' +
    (horsEchelle.length ? '<p class="histo-note">Barre coupée, hors échelle : ' + horsEchelle.map(a => a + ' (' + compte.get(a) + ' albums)').join(', ') + '.</p>' : '') +
    (sansDate ? '<p class="histo-note">' + sansDate + ' ' + pluriel(sansDate, 'album lu', 'albums lus') + ' sans date, comptés dans aucune année.</p>' : '') +
  '</section>';
}

function listeSeriesBilanHTML(groupe, vide) {
  if (!groupe.length) return '<p class="histo-note">' + vide + '</p>';
  return '<ul class="rows">' + groupe.map(({ s, nombre }) =>
    '<li><a href="' + lienSerie(s) + '"><strong class="r-titre">' + esc(s.titre) + '</strong>' +
    '<span class="r-tome">' + nombre + ' ' + pluriel(nombre, 'album') + (s.note != null ? ' · ' + s.note + '/10' : '') + '</span></a></li>').join('') + '</ul>';
}

function bilanHTML(b) {
  const majuscule = g => g.charAt(0).toUpperCase() + g.slice(1);
  const n = (x, un, plusieurs) => '<strong>' + x + '</strong> ' + pluriel(x, un, plusieurs);
  const phrase = '<p class="phrase">' + n(b.albums, 'album lu', 'albums lus') + ' dans ' + n(b.seriesLues.length, 'série') +
    (b.commencees.length ? ', dont ' + n(b.commencees.length, 'commencée', 'commencées') + ' cette année-là' : '') + '.' +
    (b.meilleures.length ? ' Meilleure note\u00a0: ' + b.meilleures.slice(0, 3).map(x => '<a href="' + lienSerie(x.s) + '">' + esc(x.s.titre) + '</a>').join(', ') +
      (b.meilleures.length > 3 ? ' et ' + (b.meilleures.length - 3) + ' ' + pluriel(b.meilleures.length - 3, 'autre') : '') + ', ' + b.meilleures[0].s.note + '\u00a0sur\u00a010.' : '') + '</p>';
  const genres = b.topGenres.slice(0, 5);
  const maxG = genres.length ? genres[0].n : 1;
  const panneauGenres = '<section class="panel" aria-labelledby="t-genres-annee"><div class="panel-head"><div><h2 id="t-genres-annee">Genres de l’année</h2>' +
    '<p>Albums lus par genre (un album compte pour chacun des genres de sa série)</p></div></div>' +
    (genres.length ? '<ul class="gouts-barres">' + genres.map((x, i) =>
      '<li><span class="g-nom"><a href="index.html?genre=' + encodeURIComponent(x.g) + '">' + (i === 0 ? '★ ' : '') + esc(majuscule(x.g)) + '</a></span>' +
      '<span class="g-val"><strong>' + x.n + '</strong> ' + pluriel(x.n, 'album') + '</span>' +
      '<span class="bar" aria-hidden="true"><span class="seg-read" style="width:' + pct(x.n, maxG) + '"></span></span></li>').join('') + '</ul>'
      : '<p class="histo-note">Aucun genre cette année.</p>') + '</section>';
  // L'étagère de l'année : une couverture par série, puis la tranche de chaque autre album lu (US-37).
  const etagere = '<section aria-labelledby="t-mur-annee"><h2 class="sr-only" id="t-mur-annee">Les séries de ' + b.annee + '</h2>' +
    '<ul class="series-grid rayons">' + b.seriesLues.map(x => rayonHTML(x.s, { tomes: x.tomes, legende: x.nombre + ' ' + pluriel(x.nombre, 'album') + ', ' })).join('') + '</ul></section>';
  return phrase + (b.seriesLues.length ? etagere : '') +
    '<div class="panels">' + panneauGenres +
      '<section class="panel" aria-labelledby="t-commencees"><div class="panel-head"><div><h2 id="t-commencees">Commencées</h2><p>Première lecture de la série dans l’année</p></div></div>' +
        listeSeriesBilanHTML(b.commencees, 'Aucune nouvelle série cette année.') + '</section>' +
      '<section class="panel" aria-labelledby="t-finies"><div class="panel-head"><div><h2 id="t-finies">Finies</h2><p>Tous les tomes parus lus, le dernier dans l’année</p></div></div>' +
        listeSeriesBilanHTML(b.finies, 'Aucune série finie cette année.') + '</section>' +
    '</div>';
}

function pageBilan(series) {
  const conteneur = document.getElementById('bilan');
  const lectures = lecturesDatees(series);
  const annees = [...new Set(lectures.filter(l => l.annee).map(l => l.annee))].sort((a, b) => b - a);
  if (!annees.length) {
    conteneur.innerHTML = '<h1 class="page-title">Mon année en BD</h1><div class="message"><p>Aucun album lu n’a encore de date.</p></div>';
    return;
  }
  const courante = new Date().getFullYear();
  const demandee = Number(new URLSearchParams(location.search).get('annee'));
  let annee = annees.includes(demandee) ? demandee : (annees.includes(courante) ? courante : annees[0]);

  // Le titre, la liste et le graphique sont construits une fois ; un changement d'année ne remplace
  // que le contenu du bilan, pour garder le focus et le bandeau « Hors ligne » (BUG-05).
  conteneur.innerHTML =
    '<div class="bilan-tete"><h1 class="page-title" id="bilan-titre"></h1>' +
    '<label class="reglage bilan-annee">Année <select id="choix-annee">' +
      annees.map(a => '<option value="' + a + '">' + a + '</option>').join('') +
    '</select></label></div>' +
    '<div class="bilan-contenu" id="bilan-contenu"></div>' +
    encart('Albums lus par année', () => anneesHistoHTML(lectures, annees, annee));
  const choix = document.getElementById('choix-annee');
  const boutons = [...conteneur.querySelectorAll('[data-annee]')];

  function afficher() {
    document.title = 'Mon année ' + annee + ' en BD — Bibliothèque BD d’Arnaud';
    document.getElementById('bilan-titre').textContent = 'Mon année ' + annee + ' en BD';
    choix.value = String(annee);
    document.getElementById('bilan-contenu').innerHTML = encart('Bilan ' + annee, () => bilanHTML(bilanAnnee(series, lectures, annee)));
    conteneur.querySelectorAll('[data-barre] i').forEach(i => i.classList.toggle('top', i.parentElement.dataset.barre === String(annee)));
    boutons.forEach(b => {
      if (b.dataset.annee !== String(annee)) { b.removeAttribute('aria-current'); return; }
      b.setAttribute('aria-current', 'true');
      // Le graphique défile sur les petits écrans : on y garde l'année choisie visible.
      const cadre = b.closest('.histo-defile');
      cadre.scrollLeft += b.getBoundingClientRect().left - cadre.getBoundingClientRect().left - (cadre.clientWidth - b.offsetWidth) / 2;
    });
  }
  function changer(a) {
    annee = a;
    history.replaceState(null, '', a === courante ? location.pathname : '?annee=' + a);
    afficher();
  }
  choix.addEventListener('change', () => changer(Number(choix.value)));
  boutons.forEach(b => b.addEventListener('click', () => changer(Number(b.dataset.annee))));
  afficher();
}

/* ---------- Démarrage ---------- */

async function demarrer() {
  initTheme();
  // Sur mobile, la navigation défile horizontalement : on garde l'onglet courant visible.
  const courant = document.querySelector('.main-nav [aria-current]');
  if (courant) courant.parentElement.scrollLeft = courant.offsetLeft - courant.parentElement.offsetLeft - 16;
  const page = document.body.dataset.page;
  const contenu = document.querySelector('main');
  let series, recos;
  try {
    // Recos demandées en même temps que le reste (BUG-04) ; facultatives hors de leur page.
    const avecRecos = ['stats', 'auteur', 'reco'].includes(page);
    const lecture = avecRecos ? chargerJSON('data/reco.json') : Promise.resolve([]);
    const [donnees, lues] = await Promise.all([chargerDonnees(), page === 'reco' ? lecture : lecture.catch(() => [])]);
    series = enrichirTout(donnees);
    if (avecRecos) {
      recos = lues;
      if (!Array.isArray(recos)) throw new Error('data/reco.json : une liste est attendue');
    }
  } catch (erreur) {
    afficherErreur(contenu, erreur, 'donnees');
    return;
  }
  try {
    if (page === 'collection') pageCollection(series);
    if (page === 'serie') pageSerie(series);
    if (page === 'stats') pageStats(series, recos);
    if (page === 'bilan') pageBilan(series);
    if (page === 'auteur') pageAuteur(series, recos);
    if (page === 'reco') pageReco(series, recos);
    afficherHorsLigne(contenu);
  } catch (erreur) {
    afficherErreur(contenu, erreur, 'affichage');
  }
}

document.addEventListener('DOMContentLoaded', demarrer);
window.addEventListener('load', enregistrerServiceWorker);
