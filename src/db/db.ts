// Base locale IndexedDB (Dexie). Rien ne sort de l'iPhone.
import Dexie, { type Table } from 'dexie';
import type {
  Exercice, Mesure, Muscle, Programme, ReglesCoach, Seance, VersionProgramme,
} from '../domain/types';
import type { Sauvegarde } from '../domain/sauvegarde';

export interface Meta {
  cle: string;
  valeur: unknown;
}

/** Copie automatique des données, prise avant toute opération qui remplace des données. */
export interface Instantane {
  id?: number;
  date: string;
  raison: string;
  sauvegarde: Sauvegarde;
  /** Date de dernière sauvegarde au moment de la copie, pour la remettre si on revient en arrière. */
  derniereSauvegarde?: string;
}

export class BaseLoulou extends Dexie {
  muscles!: Table<Muscle, string>;
  exercices!: Table<Exercice, string>;
  programmes!: Table<Programme, string>;
  versionsProgramme!: Table<VersionProgramme, string>;
  reglesCoach!: Table<ReglesCoach, string>;
  seances!: Table<Seance, string>;
  mesures!: Table<Mesure, string>;
  meta!: Table<Meta, string>;
  instantanes!: Table<Instantane, number>;

  constructor(nom = 'comtesse-loulou-coaching') {
    super(nom);
    this.version(1).stores({
      muscles: 'id',
      exercices: 'id, groupe',
      programmes: 'id',
      versionsProgramme: 'id, programmeId, date',
      reglesCoach: 'id, date',
      seances: 'id, debut, type',
      mesures: 'date',
      meta: 'cle',
      instantanes: '++id, date',
    });
  }
}

export const db = new BaseLoulou();

export const CLE_DERNIERE_SAUVEGARDE = 'derniereSauvegarde';

/** Demande au navigateur de ne pas effacer les données (premier lancement). */
export async function demanderStockagePersistant(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
