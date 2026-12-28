/* Maquette « L'étagère » (proposition de look complet, 2026-12-29), pas du code de production.
   À exécuter dans la console de l'accueil ou d'une page série du site : remplace le contenu de la page. */
(async () => {
  const d = await chargerDonnees();
  const series = enrichirTout(d);
  document.querySelectorAll('link[rel=stylesheet],style').forEach(e => e.remove());
  const police = document.createElement('link');
  police.rel = 'stylesheet';
  police.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Londrina+Solid:wght@300;400;900&display=swap';
  document.head.append(police);
  const css = document.createElement('style');
  css.textContent = `
  :root{--mur:#DDE6E3;--encre:#17223B;--gris:#4C5870;--bois:#C58A4A;--chant:#8F5E2B;--rouge:#C4321E;--papier:#FFFFFF;--soleil:#F4BE37}
  *{box-sizing:border-box}
  body{margin:0;background:var(--mur);color:var(--encre);font:16px/1.45 'Atkinson Hyperlegible',system-ui,sans-serif}
  a{color:inherit;text-decoration:none}
  .c{max-width:1240px;margin:0 auto;padding:0 28px}
  header{background:var(--encre);color:#fff}
  header .c{display:flex;align-items:center;gap:32px;min-height:76px}
  .nom{font:900 32px/1 'Londrina Solid';letter-spacing:.025em;text-transform:uppercase}
  nav{display:flex;gap:26px;margin-left:auto;font-size:16px}
  nav a{padding:12px 0;border-bottom:4px solid transparent}
  nav a.ici{border-color:var(--soleil);font-weight:700}
  .court{display:none}
  .outils{display:flex;align-items:center;gap:14px;padding-top:26px}
  .outils input{flex:1;max-width:460px;height:48px;border:2px solid var(--encre);background:var(--papier);padding:0 16px;font:inherit;color:inherit;border-radius:3px}
  .outils button{height:48px;padding:0 18px;border:2px solid var(--encre);background:none;font:inherit;font-weight:700;color:inherit;border-radius:3px}
  .outils p{margin:0 0 0 auto;color:var(--gris)}
  h2{font:900 36px/1.05 'Londrina Solid';letter-spacing:.02em;text-transform:uppercase;margin:34px 0 0}
  /* Rayon du haut : les séries à 10, de face */
  .vedettes{display:grid;grid-template-columns:repeat(8,1fr);gap:16px;align-items:end;margin-top:18px;padding:0 12px;border-bottom:14px solid var(--bois);box-shadow:0 5px 0 var(--chant)}
  .vedettes img,.face{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;background:var(--encre)}
  .vedettes a:nth-child(3n+2) img{aspect-ratio:3/4.25}.vedettes a:nth-child(4n+3) img{aspect-ratio:3/3.8}
  /* Rayons : une couverture de face, puis les tranches des autres tomes */
  .rayons{--h:148px;--bande:62px;list-style:none;margin:22px 0 60px;padding:0 12px;display:flex;flex-wrap:wrap;gap:0 22px;
    background:repeating-linear-gradient(to bottom,transparent 0 calc(var(--h) + 14px),var(--bois) 0 calc(var(--h) + 26px),var(--chant) 0 calc(var(--h) + 31px),transparent 0 calc(var(--h) + 31px + var(--bande)))}
  .rayons li{height:calc(var(--h) + 31px + var(--bande));padding-top:14px;min-width:112px}
  .livres{height:var(--h);display:flex;align-items:flex-end;gap:1px;width:calc(109px + var(--n)*16px);max-width:100%}
  .livres .face{width:109px;height:var(--h);flex:none;color:#fff;display:flex;align-items:center;justify-content:center;font:900 30px 'Londrina Solid';position:relative;overflow:hidden}
  .livres .face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .t{flex:0 1 15px;min-width:0;position:relative;height:calc(var(--h) - 4px);display:flex;align-items:flex-end;justify-content:center;padding-bottom:7px;color:#fff;font:400 12px/1 'Londrina Solid'}
  .t::before{content:"";position:absolute;left:0;right:0;top:12px;height:3px;background:currentColor;opacity:.55}
  .t.clair{color:var(--encre)}
  .t.lnp{background:none!important;border:2px solid var(--gris);color:var(--gris)}
  .t.manquant{background:none!important;border:2px dashed var(--rouge);border-bottom:0;color:var(--rouge)}
  .t.manquant::before,.t.lnp::before{display:none}
  .t.alire::after{content:"";position:absolute;top:-10px;left:4px;width:8px;height:30px;background:var(--rouge);clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)}
  .etiq{margin-top:26px;padding:0 2px;line-height:1.2;width:min-content;min-width:100%}
  .etiq b{font:400 19px/1.05 'Londrina Solid';display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .etiq span{font-size:13px;color:var(--gris)}
  .cle{display:flex;flex-wrap:wrap;gap:6px 22px;margin:14px 0 0;color:var(--gris);font-size:14px}
  .cle i{display:inline-block;width:11px;height:18px;margin-right:7px;vertical-align:-4px}
  /* Page série */
  .une{display:grid;grid-template-columns:330px 1fr;gap:52px;padding-top:40px;align-items:end}
  .une>.face{width:100%}
  .une h1{font:900 clamp(56px,10vw,132px)/.88 'Londrina Solid';margin:0 0 14px;letter-spacing:.005em;text-transform:uppercase;overflow-wrap:anywhere}
  .une p{margin:0 0 6px;font-size:18px}.une .gris{color:var(--gris)}
  .avis{display:flex;gap:26px;align-items:center;margin-top:30px;max-width:640px}
  .avis strong{font:900 104px/.8 'Londrina Solid';color:var(--rouge)}
  .avis q{font-size:22px;line-height:1.4;quotes:none}
  .tomes{list-style:none;margin:44px 0 60px;padding:0 12px;display:grid;grid-template-columns:repeat(8,1fr);gap:0 16px}
  .tomes .face{color:#fff;display:flex;align-items:center;justify-content:center;font:900 52px 'Londrina Solid';position:relative}
  .tomes .face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .tomes .manquant .face{background:none!important;border:3px dashed var(--rouge);border-bottom:0;color:var(--rouge)}
  .tomes .lnp .face{background:none!important;border:3px solid var(--gris);border-bottom:0;color:var(--gris)}
  .planche{height:19px;margin:0 -8px;background:linear-gradient(var(--bois) 0 14px,var(--chant) 0)}
  .tomes li:not(:last-child) .planche{margin-right:-16px}
  .tomes b{display:block;margin-top:12px;font:400 19px/1.1 'Londrina Solid'}
  .tomes span{font-size:14px;color:var(--gris)}.tomes .manquant span{color:var(--rouge);font-weight:700}
  @media(max-width:700px){
    .c{padding:0 16px}header .c{flex-wrap:wrap;gap:0 18px;padding-top:14px}.nom{font-size:28px;width:100%}nav{margin:0;width:100%;justify-content:space-between;gap:0}nav a{padding:10px 0}
    .long{display:none}.court{display:inline}
    .outils{padding-top:16px;gap:10px}.outils input{min-width:0}.outils p{display:none}
    h2{font-size:29px;margin-top:22px}
    .vedettes{grid-template-columns:repeat(8,128px);overflow-x:auto;gap:12px;margin:12px -16px 0;padding:0 16px;scrollbar-width:none}
    .rayons{--h:124px;margin:18px -16px 40px;padding:0 16px;gap:0 14px}.livres{width:calc(92px + var(--n)*14px)}.livres .face{width:92px}.rayons li{min-width:92px;max-width:100%}.t{flex-basis:13px;font-size:10px}
    .une{grid-template-columns:132px 1fr;gap:18px;padding-top:22px;align-items:start}.une h1{font-size:42px}.une p{font-size:15px}
    .avis{grid-column:1/-1;margin-top:4px;gap:18px}.avis strong{font-size:78px}.avis q{font-size:18px}
    .tomes{grid-template-columns:repeat(3,1fr);gap:20px 12px;padding:0;margin-top:26px}
    .tomes li:not(:last-child) .planche{margin-right:-8px}
  }`;
  document.head.append(css);

  /* Couleur de tranche : relevée à l'œil sur la couverture ; le vrai site la calculerait une fois avec un script. */
  const TEINTES = { blacksad: '#2A1A18', asterix: '#E9C437', 'achille-talon': '#C3272B', aquablue: '#7FA9A3', 'blake-et-mortimer': '#D9622B',
    blueberry: '#B4512E', 'boule-et-bill': '#2E86C8', cedric: '#1F7A68', cyborgs: '#3C4650', 'death-note-black-edition': '#111318',
    'dans-la-tete-de-sherlock-holmes': '#6B3A1E', 'gaston-lagaffe': '#D8D2C2', 'lanfeust-de-troy': '#2C67A8', 'lanfeust-des-etoiles': '#1E5C70',
    'lanfeust-odyssey': '#C98A1C', 'l-histoire-secrete': '#A4541C', 'habemus-bastard': '#4C4A55', undertaker: '#1D6E78', rip: '#57594F',
    'les-5-terres': '#4D3A22', 'le-scorpion': '#8E2A1C', 'boule': '#2E86C8', tintin: '#C4321E', xiii: '#26303F', yakari: '#D88A34',
    'spirou-et-fantasio': '#D23B2A', okko: '#7A2430', 'tyler-cross': '#C7A33B', 'saint-seiya-time-odyssey': '#23408E', 'lucky-luke-dargaud': '#E0B32E' };
  const AUTRES = ['#365B7E', '#8A3B2E', '#2F6B57', '#B9822F', '#5B4A78', '#3D4756'];
  const teinte = s => TEINTES[s.id] || AUTRES[[...s.id].reduce((n, c) => n + c.charCodeAt(0), 0) % AUTRES.length];
  const claire = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 150; };
  const grand = u => u.replace('-M.jpg', '-L.jpg');
  const voulu = s => s.possedes > 0 && !s.achat_arrete && !s.regard;
  const lien = s => 'serie.html?id=' + s.id;
  const img = (u, l) => u ? '<img class="cover-img" alt="" referrerpolicy="no-referrer" src="' + esc(l ? grand(u) : u) + '">' : '';
  const entete = '<header><div class="c"><a class="nom" href="index.html">La bibliothèque d’Arnaud</a><nav>' +
    [['Collection', 'Collection'], ['Tableau de bord', 'Tableau'], ['Bilan', 'Bilan'], ['Recommandations', 'Recos']].map((x, i) =>
      '<a href="#"' + (i ? '' : ' class="ici"') + '><span class="long">' + x[0] + '</span><span class="court">' + x[1] + '</span></a>').join('') + '</nav></div></header>';

  if (document.body.dataset.page === 'collection') {
    const dix = series.filter(s => s.note === 10);
    const groupe = s => {
      const fond = teinte(s), clair = claire(fond) ? ' clair' : '';
      const vus = s.tomes.filter(t => t.statut !== 'manquant' || voulu(s));
      const tranches = vus.slice(1).map(t => '<span class="t ' + t.statut + clair + '" style="background:' + fond + '">' + t.tome + '</span>').join('');
      return '<li><a href="' + lien(s) + '"><div class="livres" style="--n:' + (vus.length - 1) + '"><div class="face" style="background:' + fond + '">' + esc(initiales(s.titre)) + img(s.couverture) + '</div>' + tranches + '</div>' +
        '<div class="etiq"><b>' + esc(s.titre) + '</b><span>' + s.note + ' sur 10</span></div></a></li>';
    };
    document.body.innerHTML = entete + '<main class="c"><div class="outils"><input placeholder="Titre ou auteur" aria-label="Rechercher"><button>Filtrer et trier</button><p>67 séries, 313 albums</p></div>' +
      '<h2>Mes dix sur dix</h2><div class="vedettes">' + dix.map(s => '<a href="' + lien(s) + '">' + (img(s.couverture, true) || '<div class="face"></div>') + '</a>').join('') + '</div>' +
      '<h2>Toute la collection</h2><p class="cle"><span><i style="background:#1D6E78"></i>dans ma bibliothèque</span><span><i style="border:2px solid var(--gris)"></i>lu ailleurs</span>' +
      '<span><i style="border:2px dashed var(--rouge)"></i>il me manque</span><span><i style="background:var(--rouge);width:9px;clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)"></i>pas encore lu</span></p>' +
      '<ul class="rayons">' + series.map(groupe).join('') + '</ul></main>';
  } else {
    const s = series.find(x => x.id === new URLSearchParams(location.search).get('id'));
    const mots = { lu: 'Lu', alire: 'À lire', lnp: 'Lu ailleurs', manquant: 'Il me manque' };
    document.body.innerHTML = entete + '<main class="c"><section class="une"><div class="face">' + img(s.couverture, true).replace('<img', '<img style="width:100%;height:100%;object-fit:cover"') + '</div><div><h1>' + esc(s.titre) + '</h1>' +
      '<p>' + esc(s.auteurs.join(' et ')) + '</p><p class="gris">' + esc(s.editeur) + ', ' + s.parus + ' tomes parus, ' + esc(s.statut) + '</p></div>' +
      '<div class="avis" style="grid-column:1/-1"><strong>' + s.note + '</strong><q>' + esc(s.avis || '') + '</q></div></section>' +
      '<ol class="tomes">' + s.tomes.map(t => '<li class="' + t.statut + '"><div class="face" style="background:' + teinte(s) + '">' + t.tome + img(t.couverture) + '</div><div class="planche"></div>' +
      '<b>' + t.tome + '. ' + esc((t.album && t.album.titre) || 'Tome ' + t.tome) + '</b><span>' + mots[t.statut] + '</span></li>').join('') + '</ol></main>';
    if (innerWidth > 700) document.querySelector('.une > div:nth-child(2)').append(document.querySelector('.avis'));
  }
  await document.fonts.ready;
})();
