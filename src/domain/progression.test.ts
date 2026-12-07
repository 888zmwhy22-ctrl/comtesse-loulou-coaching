import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import {
  asymetrie, ecartGD, enStagnation, epley, historiqueExercice, meilleureSerie, pretAMonter, progresse,
  regresse, repsDe, scoreSerie, valeurCourbe, pointsCourbe, graduations, evolutionCourbe,
} from './progression';
import type { Exercice, Seance, Serie } from './types';

const cat = new Map((seed.exercices as Exercice[]).map((e) => [e.id, e]));
const couche = cat.get('developpe-couche-iso-lateral')!;  // externe, pas 2,5, 8–12
const tractions = cat.get('tractions')!;                   // assisté
const mono = cat.get('mono-extension-triceps-un-bras')!;   // unilatéral

const s = (poids: number, reps: number, echauffement = false): Serie => ({ ts: '2026-12-01T18:00:00Z', poids, reps, echauffement });
const sGD = (poids: number, g: number, d: number): Serie => ({ ts: '2026-12-01T18:00:00Z', poids, repsG: g, repsD: d, echauffement: false });

let n = 0;
function seance(jour: number, exId: string, series: Serie[], partiel: Partial<Seance> = {}): Seance {
  return {
    id: `s${++n}`, debut: new Date(2026, 10, jour, 18).toISOString(), fin: 'x', type: 'programme', decharge: false,
    exercices: [{ exerciceId: exId, rangReel: 1, series }], ...partiel,
  };
}

describe('epley et scores', () => {
  it('calcule le 1RM estimé', () => {
    expect(epley(60, 10)).toBeCloseTo(80);
    expect(epley(100, 0)).toBe(100);
  });

  it('prend le côté le plus faible pour un unilatéral', () => {
    expect(repsDe(sGD(12, 10, 8))).toBe(8);
  });

  it('pour un assisté : moins d’assistance d’abord, puis plus de reps', () => {
    expect(scoreSerie(s(-15, 6), tractions)).toBeGreaterThan(scoreSerie(s(-20, 12), tractions));
    expect(scoreSerie(s(-20, 10), tractions)).toBeGreaterThan(scoreSerie(s(-20, 9), tractions));
    expect(scoreSerie(s(5, 6), tractions)).toBeGreaterThan(scoreSerie(s(0, 12), tractions));
  });

  it('ignore les échauffements pour la meilleure série', () => {
    const m = meilleureSerie({ exerciceId: 'x', rangReel: 1, series: [s(80, 5, true), s(60, 10), s(60, 8)] }, couche);
    expect(m?.serie.poids).toBe(60);
    expect(m?.score).toBeCloseTo(80);
  });

  it('valeur de la courbe : 1RM ou meilleure charge', () => {
    const se = { exerciceId: 'x', rangReel: 1, series: [s(60, 10), s(62.5, 6)] };
    expect(valeurCourbe(se, couche, '1rm')).toBe(80);
    expect(valeurCourbe(se, couche, 'charge')).toBe(62.5);
    expect(valeurCourbe({ exerciceId: 'x', rangReel: 1, series: [s(-20, 8), s(-15, 5)] }, tractions, '1rm')).toBe(-15);
  });
});

describe('historique', () => {
  it('trie les passages et ignore séances supprimées ou sans série de travail', () => {
    const h = historiqueExercice([
      seance(5, couche.id, [s(60, 10)]),
      seance(1, couche.id, [s(55, 10)]),
      seance(3, couche.id, [s(40, 10, true)]),
      seance(4, couche.id, [s(70, 10)], { supprimeeLe: '2026-11-05' }),
    ], couche);
    expect(h.map((p) => p.se.series[0].poids)).toEqual([55, 60]);
  });
});

describe('pretAMonter', () => {
  it('propose charge + pas quand toutes les séries atteignent le haut de la fourchette', () => {
    const h = historiqueExercice([seance(1, couche.id, [s(60, 12), s(60, 12), s(60, 13), s(40, 5, true)])], couche);
    expect(pretAMonter(h, couche, 12)).toEqual({ charge: 60, nouvelleCharge: 62.5 });
  });

  it('une seule série en dessous : pas de hausse', () => {
    const h = historiqueExercice([seance(1, couche.id, [s(60, 12), s(60, 11)])], couche);
    expect(pretAMonter(h, couche, 12)).toBeUndefined();
  });

  it('se base sur la dernière séance hors décharge', () => {
    const h = historiqueExercice([
      seance(1, couche.id, [s(60, 12), s(60, 12)]),
      seance(3, couche.id, [s(40, 8)], { decharge: true }),
    ], couche);
    expect(pretAMonter(h, couche, 12)?.nouvelleCharge).toBe(62.5);
  });

  it('assisté : moins d’assistance', () => {
    const h = historiqueExercice([seance(1, tractions.id, [s(-20, 12), s(-20, 12)])], tractions);
    expect(pretAMonter(h, tractions, 12)?.nouvelleCharge).toBe(-19);
  });

  it('unilatéral : le côté faible doit atteindre le haut', () => {
    const h = historiqueExercice([seance(1, mono.id, [sGD(10, 15, 14)])], mono);
    expect(pretAMonter(h, mono, 15)).toBeUndefined();
  });
});

describe('stagnation, régression, progrès', () => {
  const serie = (poids: number[]) => poids.map((p, i) => seance(i + 1, couche.id, [s(p, 10)]));

  it('stagnation : 3 séances sans battre le meilleur d’avant', () => {
    expect(enStagnation(historiqueExercice(serie([60, 62.5, 60, 62.5, 62.5]), couche), 3)).toBe(true);
    expect(enStagnation(historiqueExercice(serie([60, 62.5, 60, 62.5, 65]), couche), 3)).toBe(false);
    expect(enStagnation(historiqueExercice(serie([60, 60, 60]), couche), 3)).toBe(false); // pas assez de séances
  });

  it('les séances de décharge ne comptent pas', () => {
    const seances = [...serie([60, 62.5]), seance(10, couche.id, [s(40, 10)], { decharge: true }), ...serie([62.5, 62.5]).map((x, i) => ({ ...x, debut: new Date(2026, 10, 11 + i).toISOString() }))];
    const h = historiqueExercice(seances, couche);
    expect(enStagnation(h, 3)).toBe(false);
    expect(regresse(h)).toBe(false);
  });

  it('régression et progrès comparent les deux dernières séances', () => {
    expect(regresse(historiqueExercice(serie([60, 57.5]), couche))).toBe(true);
    expect(progresse(historiqueExercice(serie([60, 62.5]), couche))).toBe(true);
    expect(progresse(historiqueExercice(serie([60]), couche))).toBe(false);
  });
});

describe('asymétrie', () => {
  it('écart G/D > 10 % sur 3 séances', () => {
    expect(ecartGD({ exerciceId: 'x', rangReel: 1, series: [sGD(10, 12, 10)] })).toBeCloseTo(2 / 12);
    const asym = [1, 2, 3].map((j) => seance(j, mono.id, [sGD(10, 12, 10)]));
    expect(asymetrie(historiqueExercice(asym, mono), mono)).toBe(true);
    const ok = [1, 2, 3].map((j) => seance(j, mono.id, [sGD(10, j === 2 ? 11 : 12, 10)]));
    expect(asymetrie(historiqueExercice(ok, mono), mono)).toBe(false);
    expect(asymetrie(historiqueExercice(asym, couche), couche)).toBe(false);
  });
});

describe('courbe', () => {
  it('reps : meilleure série en reps (côté faible pour un unilatéral)', () => {
    expect(valeurCourbe({ exerciceId: 'x', rangReel: 1, series: [s(-20, 8), s(-15, 5)] }, tractions, 'reps')).toBe(8);
    expect(valeurCourbe({ exerciceId: 'x', rangReel: 1, series: [sGD(10, 12, 9)] }, mono, 'reps')).toBe(9);
  });
  it('points dans l\'ordre, séances non terminées exclues, décharge signalée', () => {
    const p = pointsCourbe([
      seance(3, couche.id, [s(60, 10)], { decharge: true }),
      seance(1, couche.id, [s(55, 12)]),
      seance(4, couche.id, [s(62.5, 10)], { fin: undefined }),
    ], couche, 'charge');
    expect(p.map((x) => [x.valeur, x.decharge])).toEqual([[55, false], [60, true]]);
  });
  it('graduations rondes', () => {
    expect(graduations(52, 81)).toEqual([50, 60, 70, 80, 90]);
    expect(graduations(-20, -12)).toEqual([-20, -18, -16, -14, -12]);
    expect(graduations(40, 40)).toEqual([39, 39.5, 40, 40.5, 41]);
  });
  it('évolution hors décharge', () => {
    const pts = [{ valeur: 50, decharge: false }, { valeur: 40, decharge: true }, { valeur: 57.5, decharge: false }]
      .map((x, i) => ({ ...x, date: String(i), seanceId: String(i) }));
    expect(evolutionCourbe(pts)).toEqual({ debut: 50, fin: 57.5, ecart: 7.5 });
    expect(evolutionCourbe(pts.slice(0, 1))).toBeUndefined();
  });
});
