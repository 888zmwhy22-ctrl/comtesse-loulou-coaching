import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import { REGLES_DEFAUT } from './regles';
import { aSurveiller, calculerCycles, etatCible, pretsAMonter, resumeSemaine } from './tableau';
import type { Exercice, Muscle, Seance, SeanceExercice, Serie } from './types';

const exercices = seed.exercices as Exercice[];
const muscles = seed.muscles as Muscle[];
const ex = (id: string) => exercices.find((e) => e.id === id)!;

const serie = (poids: number, reps: number, extra: Partial<Serie> = {}): Serie =>
  ({ ts: '2026-12-01T18:00:00Z', poids, reps, echauffement: false, ...extra });
let n = 0;
const seance = (jour: number, nom: string | undefined, exos: SeanceExercice[], extra: Partial<Seance> = {}): Seance => ({
  id: `s${++n}`, type: nom ? 'programme' : 'libre', nomSeance: nom, decharge: false,
  debut: new Date(2026, 10, jour, 18).toISOString(), fin: new Date(2026, 10, jour, 19).toISOString(),
  exercices: exos, ...extra,
});
const se = (exerciceId: string, series: Serie[], extra: Partial<SeanceExercice> = {}): SeanceExercice =>
  ({ exerciceId, rangReel: 1, series, ...extra });

describe('calculerCycles', () => {
  it('un cycle se ferme quand chaque séance du programme a été faite', () => {
    const s = [
      seance(1, 'Push', []), seance(2, 'Pull', []), seance(3, 'Push', []), seance(4, 'Legs', []),
      seance(6, 'Legs', []), seance(7, 'Pull', []),
      seance(8, 'Push', [], { supprimeeLe: 'x' }),
    ];
    const c = calculerCycles(['Push', 'Pull', 'Legs'], s);
    expect(c.termines).toHaveLength(1);
    expect(c.termines[0].seances).toHaveLength(4);
    expect(c.enCours.faites).toEqual(['Pull', 'Legs']);
    expect(c.enCours.restantes).toEqual(['Push']);
  });
  it('sans séance au programme : aucun cycle', () => {
    expect(calculerCycles([], [seance(1, 'Push', [])]).termines).toEqual([]);
  });
});

describe('etatCible', () => {
  it('sous, dans la cible, au-dessus', () => {
    expect(etatCible(10, [12, 15])).toBe('sous');
    expect(etatCible(12, [12, 15])).toBe('ok');
    expect(etatCible(15.5, [12, 15])).toBe('sur');
  });
});

describe('pretsAMonter', () => {
  it('toutes les séries au maximum → charge + pas de charge', () => {
    const s = [seance(1, 'Push', [se('butterfly', [serie(50, 15), serie(50, 15)]), se('leg-extension', [serie(60, 15), serie(60, 12)])])];
    const r = pretsAMonter([{ exercice: ex('butterfly'), repsMax: 15 }, { exercice: ex('leg-extension'), repsMax: 15 }], s);
    expect(r.map((x) => [x.exercice.id, x.charge, x.nouvelleCharge])).toEqual([['butterfly', 50, 52.5]]);
  });
});

describe('aSurveiller', () => {
  const maintenant = new Date(2026, 10, 20, 12);
  const base = { exercices, muscles, regles: REGLES_DEFAUT, cycles: [], maintenant };

  it('gêne d\'épaule en tête, puis autres gênes', () => {
    const s = [
      seance(18, 'Push', [se('butterfly', [serie(50, 10)], { gene: { zone: 'coude', intensite: 1 } })]),
      seance(19, 'Push', [se('dips', [serie(-20, 10)], { gene: { zone: 'epaule', intensite: 2 } })]),
      seance(1, 'Push', [se('squat', [serie(100, 5)], { gene: { zone: 'genou', intensite: 3 } })]), // trop ancienne
    ];
    const a = aSurveiller({ ...base, seances: s });
    expect(a.map((x) => x.texte)).toEqual(['Gêne épaule 2/3', 'Gêne coude 1/3']);
  });

  it('fatigue probable : plusieurs exercices en baisse cette semaine', () => {
    const s = [
      seance(10, 'A', [se('butterfly', [serie(50, 12)]), se('leg-extension', [serie(60, 12)])]),
      seance(17, 'A', [se('butterfly', [serie(50, 9)]), se('leg-extension', [serie(55, 12)])]),
    ];
    const a = aSurveiller({ ...base, seances: s });
    expect(a.map((x) => x.type)).toEqual(['fatigue']);
    const une = aSurveiller({ ...base, seances: [s[0], { ...s[1], exercices: [s[1].exercices![0]] }] });
    expect(une).toEqual([]);
  });

  it('stagnation sur le seuil des règles, hors décharge', () => {
    const s = [10, 12, 14, 16].map((j) => seance(j - 8, 'A', [se('leg-extension', [serie(60, 12)])]));
    expect(aSurveiller({ ...base, seances: s }).map((x) => x.type)).toEqual(['stagnation']);
    const avecDecharge = [...s.slice(0, 3), { ...s[3], decharge: true }];
    expect(aSurveiller({ ...base, seances: avecDecharge })).toEqual([]);
  });

  it('asymétrie sur 3 séances', () => {
    const s = [1, 3, 5].map((j) => seance(j, 'A', [se('mono-extension-triceps-un-bras', [{ ...serie(10, 0), reps: undefined, repsG: 12, repsD: 10 }])]));
    expect(aSurveiller({ ...base, seances: s }).map((x) => x.type)).toContain('asymetrie');
  });

  it('muscle suivi à 0 pendant 2 cycles', () => {
    const c1 = [seance(1, 'A', [se('butterfly', [serie(50, 10)])])];
    const c2 = [seance(3, 'A', [se('curl-marteau', [serie(14, 10)])])];
    const cycles = [{ debut: '', fin: '', seances: c1 }, { debut: '', fin: '', seances: c2 }];
    const a = aSurveiller({ ...base, seances: [], cycles });
    const zero = a.filter((x) => x.type === 'muscle-zero').map((x) => x.texte);
    expect(zero).not.toContain(expect.stringContaining('Brachial'));
    expect(zero).toContain('Coiffe des rotateurs : rien depuis 2 cycles');
    expect(aSurveiller({ ...base, seances: [], cycles: cycles.slice(1) })).toEqual([]);
  });
});

describe('resumeSemaine', () => {
  it('compte par type et totalise les distances', () => {
    const s = [
      seance(16, 'A', []), seance(17, undefined, []),
      seance(18, undefined, [], { type: 'natation', natation: { lignes: [{ nage: 'Crawl', distanceM: 1500, dureeSec: 1800, equipement: 'Aucun' }] } }),
      seance(19, undefined, [], { type: 'course', course: { distanceKm: 8.2, dureeSec: 2500, type: 'Footing' } }),
      seance(20, undefined, [], { type: 'course', course: { distanceKm: 5, dureeSec: 1500, type: 'Footing' } }),
      seance(15, 'A', []), // dimanche de la semaine d'avant
    ];
    const r = resumeSemaine(s, new Date(2026, 10, 20));
    expect(r).toMatchObject({ muscu: 2, natation: 1, course: 2, routines: 0, natationM: 1500, courseKm: 13.2, decharge: false });
  });
});
