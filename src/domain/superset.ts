// Superset improvisé pendant une séance : couplage de deux exercices, et ajout éventuel au programme.
import { normaliser } from './catalogue';
import type { Exercice, ExerciceProgramme, Seance, SupersetSeance, VersionProgramme } from './types';
import { seriesDeTravail } from './volume';

type Paire = Pick<SupersetSeance, 'premierId' | 'secondId'>;
const concerne = (p: Paire, id: string) => p.premierId === id || p.secondId === id;
const memePaire = (p: Paire, q: Paire) => concerne(p, q.premierId) && concerne(p, q.secondId);

/** Le couplage en cours de cet exercice, s'il y en a un. */
export const supersetActif = (s: Pick<Seance, 'supersets'>, exerciceId: string): SupersetSeance | undefined =>
  s.supersets?.find((p) => p.actif && concerne(p, exerciceId));

export const partenaire = (p: Paire, exerciceId: string) => (p.premierId === exerciceId ? p.secondId : p.premierId);

/** Couple deux exercices pour cette séance. Le second est ajouté à la fin de la séance s'il n'y est pas. */
export function coupler(s: Seance, premierId: string, secondId: string): Seance {
  if (premierId === secondId || supersetActif(s, premierId) || supersetActif(s, secondId)) return s;
  const exercices = s.exercices ?? [];
  const paire = { premierId, secondId };
  const dejaFait = s.supersets?.some((p) => p.fait && memePaire(p, paire));
  return {
    ...s,
    exercices: exercices.some((e) => e.exerciceId === secondId)
      ? exercices : [...exercices, { exerciceId: secondId, rangReel: 0, series: [] }],
    supersets: [
      ...(s.supersets ?? []).filter((p) => !memePaire(p, paire)),
      { ...paire, actif: true, ...(dejaFait ? { fait: true } : {}) },
    ],
  };
}

export function decoupler(s: Seance, exerciceId: string): Seance {
  return { ...s, supersets: s.supersets?.map((p) => (p.actif && concerne(p, exerciceId) ? { ...p, actif: false } : p)) };
}

/** Exercice remplacé en cours de séance : le couplage continue avec le remplaçant, à la même place. */
export function remplacerDansSuperset(s: Seance, ancienId: string, nouveauId: string): Seance {
  const p = supersetActif(s, ancienId);
  if (!p) return s;
  const arrete = decoupler(s, ancienId);
  if (supersetActif(s, nouveauId)) return arrete;
  return p.premierId === ancienId ? coupler(arrete, nouveauId, p.secondId) : coupler(arrete, p.premierId, nouveauId);
}

export interface SuiteSuperset {
  seance: Seance;
  /** Exercice à afficher ensuite. */
  versId: string;
  /** Le repos ne démarre qu'après le second exercice (ou si le couplage s'arrête). */
  repos: boolean;
}

/**
 * Suite d'une série validée (déjà ajoutée à `s`) sur un exercice couplé ; undefined s'il ne l'est pas.
 * Le tour commencé se finit toujours : quand le premier a fait sa dernière série, on fait encore celle
 * du second, puis le couplage s'arrête. `fini` : toutes les séries prévues de l'exercice sont faites.
 */
export function suiteSuperset(s: Seance, exerciceId: string, fini: (id: string) => boolean): SuiteSuperset | undefined {
  const p = supersetActif(s, exerciceId);
  if (!p) return undefined;
  if (exerciceId === p.premierId) {
    return fini(p.secondId)
      ? { seance: decoupler(s, exerciceId), versId: exerciceId, repos: true }
      : { seance: s, versId: p.secondId, repos: false };
  }
  const premierFini = fini(p.premierId);
  const avecTour = { ...s, supersets: s.supersets!.map((x) => (x === p ? { ...x, fait: true } : x)) };
  return {
    seance: premierFini || fini(p.secondId) ? decoupler(avecTour, exerciceId) : avecTour,
    versId: premierFini ? p.secondId : p.premierId,
    repos: true,
  };
}

/** Supersets réellement faits (au moins un tour), avec des séries de travail pour les deux exercices. */
export function supersetsFaits(s: Seance): SupersetSeance[] {
  const travaille = (id: string) => (s.exercices ?? []).some((e) => e.exerciceId === id && seriesDeTravail(e).length > 0);
  return (s.supersets ?? []).filter((p) => p.fait && travaille(p.premierId) && travaille(p.secondId));
}

/** Les deux exercices se suivent déjà en superset, dans un ordre ou dans l'autre. */
export const dejaEnSuperset = (lignes: ExerciceProgramme[], p: Paire) =>
  lignes.some((l, i) => l.supersetAvecSuivant && lignes[i + 1] && memePaire(p, { premierId: l.exerciceId, secondId: lignes[i + 1].exerciceId }));

/** Ligne de programme d'un exercice fait en séance mais absent du programme : autant de séries qu'aujourd'hui. */
export function ligneDepuisSeance(s: Seance, ex: Exercice): ExerciceProgramme {
  const series = (s.exercices ?? []).filter((e) => e.exerciceId === ex.id).reduce((t, e) => t + seriesDeTravail(e).length, 0);
  return { exerciceId: ex.id, ordre: 0, series: Math.max(1, series), repsMin: ex.repsMin, repsMax: ex.repsMax, reposSec: ex.reposSec };
}

/**
 * Place les deux exercices l'un après l'autre (le second rejoint le premier) et active le superset.
 * Un exercice absent est ajouté avec `creer`. Les supersets que les deux avaient avec d'autres
 * exercices sont retirés ; ceux des autres exercices ne changent pas.
 */
export function placerSuperset(
  lignes: ExerciceProgramme[], { premierId, secondId }: Paire, creer: (id: string) => ExerciceProgramme,
): ExerciceProgramme[] {
  const touche = (l?: ExerciceProgramme) => !l || l.exerciceId === premierId || l.exerciceId === secondId;
  const base = lignes.map((l, i) =>
    (l.supersetAvecSuivant && (touche(l) || touche(lignes[i + 1])) ? { ...l, supersetAvecSuivant: undefined } : l));
  const premier = { ...(base.find((l) => l.exerciceId === premierId) ?? creer(premierId)), supersetAvecSuivant: true };
  const second = base.find((l) => l.exerciceId === secondId) ?? creer(secondId);
  const ancre = base.find((l) => l.exerciceId === premierId) ?? base.find((l) => l.exerciceId === secondId);
  const res = ancre
    ? base.flatMap((l) => (l === ancre ? [premier, second] : l === second ? [] : [l]))
    : [...base, premier, second];
  return res.map((l, i) => ({ ...l, ordre: i + 1 }));
}

/** Séances du programme avec les supersets gardés ; seule la séance `nomSeance` change. */
export function garderSupersets(
  seances: VersionProgramme['seances'], nomSeance: string, paires: Paire[], creer: (id: string) => ExerciceProgramme,
): VersionProgramme['seances'] {
  return seances.map((s) => (normaliser(s.nom) !== normaliser(nomSeance) ? s
    : { ...s, exercices: paires.reduce((l, p) => placerSuperset(l, p, creer), s.exercices) }));
}

/** Deux supersets qui partagent un exercice ne peuvent pas être gardés ensemble. */
export const incompatibles = (p: Paire, q: Paire) => concerne(p, q.premierId) || concerne(p, q.secondId);
