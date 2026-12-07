// Import d'un historique par fusion, précédé d'une copie automatique.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { preparerFusion, type ApercuFusion } from '../domain/fusion';
import { lireSauvegarde } from '../domain/sauvegarde';
import { prendreInstantane } from './sauvegarde';

export type LectureHistorique = { ok: true; apercu: ApercuFusion } | { ok: false; erreur: string };

/** Lit le fichier et calcule ce qui sera ajouté. Ne modifie rien. */
export async function lireFichierHistorique(fichier: File, base: BaseLoulou = dbParDefaut): Promise<LectureHistorique> {
  const lu = lireSauvegarde(await fichier.text());
  if (!lu.ok) return lu;
  return { ok: true, apercu: await apercuFusion(lu.sauvegarde, base) };
}

async function apercuFusion(sauvegarde: Parameters<typeof preparerFusion>[0], base: BaseLoulou) {
  return preparerFusion(sauvegarde, {
    seanceIds: (await base.seances.toCollection().primaryKeys()) as string[],
    datesMesures: (await base.mesures.toCollection().primaryKeys()) as string[],
    exerciceIds: (await base.exercices.toCollection().primaryKeys()) as string[],
  });
}

/** Ajoute les séances et mesures de l'aperçu. Rien n'est remplacé : un identifiant ou une date déjà présents sont ignorés. */
export async function importerHistorique(apercu: ApercuFusion, base: BaseLoulou = dbParDefaut) {
  await prendreInstantane('Avant import d\'un historique', base);
  let seances = 0, mesures = 0;
  await base.transaction('rw', base.seances, base.mesures, async () => {
    for (const s of apercu.seances) {
      if (await base.seances.get(s.id)) continue;
      await base.seances.add(s);
      seances++;
    }
    for (const m of apercu.mesures) {
      if (await base.mesures.get(m.date)) continue;
      await base.mesures.add(m);
      mesures++;
    }
  });
  return { seances, mesures };
}
