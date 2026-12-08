import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { AnimatePresence, animate, motion } from "framer-motion";
import {
  Plus, Banknote, ArrowDownCircle, ArrowUpCircle, ArrowUpRight, ArrowDownLeft, ArrowRight, Pencil, Trash2, FileDown, 
  HandCoins, PiggyBank, CalendarDays, Tag, UserRound, PenLine, TriangleAlert, Check, LoaderCircle, Coins, Sparkles,
  Paperclip, Eye, FileText, Upload, X, ClipboardCheck, Undo2, List, ChartColumn, ChevronDown,
} from "lucide-react";
import TopBar from "../components/layout/TopBar";
import GlassCard from "../components/ui/GlassCard";
import StatTile from "../components/ui/StatTile";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import IconePastille from "../components/ui/IconePastille";
import ConfirmSuppressionModal from "../components/ui/ConfirmSuppressionModal";
import { useDataStore } from "../store/dataStore";
import { useAuthStore } from "../store/authStore";
import { useUIStore } from "../store/uiStore";
import { fmtFCFA } from "../lib/logic";
import { finDePeriode, debutDePeriode, bornesFiltre, dansFiltre, libelleFiltre } from "../lib/caisseFiltre";
import { peutModifier as peutModifierRole, peutSupprimer as peutSupprimerRole } from "../lib/modules";
import { enregistrerMotifSuppression } from "../lib/motifSuppression";
import { lireFichier, formatTaille, ouvrirPiece } from "../lib/fichiers";

// Les graphiques (recharts) ne se chargent qu'à l'ouverture de l'onglet Statistiques.
const CaisseStats = lazy(() => import("./CaisseStats"));

const ACCENT = "#FF9F0A";
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const VIDE = () => ({ date: aujourdhui(), type: "sortie", libelle: "", montant: "", categorie: "", beneficiaire: "", piece: null });

// Propositions de catégories pour les dépenses de la caisse (la saisie reste libre).
const CATEGORIES_CAISSE = [
  "Carburant", "Transport", "Restauration", "Fournitures de bureau", "Communication", "Eau et électricité",
  "Entretien et réparation", "Salaires et main d'oeuvre", "Frais de mission", "Santé", "Impôts et taxes", "Imprévus", "Divers",
];

const TYPES = {
  sortie: { couleur: "#FF453A", foncee: "#d9362c", icone: HandCoins, titre: "Dépense", sous: "L'argent sort de la caisse", bouton: "Enregistrer la dépense" },
  entree: { couleur: "#30D158", foncee: "#1f9e43", icone: PiggyBank, titre: "Dotation", sous: "L'argent entre dans la caisse", bouton: "Enregistrer la dotation" },
};

const SANS_CATEGORIE = "__aucune__";
const SANS_FLECHES = "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";
const CLASSE_CHAMP = "glass w-full rounded-2xl pl-11 pr-3.5 py-3 text-[16px] text-ink outline-none sm:py-2.5 sm:text-[14px] placeholder:text-ink-soft/60 transition-[outline-color] focus:outline-2 focus:outline-offset-2 focus:outline-(--c)";

// Champ de formulaire avec icône à gauche : l'icône et le contour prennent la
// couleur du type de mouvement quand le champ a le focus.
function Champ({ label, icone: Icone, hint, couleur, children }) {
  return (
    <div className="mb-3.5" style={{ "--c": couleur }}>
      <span className="text-[12.5px] font-semibold text-ink-soft ml-1">{label}</span>
      <div className="group relative mt-1.5">
        {Icone && <Icone size={17} strokeWidth={2.2} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-ink-soft/70 transition-colors duration-200 group-focus-within:text-(--c)" />}
        {children}
      </div>
      {hint && <span className="block text-[11px] text-ink-soft/80 mt-1 ml-1">{hint}</span>}
    </div>
  );
}

// Nombre qui défile jusqu'à sa nouvelle valeur au lieu de sauter.
function NombreAnime({ valeur }) {
  const [affiche, setAffiche] = useState(valeur);
  const courant = useRef(valeur);
  useEffect(() => {
    const anim = animate(courant.current, valeur, {
      duration: 0.55, ease: "easeOut",
      onUpdate: (v) => { courant.current = v; setAffiche(v); },
    });
    return () => anim.stop();
  }, [valeur]);
  return fmtFCFA(affiche);
}

function BoutonEnregistrer({ couleur, foncee, saving, onClick, children }) {
  return (
    <motion.button
      type="button" onClick={onClick} disabled={saving}
      whileHover={{ scale: 1.03, y: -1 }} whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold tracking-tight text-white disabled:opacity-60 sm:flex-none sm:py-2.5"
      style={{ background: `linear-gradient(135deg, ${couleur}, ${foncee})`, boxShadow: `0 10px 24px -6px ${couleur}aa, inset 0 1px 0 rgba(255,255,255,0.35)` }}
    >
      {saving
        ? <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }} className="flex"><LoaderCircle size={16} strokeWidth={2.6} /></motion.span>
        : <Check size={16} strokeWidth={2.8} />}
      {saving ? "Enregistrement…" : children}
    </motion.button>
  );
}

function MessageErreur({ message }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.p
          key={message}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0, x: [0, -7, 7, -5, 5, 0] }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.45 }}
          className="flex items-start gap-2 text-[12.5px] text-[#b3241b] bg-[#FF453A]/10 rounded-xl px-3 py-2 mb-3"
        >
          <TriangleAlert size={15} strokeWidth={2.4} className="mt-px shrink-0" />
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

// Caisse courante : suivi des dotations en espèces et des dépenses payées
// par la caisse. Le solde courant est calculé sur TOUT l'historique, même
// quand la liste est filtrée par période ou par recherche, pour qu'il reste
// toujours exact.
export default function Caisse() {
  const { caisse, caisseComptes, addMouvementCaisse, modifierMouvementCaisse, supprimerMouvementCaisse, addCompteCaisse, modifierCompteCaisse, supprimerCompteCaisse } = useDataStore();
  const { user } = useAuthStore();
  const { periode, recherche } = useUIStore();
  const peutModifier = peutModifierRole(user?.role);
  const peutSupprimer = peutSupprimerRole(user?.role);

  const [modal, setModal] = useState(null); // { data, id }
  const [detailId, setDetailId] = useState(null);
  const [listeCategories, setListeCategories] = useState(false); // liste déroulante des catégories ouverte
  const [onglet, setOnglet] = useState("mouvements"); // "mouvements" | "stats"
  const [eclat, setEclat] = useState(0); // compteur de clics sur les onglets : relance le signal lumineux
  const [modalCompte, setModalCompte] = useState(null); // { id, date, montant, auto, note }
  const [compteASupprimer, setCompteASupprimer] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  // Filtre de dates : « periode » = le mois ou le jour choisi dans le bandeau (par défaut),
  // « plage » = entre deux dates, « tout » = tout l'historique.
  const [mode, setMode] = useState("periode");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [lecturePiece, setLecturePiece] = useState(false);
  const [filtreCategorie, setFiltreCategorie] = useState(""); // "" = toutes, SANS_CATEGORIE = sans catégorie
  const [filtreType, setFiltreType] = useState("tout"); // "tout" | "sortie" | "entree" | "compte" (lignes de la liste)

  // Chronologie de la caisse : mouvements et comptes « ajustés » (montant saisi à la main) du plus
  // ancien au plus récent. Un compte ajusté est le reste réellement constaté en fin de journée : le
  // reste en caisse repart de ce montant, donc il est pris en compte dans le KPI « Reste en caisse »
  // et dans le solde de tous les mouvements suivants. Un compte qui suit les dépenses (auto) ne
  // change rien. Une ancienne ligne « solde d'ouverture » est traitée comme une dotation ordinaire.
  const chronologie = useMemo(() => {
    const evenements = [
      ...caisse.map((m) => ({ date: m.date, rang: 0, m: m.ouverture ? { ...m, libelle: "Dotation initiale" } : m })),
      ...caisseComptes.filter((c) => c.montant !== null).map((c) => ({ date: c.date, rang: 1, c })),
    ];
    // Même date : les mouvements dans l'ordre de saisie (le compte de fin de journée en dernier).
    return evenements.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rang - b.rang || (a.m?.creeLe || "").localeCompare(b.m?.creeLe || "")));
  }, [caisse, caisseComptes]);

  // Historique complet avec reste en caisse après chaque mouvement, et reste actuel.
  const { avecSolde, soldeActuel } = useMemo(() => {
    let solde = 0;
    const lignes = [];
    for (const e of chronologie) {
      if (e.c) { solde = e.c.montant; continue; }
      solde += (e.m.type === "entree" ? 1 : -1) * e.m.montant;
      lignes.push({ ...e.m, solde });
    }
    return { avecSolde: lignes, soldeActuel: solde };
  }, [chronologie]);

  const [lo, hi] = bornesFiltre(mode, periode, du, au);

  // Lignes du filtre de dates / recherche, avant le filtre par catégorie.
  const horsFiltreCategorie = useMemo(() => {
    let rows = avecSolde;
    rows = rows.filter((m) => dansFiltre(m.date, lo, hi));
    if (recherche.trim()) {
      const q = recherche.toLowerCase();
      rows = rows.filter((m) =>
        `${m.libelle} ${m.categorie} ${m.beneficiaire}`.toLowerCase().includes(q)
      );
    }
    return rows;
  }, [avecSolde, lo, hi, recherche]);

  const affiches = useMemo(() => {
    if (!filtreCategorie) return horsFiltreCategorie;
    return horsFiltreCategorie.filter((m) => (filtreCategorie === SANS_CATEGORIE ? m.type === "sortie" && !m.categorie : m.categorie === filtreCategorie));
  }, [horsFiltreCategorie, filtreCategorie]);

  // Catégories réellement utilisées par les dépenses de la caisse (pour le filtre).
  const categoriesUtilisees = useMemo(
    () => [...new Set(caisse.filter((m) => m.type === "sortie" && m.categorie).map((m) => m.categorie))].sort((a, b) => a.localeCompare(b, "fr")),
    [caisse]
  );
  const existeSansCategorie = caisse.some((m) => m.type === "sortie" && !m.categorie);

  // Le filtre par type agit sur la liste seulement : les totaux du haut continuent de porter sur la période.
  const visibles = filtreType === "tout" ? affiches : affiches.filter((m) => m.type === filtreType);
  const totalEntrees = affiches.filter((m) => m.type === "entree").reduce((s, m) => s + m.montant, 0);
  const totalSorties = affiches.filter((m) => m.type === "sortie").reduce((s, m) => s + m.montant, 0);

  // Propositions de catégorie dans le formulaire : liste de base + catégories déjà utilisées,
  // réduites à ce que l'utilisateur tape (sauf si le texte est déjà une proposition exacte).
  const categorieSaisie = (modal?.data.categorie || "").trim().toLowerCase();
  const propositionsCategorie = useMemo(() => {
    const uniques = new Map([...categoriesUtilisees, ...CATEGORIES_CAISSE].map((c) => [c.trim().toLowerCase(), c.trim()]));
    const toutes = [...uniques.values()].sort((a, b) => a.localeCompare(b, "fr"));
    if (!categorieSaisie || toutes.some((c) => c.toLowerCase() === categorieSaisie)) return toutes;
    return toutes.filter((c) => c.toLowerCase().includes(categorieSaisie));
  }, [categoriesUtilisees, categorieSaisie]);

  function ouvrirCreation(type = "sortie") { setError(""); setListeCategories(false); setModal({ data: { ...VIDE(), type }, id: null }); }
  function ouvrirEdition(m) {
    setError("");
    setListeCategories(false);
    setModal({ data: { date: m.date, type: m.type, libelle: m.libelle, montant: m.montant, categorie: m.categorie, beneficiaire: m.beneficiaire, piece: m.piece || null }, id: m.id });
  }
  const majChamp = (champ, valeur) => setModal((m) => ({ ...m, data: { ...m.data, [champ]: valeur } }));

  // Reste de la caisse une fois ce mouvement appliqué (en retirant l'effet de
  // l'ancienne version quand on modifie un mouvement existant).
  const effet = (type, montant) => (type === "entree" ? 1 : -1) * (Number(montant) || 0);
  const ancien = modal?.id ? caisse.find((m) => m.id === modal.id) : null;
  const soldeApres = modal
    ? soldeActuel - (ancien ? effet(ancien.type, ancien.montant) : 0) + effet(modal.data.type, modal.data.montant)
    : soldeActuel;
  const montantSaisi = modal ? Number(modal.data.montant) || 0 : 0;
  const decouvert = soldeApres < 0;
  const cfg = TYPES[modal?.data.type || "sortie"];

  async function soumettre(e) {
    e.preventDefault();
    const d = modal.data;
    if (!d.date) return setError("La date est obligatoire.");
    if (!(Number(d.montant) > 0)) return setError("Saisissez un montant supérieur à zéro.");
    if (d.type === "sortie" && !d.libelle.trim()) return setError("Indiquez l'objet de la dépense.");
    setSaving(true);
    setError("");
    const payload = {
      ...d, montant: Number(d.montant), libelle: d.libelle.trim(),
      secteurId: "", categorie: d.type === "sortie" ? d.categorie.trim() : "",
      piece: d.type === "sortie" ? d.piece : null,
    };
    const res = modal.id ? await modifierMouvementCaisse(modal.id, payload) : await addMouvementCaisse(payload);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setModal(null);
  }

  async function choisirPiece(e) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    setLecturePiece(true);
    setError("");
    try {
      majChamp("piece", await lireFichier(fichier));
    } catch (err) {
      setError(err.message);
    }
    setLecturePiece(false);
  }

  async function confirmerSuppression(motif) {
    await enregistrerMotifSuppression({
      user, table: "caisse_mouvements", secteurId: toDelete.secteurId,
      label: `${toDelete.libelle || "Mouvement"} : ${fmtFCFA(toDelete.montant)} du ${new Date(toDelete.date).toLocaleDateString("fr-FR")}`, motif,
    });
    return supprimerMouvementCaisse(toDelete.id);
  }

  function exporterExcel() {
    const dateFr = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : "");
    const lignes = filtreType === "compte"
      ? [...comptesListe].sort((a, b) => (a.date < b.date ? -1 : 1)).map((c) => ({
        Date: dateFr(c.date), Libellé: "Compte effectué", Remarque: c.note || "", Ajusté: c.montant !== null ? "Oui" : "", "Reste en caisse": montantCompte(c),
      }))
      : visibles.map((m) => ({
        Date: dateFr(m.date), Libellé: m.libelle, Catégorie: m.categorie || "",
        Bénéficiaire: m.beneficiaire || "", Justificatif: m.piece ? "Oui" : "", Entrée: m.type === "entree" ? m.montant : "", Sortie: m.type === "sortie" ? m.montant : "", "Reste en caisse": m.solde,
      }));
    const ws = XLSX.utils.json_to_sheet(lignes);
    ws["!cols"] = [{ wch: 12 }, { wch: 30 }, { wch: 22 }, { wch: 20 }, { wch: 13 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Caisse courante");
    XLSX.writeFile(wb, "caisse-courante.xlsx");
  }


  // Comptes rendus : le total d'un compte est celui des dépenses de caisse de son jour, recalculé
  // à chaque affichage, donc il suit toute modification d'une dépense. Seul un montant saisi à la
  // main (compte « ajusté ») reste figé.
  const sortiesParJour = useMemo(() => {
    const map = new Map();
    for (const m of caisse) {
      if (m.type !== "sortie") continue;
      const j = map.get(m.date) || { total: 0, nb: 0, lignes: [] };
      j.total += m.montant;
      j.nb += 1;
      j.lignes.push(m);
      map.set(m.date, j);
    }
    return map;
  }, [caisse]);
  const jour = (date) => sortiesParJour.get(date) || { total: 0, nb: 0, lignes: [] };
  // Reste en caisse à la fin d'un jour : dotations moins dépenses jusqu'à cette date incluse, en repartant
  // des comptes ajustés. `exclureId` écarte un compte (le « reste réel » d'un compte ajusté se calcule sans lui).
  const resteAu = (date, exclureId) => chronologie.reduce((t, e) => {
    if (e.date > date) return t;
    if (e.c) return e.c.id === exclureId ? t : e.c.montant;
    return t + (e.m.type === "entree" ? 1 : -1) * e.m.montant;
  }, 0);
  // Le montant d'un compte est le reste en caisse après les dépenses du jour, sauf s'il a été saisi à la main.
  const montantCompte = (c) => (c.montant === null ? resteAu(c.date) : c.montant);
  // Jours où la caisse a payé des dépenses mais sans compte effectué : ils allument le signal du bouton.
  const joursSansCompte = [...sortiesParJour.keys()].filter((d) => !caisseComptes.some((c) => c.date === d)).length;

  // Reste en caisse affiché : le reste à la fin de la période filtrée, ou le reste actuel. La date est ramenée au plus
  // tard à aujourd'hui, ou au dernier mouvement s'il est daté dans le futur : le KPI porte ainsi sur les mêmes lignes
  // que la liste et les totaux.
  const derniereDate = caisse.reduce((d, m) => (m.date > d ? m.date : d), aujourdhui());
  const finAffichage = mode === "tout" ? "" : hi && hi < derniereDate ? hi : derniereDate;
  const resteAffiche = mode === "tout" ? soldeActuel : resteAu(finAffichage);
  const texteFiltre = libelleFiltre(mode, periode, lo, hi);

  function choisirType(type) {
    setFiltreType(type);
    if (type === "entree" || type === "compte") setFiltreCategorie(""); // les catégories ne concernent que les dépenses
  }

  function choisirMode(nouveau) {
    if (nouveau === "plage" && !du && !au) {
      setDu(debutDePeriode(periode));
      setAu(finDePeriode(periode) < aujourdhui() ? finDePeriode(periode) : aujourdhui());
    }
    setMode(nouveau);
  }

  // Liste affichée : dépenses, dotations et comptes effectués mêlés, du plus récent au plus ancien.
  // Un compte se place à la fin de son jour. Il disparaît quand un filtre de catégorie est actif.
  const comptesListe = caisseComptes.filter((c) =>
    !filtreCategorie
    && dansFiltre(c.date, lo, hi)
    && (!recherche.trim() || `compte effectué ${c.note}`.toLowerCase().includes(recherche.trim().toLowerCase()))
  );
  const lignesListe = [
    ...visibles.map((m) => ({ ...m, rang: 0 })),
    ...(filtreType === "tout" || filtreType === "compte" ? comptesListe : []).map((c) => ({ kind: "compte", id: `compte-${c.id}`, date: c.date, c, rang: 1 })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rang - b.rang)).reverse();

  function ouvrirCompte(c) {
    setError("");
    setModalCompte(c
      ? { id: c.id, date: c.date, montant: c.montant === null ? "" : String(c.montant), auto: c.montant === null, note: c.note }
      : { id: null, date: aujourdhui(), montant: "", auto: true, note: "" });
  }
  const majCompte = (champ, valeur) => setModalCompte((m) => ({ ...m, [champ]: valeur }));
  const jourCompte = modalCompte ? jour(modalCompte.date) : null;
  const resteCompte = modalCompte ? resteAu(modalCompte.date, modalCompte.id) : 0;
  const compteExistant = modalCompte ? caisseComptes.find((c) => c.date === modalCompte.date && c.id !== modalCompte.id) : null;

  async function soumettreCompte(e) {
    e?.preventDefault();
    const c = modalCompte;
    if (!c.date) return setError("La date est obligatoire.");
    if (c.date > aujourdhui()) return setError("La date ne peut pas être dans le futur.");
    if (compteExistant) return setError("Un compte a déjà été effectué pour cette date : modifiez-le plutôt.");
    if (!c.auto && (c.montant === "" || !(Number(c.montant) >= 0))) return setError("Saisissez le montant du compte.");
    setSaving(true);
    setError("");
    const payload = { date: c.date, montant: c.auto ? null : Number(c.montant), note: c.note };
    const res = c.id ? await modifierCompteCaisse(c.id, payload) : await addCompteCaisse(payload);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setModalCompte(null);
  }

  async function confirmerSuppressionCompte(motif) {
    await enregistrerMotifSuppression({
      user, table: "caisse_comptes", secteurId: null,
      label: `Compte du ${new Date(compteASupprimer.date).toLocaleDateString("fr-FR")} : ${fmtFCFA(montantCompte(compteASupprimer))}`, motif,
    });
    return supprimerCompteCaisse(compteASupprimer.id);
  }
  const detail = detailId ? avecSolde.find((m) => m.id === detailId) || null : null;
  const etatVide = (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <IconePastille icon={Banknote} color={ACCENT} size={64} />
      <p className="text-[13px] font-medium text-ink-soft">Aucun mouvement de caisse pour cet affichage.</p>
      {peutModifier && <Button icon={Plus} onClick={() => ouvrirCreation("sortie")}>Ajouter une dépense</Button>}
    </div>
  );

  // Filtre par type de ligne, affiché dans le bandeau à côté du sélecteur de dates (même style compact).
  const filtreTypeControle = (
    <div className="glass flex max-w-full flex-wrap items-center gap-1 rounded-2xl p-1">
      {[
        { id: "tout", label: "Tout", couleur: ACCENT, nombre: affiches.length + comptesListe.length },
        { id: "sortie", label: "Dépenses", couleur: "#d9362c", nombre: affiches.filter((m) => m.type === "sortie").length },
        { id: "entree", label: "Dotations", couleur: "#1f9e43", nombre: affiches.filter((m) => m.type === "entree").length },
        { id: "compte", label: "Comptes", couleur: "#5E5CE6", nombre: comptesListe.length },
      ].map((o) => (
        <button
          key={o.id} type="button" onClick={() => choisirType(o.id)} aria-pressed={filtreType === o.id}
          className={`relative flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${filtreType === o.id ? "text-white" : "text-ink-soft hover:text-ink"}`}
        >
          {filtreType === o.id && (
            <motion.span layoutId="caisse-filtre-type" className="absolute inset-0 rounded-xl" style={{ background: o.couleur }} transition={{ type: "spring", stiffness: 420, damping: 32 }} />
          )}
          <span className="relative">{o.label}</span>
          <span className={`relative tabular rounded-full px-1.5 text-[10.5px] ${filtreType === o.id ? "bg-white/25" : "bg-black/[0.06]"}`}>{o.nombre}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <TopBar
        title="Caisse"
        subtitle="Caisse courante : dotations en espèces et dépenses payées par la caisse"
        icon={Banknote}
        accent={ACCENT}
        periodeExtras={[
          { id: "plage", label: "Plage", onClick: () => choisirMode("plage") },
          { id: "tout", label: "Tous", onClick: () => choisirMode("tout") },
        ]}
        periodeExtraActif={mode === "periode" ? null : mode}
        onQuitterPeriodeExtra={() => setMode("periode")}
        controles={onglet === "mouvements" ? filtreTypeControle : null}
        action={
          <motion.button
            type="button" onClick={exporterExcel} title="Exporter Excel" aria-label="Exporter Excel"
            whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/20 px-3 py-2.5 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/30"
          >
            <FileDown size={17} strokeWidth={2.3} />
            <span className="hidden sm:inline">Exporter Excel</span>
          </motion.button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mb-5">
        <StatTile compact icon={ArrowDownCircle} label="Dotations (affichées)" value={(totalEntrees > 0 ? "+" : "") + fmtFCFA(totalEntrees)} tone="#30D158" />
        <StatTile compact icon={ArrowUpCircle} label="Dépenses (affichées)" value={(totalSorties > 0 ? "-" : "") + fmtFCFA(totalSorties)} tone="#FF453A" />
        <div className="col-span-2 lg:col-span-1">
          <StatTile compact icon={Banknote} label={mode !== "tout" ? `Reste en caisse au ${new Date(finAffichage).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : "Reste en caisse"} value={fmtFCFA(resteAffiche)} tone={resteAffiche < 0 ? "#FF453A" : ACCENT} />
        </div>
      </div>

      <div className="mb-5">
        <AnimatePresence initial={false} mode="wait">
          {mode === "plage" ? (
            <motion.div key="plage" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex flex-wrap items-end gap-3">
              <label className="flex min-w-[9.5rem] flex-1 flex-col gap-1 sm:flex-none">
                <span className="ml-1 text-[11.5px] font-semibold text-ink-soft">Du</span>
                <input type="date" value={du} max={au || undefined} onChange={(e) => setDu(e.target.value)} className="glass rounded-2xl px-3.5 py-2.5 text-[16px] text-ink outline-none sm:text-[14px]" />
              </label>
              <label className="flex min-w-[9.5rem] flex-1 flex-col gap-1 sm:flex-none">
                <span className="ml-1 text-[11.5px] font-semibold text-ink-soft">Au</span>
                <input type="date" value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} className="glass rounded-2xl px-3.5 py-2.5 text-[16px] text-ink outline-none sm:text-[14px]" />
              </label>
              {(du || au) && (
                <button type="button" onClick={() => { setDu(""); setAu(""); }} className="mb-1 inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[12px] font-bold text-ink-soft hover:bg-black/[0.05]">
                  <X size={13} strokeWidth={2.6} />Effacer
                </button>
              )}
            </motion.div>
          ) : (
            <motion.p key="texte" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="ml-1 text-[12px] text-ink-soft">
              {mode === "periode" ? `${texteFiltre}. Le reste en caisse tient compte de tout ce qui précède.` : "Tous les mouvements, sans limite de date."}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div role="tablist" className="mx-auto mb-4 flex w-fit gap-0.5 rounded-full bg-black/[0.06] p-0.5 sm:mx-0">
        {[
          { id: "mouvements", label: "Mouvements", icone: List, color: ACCENT },
          { id: "stats", label: "Statistiques", icone: ChartColumn, color: "#5E5CE6" },
        ].map((o) => {
          const actif = onglet === o.id;
          return (
            <button
              key={o.id} type="button" role="tab" aria-selected={actif} onClick={() => { setOnglet(o.id); setEclat((n) => n + 1); }}
              className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold tracking-tight transition-colors ${actif ? "text-ink" : "text-ink-soft hover:text-ink"}`}
            >
              {actif && (
                <motion.span
                  layoutId="caisse-onglet"
                  className="absolute inset-0 rounded-full bg-white"
                  style={{ boxShadow: `0 0 0 1px ${o.color}55, 0 0 12px ${o.color}66` }}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              {actif && eclat > 0 && (
                // Signal lumineux : un halo de la couleur de l'onglet jaillit puis s'éteint à chaque clic.
                <motion.span
                  key={eclat}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full"
                  initial={{ opacity: 1, boxShadow: `0 0 0 0px ${o.color}cc, 0 0 8px 2px ${o.color}cc` }}
                  animate={{ opacity: 0, boxShadow: `0 0 0 12px ${o.color}00, 0 0 34px 14px ${o.color}00` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                />
              )}
              <o.icone size={13} strokeWidth={2.5} className="relative transition-colors" style={actif ? { color: o.color } : undefined} />
              <span className="relative">{o.label}</span>
            </button>
          );
        })}
      </div>

      {onglet === "stats" ? (
        <Suspense fallback={<p className="py-10 text-center text-[13px] text-ink-soft">Chargement des statistiques…</p>}>
          <CaisseStats mouvements={avecSolde} chronologie={chronologie} filtre={{ mode, lo, hi, libelle: texteFiltre }} />
        </Suspense>
      ) : (
        <>
        <div className="flex items-center gap-3 flex-wrap mb-4">
          <label className={`relative w-full items-center sm:w-auto ${filtreType === "entree" || filtreType === "compte" ? "hidden" : "flex"}`}>
            <Tag size={14} strokeWidth={2.4} className="pointer-events-none absolute left-3 text-ink-soft/70" />
            <select
              value={filtreCategorie}
              onChange={(e) => setFiltreCategorie(e.target.value)}
              aria-label="Filtrer par catégorie"
              className={`glass w-full cursor-pointer rounded-2xl py-2.5 pl-8 pr-3 text-[14px] font-semibold outline-none sm:w-auto ${filtreCategorie ? "text-ink" : "text-ink-soft"}`}
            >
              <option value="">Toutes les catégories</option>
              {categoriesUtilisees.map((c) => <option key={c} value={c}>{c}</option>)}
              {existeSansCategorie && <option value={SANS_CATEGORIE}>Sans catégorie</option>}
            </select>
          </label>
          <div className="grid w-full grid-cols-2 gap-2.5 sm:ml-auto sm:flex sm:w-auto">
            {peutModifier && <Button icon={Plus} onClick={() => ouvrirCreation("sortie")} className="order-1 col-span-2 sm:order-4 sm:col-span-1">Ajouter une dépense</Button>}
            {peutModifier && (
              <div
                className="relative order-2 col-span-2 sm:order-3 sm:col-span-1"
                title={joursSansCompte > 0 ? `${joursSansCompte} jour${joursSansCompte > 1 ? "s" : ""} avec des dépenses sans compte effectué` : undefined}
              >
                {joursSansCompte > 0 && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl"
                    animate={{ boxShadow: ["0 0 0 0 rgba(94,92,230,0.55), 0 0 10px 1px rgba(94,92,230,0.35)", "0 0 0 7px rgba(94,92,230,0), 0 0 22px 5px rgba(94,92,230,0.55)", "0 0 0 0 rgba(94,92,230,0.55), 0 0 10px 1px rgba(94,92,230,0.35)"] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
                <Button variant="ghost" icon={ClipboardCheck} onClick={() => ouvrirCompte(null)} className={`w-full ${joursSansCompte > 0 ? "text-[#4b49c8]" : ""}`}>Compte effectué</Button>
                {joursSansCompte > 0 && (
                  <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#5E5CE6]/60" />
                    <span className="relative flex h-5 min-w-5 items-center justify-center rounded-full bg-[#5E5CE6] px-1 text-[10.5px] font-bold text-white shadow-[0_0_10px_rgba(94,92,230,0.8)]">{joursSansCompte}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile et tablette : une carte par mouvement, sans défilement horizontal */}
        <div className="xl:hidden">
          {lignesListe.length === 0 ? (
            <GlassCard className="p-4" hover={false}>{etatVide}</GlassCard>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {lignesListe.map((m, i) => {
                if (m.kind === "compte") {
                  const c = m.c;
                  const j = jour(c.date);
                  const ajuste = c.montant !== null;
                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.3 }}
                      onClick={() => peutModifier && ouvrirCompte(c)}
                      className={`rounded-3xl border border-[#5E5CE6]/30 bg-[#5E5CE6]/10 p-4 backdrop-blur-md ${peutModifier ? "cursor-pointer transition-shadow hover:shadow-lg active:scale-[0.99]" : ""}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5E5CE6]/15 text-[#4b49c8]">
                          <ClipboardCheck size={18} strokeWidth={2.4} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold leading-snug text-[#3b39a8]">Compte effectué</p>
                          <p className="mt-0.5 text-[11.5px] text-ink-soft">{new Date(c.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#4b49c8]">Reste en caisse</p>
                          <p className="text-[15px] font-extrabold tabular text-ink">{fmtFCFA(montantCompte(c))}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center rounded-full bg-[#5E5CE6]/12 px-2.5 py-1 text-[11px] font-semibold text-[#4b49c8]">{j.nb} dépense{j.nb > 1 ? "s" : ""} ce jour</span>
                        {ajuste && (
                          <span className="inline-flex items-center rounded-full bg-[#5E5CE6]/12 px-2.5 py-1 text-[11px] font-bold text-[#4b49c8]">
                            Ajusté{c.montant !== resteAu(c.date, c.id) ? ` (reste calculé : ${fmtFCFA(resteAu(c.date, c.id))})` : ""}
                          </span>
                        )}
                        {c.note && <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-semibold text-ink-soft"><PenLine size={10} />{c.note}</span>}
                      </div>
                      {(peutModifier || peutSupprimer) && (
                        <div className="mt-3 flex items-center justify-end gap-1 border-t border-[#5E5CE6]/15 pt-2.5">
                          {peutModifier && <motion.button whileTap={{ scale: 0.88 }} onClick={(e) => { e.stopPropagation(); ouvrirCompte(c); }} title="Modifier" className="rounded-xl p-2.5 text-ink-soft hover:bg-black/[0.05]"><Pencil size={16} /></motion.button>}
                          {peutSupprimer && <motion.button whileTap={{ scale: 0.88 }} onClick={(e) => { e.stopPropagation(); setCompteASupprimer(c); }} title="Supprimer" className="rounded-xl p-2.5 text-[#FF453A] hover:bg-[#FF453A]/10"><Trash2 size={16} /></motion.button>}
                        </div>
                      )}
                    </motion.div>
                  );
                }
                const t = TYPES[m.type];
                const FlecheType = m.type === "entree" ? ArrowDownLeft : ArrowUpRight;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.3 }}
                    onClick={() => setDetailId(m.id)}
                    style={m.type === "entree" ? { backgroundColor: "rgba(48, 209, 88, 0.13)", borderColor: "rgba(48, 209, 88, 0.3)" } : undefined}
                    className="glass cursor-pointer rounded-3xl p-4 transition-shadow hover:shadow-lg active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `${t.couleur}1a`, color: t.couleur }}>
                        <FlecheType size={18} strokeWidth={2.6} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-bold leading-snug text-ink">{m.libelle || "—"}</p>
                        <p className="mt-0.5 text-[11.5px] text-ink-soft">{new Date(m.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</p>
                      </div>
                      <p className="shrink-0 text-right text-[15px] font-extrabold tabular" style={{ color: m.type === "entree" ? "#1a7d34" : "#b3241b" }}>
                        {m.type === "entree" ? "+" : "-"}{fmtFCFA(m.montant)}
                      </p>
                    </div>
                    {(m.categorie || m.beneficiaire || m.piece) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {m.categorie && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-semibold text-ink-soft"><Tag size={10} />{m.categorie}</span>
                        )}
                        {m.beneficiaire && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-semibold text-ink-soft"><UserRound size={10} />{m.beneficiaire}</span>
                        )}
                        {m.piece && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); ouvrirPiece(m.piece); }} className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A]/15 px-2.5 py-1 text-[11px] font-bold text-[#a8630a] active:scale-95">
                            <Paperclip size={10} />Justificatif
                          </button>
                        )}
                      </div>
                    )}
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5">
                      <p className="text-[11.5px] text-ink-soft">
                        Solde <span className={`font-extrabold tabular ${m.solde < 0 ? "text-[#b3241b]" : "text-ink"}`}>{fmtFCFA(m.solde)}</span>
                      </p>
                      {(peutModifier || peutSupprimer) && (
                        <div className="flex gap-1">
                          {peutModifier && <motion.button whileTap={{ scale: 0.88 }} onClick={(e) => { e.stopPropagation(); ouvrirEdition(m); }} title="Modifier" className="rounded-xl p-2.5 text-ink-soft hover:bg-black/[0.05]"><Pencil size={16} /></motion.button>}
                          {peutSupprimer && <motion.button whileTap={{ scale: 0.88 }} onClick={(e) => { e.stopPropagation(); setToDelete(m); }} title="Supprimer" className="rounded-xl p-2.5 text-[#FF453A] hover:bg-[#FF453A]/10"><Trash2 size={16} /></motion.button>}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        <GlassCard className="hidden overflow-hidden p-2 xl:block" hover={false}>
          <div className="max-h-[calc(100vh-340px)] overflow-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="text-left text-[11.5px] font-bold text-ink-soft uppercase tracking-wide">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Libellé</th>
                  <th className="px-4 py-3">Bénéficiaire</th>
                  <th className="px-4 py-3 text-right">Entrée</th>
                  <th className="px-4 py-3 text-right">Sortie</th>
                  <th className="px-4 py-3 text-right">Solde</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {lignesListe.map((m, i) => {
                  if (m.kind === "compte") {
                    const c = m.c;
                    const j = jour(c.date);
                    const ajuste = c.montant !== null;
                    return (
                      <motion.tr
                        key={m.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i, 10) * 0.03, duration: 0.3 }}
                        onClick={() => peutModifier && ouvrirCompte(c)}
                        className={`border-y border-[#5E5CE6]/20 bg-[#5E5CE6]/10 text-[13.5px] transition-colors ${peutModifier ? "cursor-pointer hover:bg-[#5E5CE6]/18" : ""}`}
                      >
                        <td className="px-4 py-2.5 tabular text-ink-soft whitespace-nowrap">{new Date(c.date).toLocaleDateString("fr-FR")}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5E5CE6]/15 text-[#4b49c8]"><ClipboardCheck size={16} strokeWidth={2.4} /></span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#3b39a8]">Compte effectué</p>
                              <p className="text-[11px] text-ink-soft">
                                {j.nb} dépense{j.nb > 1 ? "s" : ""} ce jour
                                {ajuste ? ` · ajusté${c.montant !== resteAu(c.date, c.id) ? ` (reste calculé : ${fmtFCFA(resteAu(c.date, c.id))})` : ""}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-ink-soft">{c.note || "—"}</td>
                        <td colSpan={2} className="px-4 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-[#4b49c8]">Reste en caisse</td>
                        <td className="px-4 py-2.5 text-right tabular font-extrabold text-ink">{fmtFCFA(montantCompte(c))}</td>
                        <td className="px-4 py-2.5">
                          {(peutModifier || peutSupprimer) && (
                            <div className="flex justify-end gap-1">
                              {peutModifier && <motion.button whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); ouvrirCompte(c); }} title="Modifier" className="rounded-lg p-1.5 text-ink-soft hover:bg-black/[0.05] hover:text-ink"><Pencil size={14} /></motion.button>}
                              {peutSupprimer && <motion.button whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); setCompteASupprimer(c); }} title="Supprimer" className="rounded-lg p-1.5 text-[#FF453A] hover:bg-[#FF453A]/10"><Trash2 size={14} /></motion.button>}
                            </div>
                          )}
                        </td>
                      </motion.tr>
                    );
                  }
                  const t = TYPES[m.type];
                  const FlecheType = m.type === "entree" ? ArrowDownLeft : ArrowUpRight;
                  return (
                    <motion.tr
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 10) * 0.03, duration: 0.3 }}
                      onClick={() => setDetailId(m.id)}
                      className={`cursor-pointer text-[13.5px] transition-colors ${m.type === "entree" ? "bg-[#30D158]/12 hover:bg-[#30D158]/20" : "hover:bg-white/50"}`}
                    >
                      <td className="px-4 py-2.5 tabular text-ink-soft whitespace-nowrap">{new Date(m.date).toLocaleDateString("fr-FR")}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: `${t.couleur}1a`, color: t.couleur }}>
                            <FlecheType size={16} strokeWidth={2.6} />
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-semibold text-ink">
                              {m.libelle || "—"}
                              {m.piece && (
                                <button type="button" onClick={(e) => { e.stopPropagation(); ouvrirPiece(m.piece); }} title={`Voir le justificatif : ${m.piece.nom}`} className="rounded-md p-0.5 text-[#FF9F0A] hover:bg-[#FF9F0A]/15">
                                  <Paperclip size={13} strokeWidth={2.4} />
                                </button>
                              )}
                            </p>
                            {m.categorie && <p className="flex items-center gap-1 text-[11px] text-ink-soft"><Tag size={10} />{m.categorie}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-ink-soft">{m.beneficiaire || "—"}</td>
                      <td className="px-4 py-2.5 text-right tabular font-bold text-[#1a7d34]">{m.type === "entree" ? "+" + fmtFCFA(m.montant) : ""}</td>
                      <td className="px-4 py-2.5 text-right tabular font-bold text-[#b3241b]">{m.type === "sortie" ? "-" + fmtFCFA(m.montant) : ""}</td>
                      <td className={`px-4 py-2.5 text-right tabular font-extrabold ${m.solde < 0 ? "text-[#b3241b]" : "text-ink"}`}>{fmtFCFA(m.solde)}</td>
                      <td className="px-4 py-2.5">
                        {(peutModifier || peutSupprimer) && (
                          <div className="flex justify-end gap-1">
                            {peutModifier && <motion.button whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); ouvrirEdition(m); }} title="Modifier" className="rounded-lg p-1.5 text-ink-soft hover:bg-black/[0.05] hover:text-ink"><Pencil size={14} /></motion.button>}
                            {peutSupprimer && <motion.button whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); setToDelete(m); }} title="Supprimer" className="rounded-lg p-1.5 text-[#FF453A] hover:bg-[#FF453A]/10"><Trash2 size={14} /></motion.button>}
                          </div>
                        )}
                      </td>
                    </motion.tr>
                  );
                })}
                {lignesListe.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6">{etatVide}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
        </>
      )}

      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.id ? (modal.data.type === "entree" ? "Modifier la dotation" : "Modifier la dépense") : (modal?.data.type === "entree" ? "Nouvelle dotation" : "Nouvelle dépense")}
        moduleLabel="Caisse courante"
        iconNode={<IconePastille icon={Banknote} color={ACCENT} size={46} />}
        accent={ACCENT}
        feuille
        footerCollant
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)}>Annuler</Button>
            <BoutonEnregistrer couleur={cfg.couleur} foncee={cfg.foncee} saving={saving} onClick={soumettre}>{modal?.id ? "Enregistrer les modifications" : cfg.bouton}</BoutonEnregistrer>
          </>
        }
      >
        {modal && (
          <form onSubmit={soumettre}>
            <MessageErreur message={error} />

            <div className="grid grid-cols-2 gap-2.5 mb-5">
              {["sortie", "entree"].map((type) => {
                const t = TYPES[type];
                const actif = modal.data.type === type;
                return (
                  <motion.button
                    key={type} type="button" onClick={() => majChamp("type", type)}
                    whileTap={{ scale: 0.97 }}
                    className="relative rounded-2xl border p-3 text-left"
                    style={{ borderColor: actif ? "transparent" : "rgba(0,0,0,0.08)" }}
                  >
                    {actif && (
                      <motion.span
                        layoutId="caisse-type-actif"
                        className="absolute inset-0 rounded-2xl"
                        style={{ background: `linear-gradient(135deg, ${t.couleur}1f, ${t.couleur}0a)`, boxShadow: `0 0 0 1.5px ${t.couleur}80, 0 12px 26px -12px ${t.couleur}` }}
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="relative flex flex-col items-start gap-2.5">
                      <IconePastille icon={t.icone} color={t.couleur} size={40} />
                      <span className="min-w-0">
                        <span className={`block text-[14px] font-bold leading-tight ${actif ? "text-ink" : "text-ink-soft"}`}>{t.titre}</span>
                        <span className="block text-[11px] leading-snug text-ink-soft/80 mt-0.5">{t.sous}</span>
                      </span>
                    </span>
                    <AnimatePresence>
                      {actif && (
                        <motion.span
                          initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}
                          transition={{ type: "spring", stiffness: 500, damping: 22 }}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white"
                          style={{ background: t.couleur, boxShadow: `0 4px 10px -2px ${t.couleur}` }}
                        >
                          <Check size={12} strokeWidth={3} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}
            </div>

            <Champ label={modal.data.type === "sortie" ? "Objet de la dépense" : "Libellé"} icone={PenLine} couleur={cfg.couleur}
              hint={modal.data.type === "sortie" ? "Ex : achat de carburant, frais de déplacement" : "Ex : retrait bancaire pour la caisse, versement de recette"}>
              <input className={CLASSE_CHAMP} value={modal.data.libelle} onChange={(e) => majChamp("libelle", e.target.value)} />
            </Champ>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
              <Champ label="Date" icone={CalendarDays} couleur={cfg.couleur}>
                <input type="date" className={CLASSE_CHAMP} value={modal.data.date} onChange={(e) => majChamp("date", e.target.value)} />
              </Champ>
              <Champ label="Montant (FCFA)" icone={Coins} couleur={cfg.couleur}>
                <input type="number" min="0" className={`${CLASSE_CHAMP} ${SANS_FLECHES} pr-16 text-[16px] font-bold tabular`} value={modal.data.montant} onChange={(e) => majChamp("montant", e.target.value)} placeholder="25 000" />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-bold tracking-wide text-ink-soft/70">FCFA</span>
              </Champ>
            </div>

            <AnimatePresence initial={false}>
              {montantSaisi > 0 && (
                <motion.div
                  key="apercu"
                  initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                  animate={{ opacity: 1, height: "auto", marginBottom: 14 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div
                    className="rounded-2xl border p-3.5 transition-colors duration-300"
                    style={{ background: decouvert ? "#FF453A12" : `${cfg.couleur}0d`, borderColor: decouvert ? "#FF453A55" : `${cfg.couleur}33` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-ink-soft">Reste actuel</p>
                        <p className="tabular text-[14px] font-bold text-ink">{fmtFCFA(soldeActuel)}</p>
                      </div>
                      <motion.span animate={{ x: [0, 5, 0] }} transition={{ repeat: Infinity, duration: 1.3, ease: "easeInOut" }} className="flex text-ink-soft">
                        <ArrowRight size={18} strokeWidth={2.4} />
                      </motion.span>
                      <div className="text-left sm:text-right">
                        <p className="flex items-center justify-start gap-1 text-[10px] font-bold uppercase tracking-wide text-ink-soft sm:justify-end"><Sparkles size={10} />Nouveau reste</p>
                        <p className="tabular whitespace-nowrap text-[18px] font-extrabold" style={{ color: decouvert ? "#b3241b" : cfg.foncee }}><NombreAnime valeur={soldeApres} /></p>
                      </div>
                    </div>
                    <AnimatePresence>
                      {decouvert && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                          className="flex items-start gap-1.5 overflow-hidden pt-2.5 text-[11.5px] font-medium text-[#b3241b]"
                        >
                          <TriangleAlert size={13} strokeWidth={2.5} className="mt-px shrink-0" />
                          La caisse serait à découvert de {fmtFCFA(Math.abs(soldeApres))}. Vérifiez qu'une dotation n'a pas été oubliée.
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {modal.data.type === "sortie" && (
                <motion.div
                  key="details-sortie"
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="-mx-1 overflow-hidden px-1"
                >
                  <Champ label="Catégorie" icone={Tag} couleur={cfg.couleur}>
                    <input
                      className={`${CLASSE_CHAMP} pr-11`}
                      value={modal.data.categorie}
                      placeholder="Choisir ou saisir une catégorie"
                      role="combobox" aria-expanded={listeCategories} aria-controls="liste-categories-caisse" autoComplete="off"
                      onChange={(e) => { majChamp("categorie", e.target.value); setListeCategories(true); }}
                      onFocus={() => setListeCategories(true)}
                      onClick={() => setListeCategories(true)}
                      onBlur={() => setListeCategories(false)}
                      onKeyDown={(e) => { if (e.key === "Escape") setListeCategories(false); }}
                    />
                    <button
                      type="button" tabIndex={-1} aria-label="Afficher les catégories"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setListeCategories((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-2 text-ink-soft hover:bg-black/[0.05]"
                    >
                      <ChevronDown size={16} strokeWidth={2.4} className={`transition-transform duration-200 ${listeCategories ? "rotate-180" : ""}`} />
                    </button>
                  </Champ>
                  <AnimatePresence initial={false}>
                    {listeCategories && (
                      <motion.div
                        id="liste-categories-caisse"
                        initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="-mt-2 mb-3.5 overflow-hidden"
                      >
                        {/* preventDefault : le champ garde le focus pendant qu'on touche ou fait défiler la liste */}
                        <div role="listbox" onMouseDown={(e) => e.preventDefault()} className="glass max-h-48 overflow-y-auto rounded-2xl p-1">
                          {propositionsCategorie.map((c) => {
                            const actif = modal.data.categorie.trim().toLowerCase() === c.toLowerCase();
                            return (
                              <button
                                type="button" role="option" aria-selected={actif}
                                key={c}
                                onClick={() => { majChamp("categorie", actif ? "" : c); setListeCategories(false); }}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13.5px] transition-colors ${actif ? "font-bold text-ink bg-black/[0.06]" : "font-medium text-ink hover:bg-black/[0.04]"}`}
                              >
                                <span className="truncate">{c}</span>
                                {actif && <Check size={15} strokeWidth={3} className="shrink-0" style={{ color: cfg.couleur }} />}
                              </button>
                            );
                          })}
                          {propositionsCategorie.length === 0 && (
                            <p className="px-3 py-2.5 text-[12.5px] text-ink-soft">Nouvelle catégorie : « {modal.data.categorie.trim()} » sera enregistrée telle quelle.</p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            <Champ label={modal.data.type === "sortie" ? "Bénéficiaire" : "Versé par"} icone={UserRound} couleur={cfg.couleur} hint="Facultatif">
              <input className={CLASSE_CHAMP} value={modal.data.beneficiaire} onChange={(e) => majChamp("beneficiaire", e.target.value)} />
            </Champ>

            <AnimatePresence initial={false}>
              {modal.data.type === "sortie" && (
                <motion.div
                  key="justificatif"
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="-mx-1 overflow-hidden px-1"
                >
                  <span className="ml-1 text-[12.5px] font-semibold text-ink-soft">Justificatif</span>
                  <AnimatePresence mode="wait" initial={false}>
                    {modal.data.piece ? (
                      <motion.div
                        key="piece"
                        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
                        className="glass mt-1.5 mb-1 flex items-center gap-3 rounded-2xl p-2.5"
                      >
                        {modal.data.piece.type.startsWith("image/") ? (
                          <img src={modal.data.piece.dataURL} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <IconePastille icon={FileText} color="#FF453A" size={44} />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-bold text-ink">{modal.data.piece.nom}</p>
                          <p className="text-[11px] text-ink-soft">{formatTaille(modal.data.piece.taille)}</p>
                        </div>
                        <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => ouvrirPiece(modal.data.piece)} title="Voir" className="rounded-xl p-2.5 text-ink-soft hover:bg-black/[0.05]"><Eye size={17} /></motion.button>
                        <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => majChamp("piece", null)} title="Retirer" className="rounded-xl p-2.5 text-[#FF453A] hover:bg-[#FF453A]/10"><X size={17} /></motion.button>
                      </motion.div>
                    ) : (
                      <motion.label
                        key="ajout"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        whileTap={{ scale: 0.985 }}
                        className="group mt-1.5 mb-1 flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-black/15 px-4 py-3.5 transition-colors hover:border-(--c) hover:bg-(--c)/5"
                        style={{ "--c": cfg.couleur }}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--c)/12 text-(--c) transition-transform group-hover:-translate-y-0.5">
                          {lecturePiece ? <LoaderCircle size={18} className="animate-spin" /> : <Upload size={18} strokeWidth={2.4} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-bold text-ink">{lecturePiece ? "Chargement…" : "Joindre un justificatif"}</span>
                          <span className="block text-[11px] text-ink-soft">Photo ou PDF (4 Mo max), facultatif</span>
                        </span>
                        <input type="file" accept="image/*,application/pdf" className="hidden" onChange={choisirPiece} disabled={lecturePiece} />
                      </motion.label>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        )}
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail ? (detail.libelle || (detail.type === "entree" ? "Dotation" : "Dépense")) : ""}
        moduleLabel={detail ? `${TYPES[detail.type].titre} de caisse` : "Caisse courante"}
        iconNode={detail && <IconePastille icon={TYPES[detail.type].icone} color={TYPES[detail.type].couleur} size={46} />}
        accent={ACCENT}
        feuille
        footerCollant
        footer={detail && (
          <>
            <Button variant="ghost" onClick={() => setDetailId(null)}>Fermer</Button>
            {peutSupprimer && <Button variant="ghost" icon={Trash2} className="text-[#FF453A]" onClick={() => { setToDelete(detail); setDetailId(null); }}>Supprimer</Button>}
            {peutModifier && <Button icon={Pencil} onClick={() => { ouvrirEdition(detail); setDetailId(null); }}>Modifier</Button>}
          </>
        )}
      >
        {detail && (() => {
          const t = TYPES[detail.type];
          const lignes = [
            { icone: CalendarDays, label: "Date", valeur: new Date(detail.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) },
            detail.type === "sortie" && { icone: Tag, label: "Catégorie", valeur: detail.categorie || "Sans catégorie" },
            { icone: UserRound, label: detail.type === "sortie" ? "Bénéficiaire" : "Versé par", valeur: detail.beneficiaire || "Non renseigné" },
            { icone: Banknote, label: "Reste en caisse après ce mouvement", valeur: fmtFCFA(detail.solde), alerte: detail.solde < 0 },
          ].filter(Boolean);
          return (
            <div>
              <div className="mb-4 rounded-3xl p-4 text-center" style={{ background: `${t.couleur}14` }}>
                <p className="text-[11.5px] font-bold uppercase tracking-wide" style={{ color: t.foncee }}>{t.titre}</p>
                <p className="tabular text-[28px] font-extrabold leading-tight" style={{ color: t.foncee }}>
                  {detail.type === "entree" ? "+" : "-"}{fmtFCFA(detail.montant)}
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                {lignes.map((l) => (
                  <div key={l.label} className="glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-ink-soft"><l.icone size={16} strokeWidth={2.2} /></span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-ink-soft">{l.label}</p>
                      <p className={`break-words text-[14px] font-bold ${l.alerte ? "text-[#b3241b]" : "text-ink"}`}>{l.valeur}</p>
                    </div>
                  </div>
                ))}
                {detail.piece && (
                  <button type="button" onClick={() => ouvrirPiece(detail.piece)} className="glass flex items-center gap-3 rounded-2xl p-2.5 text-left transition-transform active:scale-[0.99]">
                    {detail.piece.type.startsWith("image/") ? (
                      <img src={detail.piece.dataURL} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <IconePastille icon={FileText} color="#FF453A" size={44} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-ink-soft">Justificatif</p>
                      <p className="truncate text-[13px] font-bold text-ink">{detail.piece.nom}</p>
                      <p className="text-[11px] text-ink-soft">{formatTaille(detail.piece.taille)}</p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1.5 rounded-xl bg-black/[0.05] px-3 py-2 text-[12px] font-bold text-ink"><Eye size={15} />Voir</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal
        open={!!modalCompte}
        onClose={() => setModalCompte(null)}
        title={modalCompte?.id ? "Modifier le compte" : "Compte effectué"}
        moduleLabel="Caisse courante"
        iconNode={<IconePastille icon={ClipboardCheck} color="#5E5CE6" size={46} />}
        accent={ACCENT}
        feuille
        footerCollant
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalCompte(null)}>Annuler</Button>
            <BoutonEnregistrer couleur="#5E5CE6" foncee="#4b49c8" saving={saving} onClick={soumettreCompte}>Enregistrer le compte</BoutonEnregistrer>
          </>
        }
      >
        {modalCompte && (
          <form onSubmit={soumettreCompte}>
            <MessageErreur message={error} />
            <Champ label="Date du compte" icone={CalendarDays} couleur="#5E5CE6" hint="Par défaut aujourd'hui : choisissez une date antérieure pour un compte en retard">
              <input type="date" max={aujourdhui()} className={CLASSE_CHAMP} value={modalCompte.date} onChange={(e) => majCompte("date", e.target.value)} />
            </Champ>

            <AnimatePresence initial={false}>
              {compteExistant && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className="mb-3 flex items-start gap-1.5 overflow-hidden rounded-xl bg-[#FF9F0A]/12 px-3 py-2 text-[12px] font-medium text-[#a8630a]"
                >
                  <TriangleAlert size={14} strokeWidth={2.5} className="mt-px shrink-0" />
                  Un compte existe déjà à cette date : fermez cette fenêtre et modifiez-le dans « Comptes effectués ».
                </motion.p>
              )}
            </AnimatePresence>

            <div className="glass mb-3.5 rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12px] font-semibold text-ink-soft">Dépenses de caisse de ce jour ({jourCompte.nb})</p>
                <p className="tabular text-[15px] font-extrabold text-ink"><NombreAnime valeur={jourCompte.total} /></p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-2">
                <p className="text-[12px] font-bold text-[#4b49c8]">Reste en caisse après ces dépenses</p>
                <p className={`tabular text-[15px] font-extrabold ${resteCompte < 0 ? "text-[#b3241b]" : "text-[#4b49c8]"}`}><NombreAnime valeur={resteCompte} /></p>
              </div>
              {jourCompte.lignes.length > 0 && (
                <ul className="mt-2 max-h-32 divide-y divide-black/[0.05] overflow-auto text-[12px]">
                  {jourCompte.lignes.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate text-ink-soft">{l.libelle || "Dépense"}{l.categorie ? ` · ${l.categorie}` : ""}</span>
                      <span className="shrink-0 tabular font-bold text-ink">{fmtFCFA(l.montant)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Champ label="Montant du compte : reste en caisse (FCFA)" icone={Coins} couleur="#5E5CE6">
              <input
                type="number" min="0" inputMode="numeric"
                className={`${CLASSE_CHAMP} ${SANS_FLECHES} pr-16 font-bold tabular`}
                value={modalCompte.auto ? resteCompte : modalCompte.montant}
                onChange={(e) => setModalCompte((m) => ({ ...m, auto: false, montant: e.target.value }))}
                placeholder="0"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-bold tracking-wide text-ink-soft/70">FCFA</span>
            </Champ>
            <div className="-mt-2 mb-3.5 ml-1 text-[11.5px]">
              {modalCompte.auto ? (
                <p className="flex items-center gap-1.5 text-ink-soft"><Sparkles size={12} className="text-[#5E5CE6]" />Reprend le reste en caisse après les dépenses du jour et se met à jour si elles changent.</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <p className="flex items-start gap-1.5 text-ink-soft"><Sparkles size={12} className="mt-0.5 shrink-0 text-[#5E5CE6]" />Ce montant remplace le reste calculé : le « Reste en caisse » repart de cette valeur à partir de ce jour.</p>
                  <button type="button" onClick={() => setModalCompte((m) => ({ ...m, auto: true, montant: "" }))} className="inline-flex items-center gap-1.5 self-start font-bold text-[#4b49c8] hover:underline">
                    <Undo2 size={13} strokeWidth={2.5} />Revenir au reste calculé
                  </button>
                </div>
              )}
            </div>

            <Champ label="Remarque" icone={PenLine} couleur="#5E5CE6" hint="Facultatif">
              <input className={CLASSE_CHAMP} value={modalCompte.note} onChange={(e) => majCompte("note", e.target.value)} />
            </Champ>
          </form>
        )}
      </Modal>

      <ConfirmSuppressionModal
        open={!!compteASupprimer}
        titre="Supprimer ce compte ?"
        description={compteASupprimer ? `Vous allez supprimer le compte du ${new Date(compteASupprimer.date).toLocaleDateString("fr-FR")} de ${fmtFCFA(montantCompte(compteASupprimer))}. Les mouvements de caisse eux-mêmes ne sont pas supprimés.` : ""}
        onConfirm={confirmerSuppressionCompte}
        onClose={() => setCompteASupprimer(null)}
      />

      <ConfirmSuppressionModal
        open={!!toDelete}
        titre="Supprimer ce mouvement de caisse ?"
        description={toDelete ? `Vous allez supprimer « ${toDelete.libelle || "mouvement"} » de ${fmtFCFA(toDelete.montant)} du ${new Date(toDelete.date).toLocaleDateString("fr-FR")}.` : ""}
        onConfirm={confirmerSuppression}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
