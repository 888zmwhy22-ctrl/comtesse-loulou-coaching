// Règles du catalogue d'exercices : identifiants, validation, recherche, usages, suppression.
import type { Exercice, Muscle, Niveau, Seance, VersionProgramme } from './types';

export const GROUPES = ['Pecs', 'Dos', 'Épaules', 'Bras', 'Jambes', 'Abdos'] as const;

export const NIVEAUX: Niveau[] = ['principal', 'secondaire', 'tertiaire', 'stabilisateur'];

export const COEFFICIENTS_DEFAUT: Record<Niveau, number> = {
  principal: 1, secondaire: 0.5, tertiaire: 0.25, stabilisateur: 0,
};

export const LIBELLES_NIVEAU: Record<Niveau, string> = {
  principal: 'Principal', secondaire: 'Secondaire', tertiaire: 'Tertiaire', stabilisateur: 'Stabilisateur',
};

/** Niveau suivant quand on touche le niveau d'un muscle (principal → … → stabilisateur → principal). */
export function niveauSuivant(n: Niveau): Niveau {
  return NIVEAUX[(NIVEAUX.indexOf(n) + 1) % NIVEAUX.length];
}

/** Minuscules, sans accents ni espaces superflus : sert à comparer et chercher. */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Identifiant lisible tiré du nom, unique parmi les identifiants existants. */
export function genererId(nom: string, existants: Iterable<string>): string {
  const base = slug(nom);
  const pris = new Set(existants);
  if (!pris.has(base)) return base;
  let i = 2;
  while (pris.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** Partie lisible d'un identifiant, tirée du nom. */
export function slug(nom: string): string {
  return normaliser(nom).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'exercice';
}

/**
 * Identifiant d'un exercice créé dans l'app : le nom, plus un court suffixe aléatoire,
 * pour ne jamais retomber sur un identifiant que le coach a déjà vu.
 */
export function genererIdApp(nom: string, existants: Iterable<string>, hasard: () => number = Math.random): string {
  const pris = new Set(existants);
  for (;;) {
    const suffixe = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(hasard() * 31)]).join('');
    const id = `${slug(nom)}-${suffixe}`;
    if (!pris.has(id)) return id;
  }
}

/** Lit un nombre saisi au clavier français (« 2,5 »). Renvoie NaN si illisible. */
export function lireNombre(saisie: string): number {
  const t = saisie.replace(/\s+/g, '').replace(',', '.').replace(/[−–]/g, '-').replace(/^\+/, '');
  if (t === '' || !/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}

/** Affiche un nombre à la française : 2.5 → « 2,5 ». */
export function formaterNombre(n: number): string {
  return String(n).replace('.', ',');
}

/** Repos en secondes → « 1:30 ». */
export function formaterDuree(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Vérifie une fiche avant enregistrement. Renvoie la liste des problèmes (vide si tout va bien). */
export function validerExercice(ex: Exercice, autres: Exercice[], muscles: Muscle[]): string[] {
  const erreurs: string[] = [];
  const nom = ex.nom.trim();
  if (!nom) erreurs.push('Donne un nom à l’exercice.');
  else if (autres.some((a) => a.id !== ex.id && normaliser(a.nom) === normaliser(nom))) {
    erreurs.push('Un exercice porte déjà ce nom.');
  }
  // Un exercice de routine peut n'avoir aucun groupe (créé par un import de routine).
  const sansGroupePermis = ex.categorie !== 'muscu' && !ex.groupe;
  if (!sansGroupePermis && !(GROUPES as readonly string[]).includes(ex.groupe)) erreurs.push('Choisis un groupe.');
  if (!ex.materiel.trim()) erreurs.push('Indique le matériel.');

  const connus = new Set(muscles.map((m) => m.id));
  const vus = new Set<string>();
  for (const m of ex.muscles) {
    if (!connus.has(m.muscleId)) erreurs.push(`Muscle inconnu : ${m.muscleId}.`);
    if (vus.has(m.muscleId)) erreurs.push('Un muscle est listé deux fois.');
    vus.add(m.muscleId);
  }
  const principaux = ex.muscles.filter((m) => m.niveau === 'principal').length;
  if (ex.categorie === 'muscu' && principaux !== 1) {
    erreurs.push(principaux === 0
      ? 'Choisis un muscle principal.'
      : 'Un seul muscle principal par exercice.');
  }
  if (ex.categorie !== 'muscu' && principaux > 1) erreurs.push('Un seul muscle principal par exercice.');

  if (!Number.isInteger(ex.repsMin) || ex.repsMin < 1) erreurs.push('Reps minimum : au moins 1.');
  if (!Number.isInteger(ex.repsMax) || ex.repsMax < ex.repsMin) {
    erreurs.push('Reps maximum : au moins égal au minimum.');
  }
  if (!Number.isFinite(ex.reposSec) || ex.reposSec < 0) erreurs.push('Repos invalide.');
  if (!Number.isFinite(ex.pasCharge) || ex.pasCharge <= 0) erreurs.push('Pas de charge : plus de 0 kg.');
  if (ex.saisieParCote && !ex.unilateral) {
    erreurs.push('« Un bras à la fois » ne s’applique qu’à un exercice unilatéral.');
  }
  if (ex.categorie !== 'muscu' && ex.dureeSec !== undefined && !(ex.dureeSec > 0)) {
    erreurs.push('Durée invalide.');
  }
  if (ex.categorie !== 'muscu' && ex.mesure === 'reps' && !(Number.isInteger(ex.repsRoutine) && ex.repsRoutine! >= 1)) {
    erreurs.push('Répétitions : au moins 1.');
  }
  if (ex.categorie !== 'muscu' && ex.seriesRoutine !== undefined && !(Number.isInteger(ex.seriesRoutine) && ex.seriesRoutine >= 1)) {
    erreurs.push('Séries : au moins 1.');
  }
  return erreurs;
}

/** Ce qu'une série de cet exercice apporte à chaque muscle (coefficient > 0), dans l'ordre des niveaux. */
export function apportParSerie(
  ex: Pick<Exercice, 'muscles'>,
  muscles: Muscle[],
  coefficients: Record<Niveau, number> = COEFFICIENTS_DEFAUT,
): { muscleId: string; nom: string; coefficient: number }[] {
  const noms = new Map(muscles.map((m) => [m.id, m.nom]));
  return [...ex.muscles]
    .sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau))
    .map((m) => ({ muscleId: m.muscleId, nom: noms.get(m.muscleId) ?? m.muscleId, coefficient: coefficients[m.niveau] }))
    .filter((m) => m.coefficient > 0);
}

export function musclePrincipal(ex: Pick<Exercice, 'muscles'>): string | undefined {
  return ex.muscles.find((m) => m.niveau === 'principal')?.muscleId;
}

/** Recherche sans tenir compte des accents ni des majuscules, sur le nom, le matériel, la marque et les alias. */
export function filtrerExercices(exercices: Exercice[], recherche: string, groupe?: string): Exercice[] {
  const mots = normaliser(recherche).split(' ').filter(Boolean);
  return exercices.filter((ex) => {
    if (groupe && ex.groupe !== groupe) return false;
    const texte = normaliser(`${ex.nom} ${ex.materiel} ${ex.marque ?? ''} ${(ex.alias ?? []).join(' ')}`);
    return mots.every((m) => texte.includes(m));
  });
}

/** Regroupe par groupe musculaire (ordre fixe), exercices triés par nom. Routines sans groupe : « Routines ». */
export function grouperParGroupe(exercices: Exercice[]): { groupe: string; exercices: Exercice[] }[] {
  exercices = exercices.map((e) => (e.groupe ? e : { ...e, groupe: 'Routines' }));
  const ordre = (g: string) => {
    const i = (GROUPES as readonly string[]).indexOf(g);
    return i === -1 ? GROUPES.length : i;
  };
  const groupes = [...new Set(exercices.map((e) => e.groupe))].sort((a, b) => ordre(a) - ordre(b) || a.localeCompare(b, 'fr'));
  return groupes.map((groupe) => ({
    groupe,
    exercices: exercices.filter((e) => e.groupe === groupe).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  }));
}

export interface UsagesExercice {
  seances: number;       // séances (hors corbeille comprises) où l'exercice a été fait
  series: number;        // séries enregistrées sur cet exercice
  versions: number;      // versions de programme qui le contiennent
  programmeIds: string[];
}

export function usagesExercice(id: string, seances: Seance[], versions: VersionProgramme[]): UsagesExercice {
  let nbSeances = 0;
  let nbSeries = 0;
  for (const s of seances) {
    const faits = (s.exercices ?? []).filter((e) => e.exerciceId === id);
    if (faits.length) nbSeances++;
    for (const f of faits) nbSeries += f.series.length;
  }
  const avec = versions.filter((v) => v.seances.some((se) => se.exercices.some((e) => e.exerciceId === id)));
  return {
    seances: nbSeances,
    series: nbSeries,
    versions: avec.length,
    programmeIds: [...new Set(avec.map((v) => v.programmeId))],
  };
}

export const estUtilise = (u: UsagesExercice) => u.seances > 0 || u.versions > 0;

/**
 * Retire un exercice de l'historique. Une séance de muscu qui n'a plus aucun exercice
 * est supprimée ; les autres types de séance ne sont pas concernés.
 */
export function retirerDeHistorique(id: string, seances: Seance[]): { modifiees: Seance[]; supprimees: string[] } {
  const modifiees: Seance[] = [];
  const supprimees: string[] = [];
  for (const s of seances) {
    if (!s.exercices) continue;
    const touchee = s.exercices.some((e) => e.exerciceId === id || e.remplaceExerciceId === id);
    if (!touchee) continue;
    const restants = s.exercices
      .filter((e) => e.exerciceId !== id)
      .map((e) => {
        if (e.remplaceExerciceId !== id) return e;
        const { remplaceExerciceId: _retire, ...reste } = e;
        return reste;
      });
    const aPerduDesExercices = restants.length < s.exercices.length;
    if (aPerduDesExercices && restants.length === 0 && (s.type === 'programme' || s.type === 'libre' || s.type === 'routine')) {
      supprimees.push(s.id);
    } else {
      modifiees.push({ ...s, exercices: restants });
    }
  }
  return { modifiees, supprimees };
}

/** Fiche vierge pour « Nouvel exercice ». */
export function nouvelExercice(): Exercice {
  return {
    id: '', nom: '', groupe: '', materiel: '', typeCharge: 'externe',
    unilateral: false, saisieParCote: false, pasCharge: 2.5,
    repsMin: 8, repsMax: 12, reposSec: 90, muscles: [], archive: false, categorie: 'muscu',
  };
}

/**
 * Exercices proposés pour remplacer `ex` : même muscle principal d'abord, puis même cible
 * (ex. Pecs haut / milieu / bas), puis même groupe.
 */
export function suggestionsRemplacement(
  ex: Exercice, catalogue: Exercice[], cibleDe: (muscleId?: string) => string | undefined,
): string[] {
  const principal = musclePrincipal(ex);
  const autres = catalogue.filter((e) => e.id !== ex.id && e.categorie === ex.categorie);
  const rang = (e: Exercice) => {
    const p = musclePrincipal(e);
    if (p && p === principal) return 0;
    if (p && cibleDe(p) && cibleDe(p) === cibleDe(principal)) return 1;
    if (e.groupe === ex.groupe) return 2;
    return 3;
  };
  return autres.filter((e) => rang(e) < 3)
    .sort((a, b) => rang(a) - rang(b) || a.nom.localeCompare(b.nom, 'fr'))
    .map((e) => e.id);
}

const MOTS_VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'a', 'au', 'aux', 'en', 'et', 'avec', 'sur', 'l', 'd']);
const mots = (nom: string) => new Set(normaliser(nom).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((m) => m && !MOTS_VIDES.has(m)));

/** Distance d'édition (Levenshtein), pour repérer les fautes de frappe. */
function distance(a: string, b: string): number {
  let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cour = [i];
    for (let j = 1; j <= b.length; j++) cour[j] = Math.min(prec[j] + 1, cour[j - 1] + 1, prec[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prec = cour;
  }
  return prec[b.length];
}

/** Deux noms d'exercice proches : l'un contient l'autre, mots en commun, ou simple faute de frappe. */
export function nomsProches(a: string, b: string): boolean {
  const na = normaliser(a), nb = normaliser(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  if (distance(na, nb) <= Math.max(1, Math.floor(Math.min(na.length, nb.length) * 0.2))) return true;
  const ma = mots(a), mb = mots(b);
  const communs = [...ma].filter((m) => mb.has(m)).length;
  return communs > 0 && communs / Math.min(ma.size, mb.size) >= 0.6;
}

/**
 * Exercices existants qui ressemblent à celui qu'on crée : même muscle principal et nom proche
 * (nom ou alias). Sert à éviter les doublons.
 */
export function exercicesProches(ex: Pick<Exercice, 'id' | 'nom' | 'muscles'>, catalogue: Exercice[]): Exercice[] {
  const principal = musclePrincipal(ex);
  if (!principal || !ex.nom.trim()) return [];
  return catalogue.filter((e) => e.id !== ex.id && musclePrincipal(e) === principal
    && [e.nom, ...(e.alias ?? [])].some((n) => nomsProches(ex.nom, n)));
}

/** Ajoute un alias à une fiche (sans doublon, et jamais son propre nom). */
export function ajouterAlias(ex: Exercice, alias: string): Exercice {
  const a = alias.trim();
  if (!a || normaliser(a) === normaliser(ex.nom) || (ex.alias ?? []).some((x) => normaliser(x) === normaliser(a))) return ex;
  return { ...ex, alias: [...(ex.alias ?? []), a] };
}
