// Catalogue : chargement des données de départ, enregistrement et suppression d'exercices.
import seed from '../../seed/catalogue.json';
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import {
  estUtilise, genererIdApp, retirerDeHistorique, usagesExercice, validerExercice,
} from '../domain/catalogue';
import type { Exercice, Muscle } from '../domain/types';
import { prendreInstantane } from './sauvegarde';

export const MUSCLES_DEPART = seed.muscles as Muscle[];
export const EXERCICES_DEPART = seed.exercices as Exercice[];

const CLE_CATALOGUE_INITIALISE = 'catalogueInitialise';
export const CLE_AVERTISSEMENT_VU = 'avertissementCatalogueVu';

/**
 * Au lancement : les 22 muscles sont toujours présents (liste fixe), et le catalogue
 * de départ n'est chargé qu'une fois, au tout premier lancement.
 */
export async function initialiserCatalogue(base: BaseLoulou = dbParDefaut) {
  await base.transaction('rw', [base.muscles, base.exercices, base.meta], async () => {
    const presents = new Set(await base.muscles.toCollection().primaryKeys());
    const manquants = MUSCLES_DEPART.filter((m) => !presents.has(m.id));
    if (manquants.length) await base.muscles.bulkAdd(manquants);

    if (await base.meta.get(CLE_CATALOGUE_INITIALISE)) return;
    if ((await base.exercices.count()) === 0) await base.exercices.bulkAdd(EXERCICES_DEPART);
    await base.meta.put({ cle: CLE_CATALOGUE_INITIALISE, valeur: new Date().toISOString() });
  });
}

/** Ajoute les exercices de départ absents (sans toucher aux fiches existantes). */
export async function chargerCatalogueDepart(base: BaseLoulou = dbParDefaut): Promise<number> {
  return base.transaction('rw', base.exercices, async () => {
    const presents = new Set(await base.exercices.toCollection().primaryKeys());
    const aAjouter = EXERCICES_DEPART.filter((e) => !presents.has(e.id));
    if (aAjouter.length) await base.exercices.bulkAdd(aAjouter);
    return aAjouter.length;
  });
}

export class ErreurCatalogue extends Error {
  constructor(public erreurs: string[]) {
    super(erreurs.join(' '));
  }
}

/**
 * Crée (id vide) ou met à jour une fiche, après validation. Renvoie l'identifiant.
 * L'identifiant ne change jamais, même si l'exercice est renommé. Une fiche créée ici
 * reçoit un identifiant avec suffixe aléatoire et la mention « créé dans l'app ».
 */
export async function enregistrerExercice(ex: Exercice, base: BaseLoulou = dbParDefaut): Promise<string> {
  return base.transaction('rw', [base.exercices, base.muscles], async () => {
    const tous = await base.exercices.toArray();
    const fiche: Exercice = {
      ...ex,
      nom: ex.nom.trim(),
      materiel: ex.materiel.trim(),
      marque: ex.marque?.trim() || undefined,
      note: ex.note?.trim() || undefined,
      dureeSec: ex.categorie === 'muscu' ? undefined : ex.dureeSec,
      ...(ex.categorie === 'muscu'
        ? { mesure: undefined, repsRoutine: undefined, seriesRoutine: undefined, parCote: undefined, ordreRoutine: undefined }
        : {}),
      id: ex.id || genererIdApp(ex.nom, tous.map((e) => e.id)),
      ...(ex.id ? {} : { creeDansApp: true }),
    };
    const erreurs = validerExercice(fiche, tous, await base.muscles.toArray());
    if (erreurs.length) throw new ErreurCatalogue(erreurs);
    await base.exercices.put(fiche);
    return fiche.id;
  });
}

/** « Valider les muscles » : l'utilisateur confirme la fiche, la mention « créé dans l'app » est retirée. */
export async function validerMuscles(id: string, base: BaseLoulou = dbParDefaut) {
  await base.exercices.where('id').equals(id).modify((e) => { delete e.creeDansApp; });
}

export async function usagesDe(id: string, base: BaseLoulou = dbParDefaut) {
  return usagesExercice(id, await base.seances.toArray(), await base.versionsProgramme.toArray());
}

/**
 * Supprime une fiche. Si elle a un historique, il est supprimé avec elle.
 * Refusé tant qu'un programme l'utilise. Une copie automatique est prise avant.
 */
export async function supprimerExercice(id: string, base: BaseLoulou = dbParDefaut) {
  const ex = await base.exercices.get(id);
  if (!ex) return;
  const usages = await usagesDe(id, base);
  if (usages.versions > 0) {
    throw new ErreurCatalogue(['Cet exercice fait partie d’un programme : retire-le du programme d’abord.']);
  }
  if (estUtilise(usages)) await prendreInstantane(`Avant suppression de « ${ex.nom} »`, base);
  await base.transaction('rw', [base.exercices, base.seances], async () => {
    const { modifiees, supprimees } = retirerDeHistorique(id, await base.seances.toArray());
    if (modifiees.length) await base.seances.bulkPut(modifiees);
    if (supprimees.length) await base.seances.bulkDelete(supprimees);
    await base.exercices.delete(id);
  });
}
