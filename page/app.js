/* Affichage de la page de suivi. Les calculs sont dans moteur.js. */
"use strict";

// Adresse du fichier de données. En local : le fichier du projet. En ligne : celle du dépôt de données (à fixer).
const URL_DONNEES = "../donnees/deathlist.json";

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
// Podium à 4 marches : images de page\images (cercueil d'or, crâne d'argent, croix à l'envers de bronze, tombe violette).
const MEDAILLES = ["1re place : cercueil d'or", "2e place : crâne d'argent", "3e place : croix à l'envers de bronze", "4e place : tombe"];

// Description d'une époque : nom, barème et nombre de nominés par liste (demande de Gaël, 21/11/2026).
const descEpoque = ep => `${ep.libelle} : ${ep.bareme}. ${ep.noms_par_liste} nominés.`;
const esc = s =>String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const nb = x => (Math.round(x * 100) / 100).toLocaleString("fr-FR");
const pts = x => nb(x) + (Math.abs(x) >= 2 ? " points" : " point");
const dateFr = iso => { const [a, m, j] = iso.split("-"); return Number(j) + " " + MOIS[Number(m) - 1] + " " + a; };
const aujourdhuiIso = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

let PUBLIE, D, H, AUJ, ANNEE, EV; // PUBLIE : version publiée ; D : données affichées (publiées, ou brouillon en aperçu)

// ───────────── éléments réutilisés ─────────────

// Podium « qui glisse » (choix de Quentin) : les marches se remplissent dans l'ordre des rangs réels jusqu'au 4e ;
// à égalité, les joueurs partagent une marche et la suivante prend le rang d'après (1er, 2e ex aequo, puis 4e sur
// la 3e marche). L'étiquette et l'image (numérotée) suivent le vrai rang ; une marche sans personne n'est pas affichée.
// titre1 (facultatif) : étiquette de la carte du 1er, montrée sur téléphone seulement (ex. « Croque-mort en chef »).
function podium(lignes, valeur, titre1) {
  const rangs = [...new Set(lignes.map(l => l.rang))].filter(r => r <= 4).sort((a, b) => a - b);
  if (!rangs.length) return "";
  const marches = rangs.map(r => lignes.filter(l => l.rang === r));
  // « vedette » : sur téléphone, le 1er sur toute la largeur et les suivants côte à côte dessous (style.css)
  return `<div class="podium vedette" style="grid-template-columns:repeat(${marches.length},minmax(0,1fr))">${marches.map((ls, i) => {
    const r = ls[0].rang;
    return `<div class="marche r${i + 1}${i === 0 && titre1 ? " avec-titre" : ""}">
      <div class="med"><img src="images/podium_${r}.webp" alt="${MEDAILLES[r - 1]}" width="240" height="200" loading="lazy"></div>
      ${i === 0 && titre1 ? `<div class="titre1 sur-tel">${esc(titre1)}</div>` : ""}
      <div class="qui">${ls.map(l => esc(l.nom)).join(", ")}</div>
      <div class="combien"><span class="rg">${r}${r === 1 ? "er" : "e"}${ls.length > 1 ? " ex aequo" : ""}</span><span class="sep"> · </span><span class="v">${valeur(ls[0])}</span></div></div>`;
  }).join("")}</div>`;
}

// Texte différent sur PC et sur téléphone (style.css, sous 560 px)
function pcTel(pc, tel) { return `<span class="sur-pc">${pc}</span><span class="sur-tel">${tel}</span>`; }

// Une décimale toujours écrite (« 5,0 », « 4,2 ») : taux du Flair sur téléphone, choix de Quentin du 06/12/2026
const uneDec = x => x.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// tel (facultatif) : autre écriture du nombre sur téléphone
function barre(v, max, tel) {
  const pc = max > 0 ? Math.max(0, v) / max * 100 : 0;
  return `<div class="barre-val"><span class="v">${tel ? pcTel(nb(v), tel) : nb(v)}</span><span class="piste"><i style="width:${pc}%"></i></span></div>`;
}

function evo(e) {
  if (e == null) return `<span class="evo">·</span>`;
  if (e > 0) return `<span class="evo monte" title="monte de ${e} place(s)">▲ ${e}</span>`;
  if (e < 0) return `<span class="evo baisse" title="descend de ${-e} place(s)">▼ ${-e}</span>`;
  return `<span class="evo" title="même place">=</span>`;
}

// Titre de bloc : le jeu de mots en gros, ce que c'est exactement en petit entre parenthèses, et un « i »
// qui ouvre une bulle d'explication (survol, ou toucher sur téléphone). detail : HTML déjà échappé ; info : texte brut.
function titre(jeu, detail, info) {
  return esc(jeu) + (detail ? ` <small class="glose">(${detail})</small>` : "")
    + (info ? ` <span class="info" tabindex="0" role="note" aria-label="${esc(info)}" data-info="${esc(info)}">i</span>` : "");
}
// Bulle ouverte vers la gauche quand le « i » est dans la moitié droite de l'écran (pour ne pas sortir de la page).
function placerBulle(ev) {
  const i = ev.target.closest && ev.target.closest(".info"); if (!i) return;
  i.classList.toggle("vers-gauche", i.getBoundingClientRect().left > innerWidth / 2);
}
document.addEventListener("mouseover", placerBulle);
document.addEventListener("focusin", placerBulle);

function puces(id, options, actif) {
  return `<div class="puces" id="${id}">${options.map(([v, l]) =>
    `<button type="button" data-v="${esc(v)}" class="${String(v) === String(actif) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
}

function brancherPuces(id, rappel) {
  document.getElementById(id).addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b || b.disabled || b.dataset.v == null) return;
    rappel(b.dataset.v);
  });
}

// Sur téléphone seulement (style.css, sous 560 px) : choix « ◀ 2026 ▶ » qui remplace une rangée de puces.
// Ses boutons portent la valeur voisine : on le branche avec brancherPuces(id + "-pas", ...).
function pas(id, options, actif) {
  const i = options.findIndex(([v]) => String(v) === String(actif));
  const bt = (j, f, lib) => `<button type="button" aria-label="${lib}"${options[j] ? ` data-v="${esc(options[j][0])}"` : " disabled"}>${f}</button>`;
  return `<div class="pas" id="${id}-pas">${bt(i - 1, "◀", "précédent")}<b>${esc(options[i] ? options[i][1] : "")}</b>${bt(i + 1, "▶", "suivant")}</div>`;
}

// Sur téléphone : un tableau plus large que l'écran reçoit une ombre à droite et « fais glisser » dessous (style.css).
function reperesDefil() {
  document.querySelectorAll(".glisse-tab .defil").forEach(df => {
    const deborde = df.scrollWidth > df.clientWidth + 4;
    df.classList.toggle("deborde", deborde);
    const c1 = df.querySelector("tr > :first-child"); // la colonne Joueur, fixe, se cale juste après la colonne Rang
    if (c1 && c1.offsetWidth) df.style.setProperty("--l2", c1.offsetWidth + "px");
    const aide = df.nextElementSibling && df.nextElementSibling.classList.contains("glisse") ? df.nextElementSibling : null;
    if (deborde && !aide) df.insertAdjacentHTML("afterend", `<span class="glisse">fais glisser le tableau pour voir les autres colonnes →</span>`);
    if (!deborde && aide) aide.remove();
  });
}
addEventListener("resize", () => requestAnimationFrame(reperesDefil));

// Sur téléphone : avis de décès réduits aux 5 derniers, et bascule « Classement / Tableau de chasse » des archives.
let decesTout = false, vueHisto = 0;
document.addEventListener("click", ev => {
  const v = ev.target.closest(".voir-tout");
  if (v) {
    decesTout = !decesTout;
    v.closest("section").classList.toggle("tout", decesTout);
    v.textContent = decesTout ? "Montrer seulement les 5 derniers" : v.dataset.lib;
    return;
  }
  const b = ev.target.closest(".bascule button[data-b]");
  if (b) {
    vueHisto = Number(b.dataset.b);
    const g = b.parentNode.nextElementSibling;
    g.classList.remove("b0", "b1"); g.classList.add("b" + vueHisto);
    b.parentNode.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
  }
});

// Tracé lissé (interpolation cubique monotone, Fritsch-Carlson) : arrondi entre les points, sans jamais dépasser
// les valeurs réelles (pas de rang au-dessus du 1er ni de bosse inventée entre deux mois égaux).
function cheminLisse(p) {
  const r = v => Math.round(v * 10) / 10;
  if (p.length < 3) return "M" + p.map(([x, y]) => r(x) + " " + r(y)).join(" L");
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let chemin = "M" + r(p[0][0]) + " " + r(p[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    chemin += ` C${r(p[i][0] + h)} ${r(p[i][1] + m[i] * h)} ${r(p[i + 1][0] - h)} ${r(p[i + 1][1] - m[i + 1] * h)} ${r(p[i + 1][0])} ${r(p[i + 1][1])}`;
  }
  return chemin;
}

// Courbe à une seule série (le titre de la carte la nomme). points : [{x, y, info}].
// inverse : le rang 1 en haut.
function courbe(points, { inverse = false, yMin, yMax, entier = false } = {}) {
  const L = 900, Ht = 260, g = 40, d = 20, h = 18, b = 28;
  const ys = points.map(p => p.y);
  const lo = yMin != null ? yMin : Math.min(...ys), hi = yMax != null ? yMax : Math.max(...ys);
  const ecart = hi - lo || 1;
  const X = i => g + (points.length === 1 ? (L - g - d) / 2 : i * (L - g - d) / (points.length - 1));
  const Y = v => inverse ? h + (v - lo) / ecart * (Ht - h - b) : Ht - b - (v - lo) / ecart * (Ht - h - b);
  const pas = entier ? Math.max(1, Math.ceil(ecart / 5)) : ecart / 4;
  const graduations = [];
  for (let v = lo; v <= hi + 1e-9; v += pas) graduations.push(v);
  const id = "c" + Math.random().toString(36).slice(2);
  const svg = `<svg viewBox="0 0 ${L} ${Ht}" role="img" aria-label="courbe">
    ${graduations.map(v => `<line class="grille-l" x1="${g}" x2="${L - d}" y1="${Y(v)}" y2="${Y(v)}"/>
      <text class="axe" x="${g - 8}" y="${Y(v) + 4}" text-anchor="end">${nb(v)}</text>`).join("")}
    ${points.map((p, i) => `<text class="axe" x="${X(i)}" y="${Ht - 8}" text-anchor="middle">${esc(p.x)}</text>`).join("")}
    <path class="ligne" d="${cheminLisse(points.map((p, i) => [X(i), Y(p.y)]))}"/>
    ${points.map((p, i) => `<circle class="point" cx="${X(i)}" cy="${Y(p.y)}" r="4.5"/>`).join("")}
    <text class="etiq" x="${X(points.length - 1)}" y="${Y(points[points.length - 1].y) - 10}" text-anchor="middle">${nb(points[points.length - 1].y)}</text>
    ${points.map((p, i) => `<rect class="cible" data-i="${i}" x="${X(i) - (L - g - d) / Math.max(1, points.length - 1) / 2}" y="0" width="${(L - g - d) / Math.max(1, points.length - 1)}" height="${Ht}"/>`).join("")}
  </svg>`;
  setTimeout(() => {
    const boite = document.getElementById(id); if (!boite) return;
    const bulle = boite.querySelector(".infobulle"), s = boite.querySelector("svg");
    s.addEventListener("mousemove", ev => {
      const r = ev.target.closest(".cible"); if (!r) { bulle.style.display = "none"; return; }
      const i = Number(r.dataset.i), k = s.getBoundingClientRect().width / L;
      bulle.innerHTML = points[i].info; bulle.style.display = "block";
      bulle.style.left = X(i) * k + "px"; bulle.style.top = Y(points[i].y) * k + "px";
    });
    s.addEventListener("mouseleave", () => { bulle.style.display = "none"; });
  });
  return `<div class="graphe" id="${id}">${svg}<div class="infobulle"></div></div>`;
}

// Petite courbe du rang mois par mois (1er en haut), même échelle pour tous les joueurs.
function miniCourbe(rangs, nbJoueurs, nom) {
  const L = 300, Ht = 92, g = 20, d = 8, h = 8, b = 18;
  const X = i => g + i * (L - g - d) / Math.max(1, rangs.length - 1);
  const Y = r => h + (r - 1) / Math.max(1, nbJoueurs - 1) * (Ht - h - b);
  const der = rangs.length - 1;
  const rep = [1, Math.ceil(nbJoueurs / 2), nbJoueurs];
  return `<svg class="mini" viewBox="0 0 ${L} ${Ht}" role="img" aria-label="rang de ${esc(nom)} à la fin de chaque mois">
    ${rep.map(r => `<line class="grille-l" x1="${g}" x2="${L - d}" y1="${Y(r)}" y2="${Y(r)}"/><text class="axe" x="${g - 5}" y="${Y(r) + 3.5}" text-anchor="end">${r}</text>`).join("")}
    ${rangs.map((r, i) => `<text class="axe" x="${X(i)}" y="${Ht - 4}" text-anchor="middle">${MOIS[i][0].toUpperCase()}</text>`).join("")}
    <path class="ligne" d="${cheminLisse(rangs.map((r, i) => [X(i), Y(r)]))}"/>
    ${rangs.map((r, i) => `<circle class="${i === der ? "point" : "cible-mini"}" cx="${X(i)}" cy="${Y(r)}" r="${i === der ? 4 : 7}"><title>fin ${MOIS[i]} : ${r}${r === 1 ? "er" : "e"}</title></circle>`).join("")}
  </svg>`;
}

// Blocs enroulables : clic sur le titre ; état gardé dans le navigateur de chacun.
const REPLIS_DEFAUT = { montees: true, global: true, "a-aide": true, "a-reglages": true }; // Résurrections repliées par défaut (demande de Gaël, 21/11/2026)
const CLE_REPLIS = "deathlist.replis";
function lireReplis() { try { return JSON.parse(localStorage.getItem(CLE_REPLIS)) || {}; } catch (e) { return {}; } }
function appliquerReplis() {
  const memo = lireReplis();
  document.querySelectorAll("section.carte[data-sec]").forEach(s => {
    const k = s.dataset.sec;
    s.classList.toggle("replie", k in memo ? memo[k] : !!REPLIS_DEFAUT[k]);
    const h = s.querySelector(":scope > h2");
    if (h) { h.setAttribute("role", "button"); h.tabIndex = 0; h.setAttribute("aria-expanded", String(!s.classList.contains("replie"))); }
  });
}
function basculer(h) {
  const s = h.parentElement, memo = lireReplis();
  s.classList.toggle("replie");
  memo[s.dataset.sec] = s.classList.contains("replie");
  h.setAttribute("aria-expanded", String(!memo[s.dataset.sec]));
  try { localStorage.setItem(CLE_REPLIS, JSON.stringify(memo)); } catch (e) { /* mémoire refusée : vaut pour cette visite */ }
  reperesDefil(); // un tableau déplié peut déborder sur téléphone
}
document.addEventListener("click", ev => {
  if (ev.target.closest(".info")) return; // le « i » ouvre sa bulle sans enrouler le bloc
  const h = ev.target.closest("section.carte[data-sec] > h2"); if (h) basculer(h);
});
document.addEventListener("keydown", ev => {
  if (ev.target.closest && ev.target.closest(".info")) return;
  const h = ev.target.closest && ev.target.closest("section.carte[data-sec] > h2");
  if (h && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); basculer(h); }
});

// ───────────── onglet « Suivi global » ─────────────

function vueGlobale() {
  const et = H.find(e => e.annee === ANNEE);
  const decesAnnee = D.deces.filter(d => d.date.startsWith(String(ANNEE)) && d.date <= AUJ);
  const dernier = decesAnnee[decesAnnee.length - 1];
  const nbNommes = Object.keys(D.editions.find(e => e.annee === ANNEE).personnalites || {}).length;
  const dernierMois = EV.mois.length - 1;
  const maxP = Math.max(...et.principal.map(l => l.points));
  const maxD = Math.max(...et.annexe.map(l => l.deces));

  const parDeces = decesAnnee.slice().reverse().map((d, i) => {
    const qui = D.editions.find(e => e.annee === ANNEE).participants.filter(p => p.liste.includes(d.id)).map(p => p.joueurs[0]);
    const val = M.bareme(et.epoque, qui.length);
    return `<tr${i >= 5 ? ` class="plus"` : ""}><td class="num">${dateFr(d.date)}</td><td>${esc(d.nom)}</td><td>${qui.map(esc).join(", ")}</td><td class="num">${pts(val)}</td></tr>`;
  }).join("");

  return `
  <section class="kpis">
    <div class="tuile-kpi"><span class="lib">Croque-mort en chef</span><span class="val">${et.principal.filter(l => l.rang === 1).map(l => esc(l.nom)).join(", ")}</span><span class="note">${pts(et.principal[0].points)}</span></div>
    <div class="tuile-kpi"><span class="lib">Macchabées ${ANNEE}</span><span class="val">${decesAnnee.length} <small>sur ${nbNommes}</small></span><span class="note">personnalités nommées</span></div>
    <div class="tuile-kpi"><span class="lib">Dernier parti</span><span class="val" style="font-size:18px">${dernier ? esc(dernier.nom) : "aucun"}</span><span class="note">${dernier ? dateFr(dernier.date) : ""}</span></div>
    <div class="tuile-kpi"><span class="lib">Fossoyeurs ${ANNEE}</span><span class="val">${et.principal.length}</span><span class="note">listes de ${D.epoques.find(e => e.id === et.epoque).noms_par_liste} noms</span></div>
  </section>
  <!-- Téléphone seulement (choix de Quentin du 06/12/2026, maquette C) : les tuiles en un panneau, sans le 1er (déjà sur le podium) -->
  <section class="bref">
    <div class="bref-haut">
      <div><b class="gros">${decesAnnee.length}<small> / ${nbNommes}</small></b><span class="lib">macchabées ${ANNEE}</span>
        <span class="jauge"><i style="width:${nbNommes ? Math.round(decesAnnee.length / nbNommes * 100) : 0}%"></i></span></div>
      <div><b class="gros">${et.principal.length}</b><span class="lib">fossoyeurs</span><span class="note">listes de ${D.epoques.find(e => e.id === et.epoque).noms_par_liste} noms</span></div>
    </div>
    <div class="bref-bas"><span class="lib">Dernier parti</span> <b>${dernier ? esc(dernier.nom) : "aucun"}</b>${dernier ? ` <span class="note">· ${dateFr(dernier.date)}</span>` : ""}</div>
  </section>

  <div class="grille">
    <section class="carte glisse-tab" data-sec="classement">
      <h2>${titre("Classement des fossoyeurs", `classement ${ANNEE}${et.enCours ? ", en cours" : ""}`,
        `Points de l'année. ${D.epoques.find(e => e.id === et.epoque).bareme}. Égalité : nombre de décès, puis moyenne d'âge de la liste la plus basse (âge au 1er janvier). Évol. : places gagnées ou perdues depuis la fin du mois précédent.`)}</h2>
      ${podium(et.principal, l => pts(l.points), "Croque-mort en chef")}
      <div class="defil"><table>
        <thead><tr><th class="centre">${pcTel("Rang", "#")}</th><th>Joueur</th><th>${pcTel("Points", "Pts")}</th><th class="num">Décès</th><th class="num" title="âge moyen de la liste au 1er janvier">${pcTel("Âge moy.", "Âge")}</th><th class="centre" title="depuis la fin du mois précédent">${pcTel("Évol.", "Év.")}</th></tr></thead>
        <tbody>${et.principal.map(l => `<tr><td class="rang">${l.rang}</td><td>${esc(l.nom)}</td><td>${barre(l.points, maxP)}</td>
          <td class="num">${l.deces}</td><td class="num">${l.ageMoyen != null ? pcTel(nb(l.ageMoyen), Math.floor(l.ageMoyen)) : ""}</td>
          <td class="centre">${evo(EV.joueurs[l.joueur].ecarts[dernierMois])}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>

    <section class="carte glisse-tab" data-sec="annexe">
      <h2>${titre("Tableau de chasse", `classement ${ANNEE} au nombre de décès`,
        "Classement annexe : seul compte le nombre de personnes de la liste qui sont mortes cette année, sans les points.")}</h2>
      ${podium(et.annexe, l => l.deces + " décès")}
      <div class="defil"><table>
        <thead><tr><th class="centre">${pcTel("Rang", "#")}</th><th>Joueur</th><th>Décès</th></tr></thead>
        <tbody>${et.annexe.map(l => `<tr><td class="rang">${l.rang}</td><td>${esc(l.nom)}</td><td>${barre(l.deces, maxD)}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>
  </div>

  <section class="carte" data-sec="montees">
    <h2>${titre("Résurrections et mises en bière", `montées et descentes ${ANNEE}`,
      `▲ / ▼ : places gagnées ou perdues depuis la fin du mois précédent (le mois en cours compte jusqu'à aujourd'hui). La courbe suit le rang à la fin de chaque mois, 1er en haut, ${et.principal.length}e en bas ; survoler un point pour le détail. Meilleure place : à partir de février (en janvier, sans décès, l'ordre ne suit que l'âge des listes).`)}</h2>
    <div class="cases-joueurs">${et.principal.map(l => { const j = EV.joueurs[l.joueur], meilleur = Math.min(...j.rangs.slice(1));
      return `<div class="case-joueur">
        <div class="case-tete"><span class="place">${l.rang}<small>${l.rang === 1 ? "er" : "e"}</small></span>
          <span class="qui">${esc(l.nom)}</span>${evo(j.ecarts[dernierMois])}</div>
        ${miniCourbe(j.rangs, et.principal.length, l.nom)}
        <div class="sous">${pts(l.points)} · meilleure place : ${meilleur}${meilleur === 1 ? "er" : "e"}</div>
      </div>`; }).join("")}</div>
  </section>

  <section class="carte${decesTout ? " tout" : ""}" data-sec="deces">
    <h2>${titre("Avis de décès", `décès ${ANNEE} : ${decesAnnee.length}`,
      "Les personnalités nommées qui sont mortes cette année, la plus récente en haut. Valeur : points rapportés à chaque joueur qui l'avait nommée (selon le nombre de listes).")}</h2>
    <div class="defil"><table>
      <thead><tr><th class="num">Date</th><th>Personnalité</th><th>Nommée par</th><th class="num">Valeur</th></tr></thead>
      <tbody>${parDeces || `<tr><td colspan="4" class="vide">Aucun décès pour l'instant.</td></tr>`}</tbody>
    </table></div>
    ${decesAnnee.length > 5 ? `<button type="button" class="voir-tout" data-lib="Voir les ${decesAnnee.length} décès">${decesTout ? "Montrer seulement les 5 derniers" : `Voir les ${decesAnnee.length} décès`}</button>` : ""}
  </section>`;
}

// ───────────── onglet « Hall of fame » : trophées de l'année et records de toutes les éditions ─────────────
// Noms et définitions : demande de Gaël, 21/11/2026. Icônes : page\images\tr_<id>.webp (dessinées par Quentin ;
// tant que le fichier n'existe pas, la carte s'affiche sans icône).
const f1 = x => nb(x);
const TROPHEES = {
  gachette: ["Fou de la gâchette", "premier à ouvrir son compteur", "Le premier joueur dont une personnalité de la liste est morte dans l'année.", null],
  "peril-jeune": ["Le péril jeune", "liste la plus jeune", "La liste avec la moyenne d'âge la plus basse (âge au 1er janvier).", v => nb(v) + " ans de moyenne"],
  "old-timer": ["Old timer", "liste la plus âgée", "La liste avec la moyenne d'âge la plus élevée (âge au 1er janvier).", v => nb(v) + " ans de moyenne"],
  diplomatico: ["Diplomatico", "le plus de nationalités", "La liste avec le plus de nationalités différentes représentées.", v => v + " nationalités"],
  france: ["La France, et pas n'importe laquelle", "le plus de Français", "La liste avec le plus de personnalités françaises.", v => v + " Français"],
  orfevre: ["Chercheur d'or", "le plus de nominés solitaires", "La liste avec le plus de personnalités nommées par elle seule (2 points chacune).", v => v + " nominés solitaires"],
  "captain-obvious": ["Captain obvious", "le plus de nominés multiples", "La liste avec le plus de personnalités nommées dans plus de deux listes (1 point chacune).", v => v + " nominés multiples"],
  "we-can-do-it": ["We can do it !", "le plus de femmes", "La liste avec le plus de femmes nommées.", v => v + (v > 1 ? " femmes" : " femme")],
  "vieux-diesel": ["Vieux diesel", "dernier à ouvrir son compteur", "Le miroir de « Fou de la gâchette » : le joueur qui a ouvert son compteur le plus tard dans l'année (son premier décès est le plus tardif). Un joueur qui n'a encore rien marqué n'entre pas en compte.", null],
  quatrevingtdixplus5: ["90+5", "dernier à engranger des points", "Le joueur qui a marqué des points le plus récemment : il change à chaque nouveau décès.", null],
  // désactivé (hall.js, TROPHEE_DES_TROPHEES_ACTIF), gardé pour plus tard
  "trophee-des-trophees": ["Le trophée des trophées", "le plus de trophées remportés", "Le joueur qui détient le plus de trophées de l'année : une première place compte pour un trophée, ex aequo compris.", v => v + (v > 1 ? " trophées" : " trophée")],
};
const RECORDS = {
  "serial-faucheur": ["Serial faucheur", "le plus d'éditions gagnées de suite", "Le joueur qui a remporté le plus d'éditions consécutives (2018 et 2020 se suivent : pas d'édition 2019).", v => v + (v > 1 ? " éditions de suite" : " édition")],
  "maitre-de-la-mort": ["Le maître de la mort", "le plus d'éditions gagnées", "Le joueur qui a remporté le plus d'éditions.", v => v + (v > 1 ? " victoires" : " victoire")],
  "one-shot": ["One shot, one kill", "meilleur taux de réussite sur une édition", "Décès de la liste divisés par le nombre de noms de la liste, sur une seule édition.", v => nb(v * 100) + " %"],
  hitman: ["Hitman", "le plus de points sur une édition", "Le plus grand nombre de points marqués par un joueur sur une seule édition.", v => pts(v)],
  poulidor: ["Le Poulidor d'or", "meilleur score d'une 2e place", "Le meilleur score obtenu par un joueur classé deuxième.", v => pts(v)],
  "oeil-du-tigre": ["L'œil du tigre", "meilleur score d'une 3e place", "Le meilleur score obtenu par un joueur classé troisième.", v => pts(v)],
  "tombeau-ouvert": ["À tombeau ouvert", "décès le plus rapide", "Le joueur qui a nommé la personnalité morte le plus tôt dans l'année (jour et mois), toutes éditions confondues. Seul le record compte : un décès de l'année en cours n'y entre que s'il l'égale ou le bat.", null],
  "derniere-minute": ["Dernière minute", "décès le plus tardif", "Le joueur qui a nommé la personnalité morte le plus tard dans l'année (jour et mois), toutes éditions confondues. Seul le record compte : un décès de l'année en cours n'y entre que s'il l'égale ou le bat.", null],
  "youth-the-force": ["Youth the force", "liste gagnante la plus jeune", "La liste gagnante avec la moyenne d'âge la plus basse.", v => nb(v) + " ans de moyenne"],
  "strict-minimum": ["Strict minimum", "victoire avec le moins de points", "L'édition gagnée avec le moins de points.", v => pts(v)],
  "dream-team": ["Dream team", "meilleure performance d'équipe (ratio)", "Tous les joueurs d'une année ensemble : personnalités mortes dans l'année divisées par le nombre de noms différents nommés cette année-là (une personnalité nommée dans plusieurs listes ne compte qu'une fois). Années terminées seulement.", v => nb(v * 100) + " %"],
  "pas-de-quartier": ["Pas de quartier", "meilleure performance d'équipe (points)", "Tous les joueurs d'une année ensemble : le total de points le plus élevé. Années terminées seulement.", v => pts(v)],
};

// Identifiants dont l'icône existe dans page\images\ (à compléter quand Quentin livre les dessins).
const ICONES_HALL = new Set(["gachette", "vieux-diesel", "quatrevingtdixplus5", "peril-jeune", "old-timer", "diplomatico", "france", "orfevre", "captain-obvious", "we-can-do-it",
  "serial-faucheur", "maitre-de-la-mort", "one-shot", "hitman", "poulidor", "oeil-du-tigre", "derniere-minute", "tombeau-ouvert", "youth-the-force", "strict-minimum", "dream-team", "pas-de-quartier"]);

// Médaille d'un rang (or, argent, bronze, violet : mêmes couleurs que le podium de Suivi mortuaire) : cadre rond, fond
// de la couleur du métal, icône du trophée dans le disque. Sans icône : le numéro du rang. Forme « coupe » : une coupe
// fissurée de la couleur du rang (trophée des trophées).
function medaille(id, r, forme) {
  if (forme === "coupe") return `<div class="coupe"><img src="images/coupe_${r}.webp" alt="${MEDAILLES[r - 1]}" loading="lazy"></div>`;
  return `<div class="medaille m${r}"><img class="cadre" src="images/medaille_${r}.webp" alt="${MEDAILLES[r - 1]}" loading="lazy">
    ${ICONES_HALL.has(id) ? `<img class="tr" src="images/tr_${id}.webp" alt="" loading="lazy">` : `<span class="num-rang">${r}</span>`}</div>`;
}

// Trophée = même mise en page que « Classement des fossoyeurs » : podium « qui glisse » (or au centre et plus grand,
// jusqu'à la 4e place, ex aequo sur une même marche), puis flèche qui déroule le classement de tous les joueurs.
// Rangs à la compétition : les valeurs égales ont le même rang (1, 2, 2, 4...). `liste` est déjà triée, la meilleure d'abord.
function avecRangs(liste) {
  const cl = liste.map((x, i, a) => ({ ...x, rang: i > 0 && x.valeur === a[i - 1].valeur ? 0 : i + 1 }));
  cl.forEach((x, i) => { if (!x.rang) x.rang = cl[i - 1].rang; });
  return cl;
}

// Carte de classement commune aux trophées, aux records et au trophée des trophées. `lignes` : [{rang, nom (texte), val
// (texte), valSeule (texte quand plusieurs ex aequo, facultatif), podium (false : hors podium)}]. Options : sans (noms
// « pas encore »), colonne (titre de la colonne des noms), forme (« coupe »), vide (texte sans classement), max (nombre
// de lignes du classement complet).
function carteRang(id, meta, lignes, { sans = [], colonne = "Joueur", forme = "", vide = "Personne pour l'instant", max = 0 } = {}) {
  const [jeu, detail, info] = meta;
  const pod = lignes.filter(x => x.rang <= 4 && x.podium !== false);
  const marches = [...new Set(pod.map(x => x.rang))].map(r => pod.filter(x => x.rang === r));
  // deux marches seulement : l'or à gauche, l'argent à droite
  const podiumHtml = marches.length ? `<div class="podium${marches.length === 2 ? " duo" : ""}" style="grid-template-columns:repeat(${marches.length},minmax(0,1fr))">${marches.map((ls, i) => {
    const r = ls[0].rang;
    // seulement les noms sous la médaille (au plus 3, puis « + N autres ») ; la valeur et le détail sont dans le classement
    // complet, et en infobulle
    const un = [...new Set(ls.map(x => x.nom))]; // un joueur peut détenir un record deux fois (records de date)
    const long = un.length > 3 || (un.length > 2 && un.join(", ").length > 32);
    const noms = long ? un.slice(0, 2).map(esc).join(", ") + ` <small>+ ${un.length - 2} autres</small>` : un.map(esc).join(", ");
    const val = ls.length > 1 && ls[0].valSeule ? ls[0].valSeule : ls[0].val;
    const bulle = `${r}${r === 1 ? "er" : "e"}${ls.length > 1 ? " ex aequo" : ""} : ${ls.map(x => x.nom).join(", ")} (${val})`;
    return `<div class="marche r${i + 1}" title="${esc(bulle)}">
      <div class="medt">${medaille(id, r, forme)}</div>
      <div class="qui">${noms}</div></div>`;
  }).join("")}</div>` : `<p class="vide-t">${vide}</p>`;
  const vues = max && lignes.length > max ? lignes.slice(0, max) : lignes;
  const corps = vues.map(x => `<tr><td class="rang">${x.rang}</td><td>${esc(x.nom)}</td><td class="num">${esc(x.val)}</td></tr>`).join("")
    + (vues.length < lignes.length ? `<tr class="sans"><td class="rang">…</td><td colspan="2">${lignes.length - vues.length} autres lignes non affichées</td></tr>` : "")
    + sans.map(j => `<tr class="sans"><td class="rang">·</td><td>${esc(j)}</td><td class="num">pas encore</td></tr>`).join("");
  return `<section class="carte trophee"><h2>${titre(jeu, detail, info)}</h2>${podiumHtml}
    ${lignes.length ? `<details class="classement-t"><summary>Classement complet</summary>
      <div class="defil"><table><thead><tr><th class="centre">Rang</th><th>${colonne}</th><th class="num">Valeur</th></tr></thead><tbody>${corps}</tbody></table></div>
    </details>` : ""}</section>`;
}

// Vue du Hall of fame (tuiles « Vitrine », archives des trophées) : hall.js.

// ───────────── onglet « Archives » : les trois rubriques d'histoire, déplacées telles quelles ─────────────

function vueArchives() {
  return `<section class="carte" id="bloc-histo" data-sec="histo"></section>
  <section class="carte glisse-tab" id="bloc-global" data-sec="global"></section>
  <section class="carte glisse-tab" id="bloc-taux" data-sec="taux"></section>`;
}

function blocHistorique(annee) {
  const et = H.find(e => e.annee === Number(annee));
  const maxP = Math.max(...et.principal.map(l => l.points)) || 1;
  document.getElementById("bloc-histo").innerHTML = `
    <h2>${titre("Les archives du cimetière", "classements année par année",
      "Classement et tableau de chasse de chaque année. Les règles ont changé selon les époques (rappel sous les boutons). Pas d'édition en 2019.")}</h2>
    <div class="barre">${puces("p-histo", H.map(e => [e.annee, e.annee + (e.enCours ? " (en cours)" : "")]), annee)}
      ${pas("p-histo", H.map(e => [e.annee, e.annee + (e.enCours ? " (en cours)" : "")]), annee)}</div>
    <p class="sous">${esc(descEpoque(D.epoques.find(e => e.id === et.epoque)))}</p>
    <div class="bascule" role="tablist"><button type="button" data-b="0" class="${vueHisto ? "" : "on"}">Classement aux points</button><button type="button" data-b="1" class="${vueHisto ? "on" : ""}">Tableau de chasse</button></div>
    <div class="grille b${vueHisto}">
      <div class="sous-bloc"><h3>Classement des fossoyeurs <small class="glose">(points)</small></h3>${podium(et.principal, l => pts(l.points))}
        <table class="serre"><thead><tr><th class="centre">${pcTel("Rang", "#")}</th><th>Joueur</th><th>${pcTel("Points", "Pts")}</th><th class="num">Décès</th></tr></thead>
        <tbody>${et.principal.map(l => `<tr><td class="rang">${l.rang}</td><td>${esc(l.nom)}</td><td>${barre(l.points, maxP)}</td><td class="num">${l.deces}</td></tr>`).join("")}</tbody></table></div>
      <div class="sous-bloc"><h3>Tableau de chasse <small class="glose">(nombre de décès)</small></h3>${podium(et.annexe, l => l.deces + " décès")}
        <table class="serre"><thead><tr><th class="centre">${pcTel("Rang", "#")}</th><th>Joueur</th><th class="num">Décès</th></tr></thead>
        <tbody>${et.annexe.map(l => `<tr><td class="rang">${l.rang}</td><td>${esc(l.nom)}</td><td class="num">${l.deces}</td></tr>`).join("")}</tbody></table></div>
    </div>`;
  brancherPuces("p-histo", blocHistorique);
  brancherPuces("p-histo-pas", blocHistorique);
}

function blocGlobal() {
  const g = M.classementGlobal(H);
  const maxP = g[0].points;
  document.getElementById("bloc-global").innerHTML = `
    <h2>${titre("Le grand ossuaire", "total de toutes les années, année en cours comprise",
      "Les points ne se comparent pas d'une époque à l'autre (barèmes et longueur des listes différents) : ce total additionne des choses différentes. Victoires et podiums : années terminées seulement.")}</h2>
    <div class="tel-seul">${podium(g.map(c => ({ ...c, nom: c.joueur })), c => pts(c.points))}
      <ol class="ossuaire-tel">${g.map(c => `<li><details name="ossuaire"><summary><span class="rg">${c.rang}</span><span class="nom">${esc(c.joueur)}</span><b class="total">${nb(c.points)}<small> pts</small></b></summary>
        <div class="detail">${[[c.participations, "saison", "saisons"], [c.deces, "décès", "décès"], [c.victoires, "victoire", "victoires"], [c.podiums, "podium", "podiums"]].map(([v, un, plusieurs]) =>
          `<span${v ? "" : ` class="zero"`}><b>${v}</b> ${v > 1 ? plusieurs : un}</span>`).join("")}</div></details></li>`).join("")}</ol>
      <p class="sous legende">Touche un nom pour voir son détail. Victoires et podiums : années terminées seulement.</p></div>
    <div class="defil pc-seul"><table>
      <thead><tr><th class="centre">Rang</th><th>Joueur</th><th>Points</th><th class="num">Participations</th><th class="num">Décès</th><th class="num">Victoires</th><th class="num">Podiums</th></tr></thead>
      <tbody>${g.map(c => `<tr><td class="rang">${c.rang}</td><td>${esc(c.joueur)}</td><td>${barre(c.points, maxP)}</td>
        <td class="num">${c.participations}</td><td class="num">${c.deces}</td><td class="num">${c.victoires}</td><td class="num">${c.podiums}</td></tr>`).join("")}</tbody>
    </table></div>
`;
}

// « Toutes éditions » (essai du 01/12/2026) retiré à la demande de Gaël le 02/12/2026 : rubrique par époque seule.
let tauxEpoque = "epoque2", tauxCle = "tauxPoints";
function blocTaux() {
  const ep = D.epoques.find(e => e.id === tauxEpoque);
  const etats = H.filter(e => ep.annees.includes(e.annee));
  const t = M.classementTaux(etats, tauxCle);
  const max = Math.max(...t.map(c => c[tauxCle])) || 1;
  const quoi = tauxCle === "tauxPoints" ? "Points" : "Décès";
  // Téléphone (maquette du 06/12/2026) : époque sur deux lignes, barème juste dessous sans le nom de l'époque,
  // bascule « Points | Décès » à la place des deux pilules, en-têtes courts (« Saisons ») pour un tableau sans glisser.
  const [, epNom, epAnnees] = ep.libelle.match(/^(.*) \((.*)\)$/) || [, ep.libelle, ""];
  document.getElementById("bloc-taux").innerHTML = `
    <h2>${titre("Le flair du charognard", "taux de réussite par époque",
      `Points (ou décès) divisés par le nombre d'années jouées, époque par époque, car les règles changent d'une époque à l'autre. Pas de minimum de participations : un taux sur une ou deux années dépend beaucoup de l'année jouée.${etats.some(e => e.enCours) ? " L'année en cours est comptée." : ""}`)}</h2>
    <div class="barre">${puces("p-epoque", D.epoques.map(e => [e.id, e.libelle]), tauxEpoque)}
      ${pas("p-epoque", D.epoques.map(e => [e.id, e.libelle]), tauxEpoque)}
      <p class="sous tel-seul taux-desc">${esc(ep.bareme.replace(/^./, c => c.toUpperCase()))}. ${ep.noms_par_liste} nominés.</p>
      ${puces("p-cle", [["tauxPoints", "Points par participation"], ["tauxDeces", "Décès par participation"]], tauxCle)}
      <div class="tel-seul taux-choix"><span class="lib" id="lib-taux-cle">Par participation :</span>
        <div class="bascule" id="p-cle-tel" role="radiogroup" aria-labelledby="lib-taux-cle">${[["tauxPoints", "Points"], ["tauxDeces", "Décès"]].map(([v, l]) =>
          `<button type="button" role="radio" aria-checked="${v === tauxCle}" data-v="${v}" class="${v === tauxCle ? "on" : ""}">${l}</button>`).join("")}</div></div></div>
    <p class="sous pc-seul">${esc(descEpoque(ep))}</p>
    <div class="tel-seul">${podium(t.map(c => ({ ...c, nom: c.joueur })), c => `${uneDec(c[tauxCle])}&nbsp;${tauxCle === "tauxPoints" ? "pts" : "décès"} par&nbsp;saison`)}</div>
    <div class="defil"><table>
      <thead><tr><th class="centre">${pcTel("Rang", "#")}</th><th>Joueur</th><th>${pcTel(`${quoi} par participation`, `${quoi}<small>par participation</small>`)}</th><th class="num">${pcTel("Participations", "Saisons")}</th></tr></thead>
      <tbody>${t.map(c => `<tr><td class="rang">${c.rang}</td><td>${esc(c.joueur)}</td><td>${barre(c[tauxCle], max, uneDec(c[tauxCle]))}</td><td class="num">${c.participations}</td></tr>`).join("")}</tbody>
    </table></div>
`;
  brancherPuces("p-epoque", v => { tauxEpoque = v; blocTaux(); });
  brancherPuces("p-epoque-pas", v => { tauxEpoque = v; blocTaux(); });
  reperesDefil();
  brancherPuces("p-cle", v => { tauxCle = v; blocTaux(); });
  brancherPuces("p-cle-tel", v => { tauxCle = v; blocTaux(); });
  const b = document.querySelector("#bloc-taux .pas b");
  if (b && epAnnees) b.innerHTML = `${esc(epNom)}<small>${esc(epAnnees)}</small>`;
}

// ───────────── onglet « Suivi par joueur » ─────────────

let joueurChoisi = null;
function vueJoueur() {
  const tous = [...new Set(H.flatMap(e => e.principal.map(l => l.joueur)))].sort((a, b) => a.localeCompare(b, "fr"));
  if (!joueurChoisi) joueurChoisi = tous.includes("Gaël") ? "Gaël" : tous[0];
  return `<section class="carte"><label class="barre">Joueur
      <select id="choix-joueur">${tous.map(j => `<option${j === joueurChoisi ? " selected" : ""}>${esc(j)}</option>`).join("")}</select></label>
    </section><div id="fiche" style="display:grid;gap:16px"></div>`;
}

function fiche() {
  const j = joueurChoisi;
  const parcours = M.parcoursJoueur(H, j);
  const finies = parcours.filter(p => !p.enCours);
  const meilleur = finies.length ? Math.min(...finies.map(p => p.rang)) : null;
  const courant = parcours.find(p => p.annee === ANNEE);
  const couronnes = finies.filter(p => p.rang === 1).length, podiums = finies.filter(p => p.rang <= 3).length;
  const er = r => r + (r === 1 ? "er" : "e");
  let html = `<section class="kpis">
    <div class="tuile-kpi"><span class="lib">Saisons de chasse</span><span class="val">${parcours.length}</span><span class="note">${parcours.map(p => p.annee).join(", ")}</span></div>
    <div class="tuile-kpi"><span class="lib">Couronnes mortuaires</span><span class="val">${couronnes}</span><span class="note">podiums : ${podiums}</span></div>
    <div class="tuile-kpi"><span class="lib">Meilleur rang</span><span class="val">${meilleur != null ? meilleur : "·"}</span><span class="note">années terminées</span></div>
    <div class="tuile-kpi"><span class="lib">${ANNEE}</span><span class="val">${courant ? courant.rang + "<small>" + (courant.rang === 1 ? "er" : "e") + " / " + courant.participants + "</small>" : "·"}</span><span class="note">${courant ? pts(courant.points) : "ne joue pas cette année"}</span></div>
  </section>
  <!-- Téléphone seulement (choix de Quentin du 06/12/2026, maquette D) : les 4 tuiles en un panneau, comme sur Suivi mortuaire -->
  <section class="bref">
    <div class="bref-haut">
      <div><span class="lib">${ANNEE}</span><b class="gros">${courant ? er(courant.rang) + `<small> / ${courant.participants}</small>` : "·"}</b>
        <span class="note">${courant ? pts(courant.points) + ", " + courant.deces + " décès" : "ne joue pas cette année"}</span></div>
      <div><span class="lib">Meilleur rang</span><b class="gros">${meilleur != null ? er(meilleur) : "·"}</b><span class="note">années terminées</span></div>
    </div>
    <div class="bref-bas"><b>${parcours.length}</b> saison${parcours.length > 1 ? "s" : ""} de chasse <span class="note">(${parcours[0].annee} à ${parcours[parcours.length - 1].annee})</span>
      · <b>${couronnes}</b> couronne${couronnes > 1 ? "s" : ""} · <b>${podiums}</b> podium${podiums > 1 ? "s" : ""}</div>
  </section>
  <section class="carte" data-sec="j-parcours"><h2>${titre("Carrière funèbre", `${esc(j)}, toutes ses années`,
    "Rang, points et décès de chaque année jouée. Rang annexe : rang au tableau de chasse (nombre de décès). Un badge signale une année jouée en liste commune.")}</h2><div class="defil"><table>
    <thead><tr><th>Année</th><th class="num">Rang</th><th class="num">${pcTel("Points", "Pts")}</th><th class="num">Décès</th><th class="num">${pcTel("Rang annexe", "Chasse")}</th></tr></thead>
    <tbody>${parcours.map(p => `<tr${p.enCours ? ` class="en-cours"` : ""}><td>${p.annee}${p.enCours ? pcTel(" (en cours)", "<small>en cours</small>") : ""}${p.nom !== j ? ` <span class="badge neutre">${esc(p.nom)}</span>` : ""}</td>
      <td class="num">${pcTel(`${p.rang} / ${p.participants}`, `<b>${p.rang}</b>/${p.participants}`)}</td><td class="num">${nb(p.points)}</td><td class="num">${p.deces}</td><td class="num">${p.rangAnnexe}</td></tr>`).join("")}</tbody>
  </table></div></section>`;

  if (M.aJoueDeuxAnneesDeSuite(H, j)) {
    html += `<section class="carte" data-sec="j-rang"><h2>${titre("Rang dans l'au-delà", `${esc(j)}, année par année`,
      "Le rang se compare mieux que les points d'une époque à l'autre. Années sans édition ou non jouées : absentes.")}</h2>
      ${courbe(parcours.map(p => ({ x: String(p.annee), y: p.rang, info: `<b>${p.annee}</b> : ${p.rang}${p.rang === 1 ? "er" : "e"} sur ${p.participants}, ${pts(p.points)}` })), { inverse: true, yMin: 1, entier: true })}</section>`;
  } else {
    html += `<section class="bandeau info">La courbe d'évolution apparaît quand un joueur a joué deux années de suite.</section>`;
  }

  if (courant) {
    const ev = EV.joueurs[j];
    html += `<section class="carte" data-sec="j-points"><h2>${titre("Récolte moribonde", `${esc(j)} ${ANNEE}, fin de chaque mois`,
      "Points cumulés à la fin de chaque mois ; le mois en cours compte jusqu'à aujourd'hui. Survoler un point pour le détail.")}</h2>
      ${courbe(EV.mois.map((m, i) => ({ x: MOIS[m.mois - 1], y: ev.points[i], info: `<b>fin ${MOIS[m.mois - 1]}</b> : ${pts(ev.points[i])}, ${ev.rangs[i]}${ev.rangs[i] === 1 ? "er" : "e"}` })), { yMin: 0 })}
    </section>`;
    const et = H.find(e => e.annee === ANNEE);
    const ligne = et.principal.find(l => l.joueur === j);
    const ed = D.editions.find(e => e.annee === ANNEE);
    const perso = ed.personnalites;
    const nomin = {}; ed.participants.forEach(p => p.liste.forEach(id => { nomin[id] = (nomin[id] || 0) + 1; }));
    const liste = ed.participants.find(p => p.joueurs[0] === j).liste;
    const morts = M.decesDeLAnnee(D, ANNEE, AUJ);
    // Téléphone seulement (choix de Quentin du 06/12/2026, maquette D) : « déjà partis » (le plus récent en haut) puis « encore en vie »,
    // une ligne de deux étages par nom, sans tableau à faire glisser
    const dateMort = id => morts[id] && morts[id].date;
    const partis = liste.filter(dateMort).sort((a, b) => dateMort(b).localeCompare(dateMort(a))), vivants = liste.filter(id => !dateMort(id));
    const details = id => { const p = perso[id]; return [esc(p.pays || ""), p.age != null ? p.age + " ans" : "", nomin[id] + (nomin[id] > 1 ? " listes" : " liste")].filter(Boolean).join(" · "); };
    const telListe = `<div class="tel-seul liste-tel">
      <div class="groupe"><span class="lib">Déjà partis · ${partis.length}</span><b>${pts(ligne.points)}</b></div>
      ${partis.map(id => `<div class="perso"><span class="mort">${esc(perso[id].nom)}</span><b>+${nb(M.bareme(et.epoque, nomin[id]))}</b>
        <span class="note">☠ ${dateFr(dateMort(id)).replace(/ \d{4}$/, "")} · ${details(id)}</span></div>`).join("") || `<p class="note">Personne pour l'instant.</p>`}
      <div class="groupe"><span class="lib">Encore en vie · ${vivants.length}</span><span class="note">vaut si mort</span></div>
      ${vivants.map(id => `<div class="perso"><span>${esc(perso[id].nom)}</span><b>${nb(M.bareme(et.epoque, nomin[id]))}</b>
        <span class="note">${details(id)}</span></div>`).join("") || `<p class="note">Plus personne.</p>`}
      <p class="sous">Ce que vaut un nom dépend du nombre de listes qui le nomment.</p></div>`;
    html += `<section class="carte" data-sec="j-liste"><h2>${titre("Liste noire", `${esc(j)} ${ANNEE}`,
      "Les personnalités nommées, barrées quand elles sont mortes. Âge : au 1er janvier. Listes : nombre de joueurs qui ont nommé la personne ; la valeur (points si elle meurt) en dépend.")}</h2>${telListe}<div class="defil pc-seul"><table>
      <thead><tr><th>Personnalité</th><th>Pays</th><th class="num">Âge</th><th class="num">Listes</th><th class="num">Valeur</th><th>Décès</th></tr></thead>
      <tbody>${liste.map(id => { const p = perso[id], mort = morts[id] && morts[id].date;
        return `<tr><td class="${mort ? "mort" : ""}">${esc(p.nom)}</td><td>${esc(p.pays || "")}</td><td class="num">${p.age != null ? p.age : ""}</td>
          <td class="num">${nomin[id]}</td><td class="num">${nb(M.bareme(et.epoque, nomin[id]))}</td><td>${mort ? "☠ " + dateFr(mort) : ""}</td></tr>`; }).join("")}</tbody>
    </table></div><p class="sous pc-seul">${ligne.deces} décès, ${pts(ligne.points)}. « Listes » : nombre de joueurs qui ont nommé la personne ; la valeur en dépend.</p></section>`;
  }
  html += `<section class="carte" id="bloc-arch-listes" data-sec="j-archives"></section>`;
  document.getElementById("fiche").innerHTML = html;
  blocArchivesListes();
  appliquerReplis();
}

// Archives des listes personnelles : la liste de chaque année passée, avec les décès annoncés dans l'année
// (pas de date : seulement mort ou pas). Demande de Gaël, 21/11/2026.
let archiveAnnee = null;
function blocArchivesListes() {
  const j = joueurChoisi;
  const annees = D.editions.filter(e => e.participants.some(p => p.joueurs[0] === j && p.liste_archive)).map(e => e.annee).sort((a, b) => b - a);
  const sec = document.getElementById("bloc-arch-listes");
  if (!annees.length) { sec.style.display = "none"; return; }
  sec.style.display = "";
  if (!annees.includes(Number(archiveAnnee))) archiveAnnee = annees[0];
  const e = D.editions.find(x => x.annee === Number(archiveAnnee));
  const p = e.participants.find(x => x.joueurs[0] === j);
  const liste = p.liste_archive, morts = liste.filter(x => x.mort).length;
  const ages = liste.map(x => x.age), moy = ages.reduce((s, a) => s + a, 0) / ages.length;
  const avecPays = liste.some(x => x.pays);
  const ep = D.epoques.find(x => x.id === e.epoque);
  sec.innerHTML = `<h2>${titre("Les anciennes listes noires", `${esc(j)}, année par année`,
    "La liste personnelle de chaque année passée, barrée quand la personne est morte dans l'année. Seuls comptent les décès annoncés dans l'année (pas de date). Âge : celui indiqué dans la liste de l'année.")}</h2>
    <div class="barre">${puces("p-arch", annees.map(a => [a, String(a)]), archiveAnnee)}</div>
    <p class="sous">${esc(ep.libelle)}${p.liste_commune_avec ? ` · liste commune avec ${esc(p.liste_commune_avec)}` : ""}</p>
    <div class="defil"><table>
      <thead><tr><th>Personnalité</th>${avecPays ? "<th>Pays</th>" : ""}<th class="num">Âge</th><th>Décès</th></tr></thead>
      <tbody>${liste.map(x => `<tr><td class="${x.mort ? "mort" : ""}">${esc(x.nom)}</td>${avecPays ? `<td>${esc(x.pays || "")}</td>` : ""}<td class="num">${x.age}</td><td>${x.mort ? "☠ annoncé" : ""}</td></tr>`).join("")}</tbody>
    </table></div>
    <p class="sous">${e.annee} : ${morts} décès annoncé${morts > 1 ? "s" : ""} sur ${liste.length} noms, âge moyen de la liste ${nb(moy)} ans.</p>`;
  brancherPuces("p-arch", v => { archiveAnnee = v; blocArchivesListes(); appliquerReplis(); });
}

// ───────────── navigation ─────────────

function afficher() {
  const onglet = { "#joueur": "joueur", "#archives": "archives", "#hall": "hall", "#admin": "admin" }[location.hash] || "global";
  document.querySelectorAll("nav.menu a").forEach(a => a.toggleAttribute("aria-current", a.dataset.onglet === onglet));
  document.body.dataset.onglet = onglet; // mise en page téléphone propre à Suivi mortuaire et Archives (style.css)
  if (onglet === "admin") {
    document.getElementById("titre").textContent = "La morgue (administration)";
    rendreAdmin();
  } else if (onglet === "global") {
    document.getElementById("titre").textContent = "Suivi mortuaire";
    document.getElementById("contenu").innerHTML = vueGlobale();
    appliquerReplis();
  } else if (onglet === "hall") {
    document.getElementById("titre").textContent = "Hall of fame";
    document.getElementById("contenu").innerHTML = vueHall();
    blocArchivesTrophees();
    brancherHall();
    appliquerReplis();
  } else if (onglet === "archives") {
    document.getElementById("titre").textContent = "Les archives";
    document.getElementById("contenu").innerHTML = vueArchives();
    blocHistorique(ANNEE);
    blocGlobal();
    blocTaux();
    appliquerReplis();
  } else {
    document.getElementById("titre").textContent = "Fiche du fossoyeur";
    document.getElementById("contenu").innerHTML = vueJoueur();
    document.getElementById("choix-joueur").addEventListener("change", ev => { joueurChoisi = ev.target.value; fiche(); });
    fiche();
  }
  if (onglet !== "admin" && D !== PUBLIE) {
    document.getElementById("contenu").insertAdjacentHTML("afterbegin",
      `<section class="bandeau att"><b>Aperçu :</b> tu vois tes modifications non publiées. Les joueurs voient encore la version publiée. <a href="#admin">Retour à la morgue</a></section>`);
  }
  document.querySelectorAll("nav.menu a[aria-current]").forEach(a => a.setAttribute("aria-current", "page"));
  reperesDefil();
}

// Calcule tout ce que la page affiche à partir d'un jeu de données (publié, ou brouillon en aperçu), puis réaffiche.
function installer(donnees) {
  D = donnees;
  // Année suivie : la plus récente qui a des joueurs, sans dépasser l'année en cours (une année préparée à l'avance attend son tour).
  const anneeAuj = Number(AUJ.slice(0, 4));
  const avecJoueurs = D.editions.filter(e => e.participants.length).map(e => e.annee);
  const passees = avecJoueurs.filter(a => a <= anneeAuj);
  ANNEE = passees.length ? Math.max(...passees) : Math.max(...avecJoueurs);
  H = M.historique(D, AUJ);
  EV = M.evolutionMensuelle(D, ANNEE, AUJ);
  const dernier = D.deces.filter(d => d.date <= AUJ).map(d => d.date).sort().pop();
  document.getElementById("sous-titre").textContent = "Données à jour au " + (dernier ? dateFr(dernier) : "1er janvier") + " (dernier décès compté)"
    + (D !== PUBLIE ? " · aperçu du brouillon" : "");
  afficher();
}

const M = window.Moteur;
Theme.remplirSelecteur(document.getElementById("theme"));
fetch(URL_DONNEES, { cache: "no-store" })
  .then(r => { if (!r.ok) throw new Error("fichier de données introuvable (" + r.status + ")"); return r.json(); })
  .then(donnees => {
    PUBLIE = donnees;
    AUJ = aujourdhuiIso();
    installer(donneesAffichees());
    window.addEventListener("hashchange", afficher);
  })
  .catch(e => {
    document.getElementById("titre").textContent = "Impossible de charger les données";
    document.getElementById("contenu").innerHTML = `<section class="bandeau att">${esc(e.message)}. En local, ouvrir la page avec LANCER_LA_PAGE.bat (un double-clic sur index.html ne suffit pas).</section>`;
  });
