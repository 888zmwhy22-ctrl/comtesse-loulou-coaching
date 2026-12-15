// Mode séance : création, séance suggérée, ordre réel, pré-remplissage.
import type { Exercice, ExerciceProgramme, Seance, SeanceExercice, Serie, VersionProgramme } from './types';
import { pretAMonter, repsDe, type Passage } from './progression';
import { lundiDe, seriesDeTravail } from './volume';

export function creerSeance(
  id: string, debut: Date, type: Seance['type'], version?: VersionProgramme, nomSeance?: string, decharge = false,
  nomProgramme?: string,
): Seance {
  const s = version?.seances.find((x) => x.nom === nomSeance);
  return {
    id, debut: debut.toISOString(), type, decharge,
    versionProgrammeId: s ? version!.id : undefined,
    ...(s ? { programmeId: version!.programmeId, ...(nomProgramme ? { nomProgramme } : {}) } : {}),
    nomSeance: nomSeance ?? (type === 'libre' ? 'Séance libre' : undefined),
    exercices: s ? s.exercices.map((e) => ({ exerciceId: e.exerciceId, rangPrevu: e.ordre, rangReel: 0, series: [] })) : [],
  };
}

/** Jours écoulés depuis la dernière fois que chaque séance du programme a été faite (undefined = jamais). */
export function derniereFois(version: VersionProgramme, seances: Seance[], maintenant: Date): Record<string, number | undefined> {
  const res: Record<string, number | undefined> = {};
  const minuit = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  for (const s of version.seances) {
    const dates = seances
      .filter((x) => !x.supprimeeLe && x.fin && x.type === 'programme' && x.nomSeance === s.nom)
      .map((x) => Date.parse(x.debut));
    res[s.nom] = dates.length ? Math.round((minuit(maintenant) - minuit(new Date(Math.max(...dates)))) / 86_400_000) : undefined;
  }
  return res;
}

/** La séance du programme qui n'a pas été faite depuis le plus longtemps (jamais faite d'abord, dans l'ordre). */
export function seanceSuggeree(version: VersionProgramme, seances: Seance[], maintenant: Date): string | undefined {
  const jours = derniereFois(version, seances, maintenant);
  const ordre = [...version.seances].sort((a, b) => a.ordre - b.ordre);
  const jamais = ordre.find((s) => jours[s.nom] === undefined);
  if (jamais) return jamais.nom;
  return ordre.reduce((a, b) => ((jours[b.nom] ?? 0) > (jours[a.nom] ?? 0) ? b : a)).nom;
}

/** Séances du programme faites cette semaine (noms distincts). */
export function faitesCetteSemaine(version: VersionProgramme, seances: Seance[], maintenant: Date): number {
  const debut = lundiDe(maintenant).getTime();
  const noms = new Set(seances
    .filter((x) => !x.supprimeeLe && x.fin && x.type === 'programme' && Date.parse(x.debut) >= debut)
    .map((x) => x.nomSeance));
  return version.seances.filter((s) => noms.has(s.nom)).length;
}

/** Rang réel : ordre des premières séries validées. Les exercices sans série gardent 0. */
export function calculerRangs(exercices: SeanceExercice[]): SeanceExercice[] {
  const commences = exercices
    .map((e, i) => ({ i, t: e.series.length ? Math.min(...e.series.map((s) => Date.parse(s.ts))) : Infinity }))
    .filter((x) => x.t < Infinity)
    .sort((a, b) => a.t - b.t);
  const rang = new Map(commences.map((x, r) => [x.i, r + 1]));
  return exercices.map((e, i) => ({ ...e, rangReel: rang.get(i) ?? 0 }));
}

const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

/** « Fait en 3e · prévu 1er », seulement si les deux diffèrent. */
export function texteOrdre(se: Pick<SeanceExercice, 'rangReel' | 'rangPrevu'>): string | undefined {
  if (!se.rangPrevu || !se.rangReel || se.rangPrevu === se.rangReel) return undefined;
  return `Fait en ${ordinal(se.rangReel)} · prévu ${ordinal(se.rangPrevu)}`;
}

export interface Saisie { poids: number; reps: number; repsG: number; repsD: number }

/**
 * Valeurs proposées pour la prochaine série : la série précédente du jour, sinon la nouvelle charge
 * si l'exercice est prêt à monter, sinon la dernière performance, sinon le poids cible du programme.
 */
export function preRemplir(
  ex: Exercice, se: SeanceExercice | undefined, passages: Passage[], ligne?: Pick<ExerciceProgramme, 'repsMin' | 'repsMax' | 'poidsCible'>,
): Saisie {
  const repsMin = ligne?.repsMin ?? ex.repsMin;
  const repsMax = ligne?.repsMax ?? ex.repsMax;
  const duJour = se?.series.at(-1);
  if (duJour) return depuisSerie(duJour);
  const pret = pretAMonter(passages, ex, repsMax);
  if (pret) return { poids: pret.nouvelleCharge, reps: repsMin, repsG: repsMin, repsD: repsMin };
  const dernier = passages.at(-1);
  const premiere = dernier ? seriesDeTravail(dernier.se)[0] : undefined;
  if (premiere) return depuisSerie(premiere);
  return { poids: ligne?.poidsCible ?? 0, reps: repsMin, repsG: repsMin, repsD: repsMin };
}

function depuisSerie(s: Serie): Saisie {
  const reps = repsDe(s);
  return { poids: s.poids, reps: s.reps ?? reps, repsG: s.repsG ?? reps, repsD: s.repsD ?? reps };
}

export function serieDepuisSaisie(saisie: Saisie, ex: Exercice, ts: Date, echauffement = false): Serie {
  return ex.unilateral
    ? { ts: ts.toISOString(), poids: saisie.poids, repsG: saisie.repsG, repsD: saisie.repsD, echauffement }
    : { ts: ts.toISOString(), poids: saisie.poids, reps: saisie.reps, echauffement };
}

/** « 60×12 » ou « 12×10/9 » pour un unilatéral. */
export function texteSerie(s: Serie): string {
  const poids = String(s.poids).replace('.', ',');
  const reps = s.repsG !== undefined || s.repsD !== undefined ? `${s.repsG ?? 0}/${s.repsD ?? 0}` : `${s.reps ?? 0}`;
  return `${poids}×${reps}`;
}

/** Ajoute une série et recalcule les rangs réels. */
export function ajouterSerie(seance: Seance, index: number, serie: Serie): Seance {
  const exercices = (seance.exercices ?? []).map((e, i) => (i === index ? { ...e, series: [...e.series, serie] } : e));
  return { ...seance, exercices: calculerRangs(exercices) };
}

/** Durée en minutes entre début et fin (ou maintenant). */
export function dureeMinutes(s: Pick<Seance, 'debut' | 'fin'>, maintenant = new Date()): number {
  const fin = s.fin ? Date.parse(s.fin) : maintenant.getTime();
  return Math.max(0, Math.round((fin - Date.parse(s.debut)) / 60_000));
}

/** Minutes entières écoulées depuis le début d'une séance en cours (« 38 min » dès 38 min pile). */
export function minutesEcoulees(debut: string, maintenant: Date): number {
  return Math.max(0, Math.floor((maintenant.getTime() - Date.parse(debut)) / 60_000));
}

/** Délai jusqu'au prochain changement de minute écoulée, pour rafraîchir l'affichage à temps. */
export function msAvantMinuteSuivante(debut: string, maintenant: Date): number {
  const ecoule = maintenant.getTime() - Date.parse(debut);
  if (ecoule < 0) return -ecoule;
  return 60_000 - (ecoule % 60_000);
}

export function texteDuree(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}
