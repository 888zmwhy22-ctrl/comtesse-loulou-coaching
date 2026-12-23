// Modèle de données de l'app (voir CLAUDE.md).

export type MuscleId = string;
export type Niveau = 'principal' | 'secondaire' | 'tertiaire' | 'stabilisateur';

export interface Muscle {
  id: MuscleId;
  nom: string;
  groupeCible: string | null;
  suiviSansCible: boolean;
}

export interface Exercice {
  /** Identifiant unique et permanent : ne change jamais, même si l'exercice est renommé. */
  id: string;
  nom: string;
  groupe: string;
  materiel: string;
  marque?: string;
  typeCharge: 'externe' | 'corps' | 'assiste';
  unilateral: boolean;
  saisieParCote: boolean;
  pasCharge: number;
  repsMin: number;
  repsMax: number;
  reposSec: number;
  muscles: { muscleId: MuscleId; niveau: Niveau }[];
  note?: string;
  /** Autres noms sous lesquels l'exercice a été importé (association manuelle). */
  alias?: string[];
  /** Créé à la main dans l'app : retiré quand un programme importé le cite par son ID, ou par « Valider les muscles ». */
  creeDansApp?: boolean;
  archive: boolean;
  categorie: 'muscu' | 'echauffement' | 'mobilite' | 'etirement';
  /** Routines : durée d'une série (mesure « durée »). */
  dureeSec?: number;
  /** Routines : mesure en durée (par défaut) ou en répétitions. */
  mesure?: 'duree' | 'reps';
  /** Routines : répétitions par série (mesure « reps »). */
  repsRoutine?: number;
  /** Routines : nombre de séries (1 par défaut). */
  seriesRoutine?: number;
  /** Routines : à faire de chaque côté. */
  parCote?: boolean;
  /** Routines : place dans la routine de sa catégorie (1 = en premier). */
  ordreRoutine?: number;
  /** Routines : retiré de la routine (par un import). La fiche et son historique restent. */
  horsRoutine?: boolean;
}

export interface Programme {
  id: string;
  nom: string;
  actif: boolean;
  archive: boolean;
}

export interface ExerciceProgramme {
  exerciceId: string;
  ordre: number;
  series: number;
  repsMin: number;
  repsMax: number;
  poidsCible?: number;
  reposSec: number;
  supersetAvecSuivant?: boolean;
  note?: string;
}

export interface VersionProgramme {
  id: string;
  programmeId: string;
  date: string;
  source: 'import' | 'edition' | 'coach';
  seances: { nom: string; ordre: number; exercices: ExerciceProgramme[] }[];
}

export interface ReglesCoach {
  id: string;
  date: string;
  cibles: Record<string, [number, number]>;
  frequenceMin: number;
  coefficients: Record<Niveau, number>;
  seuilStagnation: number;
  justifications: Record<string, string>;
}

export interface Serie {
  ts: string;
  poids: number;
  reps?: number;
  repsG?: number;
  repsD?: number;
  echauffement: boolean;
}

export interface SeanceExercice {
  exerciceId: string;
  rangPrevu?: number;
  rangReel: number;
  remplaceExerciceId?: string;
  gene?: { zone: 'epaule' | 'coude' | 'poignet' | 'genou' | 'dos'; intensite: 1 | 2 | 3 };
  note?: string;
  series: Serie[];
}

/** Deux exercices couplés pendant une séance (le programme ne change pas). */
export interface SupersetSeance {
  premierId: string;
  /** Le repos démarre après une série du second. */
  secondId: string;
  actif: boolean;
  /** Au moins un tour complet a été fait. */
  fait?: boolean;
}

export interface Seance {
  id: string;
  debut: string;
  fin?: string;
  type: 'programme' | 'libre' | 'natation' | 'course' | 'routine';
  versionProgrammeId?: string;
  /** Programme actif au moment de la séance (gardé même si le programme est supprimé). */
  programmeId?: string;
  /** Nom du programme au moment de la séance, pour l'historique. */
  nomProgramme?: string;
  nomSeance?: string;
  decharge: boolean;
  forme?: 1 | 2 | 3 | 4 | 5;
  note?: string;
  exercices?: SeanceExercice[];
  supersets?: SupersetSeance[];
  natation?: {
    lignes: { nage: string; distanceM: number; dureeSec: number; equipement: string }[];
    effort?: number;
  };
  course?: { distanceKm: number; dureeSec: number; type: string };
  supprimeeLe?: string;
}

export interface Mesure {
  date: string;
  poidsKg?: number;
  tourTailleCm?: number;
}
