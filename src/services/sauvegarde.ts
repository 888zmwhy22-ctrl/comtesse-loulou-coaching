// Sauvegarde et restauration : lien entre les règles pures et la base locale.
import { CLE_DERNIERE_SAUVEGARDE, db as dbParDefaut, type BaseLoulou } from '../db/db';
import {
  NOMS_TABLES, construireSauvegarde, donneesVides, nomFichierSauvegarde,
  type DonneesApp, type Sauvegarde,
} from '../domain/sauvegarde';

/** Nombre de copies automatiques conservées. */
const INSTANTANES_GARDES = 3;

export async function lireToutesLesDonnees(base: BaseLoulou = dbParDefaut): Promise<DonneesApp> {
  const donnees = donneesVides();
  await base.transaction('r', NOMS_TABLES.map((n) => base.table(n)), async () => {
    for (const nom of NOMS_TABLES) {
      (donnees as unknown as Record<string, unknown[]>)[nom] = await base.table(nom).toArray();
    }
  });
  return donnees;
}

export async function noterSauvegarde(date: string, base: BaseLoulou = dbParDefaut) {
  await base.meta.put({ cle: CLE_DERNIERE_SAUVEGARDE, valeur: date });
}

/** Garde une copie de l'état actuel dans la base, avant de le remplacer. */
export async function prendreInstantane(raison: string, base: BaseLoulou = dbParDefaut) {
  const maintenant = new Date();
  const sauvegarde = construireSauvegarde(await lireToutesLesDonnees(base), maintenant);
  const derniere = await base.meta.get(CLE_DERNIERE_SAUVEGARDE);
  await base.instantanes.add({
    date: maintenant.toISOString(), raison, sauvegarde,
    derniereSauvegarde: derniere?.valeur as string | undefined,
  });
  const ids = await base.instantanes.orderBy('id').primaryKeys();
  const enTrop = ids.slice(0, Math.max(0, ids.length - INSTANTANES_GARDES));
  if (enTrop.length) await base.instantanes.bulkDelete(enTrop);
}

/**
 * Remplace toutes les données par celles de la sauvegarde.
 * Une copie automatique de l'état actuel est prise avant.
 */
export async function restaurer(sauvegarde: Sauvegarde, base: BaseLoulou = dbParDefaut) {
  await prendreInstantane('Avant restauration', base);
  const tables = NOMS_TABLES.map((n) => base.table(n));
  await base.transaction('rw', [...tables, base.meta], async () => {
    for (const nom of NOMS_TABLES) {
      const table = base.table(nom);
      await table.clear();
      await table.bulkAdd(sauvegarde.donnees[nom]);
    }
    // Les données de l'iPhone sont désormais celles du fichier : elles sont sauvegardées à cette date.
    await noterSauvegarde(sauvegarde.exporteLe, base);
  });
}

export async function dernierInstantane(base: BaseLoulou = dbParDefaut) {
  return base.instantanes.orderBy('id').last();
}

/** Revient à l'état de la dernière copie automatique (avant restauration ou suppression). */
export async function revenirAuDernierInstantane(base: BaseLoulou = dbParDefaut) {
  const instantane = await dernierInstantane(base);
  if (!instantane) return false;
  const tables = NOMS_TABLES.map((n) => base.table(n));
  await base.transaction('rw', [...tables, base.meta, base.instantanes], async () => {
    for (const nom of NOMS_TABLES) {
      const table = base.table(nom);
      await table.clear();
      await table.bulkAdd(instantane.sauvegarde.donnees[nom]);
    }
    if (instantane.derniereSauvegarde) await noterSauvegarde(instantane.derniereSauvegarde, base);
    else await base.meta.delete(CLE_DERNIERE_SAUVEGARDE);
    await base.instantanes.delete(instantane.id!);
  });
  return true;
}

export type IssueExport = 'partage' | 'telechargement' | 'annule';

/**
 * Exporte toutes les données en un fichier JSON : menu de partage iOS si possible,
 * sinon téléchargement. La date de sauvegarde n'est notée que si le fichier est parti.
 */
export async function exporterSauvegarde(): Promise<IssueExport> {
  const maintenant = new Date();
  const sauvegarde = construireSauvegarde(await lireToutesLesDonnees(), maintenant);
  const nom = nomFichierSauvegarde(maintenant);
  const contenu = JSON.stringify(sauvegarde, null, 1);
  const fichier = new File([contenu], nom, { type: 'application/json' });

  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: 'Sauvegarde Comtesse Loulou' });
      await noterSauvegarde(sauvegarde.exporteLe);
      return 'partage';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'annule';
      // Partage refusé par le navigateur : on passe au téléchargement.
    }
  }

  const url = URL.createObjectURL(fichier);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await noterSauvegarde(sauvegarde.exporteLe);
  return 'telechargement';
}
