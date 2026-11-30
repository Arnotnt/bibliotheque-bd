/* Maquette US-33 : transforme le rendu réel de serie.html et stats.html pour montrer
   les couvertures par tome. À charger après js/app.js, sur une copie du site.
   Les EAN et couvertures ci-dessous sont réels (Open Library au 2026-11-30) ;
   les tomes sans image montrent le repli prévu (numéro). */
(function () {
  const OL = ean => 'https://covers.openlibrary.org/b/isbn/' + ean + '-M.jpg';
  // serie_id → tome → { ean, titre, img }  (img absent = Open Library n'a rien)
  const T = {
    'undertaker': {
      1: { titre: "Le Mangeur d'or" }, 2: { titre: 'La Danse des vautours' }, 3: { titre: "L'Ogre de Sutter Camp" },
      4: { ean: '9782505068204', titre: "L'Ombre d'Hippocrate", img: true },
      5: { ean: '9782505075318', titre: "L'Indien blanc", img: true },
      6: { ean: '9782505083382', titre: 'Salvaje' },
      7: { ean: '9782505119753', titre: 'Mister Prairie' },
      8: { ean: '9782505127451', titre: 'Le Monde selon Oz' }
    },
    'le-scorpion': {
      14: { ean: '9782505089414', titre: "La Tombe d'un dieu", img: true },
      15: { ean: '9782505119975', titre: 'Le secret du Scorpion' }
    }
  };
  const info = (sid, n) => (T[sid] || {})[n] || {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function vignette(sid, n, cls) {
    const i = info(sid, n);
    const img = i.img ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + OL(i.ean) + '">' : '';
    return '<span class="vignette" aria-hidden="true"><span class="cell">' + n + '</span>' + img +
      (cls === 'serie' && i.img ? '<span class="pastille">' + n + '</span>' : '') + '</span>';
  }

  function pageSerie() {
    const sid = new URLSearchParams(location.search).get('id');
    document.querySelectorAll('.tome-row').forEach(row => {
      const cell = row.querySelector(':scope > .cell');
      if (!cell || cell.classList.contains('range')) return; // tranche « 9–20 » : laissée en case
      const n = parseInt(cell.textContent, 10);
      if (!n) return;
      cell.outerHTML = vignette(sid, n, 'serie');
      const titre = row.querySelector('.tome-titre');
      const i = info(sid, n);
      if (titre && !titre.querySelector('strong') && i.titre) {
        titre.querySelector('.num').insertAdjacentHTML('afterend', ' <strong>' + esc(i.titre) + '</strong>');
      }
    });
  }

  function pageAchats() {
    document.querySelectorAll('.achats li.envie').forEach(li => {
      const sid = new URLSearchParams(li.querySelector('h3 a').getAttribute('href').split('?')[1]).get('id');
      const grid = li.querySelector('.tomes-grid');
      if (!grid) return;
      const fiches = [...grid.querySelectorAll('li')].map(c => {
        const n = parseInt(c.textContent, 10);
        const i = info(sid, n);
        const lnp = c.classList.contains('st-lnp');
        return '<li class="fiche ' + (lnp ? 'st-lnp' : 'st-manquant') + '">' + vignette(sid, n, 'achat') +
          '<span class="num">T' + n + '</span>' +
          (i.titre ? '<span class="titre">' + esc(i.titre) + '</span>' : '<span class="titre inconnu">titre à trouver</span>') +
          (i.ean ? '<span class="ean">EAN ' + i.ean + '</span>' : '') +
          (lnp ? '<span class="deja-lu">déjà lu</span>' : '') + '</li>';
      }).join('');
      grid.outerHTML = '<ul class="fiches">' + fiches + '</ul>';
    });
  }

  function note(txt) {
    const main = document.querySelector('main');
    if (main && !document.querySelector('.note-maquette')) main.insertAdjacentHTML('afterbegin', '<p class="note-maquette">' + txt + '</p>');
  }

  function go() {
    if (document.querySelector('.tome-row')) { pageSerie(); note('<strong>Maquette US-33</strong> — les tomes en cartes, comme les séries de l’accueil (4 par ligne, 3 sur téléphone) ; numéro seul quand Open Library n’a pas d’image (T1 à T3 sans EAN, T6 à T8 trop récents).'); return true; }
    if (document.querySelector('.achats li.envie .tomes-grid')) { pageAchats(); note('<strong>Maquette US-33</strong> — chaque tome à acheter : couverture, numéro, titre et EAN à montrer au libraire. Couvertures et titres réels pour Undertaker et Le Scorpion seulement.'); return true; }
    return false;
  }
  const t = setInterval(() => { if (go()) clearInterval(t); }, 200);
  setTimeout(() => clearInterval(t), 5000);
})();
