/* Onglet « Test » : trois propositions de mise en page du Hall of fame, à montrer à Gaël (22/11/2026).
   Chargé après app.js : réutilise ses fonctions (medaille, avecRangs, titre, esc, puces...) et les mêmes données.
   À retirer (ce fichier, test_hall.css, l'onglet dans index.html et dans afficher() d'app.js) une fois le choix fait. */

// ───── données communes ─────
// Une entrée par trophée ou record : {id, jeu, detail, info, forme, lignes:[{rang, nom, val}], sans, marches:[{rang, noms, val}]}
function entreeHall(id, meta, lignes, opts = {}) {
  const [jeu, detail, info] = meta;
  const pod = lignes.filter(x => x.rang <= 4 && x.podium !== false);
  const marches = [...new Set(pod.map(x => x.rang))].map(r => pod.filter(x => x.rang === r))
    .map(ls => ({ rang: ls[0].rang, noms: ls.map(x => x.nom), val: ls.length > 1 && ls[0].valSeule ? ls[0].valSeule : ls[0].val }));
  return { id, jeu, detail, info, forme: opts.forme || "", lignes, sans: opts.sans || [], marches, colonne: opts.colonne || "Joueur", max: opts.max || 0 };
}

function donneesTrophees(annee, dateLimite) {
  const T = M.trophees(D, annee, dateLimite);
  const ed = D.editions.find(e => e.annee === annee);
  const liste = T.map(t => {
    const meta = TROPHEES[t.id], fmt = meta[3];
    const valTxt = (x, seule) => fmt ? fmt(x.valeur) : (seule ? dateFr(x.detail.match(/\d{4}-\d{2}-\d{2}/)[0]) : x.detail.replace(/\d{4}-\d{2}-\d{2}/, dateFr));
    const cl = avecRangs(t.classement);
    const sans = ed.participants.map(p => p.joueurs[0]).filter(j => !cl.some(x => x.joueur === j));
    return entreeHall(t.id, meta, cl.map(x => ({ rang: x.rang, nom: x.joueur, val: valTxt(x), valSeule: valTxt(x, true) })), { sans });
  });
  const n = {};
  ed.participants.forEach(p => { n[p.joueurs[0]] = 0; });
  T.forEach(t => t.gagnants.forEach(g => { n[g.joueur] = (n[g.joueur] || 0) + 1; }));
  const tri = Object.keys(n).map(j => ({ joueur: j, valeur: n[j] })).sort((a, b) => b.valeur - a.valeur || a.joueur.localeCompare(b.joueur, "fr"));
  const meta = TROPHEES["trophee-des-trophees"];
  const tdt = entreeHall("trophee-des-trophees", meta, avecRangs(tri).map(x => ({ rang: x.rang, nom: x.joueur, val: meta[3](x.valeur), podium: x.valeur > 0 })), { forme: "coupe" });
  // qui a gagné quoi (médailles des vainqueurs du trophée des trophées)
  const parJoueur = {};
  liste.forEach(e => e.lignes.filter(x => x.rang === 1).forEach(x => { (parJoueur[x.nom] = parJoueur[x.nom] || []).push(e); }));
  return { liste, tdt, parJoueur };
}

function donneesRecords() {
  return M.records(D, H, AUJ).map(r => {
    const meta = RECORDS[r.id], fmt = meta[3];
    const cl = avecRangs(r.classement || []);
    const lignes = cl.map(x => r.dates
      ? { rang: x.rang, nom: x.nom, val: `${dateFr(x.date)} · ${x.joueurs.join(", ")}` }
      : { rang: x.rang, nom: x.joueur === String(x.annee) ? "Année " + x.annee : x.joueur + (x.annee ? ` (${x.annee})` : ""), val: fmt(x.valeur) + (x.detail ? " · " + x.detail : ""), podium: x.valeur > 0 });
    return entreeHall(r.id, meta, lignes, { colonne: r.dates ? "Personnalité" : "Joueur", max: r.dates ? 20 : 0 });
  });
}

// Classement complet d'une entrée (tableau)
function tableauComplet(e) {
  const vues = e.max && e.lignes.length > e.max ? e.lignes.slice(0, e.max) : e.lignes;
  const corps = vues.map(x => `<tr${x.rang === 1 ? ' class="tete"' : ""}><td class="rang">${x.rang}</td><td>${esc(x.nom)}</td><td class="num">${esc(x.val)}</td></tr>`).join("")
    + (vues.length < e.lignes.length ? `<tr class="sans"><td class="rang">…</td><td colspan="2">${e.lignes.length - vues.length} autres lignes non affichées</td></tr>` : "")
    + e.sans.map(j => `<tr class="sans"><td class="rang">·</td><td>${esc(j)}</td><td class="num">pas encore</td></tr>`).join("");
  return `<table><thead><tr><th class="centre">Rang</th><th>${e.colonne}</th><th class="num">Valeur</th></tr></thead><tbody>${corps}</tbody></table>`;
}

// Noms courts : « A, B » ou « A, B + 3 autres »
function nomsCourts(noms, n = 2) {
  return noms.length > n + 1 ? noms.slice(0, n).map(esc).join(", ") + ` <small class="autres">+ ${noms.length - n} autres</small>` : noms.map(esc).join(", ");
}
const pastille = r => `<span class="pt m${Math.min(r, 4)}"></span>`;
const TXT_TROPHEES = "Les trophées de l'année en cours. Ils changent de main au fil des décès et seront remis à zéro à chaque nouvelle année.";
const TXT_RECORDS = "Records de toutes les éditions terminées. L'année en cours n'y entre qu'une fois finie, sauf les deux records de date (décès le plus tardif et le plus rapide).";

// ───── Proposition 1 : « Vitrine » ─────
// Le trophée des trophées en vedette, puis une tuile par trophée avec seulement le gagnant (grosse médaille, nom,
// valeur) et les 2e / 3e en une ligne. Clic sur une tuile : le podium complet s'ouvre dans une fenêtre.
let ENTREES_P1 = {};

function tuileP1(e) {
  ENTREES_P1[e.id] = e;
  const [m1, m2, m3] = e.marches;
  const suivants = [m2, m3].filter(Boolean).map(m => `<span class="grp">${pastille(m.rang)}${nomsCourts(m.noms, 1)}</span>`).join(`<span class="sep">·</span>`);
  return `<button type="button" class="tuile-tr" data-id="${e.id}" title="Voir le classement complet">
    <div class="ic">${medaille(e.id, 1, e.forme)}</div>
    <div class="nom-tr">${esc(e.jeu)}</div>
    <div class="glose-tr">${e.detail}</div>
    ${m1 ? `<div class="gagnant">${nomsCourts(m1.noms)}</div><div class="valeur">${esc(m1.val)}</div>` : `<div class="gagnant libre">Personne pour l'instant</div>`}
    ${suivants ? `<div class="suivants">${suivants}</div>` : ""}
  </button>`;
}

function vedetteP1(d) {
  const [m1, ...reste] = d.tdt.marches;
  if (!m1) return "";
  const armoires = m1.noms.map(n => `<div class="armoire"><b>${esc(n)}</b><div class="mini-med">${(d.parJoueur[n] || []).map(e =>
    `<span title="${esc(e.jeu)}">${medaille(e.id, 1)}</span>`).join("")}</div></div>`).join("");
  return `<div class="vedette">
    <div class="coupe-v">${medaille("trophee-des-trophees", 1, "coupe")}</div>
    <div class="txt-v">
      <div class="nom-tr">Le trophée des trophées <small>(le plus de trophées remportés)</small></div>
      <div class="gagnant-v">${m1.noms.map(esc).join(" & ")}</div>
      <div class="valeur">${esc(m1.val)}${m1.noms.length > 1 ? " chacun" : ""}</div>
      ${reste.length ? `<div class="suivants">${reste.map(m => `<span class="grp">${pastille(m.rang)}${nomsCourts(m.noms, 2)}&nbsp;<small>(${esc(m.val)})</small></span>`).join(`<span class="sep">·</span>`)}</div>` : ""}
    </div>
    <div class="armoires">${armoires}</div>
  </div>`;
}

function vueHallP1() {
  ENTREES_P1 = {};
  const d = donneesTrophees(ANNEE, AUJ);
  setTimeout(brancherP1);
  return `<section class="carte p1" data-sec="t-trophees">
      <h2>${titre("Les trophées", `année ${ANNEE}, remis en jeu chaque année`, TXT_TROPHEES)}</h2>
      ${vedetteP1(d)}
      <div class="vitrine">${d.liste.map(tuileP1).join("")}</div>
    </section>
    <section class="carte p1" data-sec="t-records">
      <h2>${titre("Les records", "toutes éditions confondues", TXT_RECORDS)}</h2>
      <div class="vitrine">${donneesRecords().map(tuileP1).join("")}</div>
    </section>
    <dialog id="fen-p1" class="fen"></dialog>`;
}

function brancherP1() {
  const fen = document.getElementById("fen-p1"); if (!fen) return;
  document.querySelectorAll(".tuile-tr").forEach(b => b.addEventListener("click", () => {
    const e = ENTREES_P1[b.dataset.id];
    fen.innerHTML = `<button type="button" class="fermer" aria-label="Fermer">×</button>
      ${carteRang(e.id, [e.jeu, e.detail, e.info], e.lignes, { sans: e.sans, forme: e.forme, colonne: e.colonne, max: e.max })}
      <p class="explic">${esc(e.info)}</p>`;
    const det = fen.querySelector("details"); if (det) det.setAttribute("open", "");
    fen.querySelector(".fermer").onclick = () => fen.close();
    fen.showModal();
  }));
  fen.addEventListener("click", ev => { if (ev.target === fen) fen.close(); });
}

// ───── Proposition 2 : « Palmarès » ─────
// Tableau d'honneur : une ligne par trophée (petite médaille, nom, ce que c'est), puis trois colonnes or / argent /
// bronze avec le nom ET la valeur. Clic sur une ligne : le classement complet se déroule.
function ligneP2(e, classe = "") {
  const cases = [0, 1, 2].map(i => {
    const m = e.marches[i];
    if (!m) return `<div class="place vide-p">–</div>`;
    const rangTxt = m.rang !== i + 1 || m.noms.length > 1 ? `<span class="rg">${m.rang}${m.rang === 1 ? "er" : "e"}${m.noms.length > 1 ? " ex aequo" : ""}</span>` : "";
    return `<div class="place">${pastille(m.rang)}<div><b>${nomsCourts(m.noms)}</b><small>${esc(m.val)}${rangTxt ? " · " + rangTxt : ""}</small></div></div>`;
  }).join("");
  return `<details class="ligne-p ${classe}">
    <summary>
      <div class="tr-nom"><div class="ic">${medaille(e.id, 1, e.forme)}</div><div><b>${esc(e.jeu)}</b><small>${e.detail}</small></div></div>
      ${cases}
      <span class="chev">▸</span>
    </summary>
    <div class="deplie"><p class="explic">${esc(e.info)}</p><div class="defil">${tableauComplet(e)}</div></div>
  </details>`;
}

function enteteP2() {
  return `<div class="entete-p"><div>Trophée</div>
    <div><img src="images/podium_1.webp" alt=""> 1re marche</div><div><img src="images/podium_2.webp" alt=""> 2e marche</div><div><img src="images/podium_3.webp" alt=""> 3e marche</div><div></div></div>`;
}

function vueHallP2() {
  const d = donneesTrophees(ANNEE, AUJ);
  return `<section class="carte p2" data-sec="t-trophees">
      <h2>${titre("Les trophées", `année ${ANNEE}, remis en jeu chaque année`, TXT_TROPHEES)}</h2>
      <div class="palmares">${enteteP2()}${ligneP2(d.tdt, "star")}${d.liste.map(e => ligneP2(e)).join("")}</div>
    </section>
    <section class="carte p2" data-sec="t-records">
      <h2>${titre("Les records", "toutes éditions confondues", TXT_RECORDS)}</h2>
      <div class="palmares">${enteteP2()}${donneesRecords().map(e => ligneP2(e)).join("")}</div>
    </section>`;
}

// ───── Proposition 3 : « Projecteur » ─────
// À gauche la liste de tous les trophées et records (petite médaille, nom, gagnant) ; à droite un seul trophée à la
// fois, en grand : explication en clair, podium avec les valeurs, classement complet ouvert.
let ENTREES_P3 = {}, choixP3 = "trophee-des-trophees";

function itemP3(e) {
  ENTREES_P3[e.id] = e;
  const m1 = e.marches[0];
  return `<button type="button" class="item-p3${e.id === choixP3 ? " on" : ""}" data-id="${e.id}">
    <span class="ic">${medaille(e.id, 1, e.forme)}</span>
    <span class="t"><b>${esc(e.jeu)}</b><small>${m1 ? nomsCourts(m1.noms, 1) : "personne pour l'instant"}</small></span></button>`;
}

function sceneP3(e) {
  const marches = e.marches.map((m, i) => `<div class="marche r${i + 1}">
      <div class="medt">${medaille(e.id, m.rang, e.forme)}</div>
      <div class="qui">${nomsCourts(m.noms, 3)}</div>
      <div class="combien">${m.rang}${m.rang === 1 ? "er" : "e"}${m.noms.length > 1 ? " ex aequo" : ""} · ${esc(m.val)}</div></div>`).join("");
  return `<div class="tete-scene"><div class="grand-ic">${medaille(e.id, 1, e.forme)}</div>
      <div><div class="titre-scene">${esc(e.jeu)}</div><div class="glose-tr">${e.detail}</div><p class="explic">${esc(e.info)}</p></div></div>
    ${marches ? `<div class="podium${e.marches.length === 2 ? " duo" : ""}" style="grid-template-columns:repeat(${e.marches.length},minmax(0,1fr))">${marches}</div>` : `<p class="vide-t">Personne pour l'instant</p>`}
    ${e.lignes.length ? `<h3 class="sous-t">Classement complet</h3><div class="defil">${tableauComplet(e)}</div>` : ""}`;
}

function vueHallP3() {
  ENTREES_P3 = {};
  const d = donneesTrophees(ANNEE, AUJ), rec = donneesRecords();
  setTimeout(brancherP3);
  return `<section class="carte p3" data-sec="t-hall">
    <h2>${titre("Trophées et records", `année ${ANNEE} et toutes éditions`, "Choisis un trophée ou un record dans la liste pour voir son podium et son classement complet.")}</h2>
    <div class="projecteur">
      <nav class="liste-p3">
        <div class="groupe">Trophées ${ANNEE}</div>
        ${itemP3(d.tdt)}${d.liste.map(itemP3).join("")}
        <div class="groupe">Records</div>
        ${rec.map(itemP3).join("")}
      </nav>
      <div class="scene" id="scene-p3"></div>
    </div></section>`;
}

function brancherP3() {
  const scene = document.getElementById("scene-p3"); if (!scene) return;
  const montrer = id => {
    choixP3 = id;
    scene.innerHTML = sceneP3(ENTREES_P3[id]);
    document.querySelectorAll(".item-p3").forEach(b => b.classList.toggle("on", b.dataset.id === id));
  };
  document.querySelectorAll(".item-p3").forEach(b => b.addEventListener("click", () => {
    montrer(b.dataset.id);
    if (innerWidth < 860) scene.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  montrer(ENTREES_P3[choixP3] ? choixP3 : Object.keys(ENTREES_P3)[0]);
}

// ───── l'onglet « Test » ─────
let choixTest = "p1";
const PROPS_TEST = {
  p1: ["1. Vitrine", "le trophée des trophées en vedette, puis une tuile par trophée avec seulement le gagnant ; clic sur une tuile pour le podium complet.", vueHallP1],
  p2: ["2. Palmarès", "un tableau d'honneur : une ligne par trophée, l'or, l'argent et le bronze avec leurs valeurs ; clic sur une ligne pour le classement complet.", vueHallP2],
  p3: ["3. Projecteur", "la liste des trophées à gauche, un seul trophée à la fois en grand à droite, avec son explication et son classement.", vueHallP3],
};

function vueTest() {
  const [, desc, vue] = PROPS_TEST[choixTest];
  return `<section class="bandeau test-choix"><b>Page d'essai :</b> trois façons de ranger le Hall of fame, avec les mêmes données.
      Essaie les trois, puis dis à Quentin laquelle tu préfères (ou ce qu'il faudrait mélanger).
      <div class="barre">${puces("p-test", Object.keys(PROPS_TEST).map(k => [k, PROPS_TEST[k][0]]), choixTest)}</div>
      <div class="desc-test">${esc(desc)}</div></section>` + vue();
}

function brancherTest() {
  brancherPuces("p-test", v => { choixTest = v; afficher(); });
}
