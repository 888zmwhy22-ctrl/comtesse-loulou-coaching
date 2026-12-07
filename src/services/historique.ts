// Historique : enregistrement, corbeille 30 jours, purge, mesures.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { aPurger } from '../domain/historique';
import type { Mesure, Seance } from '../domain/types';
import { prendreInstantane } from './sauvegarde';

export async function enregistrerSeance(s: Seance, base: BaseLoulou = dbParDefaut) {
  await base.seances.put(s);
}

/** Suppression douce : la séance reste 30 jours dans « Supprimées récemment ». */
export async function mettreALaCorbeille(id: string, base: BaseLoulou = dbParDefaut) {
  await base.seances.update(id, { supprimeeLe: new Date().toISOString() });
}

export async function sortirDeLaCorbeille(id: string, base: BaseLoulou = dbParDefaut) {
  const s = await base.seances.get(id);
  if (!s) return;
  const { supprimeeLe: _, ...reste } = s;
  await base.seances.put({ ...reste, fin: reste.fin ?? reste.debut });
}

/** Effacement définitif, toujours précédé d'une copie automatique. */
export async function supprimerDefinitivement(ids: string[], raison: string, base: BaseLoulou = dbParDefaut) {
  if (!ids.length) return;
  await prendreInstantane(raison, base);
  await base.seances.bulkDelete(ids);
}

/** Au lancement : efface les séances supprimées depuis plus de 30 jours. */
export async function purgerCorbeille(maintenant = new Date(), base: BaseLoulou = dbParDefaut) {
  const ids = aPurger(await base.seances.toArray(), maintenant);
  await supprimerDefinitivement(ids, 'Avant purge de la corbeille', base);
  return ids.length;
}

/** Une mesure par jour : une nouvelle saisie le même jour complète la précédente. */
export async function enregistrerMesure(m: Mesure, base: BaseLoulou = dbParDefaut) {
  const existante = await base.mesures.get(m.date);
  const fusion: Mesure = { ...existante, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)), date: m.date };
  await base.mesures.put(fusion);
}

export async function supprimerMesure(date: string, base: BaseLoulou = dbParDefaut) {
  await prendreInstantane('Avant suppression d\'une mesure', base);
  await base.mesures.delete(date);
}
