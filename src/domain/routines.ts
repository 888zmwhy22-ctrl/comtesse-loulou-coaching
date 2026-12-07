// Routines (échauffement, mobilité, étirements) : ordre, mesure (durée ou reps), import Excel.
import { ajouterAlias, formaterDuree, normaliser } from './catalogue';
import type { Exercice } from './types';

export type CategorieRoutine = 'echauffement' | 'mobilite' | 'etirement';

export const NOMS_ROUTINE: Record<CategorieRoutine, string> = {
  echauffement: 'Échauffement', mobilite: 'Mobilité', etirement: 'Étirements',
};

export const COLONNES_ROUTINE = [
  'Routine', 'Ordre', 'ID exercice', 'Exercice', 'Mesure', 'Durée (s)', 'Reps', 'Séries', 'Par côté', 'Consigne',
] as const;

const OBLIGATOIRES = ['Routine', 'Ordre', 'Exercice'];
export const DUREE_DEFAUT = 60;

/**
 * Exercices d'une routine, dans l'ordre défini ; ceux qui n'ont pas encore de place viennent après, par nom.
 * Les exercices retirés de la routine (`horsRoutine`) n'y figurent pas.
 */
export function exercicesDeRoutine(catalogue: Exercice[], categorie: CategorieRoutine): Exercice[] {
  return catalogue.filter((e) => e.categorie === categorie && !e.horsRoutine).sort((a, b) =>
    (a.ordreRoutine ?? Infinity) - (b.ordreRoutine ?? Infinity) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Déplace un élément d'une liste (glisser-déposer). */
export function deplacer<T>(liste: T[], de: number, vers: number): T[] {
  if (de === vers || de < 0 || de >= liste.length) return liste;
  const copie = [...liste];
  const [x] = copie.splice(de, 1);
  copie.splice(Math.max(0, Math.min(copie.length, vers)), 0, x);
  return copie;
}

/** Places à enregistrer pour une liste ordonnée d'identifiants : 1, 2, 3… */
export const ordresDepuisListe = (ids: string[]): Record<string, number> =>
  Object.fromEntries(ids.map((id, i) => [id, i + 1]));

export const estEnReps = (ex: Pick<Exercice, 'mesure'>) => ex.mesure === 'reps';

/** Nombre de passages du minuteur : séries × 2 si l'exercice se fait de chaque côté. */
export const passages = (ex: Pick<Exercice, 'seriesRoutine' | 'parCote'>) => Math.max(1, ex.seriesRoutine ?? 1) * (ex.parCote ? 2 : 1);

/** « 3 reps × 2 · par côté », « 0:30 × 2 », « 1:00 ». */
export function texteMesure(ex: Pick<Exercice, 'mesure' | 'dureeSec' | 'repsRoutine' | 'seriesRoutine' | 'parCote'>): string {
  const base = estEnReps(ex) ? `${ex.repsRoutine ?? 1} reps` : formaterDuree(ex.dureeSec ?? DUREE_DEFAUT);
  const series = (ex.seriesRoutine ?? 1) > 1 ? ` × ${ex.seriesRoutine}` : '';
  return `${base}${series}${ex.parCote ? ' · par côté' : ''}`;
}

// ---------- Import Excel ----------

export interface LigneRoutine {
  numero: number;
  categorie: CategorieRoutine;
  ordre: number;
  idExercice?: string;
  exercice: string;
  mesure: 'duree' | 'reps';
  dureeSec?: number;
  reps?: number;
  series: number;
  parCote: boolean;
  consigne?: string;
}

export interface ErreurLigneRoutine { ligne: number; message: string }

const texte = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

function nombre(v: unknown): number {
  if (typeof v === 'number') return v;
  const t = texte(v).replace(',', '.');
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}

const VRAI = new Set(['oui', 'x', '1', 'true', 'vrai', 'yes', 'o']);
const FAUX = new Set(['', 'non', '0', 'false', 'faux', 'no', 'n']);

const ROUTINES: Record<string, CategorieRoutine> = {
  echauffement: 'echauffement', echauffements: 'echauffement',
  mobilite: 'mobilite',
  etirement: 'etirement', etirements: 'etirement',
};

const MESURES: Record<string, 'duree' | 'reps'> = {
  duree: 'duree', temps: 'duree', secondes: 'duree', s: 'duree',
  reps: 'reps', rep: 'reps', repetitions: 'reps', repetition: 'reps',
};

/**
 * Lit la première feuille d'un fichier de routine (première ligne = en-têtes).
 * Lignes vides ignorées ; lignes incomplètes signalées et écartées. Sans colonne Mesure,
 * la mesure se déduit : Reps rempli et Durée vide → reps, sinon durée.
 */
export function lireLignesRoutine(feuille: unknown[][]): { lignes: LigneRoutine[]; erreurs: ErreurLigneRoutine[] } {
  const erreurs: ErreurLigneRoutine[] = [];
  const [entetes = [], ...donnees] = feuille;
  const position = new Map<string, number>();
  entetes.forEach((e, i) => position.set(normaliser(texte(e)), i));
  const col = (nom: string) => position.get(normaliser(nom));
  const manquantes = OBLIGATOIRES.filter((c) => col(c) === undefined);
  if (manquantes.length) {
    return { lignes: [], erreurs: [{ ligne: 1, message: `Colonnes absentes : ${manquantes.join(', ')}.` }] };
  }

  const lignes: LigneRoutine[] = [];
  donnees.forEach((brute, i) => {
    const numero = i + 2;
    const val = (nom: string) => { const c = col(nom); return c === undefined ? undefined : brute?.[c]; };
    if (!brute || brute.every((c) => texte(c) === '')) return;
    const problemes: string[] = [];

    const exercice = texte(val('Exercice'));
    if (!exercice) problemes.push('exercice manquant');
    const routineBrute = texte(val('Routine'));
    const categorie = ROUTINES[normaliser(routineBrute)];
    if (!categorie) problemes.push(routineBrute ? `routine inconnue « ${routineBrute} » (Échauffement, Mobilité ou Étirements)` : 'routine manquante');
    const ordre = nombre(val('Ordre'));
    if (!Number.isInteger(ordre) || ordre < 1) problemes.push('ordre invalide');

    const dureeBrute = texte(val('Durée (s)'));
    const repsBrutes = texte(val('Reps'));
    const mesureBrute = texte(val('Mesure'));
    let mesure: 'duree' | 'reps' | undefined = mesureBrute ? MESURES[normaliser(mesureBrute)] : (repsBrutes && !dureeBrute ? 'reps' : 'duree');
    if (!mesure) { problemes.push(`mesure inconnue « ${mesureBrute} » (Durée ou Reps)`); mesure = 'duree'; }

    let dureeSec: number | undefined;
    let reps: number | undefined;
    if (mesure === 'duree') {
      dureeSec = dureeBrute ? nombre(dureeBrute) : DUREE_DEFAUT;
      if (!Number.isFinite(dureeSec) || dureeSec <= 0) problemes.push('durée invalide');
      else dureeSec = Math.round(dureeSec);
    } else {
      reps = nombre(repsBrutes);
      if (!Number.isInteger(reps) || reps < 1) problemes.push('reps invalides');
    }
    const seriesBrutes = texte(val('Séries'));
    const series = seriesBrutes ? nombre(seriesBrutes) : 1;
    if (!Number.isInteger(series) || series < 1) problemes.push('séries invalides');
    const coteBrut = normaliser(texte(val('Par côté')));
    if (!VRAI.has(coteBrut) && !FAUX.has(coteBrut)) problemes.push(`« Par côté » : Oui ou Non`);

    if (problemes.length) {
      erreurs.push({ ligne: numero, message: `${exercice || 'Ligne'} : ${problemes.join(', ')}.` });
      return;
    }
    lignes.push({
      numero, categorie: categorie!, ordre, idExercice: texte(val('ID exercice')) || undefined, exercice,
      mesure, dureeSec, reps, series, parCote: VRAI.has(coteBrut), consigne: texte(val('Consigne')) || undefined,
    });
  });

  // Un même exercice deux fois dans une routine : on garde la première ligne.
  const vus = new Set<string>();
  const uniques = lignes.filter((l) => {
    const cle = `${l.categorie}|${cleLigneRoutine(l)}`;
    if (vus.has(cle)) { erreurs.push({ ligne: l.numero, message: `${l.exercice} : déjà dans la routine ${NOMS_ROUTINE[l.categorie]}.` }); return false; }
    vus.add(cle);
    return true;
  });
  uniques.sort((a, b) => a.categorie.localeCompare(b.categorie) || a.ordre - b.ordre || a.numero - b.numero);
  erreurs.sort((a, b) => a.ligne - b.ligne);
  return { lignes: uniques, erreurs };
}

export const cleLigneRoutine = (l: Pick<LigneRoutine, 'exercice' | 'idExercice'>) =>
  (l.idExercice ? `id:${l.idExercice}` : normaliser(l.exercice));

export interface RapprochementRoutine {
  cle: string;
  nom: string;
  ligne: LigneRoutine;
  exerciceId?: string;
  par?: 'id' | 'nom' | 'alias';
  /** La fiche retrouvée appartient à une autre catégorie : l'import est bloqué pour cette ligne. */
  autreCategorie?: Exercice['categorie'];
}

/** Rapproche chaque ligne d'une fiche du catalogue : par ID, puis nom exact, puis alias. */
export function rapprocherRoutine(lignes: LigneRoutine[], catalogue: Exercice[]): RapprochementRoutine[] {
  const parId = new Map(catalogue.map((e) => [e.id, e]));
  const parNom = new Map(catalogue.map((e) => [normaliser(e.nom), e]));
  const parAlias = new Map<string, Exercice>();
  for (const e of catalogue) for (const a of e.alias ?? []) if (!parAlias.has(normaliser(a))) parAlias.set(normaliser(a), e);
  return lignes.map((l) => {
    const nom = normaliser(l.exercice);
    const [fiche, par] =
      l.idExercice && parId.has(l.idExercice) ? [parId.get(l.idExercice), 'id' as const]
        : parNom.has(nom) ? [parNom.get(nom), 'nom' as const]
          : parAlias.has(nom) ? [parAlias.get(nom), 'alias' as const]
            : [undefined, undefined];
    const r: RapprochementRoutine = { cle: `${l.categorie}|${cleLigneRoutine(l)}`, nom: l.exercice, ligne: l };
    if (!fiche) return r;
    return { ...r, exerciceId: fiche.id, par, ...(fiche.categorie !== l.categorie ? { autreCategorie: fiche.categorie } : {}) };
  });
}

/** Mesure, séries, côté et consigne de la ligne appliqués à une fiche (la consigne remplace la note si elle est donnée). */
export function appliquerLigneRoutine(ex: Exercice, l: LigneRoutine): Exercice {
  const fiche: Exercice = {
    ...ex, mesure: l.mesure, seriesRoutine: l.series, parCote: l.parCote,
    dureeSec: l.mesure === 'duree' ? l.dureeSec : ex.dureeSec,
    repsRoutine: l.mesure === 'reps' ? l.reps : ex.repsRoutine,
    note: l.consigne ?? ex.note,
  };
  return fiche;
}

/** Nouvelle fiche de routine pour un exercice inconnu du catalogue. */
export function exerciceRoutineDepuisLigne(l: LigneRoutine, id: string): Exercice {
  return appliquerLigneRoutine({
    id, nom: l.exercice, groupe: '', materiel: 'Aucun', typeCharge: 'corps', unilateral: false, saisieParCote: false,
    pasCharge: 2.5, repsMin: 8, repsMax: 12, reposSec: 0, muscles: [], archive: false, categorie: l.categorie,
  }, l);
}

/** Exercices actuellement dans la routine mais absents du fichier : retirés par défaut à l'import. */
export function retiresParImport(catalogue: Exercice[], categorie: CategorieRoutine, idsImportes: string[]): Exercice[] {
  const importes = new Set(idsImportes);
  return exercicesDeRoutine(catalogue, categorie).filter((e) => !importes.has(e.id));
}

/**
 * Nouvel ordre d'une routine après import : les exercices du fichier, dans l'ordre du fichier,
 * puis, à la fin, ceux absents du fichier que l'on a choisi de garder (`gardes`), dans leur ordre actuel.
 */
export function ordreApresImport(
  catalogue: Exercice[], categorie: CategorieRoutine, idsImportes: string[], gardes: Iterable<string> = [],
): string[] {
  const garder = new Set(gardes);
  return [...idsImportes, ...retiresParImport(catalogue, categorie, idsImportes).map((e) => e.id).filter((id) => garder.has(id))];
}

/** Décision pour un exercice inconnu : créer la fiche, ou l'associer (le nom importé devient un alias). */
export type DecisionRoutine = { type: 'creer' } | { type: 'existant'; exerciceId: string; manuel?: boolean };

/**
 * Calcule les fiches modifiées et créées par l'import. `nouvelId` fournit l'identifiant d'une fiche créée.
 * Les exercices cités par leur ID perdent la mention « créé dans l'app ». Les exercices de la routine
 * absents du fichier en sont retirés (`horsRoutine`), sauf ceux de `gardes`, placés à la fin.
 * Rien n'est supprimé : la fiche et son historique restent.
 */
export function preparerImportRoutine(
  lignes: LigneRoutine[], decisions: Record<string, DecisionRoutine>, catalogue: Exercice[],
  nouvelId: (nom: string, pris: string[]) => string, gardes: Iterable<string> = [],
): { fiches: Exercice[]; routines: CategorieRoutine[]; retires: string[] } {
  const fiches = new Map(catalogue.map((e) => [e.id, e]));
  const modifiees = new Set<string>();
  const ordres = new Map<CategorieRoutine, string[]>();
  const rapprochements = rapprocherRoutine(lignes, catalogue);
  rapprochements.forEach((r) => {
    if (r.autreCategorie) throw new Error(`« ${r.nom} » est déjà un exercice d'une autre catégorie.`);
    const d: DecisionRoutine | undefined = r.exerciceId ? { type: 'existant', exerciceId: r.exerciceId } : decisions[r.cle];
    if (!d) throw new Error(`Aucune décision pour « ${r.nom} ».`);
    let fiche: Exercice;
    if (d.type === 'existant') {
      const existante = fiches.get(d.exerciceId);
      if (!existante) throw new Error(`Exercice introuvable : ${d.exerciceId}.`);
      if (existante.categorie !== r.ligne.categorie) throw new Error(`« ${existante.nom} » n'est pas un exercice de ${NOMS_ROUTINE[r.ligne.categorie]}.`);
      fiche = appliquerLigneRoutine(d.manuel ? ajouterAlias(existante, r.nom) : existante, r.ligne);
      if (r.par === 'id') { const { creeDansApp: _retire, ...reste } = fiche; fiche = reste; }
      if (fiche.horsRoutine) { const { horsRoutine: _remis, ...reste } = fiche; fiche = reste; }
    } else {
      fiche = exerciceRoutineDepuisLigne(r.ligne, nouvelId(r.nom, [...fiches.keys()]));
    }
    fiches.set(fiche.id, fiche);
    modifiees.add(fiche.id);
    const liste = ordres.get(r.ligne.categorie) ?? [];
    if (!liste.includes(fiche.id)) liste.push(fiche.id);
    ordres.set(r.ligne.categorie, liste);
  });
  const retires: string[] = [];
  const garder = new Set(gardes);
  for (const [categorie, ids] of ordres) {
    const tous = [...fiches.values()];
    for (const e of retiresParImport(tous, categorie, ids)) {
      if (garder.has(e.id)) continue;
      const { ordreRoutine: _ordre, ...reste } = e;
      fiches.set(e.id, { ...reste, horsRoutine: true });
      modifiees.add(e.id);
      retires.push(e.id);
    }
    const ordre = ordresDepuisListe(ordreApresImport(tous, categorie, ids, garder));
    for (const [id, n] of Object.entries(ordre)) {
      const f = fiches.get(id)!;
      if (f.ordreRoutine !== n) { fiches.set(id, { ...f, ordreRoutine: n }); modifiees.add(id); }
    }
  }
  return { fiches: [...modifiees].map((id) => fiches.get(id)!), routines: [...ordres.keys()], retires };
}

/**
 * « Ajouter un exercice » : remet un exercice de la même catégorie (retiré ou non) dans la routine, à la fin.
 * Renvoie les fiches dont la place change (toute la routine est renumérotée 1, 2, 3…).
 */
export function ajouterEnFin(catalogue: Exercice[], categorie: CategorieRoutine, id: string): Exercice[] {
  const ex = catalogue.find((e) => e.id === id);
  if (!ex) throw new Error(`Exercice introuvable : ${id}.`);
  if (ex.categorie !== categorie) throw new Error(`« ${ex.nom} » n'est pas un exercice de ${NOMS_ROUTINE[categorie]}.`);
  const { horsRoutine: _remis, ...remis } = ex;
  const liste = [...exercicesDeRoutine(catalogue, categorie).filter((e) => e.id !== id), remis];
  const ordre = ordresDepuisListe(liste.map((e) => e.id));
  return liste.filter((e) => e === remis || e.ordreRoutine !== ordre[e.id]).map((e) => ({ ...e, ordreRoutine: ordre[e.id] }));
}

/** Exercices proposés par « Ajouter un exercice » : même catégorie, pas déjà dans la routine (les retirés compris). */
export const ajoutablesARoutine = (catalogue: Exercice[], categorie: CategorieRoutine) =>
  catalogue.filter((e) => e.categorie === categorie && e.horsRoutine);
