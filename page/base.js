/* « Toute la base en Excel » (demande de Quentin, 03/12/2026) : un classeur qui contient tout ce que la page sait (listes,
   décès, classements, trophées, records), pour qu'un futur président puisse repartir sans l'outil. Fabriqué à la demande,
   dans le navigateur, depuis la version publiée (jamais le brouillon de la morgue). Ouvert à tout le monde dans la morgue.
   Onglets : Lisez-moi, puis l'année en cours (Données, Résultats, Mois par mois, Trophées), puis les années terminées
   (Archives Données, Archives Résultats : toutes les années, colonne Année, choix de Quentin du 03/12/2026), puis ce qui
   couvre toutes les années (Palmarès, Records, Décès déclarés, À vérifier).
   Utilise moteur.js (Moteur), tableur.js (Tableur) ; dans app.js : PUBLIE, AUJ, TROPHEES, RECORDS, dateFr ;
   dans admin.js : telechargerBlob. */
"use strict";

const BASE_SITE = "https://theorible1.github.io/deathlist/";
const enTete = t => ({ v: t, s: 1 });
const ouiNon = b => (b ? "oui" : "non");
const ouVide = x => (x == null ? "" : x);
const pourcent = x => (x == null || !isFinite(x) ? "" : { v: x, s: 5 });
const decimale = x => (x == null || !isFinite(x) ? "" : { v: Math.round(x * 100) / 100, s: 6 });
// Même comparaison de noms que Moteur.nomsDifferents (sans accents ni casse).
const cleNom = n => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Onglet en tableau : une ligne de titres puis les lignes ; ligne 1 figée, filtre automatique.
function onglet(feuille, titres, lignes, largeurs) {
  return { feuille, lignes: [titres.map(enTete), ...lignes], largeurs, figer: 1, filtre: true };
}

// ───────────── données brutes : une ligne par joueur et par personnalité, mêmes colonnes pour toutes les années ─────────────
const COL_DONNEES = ["Année", "Joueur", "Liste commune avec", "Personnalité", "Pays", "Sexe", "Âge au 1er janvier",
  "Nommée dans (nombre de listes)", "Morte dans l'année", "Date du décès", "Points rapportés", "Source du décès", "Confiance", "Validée par"];
const LARG_DONNEES = [8, 16, 14, 30, 8, 7, 11, 12, 11, 13, 10, 50, 11, 18];

function lignesDonnees(d, ed, dateLimite) {
  const r = [];
  if (ed.personnalites) { // années saisies dans la morgue : listes par identifiant, décès datés
    const nomin = Moteur.nominations(ed), morts = Moteur.decesDeLAnnee(d, ed.annee, dateLimite);
    ed.participants.forEach(p => (p.liste || []).forEach(id => {
      const x = ed.personnalites[id] || { nom: id }, m = morts[id];
      r.push([ed.annee, p.joueurs[0], ouVide(p.liste_commune_avec), x.nom, ouVide(x.pays), ouVide(x.sexe), ouVide(x.age),
        nomin[id], ouiNon(m), m ? m.date : "", m ? Moteur.bareme(ed.epoque, nomin[id]) : 0,
        m ? ouVide(m.source) : "", m ? ouVide(m.confiance) : "", m ? ouVide(m.validee_par) : ""]);
    }));
  } else { // années reprises des archives de Gaël : nom, âge, mort ou non ; points par joueur seulement (onglet Résultats)
    const n = {};
    ed.participants.forEach(p => (p.liste_archive || []).forEach(x => { const k = cleNom(x.nom); n[k] = (n[k] || 0) + 1; }));
    ed.participants.forEach(p => (p.liste_archive || []).forEach(x => r.push([ed.annee, p.joueurs[0], ouVide(p.liste_commune_avec),
      x.nom, ouVide(x.pays), "", ouVide(x.age), n[cleNom(x.nom)], ouiNon(x.mort), "", "", "", "", ""])));
  }
  return r;
}

// ───────────── résultats : classement d'une année ─────────────
const COL_RESULTATS = ["Année", "Époque", "Rang", "Joueur", "Liste commune avec", "Points", "Décès", "Noms par liste",
  "Taux de réussite (décès / noms)", "Âge moyen de la liste", "Rang au nombre de décès", "Nombre de joueurs", "Situation", "Source des points"];
const LARG_RESULTATS = [8, 22, 7, 16, 14, 9, 8, 9, 14, 12, 12, 10, 22, 50];

function lignesResultats(d, et, situation) {
  const ed = Moteur.edition(d, et.annee), epoque = (d.epoques.find(e => e.id === et.epoque) || {}).libelle || et.epoque;
  return et.principal.map(l => {
    const p = ed.participants.find(x => x.joueurs[0] === l.joueur) || {}, a = et.annexe.find(x => x.joueur === l.joueur);
    return [et.annee, epoque, l.rang, l.joueur, ouVide(p.liste_commune_avec), l.points, l.deces, et.nomsParListe || "",
      pourcent(et.nomsParListe ? l.deces / et.nomsParListe : null), decimale(l.ageMoyen), a ? a.rang : "", et.principal.length,
      situation, ouVide(ed.source_points)];
  });
}

// ───────────── trophées d'une année (années avec listes saisies) ─────────────
const COL_TROPHEES = ["Année", "Trophée", "Ce qu'il récompense", "Place", "Joueur", "Valeur", "Valeur expliquée"];
const LARG_TROPHEES = [8, 30, 60, 7, 16, 10, 34];

// Place avec ex aequo (1, 2, 2, 4) dans un classement déjà trié, meilleure valeur d'abord.
function places(classement) {
  return classement.map((x, i) => (i > 0 && classement[i - 1].valeur === x.valeur ? null : i + 1))
    .map((v, i, t) => { while (v == null) v = t[--i]; return v; });
}

function lignesTrophees(d, annee, dateLimite) {
  const r = [];
  Moteur.trophees(d, annee, dateLimite).forEach(t => {
    const def = TROPHEES[t.id] || [t.id, "", ""], format = def[3], pl = places(t.classement);
    t.classement.forEach((x, i) => r.push([annee, def[0], def[2], pl[i], x.joueur,
      format ? (typeof x.valeur === "number" && !Number.isInteger(x.valeur) ? decimale(x.valeur) : x.valeur) : "",
      format ? format(x.valeur) : x.detail]));
  });
  return r;
}

// ───────────── records (toutes les éditions terminées) ─────────────
const COL_RECORDS = ["Record", "Ce qu'il récompense", "Place", "Joueur (ou équipe de l'année)", "Année", "Valeur", "Valeur expliquée"];
const LARG_RECORDS = [26, 60, 7, 24, 8, 10, 40];

function lignesRecords(d, etats) {
  const r = [];
  Moteur.records(d, etats, AUJ).forEach(rec => {
    const def = RECORDS[rec.id] || [rec.id, "", ""], format = def[3];
    if (rec.dates) { // décès le plus rapide ou le plus tardif : seuls les détenteurs du record
      rec.classement.forEach(x => r.push([def[0], def[2], 1, x.joueurs.join(", "), Number(x.date.slice(0, 4)), "", x.nom + ", mort le " + dateFr(x.date)]));
      return;
    }
    const pl = places(rec.classement);
    rec.classement.forEach((x, i) => r.push([def[0], def[2], pl[i], x.joueur, ouVide(x.annee),
      Number.isInteger(x.valeur) ? x.valeur : decimale(x.valeur), [format ? format(x.valeur) : "", x.detail].filter(Boolean).join(" ; ")]));
  });
  return r;
}

// ───────────── Lisez-moi ─────────────
function feuilleLisezMoi(d, annee, archives, apres, aVerifier) {
  const t = (a, b = "") => [{ v: a, s: a && !b ? 0 : 7 }, { v: b, s: 7 }];
  const titre = x => [{ v: x, s: 2 }];
  const dernier = d.deces.filter(x => x.date <= AUJ).map(x => x.date).sort().pop();
  const ongletsAnnee = apres.map(a => [`${a} Données`, `Listes de ${a}, déjà saisies avant le début de l'année.`]);
  const lignes = [
    titre("La Deathlist : toute la base"),
    [{ v: `Fichier fabriqué le ${dateFr(AUJ)} à partir de la version publiée du site (${BASE_SITE}). Année en cours : ${annee}, décès comptés jusqu'au ${dernier ? dateFr(dernier) : "1er janvier"}.`, s: 3 }],
    [],
    titre("À quoi sert ce fichier"),
    t("", "Tout ce que le site sait, dans un seul fichier : les listes de chaque joueur depuis 2018, les décès, les classements et tout ce que le site en calcule (taux, trophées, records). De quoi tout reprendre sans le site, par exemple pour construire un autre outil. Chaque onglet est un tableau : une ligne de titres, puis une ligne par enregistrement, avec un filtre sur chaque colonne."),
    [],
    titre("Les onglets"),
    [enTete("Onglet"), enTete("Contenu")],
    t(`${annee} Données`, `Données brutes de l'année en cours : une ligne par joueur et par personnalité de sa liste, avec la date du décès, sa source et les points qu'il rapporte.`),
    t(`${annee} Résultats`, `Classement de l'année en cours au ${dateFr(AUJ)} : rang, points, décès, taux de réussite, âge moyen de la liste, rang au nombre de décès.`),
    t(`${annee} Mois par mois`, "Classement à la fin de chaque mois de l'année en cours (le mois en cours : à la date du fichier). C'est ce que tracent les courbes du site."),
    t(`${annee} Trophées`, "Trophées de l'année en cours (remis en jeu chaque année) : le classement complet de chaque trophée, pas seulement le gagnant."),
    ...ongletsAnnee.map(([a, b]) => t(a, b)),
    t("Archives Données", `Même chose que « ${annee} Données » pour les années terminées (${archives.join(", ")}), toutes dans un seul tableau : filtrer la colonne Année pour en voir une.`),
    t("Archives Résultats", "Classements finaux des années terminées, même présentation que l'année en cours."),
    t("Palmarès", "Cumul de toutes les années par joueur, année en cours comprise : points, décès, participations, victoires, podiums et moyennes."),
    t("Records", "Records de toutes les éditions terminées (Hall of fame du site), avec le classement complet de chaque record."),
    t("Décès déclarés", "Tous les décès enregistrés un par un depuis que le site existe (date, source, qui l'a validé). Les décès des années d'avant sont dans la colonne « Morte dans l'année » des Archives Données."),
    t("À vérifier", "Les points encore incertains, en attente d'une confirmation : à lire avant de prendre un chiffre pour sûr."),
    [],
    titre("Les règles, par époque"),
    [enTete("Époque"), enTete("Règles")],
    ...d.epoques.map(e => t(e.libelle, `${e.noms_par_liste} noms par liste. Points : ${e.bareme}. Âge : ${e.age}.`)),
    t("Départage", "À égalité de points : le plus de décès, puis la liste à la moyenne d'âge la plus basse (depuis 2023 ; avant, les égalités restaient ex aequo)."),
    t("Âges", "Âge de la personnalité au 1er janvier de l'année de jeu."),
    t("Année 2019", "Il n'y a pas eu d'édition en 2019 : 2018 et 2020 se suivent."),
    [],
    titre("À savoir sur les colonnes"),
    t("Points rapportés", `Calculés pour les années saisies dans le site (${annee} et après). Pour les années d'avant, seuls les points de chaque joueur sont connus (Archives Résultats, repris des fichiers de Gaël) : cette colonne y est vide.`),
    t("Nommée dans", "Nombre de listes de la même année qui citent la personnalité. C'est ce qui fixe ses points (voir les règles)."),
    t("Sexe, Date du décès", `Relevés seulement depuis ${annee} ; vides avant.`),
    t("Liste commune", "Deux joueurs qui ont rendu une liste ensemble : les points sont portés par un seul nom, l'autre est indiqué dans « Liste commune avec »."),
    t("Situation", "« classement final » pour une année terminée ; pour l'année en cours, la date du classement."),
    t("Taux de réussite", "Décès de la liste divisés par le nombre de noms de la liste."),
    [],
    titre("D'où viennent les données"),
    t("", "Années 2018 à 2025 : fichiers de Gaël (tableur « Alumni » et PDF de chaque année), relus et contrôlés sur les points. Depuis 2026 : listes et décès saisis dans le site, décès vérifiés sur la page Wikipédia de la personnalité. La colonne « Source des points » des onglets Résultats le précise année par année."),
    t("", "Le même contenu existe au format informatique : bouton « Télécharger deathlist.json » de la morgue (Réglages et secours). C'est le fichier que lit le site."),
    ...(aVerifier ? [[], [{ v: `${aVerifier} point${aVerifier > 1 ? "s" : ""} reste${aVerifier > 1 ? "nt" : ""} à vérifier : voir l'onglet « À vérifier ».`, s: 3 }]] : []),
  ];
  return { feuille: "Lisez-moi", lignes, largeurs: [26, 110] };
}

// ───────────── le classeur ─────────────
function classeurBase(d) {
  // Année suivie : même choix que installer() dans app.js (la plus récente qui a des joueurs, sans dépasser aujourd'hui).
  const anneeAuj = Number(AUJ.slice(0, 4));
  const avecJoueurs = d.editions.filter(e => e.participants.length).map(e => e.annee);
  const passees = avecJoueurs.filter(a => a <= anneeAuj);
  const annee = passees.length ? Math.max(...passees) : Math.max(...avecJoueurs);
  const etats = Moteur.historique(d, AUJ);
  const ed = Moteur.edition(d, annee), etat = etats.find(e => e.annee === annee);
  const limite = ed.en_cours ? AUJ : null;
  const finies = d.editions.filter(e => e.annee < annee && e.participants.length);
  const apres = d.editions.filter(e => e.annee > annee && e.participants.length);
  const aVerifier = d.a_confirmer || [];

  // Mois par mois : une ligne par mois et par joueur.
  const ev = Moteur.evolutionMensuelle(d, annee, ed.en_cours ? AUJ : null);
  const lignesMois = [];
  ev.mois.forEach((m, i) => m.classement.forEach(l => {
    const ecart = ev.joueurs[l.joueur].ecarts[i];
    lignesMois.push([annee, m.mois, m.limite, l.rang, l.joueur, l.points, l.deces, ecart == null ? "" : ecart]);
  }));

  const palmares = Moteur.classementGlobal(etats).map(c => [c.rang, c.joueur, c.points, c.deces, c.participations, c.victoires, c.podiums,
    decimale(c.tauxPoints), decimale(c.tauxDeces), pourcent(c.tauxReussite)]);

  const tropheesFinis = finies.filter(e => e.personnalites).flatMap(e => lignesTrophees(d, e.annee, null));

  return [
    feuilleLisezMoi(d, annee, finies.map(e => e.annee), apres.map(e => e.annee), aVerifier.length),
    onglet(`${annee} Données`, COL_DONNEES, lignesDonnees(d, ed, limite), LARG_DONNEES),
    onglet(`${annee} Résultats`, COL_RESULTATS, lignesResultats(d, etat, ed.en_cours ? "au " + dateFr(AUJ) : "classement final"), LARG_RESULTATS),
    onglet(`${annee} Mois par mois`, ["Année", "Mois", "Arrêté au", "Rang", "Joueur", "Points", "Décès", "Places gagnées depuis le mois d'avant"],
      lignesMois, [8, 7, 12, 7, 16, 9, 8, 16]),
    ...(ed.personnalites ? [onglet(`${annee} Trophées`, COL_TROPHEES, lignesTrophees(d, annee, limite), LARG_TROPHEES)] : []),
    ...apres.map(e => onglet(`${e.annee} Données`, COL_DONNEES, lignesDonnees(d, e, null), LARG_DONNEES)),
    onglet("Archives Données", COL_DONNEES, finies.flatMap(e => lignesDonnees(d, e, null)), LARG_DONNEES),
    onglet("Archives Résultats", COL_RESULTATS, finies.flatMap(e => lignesResultats(d, etats.find(x => x.annee === e.annee), "classement final")), LARG_RESULTATS),
    ...(tropheesFinis.length ? [onglet("Archives Trophées", COL_TROPHEES, tropheesFinis, LARG_TROPHEES)] : []),
    onglet("Palmarès", ["Rang", "Joueur", "Points", "Décès", "Participations", "Victoires", "Podiums", "Points par participation",
      "Décès par participation", "Taux de réussite (décès / noms)"], palmares, [7, 16, 9, 8, 13, 10, 9, 13, 13, 14]),
    onglet("Records", COL_RECORDS, lignesRecords(d, etats), LARG_RECORDS),
    onglet("Décès déclarés", ["Personnalité", "Date du décès", "Confiance", "Source", "Validée par", "Identifiant"],
      d.deces.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
        .map(x => [x.nom, x.date, ouVide(x.confiance), ouVide(x.source), ouVide(x.validee_par), x.id]), [30, 13, 11, 70, 18, 28]),
    onglet("À vérifier", ["Point à vérifier"], aVerifier.map(x => [{ v: x, s: 7 }]), [140]),
  ];
}

function telechargerBase() {
  const blob = Tableur.creerClasseur(classeurBase(PUBLIE));
  telechargerBlob(blob, `deathlist_base_complete_${AUJ}.xlsx`);
}
