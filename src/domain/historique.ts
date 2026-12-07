// Historique : liste, corbeille 30 jours, résumés, modifications, natation, course, mesures.
import type { Mesure, Seance, Serie } from './types';
import { calculerRangs, dureeMinutes, texteDuree } from './seance';
import { seriesDeTravail } from './volume';

export const JOURS_CORBEILLE = 30;
const JOUR = 86_400_000;

export type FiltreHistorique = 'tout' | 'muscu' | 'natation' | 'course' | 'routine';

export const estMuscu = (s: Pick<Seance, 'type'>) => s.type === 'programme' || s.type === 'libre';

/** Séances terminées et non supprimées, filtrées, de la plus récente à la plus ancienne. */
export function listeHistorique(seances: Seance[], filtre: FiltreHistorique = 'tout'): Seance[] {
  return seances
    .filter((s) => s.fin && !s.supprimeeLe)
    .filter((s) => filtre === 'tout' || (filtre === 'muscu' ? estMuscu(s) : s.type === filtre))
    .sort((a, b) => Date.parse(b.debut) - Date.parse(a.debut));
}

/** Séances supprimées depuis moins de 30 jours, les plus récemment supprimées d'abord. */
export function enCorbeille(seances: Seance[], maintenant: Date): Seance[] {
  return seances
    .filter((s) => s.supprimeeLe && maintenant.getTime() - Date.parse(s.supprimeeLe) < JOURS_CORBEILLE * JOUR)
    .sort((a, b) => Date.parse(b.supprimeeLe!) - Date.parse(a.supprimeeLe!));
}

/** Séances supprimées depuis 30 jours ou plus : à effacer pour de bon. */
export function aPurger(seances: Seance[], maintenant: Date): string[] {
  return seances
    .filter((s) => s.supprimeeLe && maintenant.getTime() - Date.parse(s.supprimeeLe) >= JOURS_CORBEILLE * JOUR)
    .map((s) => s.id);
}

export function joursRestants(s: Seance, maintenant: Date): number {
  if (!s.supprimeeLe) return JOURS_CORBEILLE;
  return Math.max(0, JOURS_CORBEILLE - Math.floor((maintenant.getTime() - Date.parse(s.supprimeeLe)) / JOUR));
}

/** Regroupe par mois (« décembre 2026 »), dans l'ordre reçu. */
export function grouperParMois(seances: Seance[]): { mois: string; seances: Seance[] }[] {
  const groupes: { mois: string; seances: Seance[] }[] = [];
  for (const s of seances) {
    const mois = new Date(s.debut).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const dernier = groupes.at(-1);
    if (dernier?.mois === mois) dernier.seances.push(s);
    else groupes.push({ mois, seances: [s] });
  }
  return groupes;
}

const TITRES: Record<Seance['type'], string> = {
  programme: 'Séance', libre: 'Séance libre', natation: 'Natation', course: 'Course', routine: 'Routine',
};
export const titreSeance = (s: Seance) => s.nomSeance ?? TITRES[s.type];

export function totalNatation(lignes: NonNullable<Seance['natation']>['lignes']) {
  return lignes.reduce((t, l) => ({ distanceM: t.distanceM + l.distanceM, dureeSec: t.dureeSec + l.dureeSec }), { distanceM: 0, dureeSec: 0 });
}

/** « 5:07 » à partir de secondes. */
export function texteAllure(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const allure100m = (distanceM: number, dureeSec: number) => (distanceM > 0 && dureeSec > 0 ? (dureeSec / distanceM) * 100 : undefined);
export const allureKm = (distanceKm: number, dureeSec: number) => (distanceKm > 0 && dureeSec > 0 ? dureeSec / distanceKm : undefined);

const nombre = (n: number, dec = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: dec });
const minutes = (sec: number) => texteDuree(Math.round(sec / 60));

/** Ligne de résumé d'une séance dans la liste. */
export function resumeSeance(s: Seance): string {
  if (s.type === 'natation' && s.natation) {
    const t = totalNatation(s.natation.lignes);
    const a = allure100m(t.distanceM, t.dureeSec);
    return [`${nombre(t.distanceM)} m`, t.dureeSec ? minutes(t.dureeSec) : '', a ? `${texteAllure(a)}/100 m` : ''].filter(Boolean).join(' · ');
  }
  if (s.type === 'course' && s.course) {
    const a = allureKm(s.course.distanceKm, s.course.dureeSec);
    return [`${nombre(s.course.distanceKm, 2)} km`, s.course.dureeSec ? minutes(s.course.dureeSec) : '', a ? `${texteAllure(a)}/km` : '', s.course.type]
      .filter(Boolean).join(' · ');
  }
  const exos = (s.exercices ?? []).filter((e) => (s.type === 'routine' ? true : seriesDeTravail(e).length > 0));
  if (s.type === 'routine') return `${exos.length} exercice${exos.length > 1 ? 's' : ''} · ${texteDuree(dureeMinutes(s))}`;
  const series = exos.reduce((t, e) => t + seriesDeTravail(e).length, 0);
  return `${exos.length} exo${exos.length > 1 ? 's' : ''} · ${series} série${series > 1 ? 's' : ''} · ${texteDuree(dureeMinutes(s))}`;
}

/** Déplace une séance à une autre date et heure : début, fin et heures des séries suivent. */
export function decalerSeance(s: Seance, nouveauDebut: Date): Seance {
  const delta = nouveauDebut.getTime() - Date.parse(s.debut);
  const decale = (iso: string) => new Date(Date.parse(iso) + delta).toISOString();
  return {
    ...s,
    debut: nouveauDebut.toISOString(),
    fin: s.fin ? decale(s.fin) : undefined,
    exercices: s.exercices?.map((e) => ({ ...e, series: e.series.map((x) => ({ ...x, ts: decale(x.ts) })) })),
  };
}

/** Remplace (ou supprime, si `serie` est null) une série, puis recalcule les rangs réels. */
export function modifierSerie(s: Seance, iEx: number, iSerie: number, serie: Serie | null): Seance {
  const exercices = (s.exercices ?? []).map((e, i) => i !== iEx ? e : {
    ...e,
    series: serie ? e.series.map((x, j) => (j === iSerie ? serie : x)) : e.series.filter((_, j) => j !== iSerie),
  });
  return { ...s, exercices: calculerRangs(exercices) };
}

/** Heure à donner à une série ajoutée après coup : juste après la dernière de l'exercice, sinon à la fin de la séance. */
export function heureSerieAjoutee(s: Seance, iEx: number): Date {
  const derniere = s.exercices?.[iEx]?.series.at(-1);
  if (derniere) return new Date(Date.parse(derniere.ts) + 30_000);
  return new Date(s.fin ?? s.debut);
}

export function retirerExercice(s: Seance, iEx: number): Seance {
  return { ...s, exercices: calculerRangs((s.exercices ?? []).filter((_, i) => i !== iEx)) };
}

/** « 2026-12-07 » en heure locale : clé d'une mesure (une par jour). */
export function cleJour(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Dernière valeur connue d'un champ et écart avec la précédente. */
export function evolutionMesure(mesures: Mesure[], champ: 'poidsKg' | 'tourTailleCm') {
  const avec = mesures.filter((m) => m[champ] !== undefined).sort((a, b) => b.date.localeCompare(a.date));
  const [derniere, precedente] = avec;
  if (!derniere) return undefined;
  return {
    valeur: derniere[champ]!, date: derniere.date,
    ecart: precedente ? Math.round((derniere[champ]! - precedente[champ]!) * 10) / 10 : undefined,
  };
}

/** Durée saisie « 35 », « 35:20 » ou « 1:05:00 » → secondes (minutes si un seul nombre). */
export function lireDuree(texte: string): number {
  const parties = texte.trim().split(/[:h' ]+/).filter(Boolean).map((x) => Number(x.replace(',', '.')));
  if (!parties.length || parties.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parties.length === 1) return Math.round(parties[0] * 60);
  if (parties.length === 2) return Math.round(parties[0] * 60 + parties[1]);
  return Math.round(parties[0] * 3600 + parties[1] * 60 + parties[2]);
}

/** Secondes → « 35:20 » ou « 1:05:00 ». */
export function texteDureeSaisie(sec: number): string {
  if (!sec) return '';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
