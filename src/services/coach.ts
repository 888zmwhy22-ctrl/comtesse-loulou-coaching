// Coach : import des règles, envoi de l'historique, date du dernier envoi.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { feuillesCoach, lireReglesExcel, lireReglesJSON, type LectureRegles } from '../domain/coach';
import { reglesEnVigueur } from '../domain/regles';
import type { ReglesCoach } from '../domain/types';
import { ecrireClasseur, lireFeuilles } from './excel';
import { dateFichier, partagerFichier, type IssuePartage } from './partage';
import { nouvelId } from './programmes';

export const CLE_DERNIER_ENVOI = 'dernierEnvoiCoach';

export async function reglesActuelles(base: BaseLoulou = dbParDefaut): Promise<ReglesCoach> {
  return reglesEnVigueur(await base.reglesCoach.toArray(), new Date());
}

/** Lit un fichier de règles du coach, Excel ou JSON. */
export async function lireFichierRegles(fichier: File, base: BaseLoulou = dbParDefaut): Promise<LectureRegles> {
  const muscles = await base.muscles.toArray();
  const actuelles = await reglesActuelles(base);
  try {
    if (/\.json$/i.test(fichier.name) || fichier.type === 'application/json') {
      return lireReglesJSON(await fichier.text(), muscles, actuelles);
    }
    return lireReglesExcel(await lireFeuilles(fichier), muscles, actuelles);
  } catch {
    return { ok: false, erreur: 'Fichier illisible : choisis le fichier Excel ou JSON produit par le coach.' };
  }
}

/** Nouvelles règles datées d'aujourd'hui : elles s'appliquent à partir de la semaine en cours. */
export async function importerRegles(regles: Omit<ReglesCoach, 'id' | 'date'>, base: BaseLoulou = dbParDefaut) {
  const r: ReglesCoach = { ...regles, id: nouvelId(), date: new Date().toISOString() };
  await base.reglesCoach.add(r);
  return r;
}

export async function dernierEnvoi(base: BaseLoulou = dbParDefaut): Promise<string | undefined> {
  return (await base.meta.get(CLE_DERNIER_ENVOI))?.valeur as string | undefined;
}

/** Classeur de l'historique, partagé via le menu iOS. */
export async function envoyerAuCoach(depuis?: Date, base: BaseLoulou = dbParDefaut): Promise<IssuePartage> {
  const feuilles = feuillesCoach({
    seances: await base.seances.toArray(), exercices: await base.exercices.toArray(), muscles: await base.muscles.toArray(),
    mesures: await base.mesures.toArray(), regles: await base.reglesCoach.toArray(), depuis,
    versions: await base.versionsProgramme.toArray(), programmes: await base.programmes.toArray(),
  });
  const fichier = await ecrireClasseur(feuilles, `Comtesse-Loulou-bilan-${dateFichier()}.xlsx`);
  const issue = await partagerFichier(fichier, 'Bilan pour le coach');
  if (issue !== 'annule') await base.meta.put({ cle: CLE_DERNIER_ENVOI, valeur: new Date().toISOString() });
  return issue;
}
