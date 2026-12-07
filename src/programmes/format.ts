import { formaterDuree, formaterNombre } from '../domain/catalogue';
import type { ExerciceProgramme, VersionProgramme } from '../domain/types';

export const kg = (n: number) => `${formaterNombre(n)} kg`;

/** « 3 × 8–12 · 60 kg · 2:00 » */
export function resumeLigne(e: Pick<ExerciceProgramme, 'series' | 'repsMin' | 'repsMax' | 'poidsCible' | 'reposSec'>) {
  return [
    `${e.series} × ${e.repsMin === e.repsMax ? e.repsMin : `${e.repsMin}–${e.repsMax}`}`,
    e.poidsCible !== undefined ? kg(e.poidsCible) : null,
    formaterDuree(e.reposSec),
  ].filter(Boolean).join(' · ');
}

export const SOURCE: Record<VersionProgramme['source'], string> = {
  import: 'Importé', edition: 'Modifié', coach: 'Du coach',
};

const formatDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
export const dateCourte = (iso: string) => formatDate.format(new Date(iso));

export const totalSeries = (s: VersionProgramme['seances'][number]) => s.exercices.reduce((t, e) => t + e.series, 0);
