// Volume : séries par muscle et par semaine, fréquence.
import type { Exercice, Muscle, Niveau, Seance, SeanceExercice, Serie } from './types';

/** Lundi 00:00 (heure locale) de la semaine de cette date. */
export function lundiDe(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const decalage = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - decalage);
  return d;
}

export function dimancheSoirDe(date: Date): Date {
  const d = lundiDe(date);
  d.setDate(d.getDate() + 7);
  d.setMilliseconds(-1);
  return d;
}

/** Clé de semaine « 2026-12-07 » (date du lundi). */
export function cleSemaine(date: Date): string {
  const d = lundiDe(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const seriesDeTravail = (se: SeanceExercice): Serie[] => se.series.filter((s) => !s.echauffement);

/** Séance qui compte pour le volume : muscu (programme ou libre), non supprimée. */
export const estSeanceMuscu = (s: Seance) =>
  !s.supprimeeLe && (s.type === 'programme' || s.type === 'libre');

export interface Volume {
  /** Séries par muscle (somme des coefficients), sans plafond. */
  parMuscle: Record<string, number>;
  /** Séries par cible : pour une cible à plusieurs muscles (Pecs), une série compte au plus 1. */
  parCible: Record<string, number>;
  /** Séances distinctes ayant touché le muscle en principal ou secondaire. */
  frequenceMuscle: Record<string, number>;
  frequenceCible: Record<string, number>;
}

const arrondi = (n: number) => Math.round(n * 100) / 100;

/** Apport d'une série d'un exercice à chaque cible, plafonné à 1 par cible. */
export function apportParCible(
  ex: Pick<Exercice, 'muscles'>, muscles: Map<string, Muscle>, coefficients: Record<Niveau, number>,
): Record<string, number> {
  const parCible: Record<string, number> = {};
  for (const m of ex.muscles) {
    const cible = muscles.get(m.muscleId)?.groupeCible;
    if (!cible) continue;
    parCible[cible] = (parCible[cible] ?? 0) + coefficients[m.niveau];
  }
  for (const c of Object.keys(parCible)) parCible[c] = Math.min(1, parCible[c]);
  return parCible;
}

export function calculerVolume(
  seances: Seance[], exercices: Map<string, Exercice>, muscles: Muscle[], coefficients: Record<Niveau, number>,
): Volume {
  const index = new Map(muscles.map((m) => [m.id, m]));
  const v: Volume = { parMuscle: {}, parCible: {}, frequenceMuscle: {}, frequenceCible: {} };
  for (const s of seances) {
    if (!estSeanceMuscu(s)) continue;
    const touchesMuscle = new Set<string>();
    const touchesCible = new Set<string>();
    for (const se of s.exercices ?? []) {
      const ex = exercices.get(se.exerciceId);
      if (!ex || ex.categorie !== 'muscu') continue;
      const n = seriesDeTravail(se).length;
      if (n === 0) continue;
      for (const m of ex.muscles) {
        v.parMuscle[m.muscleId] = (v.parMuscle[m.muscleId] ?? 0) + n * coefficients[m.niveau];
        if (m.niveau === 'principal' || m.niveau === 'secondaire') {
          touchesMuscle.add(m.muscleId);
          const c = index.get(m.muscleId)?.groupeCible;
          if (c) touchesCible.add(c);
        }
      }
      for (const [c, apport] of Object.entries(apportParCible(ex, index, coefficients))) {
        v.parCible[c] = (v.parCible[c] ?? 0) + n * apport;
      }
    }
    for (const m of touchesMuscle) v.frequenceMuscle[m] = (v.frequenceMuscle[m] ?? 0) + 1;
    for (const c of touchesCible) v.frequenceCible[c] = (v.frequenceCible[c] ?? 0) + 1;
  }
  for (const k of Object.keys(v.parMuscle)) v.parMuscle[k] = arrondi(v.parMuscle[k]);
  for (const k of Object.keys(v.parCible)) v.parCible[k] = arrondi(v.parCible[k]);
  return v;
}

/** Séances d'une semaine (lundi → dimanche) contenant cette date. */
export function seancesDeLaSemaine(seances: Seance[], date: Date): Seance[] {
  const debut = lundiDe(date).getTime();
  const fin = dimancheSoirDe(date).getTime();
  return seances.filter((s) => {
    const t = Date.parse(s.debut);
    return !s.supprimeeLe && t >= debut && t <= fin;
  });
}
