// Progression d'un exercice : 1RM estimé, meilleure série, prêt à monter, stagnation, régression, asymétrie.
import type { Exercice, Seance, SeanceExercice, Serie } from './types';
import { seriesDeTravail } from './volume';

/** 1RM estimé (Epley). */
export const epley = (poids: number, reps: number) => poids * (1 + reps / 30);

/** Reps d'une série : pour un unilatéral, le côté le plus faible. */
export function repsDe(s: Serie): number {
  if (s.repsG !== undefined || s.repsD !== undefined) return Math.min(s.repsG ?? 0, s.repsD ?? 0);
  return s.reps ?? 0;
}

const sansCharge = (ex: Pick<Exercice, 'typeCharge'>) => ex.typeCharge === 'corps' || ex.typeCharge === 'assiste';

/**
 * Score d'une série, pour comparer deux séries du même exercice.
 * Charge externe : 1RM estimé. Corps et assisté : d'abord la charge (moins d'assistance, plus de lest), puis les reps.
 */
export function scoreSerie(s: Serie, ex: Pick<Exercice, 'typeCharge'>): number {
  const reps = repsDe(s);
  if (reps <= 0) return -Infinity;
  return sansCharge(ex) ? s.poids * 1000 + reps : epley(s.poids, reps);
}

export function meilleureSerie(se: SeanceExercice, ex: Pick<Exercice, 'typeCharge'>): { serie: Serie; score: number } | undefined {
  let meilleure: { serie: Serie; score: number } | undefined;
  for (const s of seriesDeTravail(se)) {
    const score = scoreSerie(s, ex);
    if (score > -Infinity && (!meilleure || score > meilleure.score)) meilleure = { serie: s, score };
  }
  return meilleure;
}

export interface Passage {
  seance: Seance;
  se: SeanceExercice;
  date: string;
  score: number;
}

/** Passages d'un exercice (séances non supprimées, avec au moins une série de travail), du plus ancien au plus récent. */
export function historiqueExercice(seances: Seance[], ex: Exercice, saufSeanceId?: string): Passage[] {
  const passages: Passage[] = [];
  for (const seance of seances) {
    if (seance.supprimeeLe || seance.id === saufSeanceId) continue;
    for (const se of seance.exercices ?? []) {
      if (se.exerciceId !== ex.id) continue;
      const m = meilleureSerie(se, ex);
      if (m) passages.push({ seance, se, date: seance.debut, score: m.score });
    }
  }
  return passages.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

const horsDecharge = (p: Passage[]) => p.filter((x) => !x.seance.decharge);

/** Valeur affichée sur la courbe : 1RM estimé (ou meilleure charge). */
export type ModeCourbe = '1rm' | 'charge' | 'reps';

export function valeurCourbe(se: SeanceExercice, ex: Exercice, mode: ModeCourbe): number | undefined {
  const series = seriesDeTravail(se).filter((s) => repsDe(s) > 0);
  if (!series.length) return undefined;
  if (mode === 'reps') return Math.max(...series.map(repsDe));
  if (mode === 'charge' || sansCharge(ex)) return Math.max(...series.map((s) => s.poids));
  return Math.round(Math.max(...series.map((s) => epley(s.poids, repsDe(s)))) * 10) / 10;
}

/**
 * Prêt à monter : à la dernière séance (hors décharge), toutes les séries de travail
 * ont atteint le haut de la fourchette. Nouvelle charge = charge + pas de charge.
 */
export function pretAMonter(
  passages: Passage[], ex: Exercice, repsMax: number,
): { charge: number; nouvelleCharge: number } | undefined {
  const dernier = horsDecharge(passages).at(-1);
  if (!dernier) return undefined;
  const series = seriesDeTravail(dernier.se);
  if (!series.length || series.some((s) => repsDe(s) < repsMax)) return undefined;
  const charge = Math.max(...series.map((s) => s.poids));
  return { charge, nouvelleCharge: Math.round((charge + ex.pasCharge) * 100) / 100 };
}

/** Stagnation : aucune des `seuil` dernières séances (hors décharge) ne bat le meilleur score d'avant. */
export function enStagnation(passages: Passage[], seuil: number): boolean {
  const p = horsDecharge(passages);
  if (seuil < 1 || p.length < seuil + 1) return false;
  const avant = Math.max(...p.slice(0, p.length - seuil).map((x) => x.score));
  return p.slice(-seuil).every((x) => x.score <= avant);
}

/** Régression : la dernière séance (hors décharge) fait moins bien que la précédente. */
export function regresse(passages: Passage[]): boolean {
  const p = horsDecharge(passages);
  return p.length >= 2 && p[p.length - 1].score < p[p.length - 2].score;
}

/** Progrès : la dernière séance bat la précédente. */
export function progresse(passages: Passage[]): boolean {
  const p = horsDecharge(passages);
  return p.length >= 2 && p[p.length - 1].score > p[p.length - 2].score;
}

/** Écart gauche / droite d'une séance (reps totales), en part du meilleur côté. */
export function ecartGD(se: SeanceExercice): number | undefined {
  const series = seriesDeTravail(se).filter((s) => s.repsG !== undefined && s.repsD !== undefined);
  if (!series.length) return undefined;
  const g = series.reduce((t, s) => t + (s.repsG ?? 0), 0);
  const d = series.reduce((t, s) => t + (s.repsD ?? 0), 0);
  const max = Math.max(g, d);
  return max === 0 ? 0 : Math.abs(g - d) / max;
}

/** Asymétrie : écart G/D de plus de 10 % sur chacune des 3 dernières séances. */
export function asymetrie(passages: Passage[], ex: Exercice, seances = 3, seuil = 0.1): boolean {
  if (!ex.unilateral) return false;
  const p = horsDecharge(passages).slice(-seances);
  return p.length === seances && p.every((x) => (ecartGD(x.se) ?? 0) > seuil);
}

export interface PointCourbe { date: string; valeur: number; decharge: boolean; seanceId: string }

/** Points de la courbe d'un exercice, du plus ancien au plus récent. */
export function pointsCourbe(seances: Seance[], ex: Exercice, mode: ModeCourbe): PointCourbe[] {
  return historiqueExercice(seances.filter((s) => s.fin), ex).flatMap((p) => {
    const valeur = valeurCourbe(p.se, ex, mode);
    return valeur === undefined ? [] : [{ date: p.date, valeur, decharge: p.seance.decharge, seanceId: p.seance.id }];
  });
}

/** Graduations « rondes » pour l'axe vertical : 3 à 6 valeurs couvrant [min, max]. */
export function graduations(min: number, max: number): number[] {
  if (min === max) { min -= 1; max += 1; }
  const brut = (max - min) / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * puissance).find((p) => p >= brut)!;
  const debut = Math.floor(min / pas) * pas;
  const res: number[] = [];
  for (let v = debut; v < max + pas; v += pas) res.push(Math.round(v * 1000) / 1000);
  return res;
}

/** Évolution entre le premier et le dernier point (hors décharge). */
export function evolutionCourbe(points: PointCourbe[]): { debut: number; fin: number; ecart: number } | undefined {
  const p = points.filter((x) => !x.decharge);
  if (p.length < 2) return undefined;
  const debut = p[0].valeur, fin = p[p.length - 1].valeur;
  return { debut, fin, ecart: Math.round((fin - debut) * 10) / 10 };
}
