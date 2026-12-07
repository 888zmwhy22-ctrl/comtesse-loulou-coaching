// Séance en cours : démarrage, enregistrement continu, fin, abandon.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { creerSeance } from '../domain/seance';
import type { Seance, VersionProgramme } from '../domain/types';
import { cleSemaine } from '../domain/volume';
import { CLE_CHRONO } from './chrono';
import { nouvelId } from './programmes';

export const CLE_POSITION = 'seancePosition';   // { id, index }
export const cleDecharge = (d: Date) => `decharge:${cleSemaine(d)}`;

/** La séance commencée et pas encore terminée, s'il y en a une. */
export async function seanceEnCours(base: BaseLoulou = dbParDefaut): Promise<Seance | undefined> {
  const ouvertes = (await base.seances.toArray()).filter((s) => !s.fin && !s.supprimeeLe);
  return ouvertes.sort((a, b) => Date.parse(b.debut) - Date.parse(a.debut))[0];
}

export async function semaineEnDecharge(d = new Date(), base: BaseLoulou = dbParDefaut) {
  return !!(await base.meta.get(cleDecharge(d)))?.valeur;
}

export async function marquerSemaineDecharge(actif: boolean, d = new Date(), base: BaseLoulou = dbParDefaut) {
  await base.meta.put({ cle: cleDecharge(d), valeur: actif });
}

/** Démarre une séance de muscu (ou reprend celle en cours). */
export async function demarrerSeance(
  type: 'programme' | 'libre', version?: VersionProgramme, nomSeance?: string, base: BaseLoulou = dbParDefaut,
): Promise<Seance> {
  const enCours = await seanceEnCours(base);
  if (enCours) return enCours;
  const maintenant = new Date();
  const nomProgramme = version ? (await base.programmes.get(version.programmeId))?.nom : undefined;
  const s = creerSeance(nouvelId(), maintenant, type, version, nomSeance, await semaineEnDecharge(maintenant, base), nomProgramme);
  await base.seances.add(s);
  await base.meta.put({ cle: CLE_POSITION, valeur: { id: s.id, index: 0 } });
  return s;
}

export async function terminerSeance(
  id: string, infos: Pick<Seance, 'forme' | 'note' | 'decharge'>, base: BaseLoulou = dbParDefaut,
) {
  const s = await base.seances.get(id);
  if (!s) return;
  const exercices = (s.exercices ?? []).filter((e) => e.series.length > 0 || e.rangPrevu);
  await base.seances.put({ ...s, ...infos, exercices, fin: new Date().toISOString() });
  await base.meta.bulkDelete([CLE_POSITION, CLE_CHRONO]);
}

/** Abandon : une séance sans série disparaît ; avec des séries, elle part à la corbeille. */
export async function abandonnerSeance(id: string, base: BaseLoulou = dbParDefaut) {
  const s = await base.seances.get(id);
  if (!s) return;
  const aDesSeries = (s.exercices ?? []).some((e) => e.series.length > 0);
  if (aDesSeries) await base.seances.put({ ...s, fin: new Date().toISOString(), supprimeeLe: new Date().toISOString() });
  else await base.seances.delete(id);
  await base.meta.bulkDelete([CLE_POSITION, CLE_CHRONO]);
}
