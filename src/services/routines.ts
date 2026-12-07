// Routines : ordre des exercices et import Excel.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { genererId } from '../domain/catalogue';
import {
  ajouterEnFin, ordresDepuisListe, preparerImportRoutine, type CategorieRoutine, type DecisionRoutine, type LigneRoutine,
} from '../domain/routines';
import { prendreInstantane } from './sauvegarde';

/** Enregistre l'ordre d'une routine (liste d'identifiants, du premier au dernier). */
export async function enregistrerOrdreRoutine(ids: string[], base: BaseLoulou = dbParDefaut) {
  const ordre = ordresDepuisListe(ids);
  await base.exercices.where('id').anyOf(ids).modify((e) => { e.ordreRoutine = ordre[e.id]; });
}

/**
 * Importe une ou plusieurs routines : crée les fiches inconnues, met à jour la mesure des autres
 * et remplace l'ordre de chaque routine du fichier. Les exercices absents du fichier sont retirés
 * de la routine, sauf ceux de `gardes` (fiche et historique conservés). Copie de sécurité automatique avant.
 */
export async function importerRoutine(
  lignes: LigneRoutine[], decisions: Record<string, DecisionRoutine>, gardes: string[] = [], base: BaseLoulou = dbParDefaut,
) {
  await prendreInstantane('Avant import d\'une routine', base);
  return base.transaction('rw', [base.exercices], async () => {
    const catalogue = await base.exercices.toArray();
    const { fiches, routines } = preparerImportRoutine(lignes, decisions, catalogue, (nom, pris) => genererId(nom, pris), gardes);
    await base.exercices.bulkPut(fiches);
    return routines;
  });
}

/** Ajoute un exercice de la même catégorie (par exemple retiré par un import) à la fin de la routine. */
export async function ajouterARoutine(id: string, categorie: CategorieRoutine, base: BaseLoulou = dbParDefaut) {
  await base.transaction('rw', [base.exercices], async () => {
    await base.exercices.bulkPut(ajouterEnFin(await base.exercices.toArray(), categorie, id));
  });
}
