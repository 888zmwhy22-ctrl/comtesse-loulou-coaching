// Échanges avec le coach (projet Claude « Coach LDB ») : règles importées, export de l'historique, bilan.
import { NIVEAUX, normaliser } from './catalogue';
import { nomProgrammeDeSeance } from './programmes';
import { DUREE_DEFAUT, NOMS_ROUTINE, estEnReps, exercicesDeRoutine, type CategorieRoutine } from './routines';
import { totalNatation } from './historique';
import { epley, repsDe } from './progression';
import type { Cycle } from './tableau';
import type { Exercice, Mesure, Muscle, Niveau, Programme, ReglesCoach, Seance, VersionProgramme } from './types';
import { calculerVolume, cleSemaine, lundiDe, seancesDeLaSemaine } from './volume';
import { reglesEnVigueur } from './regles';

export type LectureRegles = { ok: true; regles: Omit<ReglesCoach, 'id' | 'date'>; avertissements: string[] } | { ok: false; erreur: string };

const texte = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const nombre = (v: unknown) => (typeof v === 'number' ? v : Number(texte(v).replace(',', '.')));

/** Retrouve une cible par son identifiant ou son nom (« Pecs », « Épaules latérales », « dorsaux »…). */
export function indexCibles(muscles: Muscle[]): (nom: string) => string | undefined {
  const cibles = new Map<string, string>();
  for (const m of muscles) {
    if (!m.groupeCible) continue;
    cibles.set(normaliser(m.groupeCible), m.groupeCible);
    if (m.groupeCible === m.id) cibles.set(normaliser(m.nom), m.groupeCible);
  }
  cibles.set('pecs', 'pecs');
  cibles.set('pectoraux', 'pecs');
  return (nom) => cibles.get(normaliser(nom));
}

const CLES_REGLAGES: Record<string, string> = {
  'frequence min': 'frequenceMin', 'frequence minimale': 'frequenceMin', frequencemin: 'frequenceMin',
  'seuil stagnation': 'seuilStagnation', 'seuil de stagnation': 'seuilStagnation', seuilstagnation: 'seuilStagnation',
  'coefficient principal': 'principal', 'coefficient secondaire': 'secondaire',
  'coefficient tertiaire': 'tertiaire', 'coefficient stabilisateur': 'stabilisateur',
};

/** Contrôle commun aux deux formats ; les valeurs absentes reprennent les règles actuelles. */
function completer(
  brut: { cibles: Record<string, [number, number]>; justifications: Record<string, string>; frequenceMin?: number; seuilStagnation?: number; coefficients?: Partial<Record<Niveau, number>> },
  actuelles: ReglesCoach, toutesCibles: string[],
): LectureRegles {
  if (!Object.keys(brut.cibles).length) return { ok: false, erreur: 'Aucune cible trouvée dans le fichier.' };
  for (const [c, [min, max]] of Object.entries(brut.cibles)) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) return { ok: false, erreur: `Cible invalide pour ${c} : ${min}–${max}.` };
  }
  const frequenceMin = brut.frequenceMin ?? actuelles.frequenceMin;
  const seuilStagnation = brut.seuilStagnation ?? actuelles.seuilStagnation;
  if (!Number.isInteger(frequenceMin) || frequenceMin < 1) return { ok: false, erreur: 'Fréquence minimale invalide.' };
  if (!Number.isInteger(seuilStagnation) || seuilStagnation < 1) return { ok: false, erreur: 'Seuil de stagnation invalide.' };
  const coefficients = { ...actuelles.coefficients, ...brut.coefficients };
  if (NIVEAUX.some((n) => !(coefficients[n] >= 0 && coefficients[n] <= 1))) return { ok: false, erreur: 'Coefficients : entre 0 et 1.' };
  const manquantes = toutesCibles.filter((c) => !brut.cibles[c]);
  return {
    ok: true,
    regles: {
      cibles: { ...Object.fromEntries(manquantes.map((c) => [c, actuelles.cibles[c]]).filter(([, v]) => v)), ...brut.cibles },
      frequenceMin, seuilStagnation, coefficients,
      justifications: { ...brut.justifications },
    },
    avertissements: manquantes.length ? [`Cibles absentes du fichier, inchangées : ${manquantes.length}.`] : [],
  };
}

/**
 * Règles au format JSON :
 * { cibles: { pecs: [12, 15], … }, frequenceMin, seuilStagnation, coefficients: { principal: 1, … }, justifications: { pecs: "…" } }
 * Les noms de muscles sont acceptés à la place des identifiants.
 */
export function lireReglesJSON(contenu: string, muscles: Muscle[], actuelles: ReglesCoach): LectureRegles {
  let brut: Record<string, unknown>;
  try { brut = JSON.parse(contenu); } catch { return { ok: false, erreur: 'Fichier JSON illisible.' }; }
  if (!brut || typeof brut !== 'object') return { ok: false, erreur: 'Fichier JSON illisible.' };
  const cible = indexCibles(muscles);
  const cibles: Record<string, [number, number]> = {};
  const justifications: Record<string, string> = {};
  for (const [nom, v] of Object.entries((brut.cibles ?? {}) as Record<string, unknown>)) {
    const id = cible(nom);
    if (!id) return { ok: false, erreur: `Muscle inconnu : « ${nom} ».` };
    if (!Array.isArray(v) || v.length !== 2) return { ok: false, erreur: `Cible de ${nom} : il faut [min, max].` };
    cibles[id] = [nombre(v[0]), nombre(v[1])];
  }
  for (const [nom, t] of Object.entries((brut.justifications ?? {}) as Record<string, unknown>)) {
    const id = cible(nom);
    if (id && texte(t)) justifications[id] = texte(t);
  }
  return completer({
    cibles, justifications,
    frequenceMin: brut.frequenceMin !== undefined ? nombre(brut.frequenceMin) : undefined,
    seuilStagnation: brut.seuilStagnation !== undefined ? nombre(brut.seuilStagnation) : undefined,
    coefficients: brut.coefficients as Partial<Record<Niveau, number>> | undefined,
  }, actuelles, toutesLesCibles(muscles));
}

/**
 * Règles au format Excel :
 * feuille « Cibles » : Muscle | Min | Max | Pourquoi ;
 * feuille « Réglages » (facultative) : Paramètre | Valeur (Fréquence min, Seuil stagnation, Coefficient principal…).
 */
export function lireReglesExcel(feuilles: { nom: string; lignes: unknown[][] }[], muscles: Muscle[], actuelles: ReglesCoach): LectureRegles {
  const trouver = (nom: string) => feuilles.find((f) => normaliser(f.nom) === normaliser(nom));
  const fCibles = trouver('Cibles') ?? feuilles[0];
  if (!fCibles) return { ok: false, erreur: 'Classeur vide.' };
  const [entetes = [], ...lignes] = fCibles.lignes;
  const pos = (noms: string[]) => entetes.findIndex((e) => noms.includes(normaliser(texte(e))));
  const iMuscle = pos(['muscle', 'cible', 'groupe']);
  const iMin = pos(['min', 'minimum', 'series min']);
  const iMax = pos(['max', 'maximum', 'series max']);
  const iPourquoi = pos(['pourquoi', 'justification', 'pourquoi cette cible ?', 'pourquoi cette cible']);
  if (iMuscle < 0 || iMin < 0 || iMax < 0) return { ok: false, erreur: 'Feuille « Cibles » : colonnes Muscle, Min et Max attendues.' };

  const cible = indexCibles(muscles);
  const cibles: Record<string, [number, number]> = {};
  const justifications: Record<string, string> = {};
  for (const [i, l] of lignes.entries()) {
    const nom = texte(l[iMuscle]);
    if (!nom) continue;
    const id = cible(nom);
    if (!id) return { ok: false, erreur: `Ligne ${i + 2} : muscle inconnu « ${nom} ».` };
    cibles[id] = [nombre(l[iMin]), nombre(l[iMax])];
    if (iPourquoi >= 0 && texte(l[iPourquoi])) justifications[id] = texte(l[iPourquoi]);
  }

  const reglages: Record<string, number> = {};
  for (const l of trouver('Réglages')?.lignes.slice(1) ?? []) {
    const cle = CLES_REGLAGES[normaliser(texte(l[0]))];
    if (cle && texte(l[1]) !== '') reglages[cle] = nombre(l[1]);
  }
  const coefficients = Object.fromEntries(NIVEAUX.filter((n) => reglages[n] !== undefined).map((n) => [n, reglages[n]]));
  return completer({
    cibles, justifications, frequenceMin: reglages.frequenceMin, seuilStagnation: reglages.seuilStagnation, coefficients,
  }, actuelles, toutesLesCibles(muscles));
}

export const toutesLesCibles = (muscles: Muscle[]) => [...new Set(muscles.map((m) => m.groupeCible).filter(Boolean) as string[])];

/** Différences lisibles entre deux jeux de règles. */
export function differencesRegles(avant: ReglesCoach, apres: Omit<ReglesCoach, 'id' | 'date'>, nomCible: (c: string) => string): string[] {
  const d: string[] = [];
  for (const [c, [min, max]] of Object.entries(apres.cibles)) {
    const a = avant.cibles[c];
    if (!a || a[0] !== min || a[1] !== max) d.push(`${nomCible(c)} : ${a ? `${a[0]}–${a[1]}` : 'aucune'} → ${min}–${max}`);
  }
  if (avant.frequenceMin !== apres.frequenceMin) d.push(`Fréquence minimale : ${avant.frequenceMin} → ${apres.frequenceMin}`);
  if (avant.seuilStagnation !== apres.seuilStagnation) d.push(`Seuil de stagnation : ${avant.seuilStagnation} → ${apres.seuilStagnation} séances`);
  for (const n of NIVEAUX) {
    if (avant.coefficients[n] !== apres.coefficients[n]) d.push(`Coefficient ${n} : ${avant.coefficients[n]} → ${apres.coefficients[n]}`);
  }
  return d;
}

/** Bilan prêt : au moins 2 cycles terminés depuis le dernier envoi au coach. */
export function bilanPret(cycles: Cycle[], dernierEnvoi?: string): boolean {
  const depuis = dernierEnvoi ? Date.parse(dernierEnvoi) : -Infinity;
  return cycles.filter((c) => Date.parse(c.fin) > depuis).length >= 2;
}

const dateCourte = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const heure = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const minutes = (s: Seance) => (s.fin ? Math.round((Date.parse(s.fin) - Date.parse(s.debut)) / 60_000) : '');
const arrondi = (n: number) => Math.round(n * 10) / 10;

const LIBELLE_CATEGORIE: Record<Exercice['categorie'], string> = { muscu: 'Muscu', ...NOMS_ROUTINE };
const LIBELLE_TYPE_CHARGE: Record<Exercice['typeCharge'], string> = { externe: 'Externe', corps: 'Poids du corps', assiste: 'Assisté' };

/**
 * Feuille « Catalogue » : tous les exercices avec leur identifiant permanent. Le coach reprend
 * ces identifiants dans la colonne « ID exercice » du programme qu'il renvoie.
 */
export function feuilleCatalogue(exercices: Exercice[], muscles: Muscle[]): unknown[][] {
  const noms = new Map(muscles.map((m) => [m.id, m.nom]));
  const liste = (ex: Exercice, niveau: Niveau) =>
    ex.muscles.filter((m) => m.niveau === niveau).map((m) => noms.get(m.muscleId) ?? m.muscleId).join(', ');
  const lignes: unknown[][] = [[
    'ID', 'Nom', 'Catégorie', 'Groupe', 'Matériel', 'Marque', 'Type de charge', 'Unilatéral', 'Pas de charge',
    'Muscle principal', 'Secondaires', 'Tertiaires', 'Stabilisateurs', 'Alias', "Créé dans l'app",
    'Ordre routine', 'Mesure', 'Durée (s)', 'Reps', 'Séries', 'Par côté', 'Consigne',
  ]];
  const muscu = exercices.filter((e) => e.categorie === 'muscu')
    .sort((a, b) => a.groupe.localeCompare(b.groupe, 'fr') || a.nom.localeCompare(b.nom, 'fr'));
  const routines = (Object.keys(NOMS_ROUTINE) as CategorieRoutine[]).flatMap((c) => exercicesDeRoutine(exercices, c));
  // Retirés d'une routine : toujours au catalogue (identifiant, historique), sans ordre.
  const retires = exercices.filter((e) => e.categorie !== 'muscu' && e.horsRoutine)
    .sort((a, b) => a.categorie.localeCompare(b.categorie) || a.nom.localeCompare(b.nom, 'fr'));
  for (const ex of [...muscu, ...routines, ...retires]) {
    const routine = ex.categorie !== 'muscu';
    const reps = estEnReps(ex);
    lignes.push([
      ex.id, ex.nom, LIBELLE_CATEGORIE[ex.categorie], ex.groupe, ex.materiel, ex.marque ?? '', LIBELLE_TYPE_CHARGE[ex.typeCharge],
      ex.unilateral ? 'oui' : '', ex.pasCharge, liste(ex, 'principal'), liste(ex, 'secondaire'), liste(ex, 'tertiaire'),
      liste(ex, 'stabilisateur'), (ex.alias ?? []).join(', '), ex.creeDansApp ? 'oui' : '',
      routine ? (ex.horsRoutine ? 'Retiré' : routines.filter((r) => r.categorie === ex.categorie).indexOf(ex) + 1) : '',
      routine ? (reps ? 'Reps' : 'Durée') : '',
      routine && !reps ? ex.dureeSec ?? DUREE_DEFAUT : '',
      routine && reps ? ex.repsRoutine ?? '' : '',
      routine ? ex.seriesRoutine ?? 1 : '',
      routine ? (ex.parCote ? 'Oui' : 'Non') : '',
      routine ? ex.note ?? '' : '',
    ]);
  }
  return lignes;
}

/**
 * Classeur « Envoyer au coach » : une ligne par série, plus les feuilles catalogue, natation, course, mesures,
 * gênes, séances (avec routines) et volume par semaine face aux cibles en vigueur.
 */
export function feuillesCoach(params: {
  seances: Seance[]; exercices: Exercice[]; muscles: Muscle[]; mesures: Mesure[]; regles: ReglesCoach[];
  depuis?: Date;
  /** Pour le nom du programme de chaque séance (colonne Programme de la feuille Séances). */
  versions?: VersionProgramme[]; programmes?: Programme[];
}): { nom: string; lignes: unknown[][] }[] {
  const { exercices, muscles, mesures, regles, depuis } = params;
  const seances = params.seances
    .filter((s) => s.fin && !s.supprimeeLe && (!depuis || Date.parse(s.debut) >= depuis.getTime()))
    .sort((a, b) => Date.parse(a.debut) - Date.parse(b.debut));
  const parId = new Map(exercices.map((e) => [e.id, e]));
  const nomEx = (id?: string) => (id ? parId.get(id)?.nom ?? id : '');
  const nomCible = (c: string) => (c === 'pecs' ? 'Pecs' : muscles.find((m) => m.id === c)?.nom ?? c);
  const muscu = seances.filter((s) => s.type === 'programme' || s.type === 'libre');

  const series: unknown[][] = [[
    'Date', 'Heure', 'Séance', 'Décharge', 'Forme', 'Exercice', 'Groupe', 'Type de charge', 'Rang réel', 'Rang prévu',
    'Remplace', 'N° série', 'Échauffement', 'Poids (kg)', 'Reps', 'Reps G', 'Reps D', '1RM estimé', 'Note exercice',
  ]];
  for (const s of muscu) for (const se of [...(s.exercices ?? [])].sort((a, b) => (a.rangReel || 99) - (b.rangReel || 99))) {
    const ex = parId.get(se.exerciceId);
    let n = 0;
    for (const x of se.series) {
      if (!x.echauffement) n++;
      const reps = repsDe(x);
      series.push([
        dateCourte(s.debut), heure(x.ts), s.nomSeance ?? '', s.decharge ? 'oui' : '', s.forme ?? '', nomEx(se.exerciceId),
        ex?.groupe ?? '', ex?.typeCharge ?? '', se.rangReel || '', se.rangPrevu ?? '', nomEx(se.remplaceExerciceId),
        x.echauffement ? '' : n, x.echauffement ? 'oui' : '', x.poids, x.reps ?? '', x.repsG ?? '', x.repsD ?? '',
        ex?.typeCharge === 'externe' && reps > 0 && !x.echauffement ? arrondi(epley(x.poids, reps)) : '', se.note ?? '',
      ]);
    }
  }

  const liste: unknown[][] = [['Date', 'Heure', 'Type', 'Séance', 'Durée (min)', 'Décharge', 'Forme', 'Exercices', 'Note', 'Programme']];
  for (const s of seances) {
    liste.push([
      dateCourte(s.debut), heure(s.debut), s.type, s.nomSeance ?? '', minutes(s), s.decharge ? 'oui' : '', s.forme ?? '',
      (s.exercices ?? []).filter((e) => s.type === 'routine' || e.series.length).map((e) => nomEx(e.exerciceId)).join(', '), s.note ?? '',
      nomProgrammeDeSeance(s, params.versions ?? [], params.programmes ?? []) ?? '',
    ]);
  }

  const natation: unknown[][] = [['Date', 'Nage', 'Distance (m)', 'Durée (min)', 'Équipement', 'Effort (1-10)', 'Note']];
  for (const s of seances.filter((x) => x.type === 'natation' && x.natation)) {
    for (const l of s.natation!.lignes) natation.push([dateCourte(s.debut), l.nage, l.distanceM, arrondi(l.dureeSec / 60), l.equipement, s.natation!.effort ?? '', s.note ?? '']);
    const t = totalNatation(s.natation!.lignes);
    natation.push([dateCourte(s.debut), 'Total', t.distanceM, arrondi(t.dureeSec / 60), '', '', '']);
  }

  const course: unknown[][] = [['Date', 'Type', 'Distance (km)', 'Durée (min)', 'Allure (min/km)', 'Note']];
  for (const s of seances.filter((x) => x.type === 'course' && x.course)) {
    const c = s.course!;
    course.push([dateCourte(s.debut), c.type, c.distanceKm, arrondi(c.dureeSec / 60), c.distanceKm && c.dureeSec ? arrondi(c.dureeSec / 60 / c.distanceKm) : '', s.note ?? '']);
  }

  const lesMesures: unknown[][] = [['Date', 'Poids (kg)', 'Tour de taille (cm)']];
  for (const m of [...mesures].sort((a, b) => a.date.localeCompare(b.date))) {
    if (depuis && m.date < dateCourte(depuis.toISOString())) continue;
    lesMesures.push([m.date, m.poidsKg ?? '', m.tourTailleCm ?? '']);
  }

  const genes: unknown[][] = [['Date', 'Exercice', 'Zone', 'Intensité (1-3)']];
  for (const s of muscu) for (const se of s.exercices ?? []) {
    if (se.gene) genes.push([dateCourte(s.debut), nomEx(se.exerciceId), se.gene.zone, se.gene.intensite]);
  }

  const volume: unknown[][] = [['Semaine du', 'Muscle', 'Séries', 'Cible min', 'Cible max', 'Fréquence', 'Décharge']];
  const semaines = [...new Set(muscu.map((s) => cleSemaine(new Date(s.debut))))];
  for (const cle of semaines) {
    const lundi = lundiDe(new Date(`${cle}T12:00:00`));
    const dansSemaine = seancesDeLaSemaine(muscu, lundi);
    const r = reglesEnVigueur(regles, new Date(lundi.getTime() + 7 * 86_400_000 - 1));
    const v = calculerVolume(dansSemaine, parId, muscles, r.coefficients);
    for (const c of toutesLesCibles(muscles)) {
      volume.push([cle, nomCible(c), v.parCible[c] ?? 0, r.cibles[c]?.[0] ?? '', r.cibles[c]?.[1] ?? '', v.frequenceCible[c] ?? 0, dansSemaine.some((s) => s.decharge) ? 'oui' : '']);
    }
    for (const m of muscles.filter((x) => x.suiviSansCible)) {
      volume.push([cle, `${m.nom} (suivi)`, v.parMuscle[m.id] ?? 0, '', '', v.frequenceMuscle[m.id] ?? 0, dansSemaine.some((s) => s.decharge) ? 'oui' : '']);
    }
  }

  return [
    { nom: 'Séries', lignes: series },
    { nom: 'Catalogue', lignes: feuilleCatalogue(exercices, muscles) }, { nom: 'Séances', lignes: liste }, { nom: 'Volume', lignes: volume },
    { nom: 'Natation', lignes: natation }, { nom: 'Course', lignes: course },
    { nom: 'Mesures', lignes: lesMesures }, { nom: 'Gênes', lignes: genes },
  ];
}
