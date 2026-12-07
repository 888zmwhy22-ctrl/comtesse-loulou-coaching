// Routines : ordre des exercices et import Excel.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { genererId } from '../domain/catalogue';
import { ordresDepuisListe, preparerImportRoutine, type DecisionRoutine, type LigneRoutine } from '../domain/routines';
import { prendreInstantane } from './sauvegarde';

/** Enregistre l'ordre d'une routine (liste d'identifiants, du premier au dernier). */
export async function enregistrerOrdreRoutine(ids: string[], base: BaseLoulou = dbParDefaut) {
  const ordre = ordresDepuisListe(ids);
  await base.exercices.where('id').anyOf(ids).modify((e) => { e.ordreRoutine = ordre[e.id]; });
}

/**
 * Importe une ou plusieurs routines : crée les fiches inconnues, met à jour la mesure des autres
 * et remplace l'ordre de chaque routine du fichier. Copie de sécurité automatique avant.
 */
export async function importerRoutine(
  lignes: LigneRoutine[], decisions: Record<string, DecisionRoutine>, base: BaseLoulou = dbParDefaut,
) {
  await prendreInstantane('Avant import d\'une routine', base);
  return base.transaction('rw', [base.exercices], async () => {
    const catalogue = await base.exercices.toArray();
    const { fiches, routines } = preparerImportRoutine(lignes, decisions, catalogue, (nom, pris) => genererId(nom, pris));
    await base.exercices.bulkPut(fiches);
    return routines;
  });
}
