// Filtre de dates du volet Caisse. Trois modes :
// - "periode" : le mois (ou le jour) choisi dans le bandeau, et lui seul ;
// - "plage"   : entre deux dates choisies (début et/ou fin, bornes incluses) ;
// - "tout"    : tout l'historique.
// Chaque mode se résume à deux bornes [lo, hi] (une borne vide = pas de limite).
// Le « Reste en caisse » reste, lui, calculé depuis le premier mouvement jusqu'à la borne de fin.
// Les dates sont des chaînes "AAAA-MM-JJ", comparables telles quelles.

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Premier et dernier jour de la période du bandeau : le jour choisi, ou le mois entier.
export const debutDePeriode = (p) => iso(new Date(p.annee, p.mois, p.jour || 1));
export const finDePeriode = (p) => iso(p.jour ? new Date(p.annee, p.mois, p.jour) : new Date(p.annee, p.mois + 1, 0));

// Une date de début postérieure à la date de fin est simplement inversée.
export const bornesPlage = (du, au) => (du && au && du > au ? [au, du] : [du, au]);

export function bornesFiltre(mode, periode, du, au) {
  if (mode === "plage") return bornesPlage(du, au);
  if (mode === "periode") return [debutDePeriode(periode), finDePeriode(periode)];
  return ["", ""];
}

export const dansFiltre = (date, lo, hi) => (!lo || date >= lo) && (!hi || date <= hi);

const dateFr = (d, options) => new Date(d).toLocaleDateString("fr-FR", options);

export function libelleFiltre(mode, periode, lo, hi) {
  if (mode === "tout") return "Tout l'historique";
  if (mode === "plage") return `Du ${lo ? dateFr(lo) : "début"} au ${hi ? dateFr(hi) : "aujourd'hui"}`;
  const texte = dateFr(lo, periode.jour ? { day: "numeric", month: "long", year: "numeric" } : { month: "long", year: "numeric" });
  return periode.jour ? `Le ${texte}` : texte.charAt(0).toUpperCase() + texte.slice(1);
}
