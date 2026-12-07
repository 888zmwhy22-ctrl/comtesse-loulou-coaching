// Import d'un historique par fusion : on ajoute, on ne remplace ni ne supprime rien.
import type { Sauvegarde } from './sauvegarde';
import type { Mesure, Seance } from './types';
import { totalNatation } from './historique';

export interface ApercuFusion {
  /** Séances à ajouter, prêtes à enregistrer. */
  seances: Seance[];
  mesures: Mesure[];
  /** Séances ou mesures ignorées parce que leur identifiant (ou leur date) existe déjà. */
  seancesDejaPresentes: number;
  mesuresDejaPresentes: number;
  /** Séances sans heure de fin, terminées à l'heure de leur dernière série. */
  finsCompletees: number;
  /** Exercices absents du catalogue : retirés des séances importées. */
  exercicesInconnus: string[];
  /** Tables du fichier qui ne sont pas importées (programmes, catalogue…). */
  tablesIgnorees: ('muscles' | 'exercices' | 'programmes' | 'versionsProgramme' | 'reglesCoach')[];
  premiere?: string;
  derniere?: string;
}

/** Heure de fin d'une séance qui n'en a pas : dernière série, ou durée de la nage / course, sinon le début. */
export function finDeduite(s: Seance): string {
  const ts = (s.exercices ?? []).flatMap((e) => e.series.map((x) => Date.parse(x.ts))).filter(Number.isFinite);
  if (ts.length) return new Date(Math.max(...ts)).toISOString();
  const duree = s.natation ? totalNatation(s.natation.lignes).dureeSec : s.course?.dureeSec ?? 0;
  return new Date(Date.parse(s.debut) + duree * 1000).toISOString();
}

export function preparerFusion(
  entrante: Sauvegarde,
  existant: { seanceIds: Iterable<string>; datesMesures: Iterable<string>; exerciceIds: Iterable<string> },
): ApercuFusion {
  const ids = new Set(existant.seanceIds);
  const dates = new Set(existant.datesMesures);
  const exercices = new Set(existant.exerciceIds);
  const inconnus = new Set<string>();
  let finsCompletees = 0;

  const nouvelles = entrante.donnees.seances.filter((s) => !ids.has(s.id));
  const seances = nouvelles.map((s): Seance => {
    const exos = s.exercices?.filter((e) => {
      if (exercices.has(e.exerciceId)) return true;
      inconnus.add(e.exerciceId);
      return false;
    });
    const avecExos: Seance = s.exercices ? { ...s, exercices: exos } : { ...s };
    if (avecExos.fin) return avecExos;
    finsCompletees++;
    return { ...avecExos, fin: finDeduite(avecExos) };
  }).sort((a, b) => Date.parse(a.debut) - Date.parse(b.debut));

  const mesures = entrante.donnees.mesures.filter((m) => !dates.has(m.date));
  const tablesIgnorees = (['muscles', 'exercices', 'programmes', 'versionsProgramme', 'reglesCoach'] as const)
    .filter((t) => entrante.donnees[t].length > 0);

  return {
    seances, mesures,
    seancesDejaPresentes: entrante.donnees.seances.length - nouvelles.length,
    mesuresDejaPresentes: entrante.donnees.mesures.length - mesures.length,
    finsCompletees, exercicesInconnus: [...inconnus], tablesIgnorees,
    premiere: seances[0]?.debut, derniere: seances.at(-1)?.debut,
  };
}
