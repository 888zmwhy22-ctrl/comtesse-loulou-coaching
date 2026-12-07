// Tableau de bord : cycles, état des cibles, prêts à monter, points à surveiller, semaine.
import type { Exercice, Muscle, Programme, ReglesCoach, Seance, VersionProgramme } from './types';
import { derniereVersion, seancesDuProgramme } from './programmes';
import { asymetrie, enStagnation, historiqueExercice, pretAMonter, regresse } from './progression';
import { calculerVolume, lundiDe, seancesDeLaSemaine } from './volume';
import { totalNatation } from './historique';

const JOUR = 86_400_000;
const parDate = (a: Seance, b: Seance) => Date.parse(a.debut) - Date.parse(b.debut);
const terminee = (s: Seance) => !!s.fin && !s.supprimeeLe;

export interface Cycle { debut: string; fin: string; seances: Seance[] }

/**
 * Cycles : un passage complet sur toutes les séances du programme.
 * `seances` : séances terminées du programme (n'importe quel ordre). Un cycle se ferme quand
 * chaque nom de séance a été fait au moins une fois depuis le cycle précédent.
 */
export function calculerCycles(nomsSeances: string[], seances: Seance[]): { termines: Cycle[]; enCours: { faites: string[]; restantes: string[]; seances: Seance[] } } {
  const termines: Cycle[] = [];
  const noms = new Set(nomsSeances);
  let vus = new Set<string>();
  let courant: Seance[] = [];
  if (!noms.size) return { termines, enCours: { faites: [], restantes: [], seances: [] } };
  for (const s of seances.filter((x) => terminee(x) && x.type === 'programme').sort(parDate)) {
    courant.push(s);
    if (s.nomSeance && noms.has(s.nomSeance)) vus.add(s.nomSeance);
    if (vus.size === noms.size) {
      termines.push({ debut: courant[0].debut, fin: s.debut, seances: courant });
      vus = new Set();
      courant = [];
    }
  }
  return {
    termines,
    enCours: { faites: nomsSeances.filter((n) => vus.has(n)), restantes: nomsSeances.filter((n) => !vus.has(n)), seances: courant },
  };
}

/** Noms des séances d'un programme, dans l'ordre de sa dernière version. */
export function nomsSeancesProgramme(versions: VersionProgramme[], programmeId: string): string[] {
  const v = derniereVersion(versions, programmeId);
  return v ? [...v.seances].sort((a, b) => a.ordre - b.ordre).map((s) => s.nom) : [];
}

/**
 * Cycles terminés de tous les programmes : chaque séance compte pour le programme qui était actif
 * au moment où elle a été faite. Changer de programme n'efface ni ne réattribue les cycles passés.
 * Triés par date de fin (sert au bilan et aux « muscles suivis à 0 »).
 */
export function cyclesTousProgrammes(seances: Seance[], versions: VersionProgramme[], programmes: Programme[]): Cycle[] {
  const ids = new Set([...programmes.map((p) => p.id), ...versions.map((v) => v.programmeId), ...seances.map((s) => s.programmeId).filter((x): x is string => !!x)]);
  const res: Cycle[] = [];
  for (const id of ids) {
    const noms = nomsSeancesProgramme(versions, id);
    // Programme supprimé : noms des séances faites avec lui.
    const siennes = seancesDuProgramme(seances, versions, id);
    const nomsEffectifs = noms.length ? noms : [...new Set(siennes.map((s) => s.nomSeance).filter((n): n is string => !!n))];
    res.push(...calculerCycles(nomsEffectifs, siennes).termines);
  }
  return res.sort((a, b) => Date.parse(a.fin) - Date.parse(b.fin));
}

export type EtatCible = 'sous' | 'ok' | 'sur';
export function etatCible(valeur: number, [min, max]: [number, number]): EtatCible {
  return valeur < min ? 'sous' : valeur > max ? 'sur' : 'ok';
}

export interface PretAMonter { exercice: Exercice; charge: number; nouvelleCharge: number }

/** Exercices dont la dernière séance a atteint le haut de la fourchette sur toutes les séries. */
export function pretsAMonter(
  candidats: { exercice: Exercice; repsMax: number }[], seances: Seance[],
): PretAMonter[] {
  const res: PretAMonter[] = [];
  for (const { exercice, repsMax } of candidats) {
    if (exercice.categorie !== 'muscu') continue;
    const p = pretAMonter(historiqueExercice(seances.filter(terminee), exercice), exercice, repsMax);
    if (p) res.push({ exercice, ...p });
  }
  return res;
}

export type TypeAlerte = 'gene-epaule' | 'gene' | 'fatigue' | 'stagnation' | 'asymetrie' | 'muscle-zero';
export interface Alerte { type: TypeAlerte; texte: string; detail?: string; exerciceId?: string }

const ZONES: Record<string, string> = { epaule: 'épaule', coude: 'coude', poignet: 'poignet', genou: 'genou', dos: 'dos' };
const ORDRE: TypeAlerte[] = ['gene-epaule', 'fatigue', 'gene', 'stagnation', 'asymetrie', 'muscle-zero'];

/**
 * Points à surveiller, gêne d'épaule en tête.
 * - gênes signalées dans les 14 derniers jours ;
 * - fatigue probable : au moins 2 exercices qui régressent, tous faits dans les 7 derniers jours ;
 * - stagnation (seuil des règles), asymétrie G/D ;
 * - muscle suivi sans cible resté à 0 sur les 2 derniers cycles terminés.
 */
export function aSurveiller(params: {
  seances: Seance[]; exercices: Exercice[]; muscles: Muscle[]; regles: ReglesCoach;
  cycles: Cycle[]; maintenant: Date;
}): Alerte[] {
  const { exercices, muscles, regles, cycles, maintenant } = params;
  const seances = params.seances.filter(terminee);
  const alertes: Alerte[] = [];
  const nomEx = new Map(exercices.map((e) => [e.id, e.nom]));

  // Gênes récentes : la plus forte par zone et par exercice.
  const vues = new Set<string>();
  for (const s of [...seances].sort(parDate).reverse()) {
    if (maintenant.getTime() - Date.parse(s.debut) > 14 * JOUR) break;
    for (const se of s.exercices ?? []) {
      if (!se.gene) continue;
      const cle = `${se.gene.zone}:${se.exerciceId}`;
      if (vues.has(cle)) continue;
      vues.add(cle);
      alertes.push({
        type: se.gene.zone === 'epaule' ? 'gene-epaule' : 'gene',
        texte: `Gêne ${ZONES[se.gene.zone]} ${se.gene.intensite}/3`,
        detail: `${nomEx.get(se.exerciceId) ?? 'Exercice'} · ${new Date(s.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`,
        exerciceId: se.exerciceId,
      });
    }
  }

  const regressions: Exercice[] = [];
  for (const ex of exercices) {
    if (ex.categorie !== 'muscu') continue;
    const p = historiqueExercice(seances, ex);
    if (!p.length) continue;
    const recent = maintenant.getTime() - Date.parse(p.at(-1)!.date) <= 7 * JOUR;
    if (recent && regresse(p)) regressions.push(ex);
    if (enStagnation(p, regles.seuilStagnation)) {
      alertes.push({ type: 'stagnation', texte: `${ex.nom} stagne`, detail: `Pas de progrès depuis ${regles.seuilStagnation} séances`, exerciceId: ex.id });
    }
    if (asymetrie(p, ex)) {
      alertes.push({ type: 'asymetrie', texte: `${ex.nom} : écart gauche / droite`, detail: 'Plus de 10 % sur les 3 dernières séances', exerciceId: ex.id });
    }
  }
  if (regressions.length >= 2) {
    alertes.push({
      type: 'fatigue', texte: 'Fatigue probable',
      detail: `${regressions.length} exercices en baisse cette semaine : ${regressions.map((e) => e.nom).join(', ')}. Sommeil, récupération, ou semaine de décharge ?`,
    });
  }

  if (cycles.length >= 2) {
    const deux = cycles.slice(-2).flatMap((c) => c.seances);
    const v = calculerVolume(deux, new Map(exercices.map((e) => [e.id, e])), muscles, regles.coefficients);
    for (const m of muscles.filter((x) => x.suiviSansCible)) {
      if (!v.parMuscle[m.id]) alertes.push({ type: 'muscle-zero', texte: `${m.nom} : rien depuis 2 cycles`, detail: 'Muscle suivi sans cible' });
    }
  }

  return alertes.sort((a, b) => ORDRE.indexOf(a.type) - ORDRE.indexOf(b.type));
}

export interface ResumeSemaine {
  debut: Date;
  muscu: number; natation: number; course: number; routines: number;
  natationM: number; courseKm: number; decharge: boolean;
}

export function resumeSemaine(seances: Seance[], date: Date): ResumeSemaine {
  const s = seancesDeLaSemaine(seances.filter(terminee), date);
  return {
    debut: lundiDe(date),
    muscu: s.filter((x) => x.type === 'programme' || x.type === 'libre').length,
    natation: s.filter((x) => x.type === 'natation').length,
    course: s.filter((x) => x.type === 'course').length,
    routines: s.filter((x) => x.type === 'routine').length,
    natationM: s.reduce((t, x) => t + (x.natation ? totalNatation(x.natation.lignes).distanceM : 0), 0),
    courseKm: Math.round(s.reduce((t, x) => t + (x.course?.distanceKm ?? 0), 0) * 100) / 100,
    decharge: s.some((x) => x.decharge),
  };
}
