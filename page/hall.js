/* Onglet « Hall of fame », mise en page « Vitrine » (choix de Gaël, 01/12/2026, parmi les 3 propositions du 22/11/2026) :
   une tuile par trophée ou record avec le gagnant ; clic sur une tuile : podium et classement complet dans une fenêtre.
   Chargé après app.js : réutilise ses fonctions (medaille, avecRangs, carteRang, titre, esc, puces...) et ses données. */

// Trophée des trophées : désactivé à la demande de Gaël (01/12/2026) : trop tôt pour qu'il ait du sens, et beaucoup de
// trophées s'excluent entre eux (jeune / vieux, français / international...). Passer à true pour le remettre en vedette.
const TROPHEE_DES_TROPHEES_ACTIF = false;

// ───── données ─────
// Une entrée par trophée ou record : {id, jeu, detail, info, forme, lignes:[{rang, nom, val}], sans, marches:[{rang, noms, val}]}
function entreeHall(id, meta, lignes, opts = {}) {
  const [jeu, detail, info] = meta;
  const pod = lignes.filter(x => x.rang <= 4 && x.podium !== false);
  const marches = [...new Set(pod.map(x => x.rang))].map(r => pod.filter(x => x.rang === r))
    .map(ls => ({ rang: ls[0].rang, noms: [...new Set(ls.map(x => x.nom))], val: ls.length > 1 && ls[0].valSeule ? ls[0].valSeule : ls[0].val }));
  return { id, jeu, detail, info, forme: opts.forme || "", lignes, sans: opts.sans || [], marches, colonne: opts.colonne || "Joueur", max: opts.max || 0 };
}

function donneesTrophees(annee, dateLimite) {
  const T = M.trophees(D, annee, dateLimite);
  const ed = D.editions.find(e => e.annee === annee);
  const liste = T.map(t => {
    const meta = TROPHEES[t.id], fmt = meta[3];
    // trophées « date » : « Nom de la personnalité, date » ; à égalité (plusieurs joueurs), la date seule
    const valTxt = (x, seule) => fmt ? fmt(x.valeur) : (seule ? dateFr(x.detail.match(/\d{4}-\d{2}-\d{2}/)[0]) : x.detail.replace(/\d{4}-\d{2}-\d{2}/, dateFr));
    const cl = avecRangs(t.classement);
    const sans = ed.participants.map(p => p.joueurs[0]).filter(j => !cl.some(x => x.joueur === j));
    return entreeHall(t.id, meta, cl.map(x => ({ rang: x.rang, nom: x.joueur, val: valTxt(x), valSeule: valTxt(x, true) })), { sans });
  });
  let tdt = null;
  const parJoueur = {};
  if (TROPHEE_DES_TROPHEES_ACTIF) {
    const n = {};
    ed.participants.forEach(p => { n[p.joueurs[0]] = 0; });
    T.forEach(t => t.gagnants.forEach(g => { n[g.joueur] = (n[g.joueur] || 0) + 1; }));
    const tri = Object.keys(n).map(j => ({ joueur: j, valeur: n[j] })).sort((a, b) => b.valeur - a.valeur || a.joueur.localeCompare(b.joueur, "fr"));
    const meta = TROPHEES["trophee-des-trophees"];
    tdt = entreeHall("trophee-des-trophees", meta, avecRangs(tri).map(x => ({ rang: x.rang, nom: x.joueur, val: meta[3](x.valeur), podium: x.valeur > 0 })), { forme: "coupe" });
    // qui a gagné quoi (médailles des vainqueurs du trophée des trophées)
    liste.forEach(e => e.lignes.filter(x => x.rang === 1).forEach(x => { (parJoueur[x.nom] = parJoueur[x.nom] || []).push(e); }));
  }
  return { liste, tdt, parJoueur };
}

function donneesRecords() {
  return M.records(D, H, AUJ).map(r => {
    const meta = RECORDS[r.id], fmt = meta[3];
    if (r.dates) {
      // records de date (demande de Gaël, 01/12/2026) : le joueur en titre, la personnalité en sous-titre ; seuls les
      // détenteurs du record sont listés (une ligne par joueur et par décès)
      const perso = [...new Set((r.classement || []).map(x => `${x.nom} (${x.date.slice(0, 4)})`))].join(", ");
      const jourMois = r.classement && r.classement.length ? dateFr(r.classement[0].date).replace(/ \d{4}$/, "") : "";
      const lignes = (r.classement || []).flatMap(x => x.joueurs.map(j => ({ rang: 1, nom: j, val: `${x.nom}, ${dateFr(x.date)}`, valSeule: `${perso}, ${jourMois}` })));
      return entreeHall(r.id, meta, lignes);
    }
    const cl = avecRangs(r.classement || []);
    const lignes = cl.map(x => ({ rang: x.rang, nom: x.joueur === String(x.annee) ? "Année " + x.annee : x.joueur + (x.annee ? ` (${x.annee})` : ""), val: fmt(x.valeur) + (x.detail ? " · " + x.detail : ""), podium: x.valeur > 0 }));
    return entreeHall(r.id, meta, lignes);
  });
}

// ───── affichage ─────
// Noms courts : « A, B » ou « A, B + 3 autres »
function nomsCourts(noms, n = 2) {
  return noms.length > n + 1 ? noms.slice(0, n).map(esc).join(", ") + ` <small class="autres">+ ${noms.length - n} autres</small>` : noms.map(esc).join(", ");
}
const pastille = r => `<span class="pt m${Math.min(r, 4)}"></span>`;

let ENTREES_HALL = {}, numEntree = 0;

function tuile(e) {
  const cle = "e" + (++numEntree);
  ENTREES_HALL[cle] = e;
  const [m1, m2, m3] = e.marches;
  const suivants = [m2, m3].filter(Boolean).map(m => `<span class="grp">${pastille(m.rang)}${nomsCourts(m.noms, 1)}</span>`).join(`<span class="sep">·</span>`);
  return `<button type="button" class="tuile-tr" data-cle="${cle}" title="Voir le classement complet">
    <div class="ic">${medaille(e.id, 1, e.forme)}</div>
    <div class="nom-tr">${esc(e.jeu)}</div>
    <div class="glose-tr">${e.detail}</div>
    ${m1 ? `<div class="gagnant">${nomsCourts(m1.noms)}</div><div class="valeur">${esc(m1.val)}</div>` : `<div class="gagnant libre">Personne pour l'instant</div>`}
    ${suivants ? `<div class="suivants">${suivants}</div>` : ""}
  </button>`;
}

// Trophée des trophées en vedette (seulement si TROPHEE_DES_TROPHEES_ACTIF).
function vedette(d) {
  if (!d.tdt) return "";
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

function vitrineTrophees(annee, dateLimite) {
  const d = donneesTrophees(annee, dateLimite);
  return vedette(d) + `<div class="vitrine">${d.liste.map(tuile).join("")}</div>`;
}

let archiveTrophees = null;
function vueHall() {
  ENTREES_HALL = {}; numEntree = 0;
  const eds = D.editions.filter(e => e.personnalites && e.annee < ANNEE).map(e => e.annee).sort((a, b) => b - a);
  return `<section class="carte vitr" data-sec="h-trophees">
      <h2>${titre("Les trophées", `année ${ANNEE}, remis en jeu chaque année`,
        "Les trophées de l'année en cours. Ils changent de main au fil des décès et seront remis à zéro à chaque nouvelle année. Clic sur un trophée : son podium et son classement complet.")}</h2>
      ${vitrineTrophees(ANNEE, AUJ)}
    </section>
    <section class="carte vitr" data-sec="h-records">
      <h2>${titre("Les records", "toutes éditions confondues",
        "Records de toutes les éditions terminées. L'année en cours n'y entre qu'une fois finie, sauf les deux records de date (décès le plus rapide et le plus tardif), où un décès de l'année entre s'il égale ou bat le record. Clic sur un record : son classement complet.")}</h2>
      <div class="vitrine">${donneesRecords().map(tuile).join("")}</div>
    </section>
    ${eds.length ? `<section class="carte vitr" data-sec="h-archives-trophees" id="bloc-arch-trophees"></section>` : ""}
    <dialog id="fen-hall" class="fen"></dialog>`;
}

// Archives des trophées : les années terminées, à partir de 2026 (visible dès que 2027 commence).
function blocArchivesTrophees() {
  const sec = document.getElementById("bloc-arch-trophees"); if (!sec) return;
  const eds = D.editions.filter(e => e.personnalites && e.annee < ANNEE).map(e => e.annee).sort((a, b) => b - a);
  if (!eds.includes(Number(archiveTrophees))) archiveTrophees = eds[0];
  sec.innerHTML = `<h2>${titre("Les archives des trophées", "année par année", "Les trophées de chaque année terminée, tels qu'ils étaient au 31 décembre.")}</h2>
    <div class="barre">${puces("p-arch-tr", eds.map(a => [a, String(a)]), archiveTrophees)}</div>
    ${vitrineTrophees(Number(archiveTrophees), archiveTrophees + "-12-31")}`;
  brancherPuces("p-arch-tr", v => { archiveTrophees = v; blocArchivesTrophees(); brancherHall(); appliquerReplis(); });
}

// Clic sur une tuile : podium et classement complet dans une fenêtre.
function brancherHall() {
  const fen = document.getElementById("fen-hall"); if (!fen) return;
  document.querySelectorAll(".tuile-tr:not([data-branche])").forEach(b => {
    b.dataset.branche = "1";
    b.addEventListener("click", () => {
      const e = ENTREES_HALL[b.dataset.cle];
      fen.innerHTML = `<button type="button" class="fermer" aria-label="Fermer">×</button>
        ${carteRang(e.id, [e.jeu, e.detail, e.info], e.lignes, { sans: e.sans, forme: e.forme, colonne: e.colonne, max: e.max })}
        <p class="explic">${esc(e.info)}</p>`;
      const det = fen.querySelector("details"); if (det) det.setAttribute("open", "");
      fen.querySelector(".fermer").onclick = () => fen.close();
      fen.showModal();
    });
  });
  if (!fen.dataset.branche) { fen.dataset.branche = "1"; fen.addEventListener("click", ev => { if (ev.target === fen) fen.close(); }); }
}
