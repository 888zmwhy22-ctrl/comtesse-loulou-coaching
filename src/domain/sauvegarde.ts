// Règles de la sauvegarde complète en JSON : construction, lecture, état.
import type {
  Exercice, Mesure, Muscle, Programme, ReglesCoach, Seance, VersionProgramme,
} from './types';

export const FORMAT_SAUVEGARDE = 'comtesse-loulou-coaching';
export const VERSION_SAUVEGARDE = 1;
/** Au-delà de ce nombre de jours, la dernière sauvegarde est signalée en orange. */
export const JOURS_AVANT_ALERTE = 7;

export interface DonneesApp {
  muscles: Muscle[];
  exercices: Exercice[];
  programmes: Programme[];
  versionsProgramme: VersionProgramme[];
  reglesCoach: ReglesCoach[];
  seances: Seance[];
  mesures: Mesure[];
}

export type NomTable = keyof DonneesApp;

/** Tables sauvegardées, avec la clé qui identifie chaque ligne. */
export const TABLES: Record<NomTable, { cle: string; libelle: string }> = {
  muscles: { cle: 'id', libelle: 'muscles' },
  exercices: { cle: 'id', libelle: 'exercices' },
  programmes: { cle: 'id', libelle: 'programmes' },
  versionsProgramme: { cle: 'id', libelle: 'versions de programme' },
  reglesCoach: { cle: 'id', libelle: 'règles du coach' },
  seances: { cle: 'id', libelle: 'séances' },
  mesures: { cle: 'date', libelle: 'mesures' },
};

export const NOMS_TABLES = Object.keys(TABLES) as NomTable[];

export interface Sauvegarde {
  format: typeof FORMAT_SAUVEGARDE;
  version: number;
  exporteLe: string;
  donnees: DonneesApp;
}

export function donneesVides(): DonneesApp {
  return {
    muscles: [], exercices: [], programmes: [], versionsProgramme: [],
    reglesCoach: [], seances: [], mesures: [],
  };
}

export function construireSauvegarde(donnees: DonneesApp, maintenant: Date): Sauvegarde {
  return {
    format: FORMAT_SAUVEGARDE,
    version: VERSION_SAUVEGARDE,
    exporteLe: maintenant.toISOString(),
    donnees,
  };
}

const deuxChiffres = (n: number) => String(n).padStart(2, '0');

/** Nom du fichier, en heure locale : comtesse-loulou-sauvegarde-2026-12-07-1542.json */
export function nomFichierSauvegarde(maintenant: Date): string {
  const d = maintenant;
  const date = `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
  const heure = `${deuxChiffres(d.getHours())}${deuxChiffres(d.getMinutes())}`;
  return `comtesse-loulou-sauvegarde-${date}-${heure}.json`;
}

export type ResultatLecture =
  | { ok: true; sauvegarde: Sauvegarde }
  | { ok: false; erreur: string };

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lit et vérifie un fichier de sauvegarde. Ne modifie rien. */
export function lireSauvegarde(texte: string): ResultatLecture {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return { ok: false, erreur: "Ce fichier n'est pas un fichier JSON lisible." };
  }
  if (!estObjet(brut) || brut.format !== FORMAT_SAUVEGARDE) {
    return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde de Comtesse Loulou Coaching." };
  }
  if (typeof brut.version !== 'number' || brut.version < 1) {
    return { ok: false, erreur: 'Version de sauvegarde inconnue.' };
  }
  if (brut.version > VERSION_SAUVEGARDE) {
    return {
      ok: false,
      erreur: "Cette sauvegarde vient d'une version plus récente de l'app. Mets l'app à jour puis réessaie.",
    };
  }
  if (typeof brut.exporteLe !== 'string' || Number.isNaN(Date.parse(brut.exporteLe))) {
    return { ok: false, erreur: 'Date de sauvegarde absente ou illisible.' };
  }
  if (!estObjet(brut.donnees)) {
    return { ok: false, erreur: 'La sauvegarde ne contient pas de données.' };
  }

  const donnees = donneesVides();
  for (const nom of NOMS_TABLES) {
    const table = brut.donnees[nom];
    if (table === undefined) continue; // table absente : vide
    if (!Array.isArray(table)) {
      return { ok: false, erreur: `Les ${TABLES[nom].libelle} sont mal formés.` };
    }
    const cle = TABLES[nom].cle;
    const vues = new Set<string>();
    for (const ligne of table) {
      if (!estObjet(ligne) || typeof ligne[cle] !== 'string' || ligne[cle] === '') {
        return { ok: false, erreur: `Une ligne des ${TABLES[nom].libelle} est invalide.` };
      }
      const valeur = ligne[cle] as string;
      if (vues.has(valeur)) {
        return { ok: false, erreur: `Doublon dans les ${TABLES[nom].libelle} : « ${valeur} ».` };
      }
      vues.add(valeur);
    }
    (donnees as unknown as Record<string, unknown[]>)[nom] = table;
  }

  return {
    ok: true,
    sauvegarde: {
      format: FORMAT_SAUVEGARDE,
      version: brut.version,
      exporteLe: brut.exporteLe,
      donnees,
    },
  };
}

/** Nombre de lignes par table, pour la confirmation avant restauration. */
export function compterDonnees(donnees: DonneesApp): Record<NomTable, number> {
  const comptes = {} as Record<NomTable, number>;
  for (const nom of NOMS_TABLES) comptes[nom] = donnees[nom].length;
  return comptes;
}

const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

/** Nombre de jours calendaires (heure locale) entre deux instants. */
export function joursEntre(avant: Date, apres: Date): number {
  const minuit = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((minuit(apres) - minuit(avant)) / MS_PAR_JOUR);
}

export type EtatSauvegarde =
  | { niveau: 'jamais' }
  | { niveau: 'ok' | 'ancienne'; jours: number; date: Date };

/** État affiché au tableau de bord : orange si jamais sauvegardé ou au-delà de 7 jours. */
export function etatSauvegarde(derniere: string | undefined, maintenant: Date): EtatSauvegarde {
  if (!derniere || Number.isNaN(Date.parse(derniere))) return { niveau: 'jamais' };
  const date = new Date(derniere);
  const jours = Math.max(0, joursEntre(date, maintenant));
  return { niveau: jours > JOURS_AVANT_ALERTE ? 'ancienne' : 'ok', jours, date };
}

/** Texte court : « aujourd'hui », « hier », « il y a 3 jours ». */
export function texteAnciennete(jours: number): string {
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return 'hier';
  return `il y a ${jours} jours`;
}
