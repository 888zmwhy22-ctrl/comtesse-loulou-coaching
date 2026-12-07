// Règles du coach : valeurs par défaut et règles en vigueur à une date.
import seed from '../../seed/catalogue.json';
import type { Niveau, ReglesCoach } from './types';

const defaut = seed.reglesCoachDefaut as unknown as {
  cibles: Record<string, [number, number]>; frequenceMin: number;
  coefficients: Record<Niveau, number>; seuilStagnation: number;
};

/** Règles utilisées tant qu'aucun fichier du coach n'a été importé. */
export const REGLES_DEFAUT: ReglesCoach = {
  id: 'defaut',
  date: '1970-01-01T00:00:00.000Z',
  cibles: defaut.cibles,
  frequenceMin: defaut.frequenceMin,
  coefficients: defaut.coefficients,
  seuilStagnation: defaut.seuilStagnation,
  justifications: {},
};

/** Les règles en vigueur à une date : les plus récentes importées avant (ou à) cette date. */
export function reglesEnVigueur(toutes: ReglesCoach[], date: Date): ReglesCoach {
  const t = date.getTime();
  let choisie: ReglesCoach | undefined;
  for (const r of toutes) {
    const d = Date.parse(r.date);
    if (d <= t && (!choisie || d > Date.parse(choisie.date))) choisie = r;
  }
  return choisie ?? REGLES_DEFAUT;
}
