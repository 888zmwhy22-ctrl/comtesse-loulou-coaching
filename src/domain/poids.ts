// Saisie du poids : pas − / + qui passent par 0, assistance et lest des exercices assistés.
import { formaterNombre } from './catalogue';
import type { Exercice } from './types';

const arrondi = (n: number) => Math.round(n * 100) / 100;

/**
 * Poids après un appui sur − ou +. En traversant 0, on s'arrête d'abord à 0 :
 * −2,5 → 0 → +2,5, même si l'écart à 0 n'est pas un multiple du pas.
 */
export function pasPoids(valeur: number, pas: number, sens: 1 | -1, min?: number): number {
  let n = arrondi(valeur + sens * pas);
  if ((valeur < 0 && n > 0) || (valeur > 0 && n < 0)) n = 0;
  if (min !== undefined && n < min) n = min;
  return n === 0 ? 0 : n; // pas de −0
}

export type SensCharge = 'assistance' | 'lest';

export const sensDe = (poids: number, parDefaut: SensCharge = 'assistance'): SensCharge =>
  poids < 0 ? 'assistance' : poids > 0 ? 'lest' : parDefaut;

/** Nombre positif tapé + sens choisi → poids enregistré : Assistance en négatif, Lest en positif. */
export function poidsSigne(saisi: number, sens: SensCharge): number {
  const n = Math.abs(saisi);
  if (n === 0) return 0;
  return sens === 'assistance' ? -n : n;
}

/** « −20 kg (assistance) », « +5 kg (lest) », « 60 kg ». */
export function texteCharge(poids: number, typeCharge: Exercice['typeCharge']): string {
  if (typeCharge !== 'assiste') return `${formaterNombre(poids)} kg`;
  if (poids < 0) return `−${formaterNombre(-poids)} kg (assistance)`;
  if (poids > 0) return `+${formaterNombre(poids)} kg (lest)`;
  return '0 kg';
}
